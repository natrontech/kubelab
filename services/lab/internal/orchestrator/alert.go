package orchestrator

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	dto "github.com/prometheus/client_model/go"
)

// alerts are what the orchestrator posts to Slack (LAB_ALERT_WEBHOOK): once
// when a check turns red and once when it turns green. The text holds counts
// and fixed words only: no user, address or VM id leaves for a third party.
var alerts = []struct {
	title, what string
	min         int    // red at this count
	query       string // a count; empty: provider errors
}{
	// 2026-12-08: a broken snapshot booted no VM for 9 hours. Fires without learners:
	// the warm pool keeps creating VMs and reap deletes each one.
	{"New lab VMs do not boot", "VMs reaped as never ready in 30 minutes", 2,
		`SELECT count(*) FROM pool_log WHERE action = 'delete' AND reason IN ('boot_failed','rebuild_failed') AND at > now() - interval '30 minutes'`},
	// Learners, not labs: one learner who breaks their saved lab and restarts it
	// must not hold the check red and hide a real outage behind it.
	// 'cluster did not start' gets its stopped_at from release, seconds later.
	{"Labs do not start", `learners whose lab ended with "did not start in time" or "cluster did not start" in 30 minutes`, 3,
		`SELECT count(DISTINCT user_id) FROM environment WHERE error IN ('did not start in time','cluster did not start')
			AND coalesce(stopped_at, updated_at) > now() - interval '30 minutes'`},
	// A learner waited 10 minutes and got no VM: a full location, or the VM cap.
	// "Provider calls fail" turns green meanwhile: the create backoff grows to 5
	// minutes, and three failed creates in 15 minutes are under its threshold.
	{"Labs get no VM", `labs that ended with "no capacity" in 30 minutes`, 1,
		`SELECT count(*) FROM environment WHERE error = 'no capacity' AND updated_at > now() - interval '30 minutes'`},
	// updated_at is the move to stopping: release does not touch it until 'stopped'.
	{"Labs hang in stopping", "labs in stopping for more than 30 minutes", 1,
		`SELECT count(*) FROM environment WHERE state = 'stopping' AND updated_at < now() - interval '30 minutes'`},
	// The sweep's own counts, from the status row it writes (status.go). Two: one
	// failed delete is tried again 5 minutes later.
	{"Servers without a record stay", "servers without a live VM row that the last sweep did not delete", 2,
		`SELECT coalesce((SELECT (value::jsonb #>> '{sweep,orphans}')::int - (value::jsonb #>> '{sweep,deleted}')::int
			FROM setting WHERE key = 'orchestrator_status'), 0)`},
	{"Provider calls fail", "failed provider calls in 15 minutes", 6, ""},
	// The test of "WAL archiving" on /admin/system (apps/web/src/lib/server/system.ts).
	// Every role may read pg_stat_archiver. With archive_mode off (local, kind) nothing fails.
	{"WAL archiving fails", "database whose last WAL archive attempt failed", 1,
		`SELECT count(*) FROM pg_stat_archiver WHERE last_failed_time > coalesce(last_archived_time, '-infinity')`},
}

const runbook = "https://github.com/natrontech/kubelab/blob/main/docs/runbooks/platform.md#lab-alerts"

// Slack answers within a second. No redirects: Go would send the webhook URL,
// which is the secret, as the Referer to wherever it points.
var alertClient = &http.Client{Timeout: 5 * time.Second,
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

// alert checks the lab plane once a minute. Run's goroutine only.
func (o *O) alert(ctx context.Context) {
	if o.cfg.AlertWebhook == "" {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	now, counts := time.Now(), make([]int, len(alerts))
	for i := range alerts {
		n, err := o.count(ctx, i)
		if err != nil {
			slog.Warn("alert check failed", "check", alerts[i].title, "err", err)
			n = -1
		}
		if alerts[i].query == "" {
			n = o.providerErrorsSince(now)
		}
		counts[i] = n
	}
	o.notify(ctx, counts)
}

func (o *O) count(ctx context.Context, i int) (n int, err error) {
	if alerts[i].query != "" {
		err = o.cfg.DB.QueryRow(ctx, alerts[i].query).Scan(&n)
	}
	return n, err
}

type errSample struct {
	at time.Time
	n  float64
}

// providerErrorsSince returns how many provider calls failed in the 15
// minutes before now, from the counter behind kubelab_provider_errors_total.
// ponytail: samples live in memory, so a restart starts the window over.
func (o *O) providerErrorsSince(now time.Time) int {
	ch := make(chan prometheus.Metric)
	go func() { o.m.providerErrors.Collect(ch); close(ch) }()
	var total float64
	for m := range ch {
		var d dto.Metric
		if m.Write(&d) == nil {
			total += d.GetCounter().GetValue()
		}
	}
	o.errSamples = append(o.errSamples, errSample{now, total})
	for now.Sub(o.errSamples[0].at) > 15*time.Minute {
		o.errSamples = o.errSamples[1:]
	}
	return int(total - o.errSamples[0].n)
}

// notify posts every check whose colour changed, in one message. A count of -1
// (not readable) changes nothing. A failed post changes nothing either, so the
// next minute posts again.
// ponytail: the colours live in memory; after a restart a red check posts again.
func (o *O) notify(ctx context.Context, counts []int) {
	next := append([]bool{}, o.firing...)
	var lines []string
	for i, a := range alerts {
		if counts[i] < 0 {
			continue
		}
		next[i] = counts[i] >= a.min
		switch {
		case next[i] && !o.firing[i]:
			lines = append(lines, fmt.Sprintf("Red: %s. %d %s.", a.title, counts[i], a.what))
		case !next[i] && o.firing[i]:
			lines = append(lines, fmt.Sprintf("Green again: %s.", a.title))
		}
	}
	if len(lines) == 0 {
		return
	}
	if err := o.post(ctx, "KubeLab lab plane\n"+strings.Join(lines, "\n")+"\nRunbook: "+runbook); err != nil {
		slog.Warn("alert post failed, next minute retries", "err", err)
		return
	}
	o.firing = next
}

// post sends text to the webhook. Its errors never contain the URL.
func (o *O) post(ctx context.Context, text string) error {
	b, _ := json.Marshal(map[string]string{"text": text})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, o.cfg.AlertWebhook, bytes.NewReader(b))
	if err != nil {
		return errors.New("webhook URL does not parse")
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := alertClient.Do(req)
	if err != nil {
		var ue *url.Error
		if errors.As(err, &ue) {
			return ue.Err
		}
		return err
	}
	res.Body.Close()
	if res.StatusCode/100 != 2 {
		return fmt.Errorf("webhook answered %d", res.StatusCode)
	}
	return nil
}
