package orchestrator

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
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
	query       string // SQL that returns a count; empty, with logs empty: provider errors
	logs        string // LogsQL that returns a count from the log store (ADR 0024)
	below       int    // red under this count instead
}{
	// 2026-12-08: a broken snapshot booted no VM for 9 hours. Fires without learners:
	// the warm pool keeps creating VMs and reap deletes each one.
	{"New lab VMs do not boot", "VMs reaped as never ready in 30 minutes", 2,
		`SELECT count(*) FROM pool_log WHERE action = 'delete' AND reason IN ('boot_failed','rebuild_failed') AND at > now() - interval '30 minutes'`, "", 0},
	// Learners, not labs: one learner who breaks their saved lab and restarts it
	// must not hold the check red and hide a real outage behind it.
	// 'cluster did not start' gets its stopped_at from release, seconds later.
	{"Labs do not start", `learners whose lab ended with "did not start in time" or "cluster did not start" in 30 minutes`, 3,
		`SELECT count(DISTINCT user_id) FROM environment WHERE error IN ('did not start in time','cluster did not start')
			AND coalesce(stopped_at, updated_at) > now() - interval '30 minutes'`, "", 0},
	// A learner waited 10 minutes and got no VM: a full location, or the VM cap.
	// "Provider calls fail" turns green meanwhile: the create backoff grows to 5
	// minutes, and three failed creates in 15 minutes are under its threshold.
	{"Labs get no VM", `labs that ended with "no capacity" in 30 minutes`, 1,
		`SELECT count(*) FROM environment WHERE error = 'no capacity' AND updated_at > now() - interval '30 minutes'`, "", 0},
	// updated_at is the move to stopping: release does not touch it until 'stopped'.
	{"Labs hang in stopping", "labs in stopping for more than 30 minutes", 1,
		`SELECT count(*) FROM environment WHERE state = 'stopping' AND updated_at < now() - interval '30 minutes'`, "", 0},
	// The sweep's own counts, from the status row it writes (status.go). Two: one
	// failed delete is tried again 5 minutes later.
	{"Servers without a record stay", "servers without a live VM row that the last sweep did not delete", 2,
		`SELECT coalesce((SELECT (value::jsonb #>> '{sweep,orphans}')::int - (value::jsonb #>> '{sweep,deleted}')::int
			FROM setting WHERE key = 'orchestrator_status'), 0)`, "", 0},
	{"Provider calls fail", "failed provider calls in 15 minutes", 6, "", "", 0},
	// The test of "WAL archiving" on /admin/system (apps/web/src/lib/server/system.ts).
	// Every role may read pg_stat_archiver. With archive_mode off (local, kind) nothing fails.
	{"WAL archiving fails", "database whose last WAL archive attempt failed", 1,
		`SELECT count(*) FROM pg_stat_archiver WHERE last_failed_time > coalesce(last_archived_time, '-infinity')`, "", 0},

	// From the log store (ADR 0024), off without LAB_LOGS_URL. A log line is text
	// someone else chose: sshd logs a user name, Traefik a path. So every query
	// selects on fields the collector sets from where the line was read (source,
	// unit, transport, namespace, container) and on the start of the line.
	// deploy/logs/test.sh runs each query, in this order, against planted lines.
	// A deploy logs in too, so this posts once per working session on the node.
	// A second login in a red hour changes nothing here. The next rule sees it
	// when it comes from another address.
	{title: "Login on the platform node", what: "accepted SSH logins in 60 minutes", min: 1,
		logs: `_time:60m source:="journal" unit:="ssh.service" _msg:~"^Accepted " | stats count() n`},
	// The user on an "Accepted" line is a real account, so "from <ip> port" is sshd's own text.
	{title: "Logins from several addresses", what: "addresses with an accepted SSH login in 60 minutes", min: 2,
		logs: `_time:60m source:="journal" unit:="ssh.service" _msg:~"^Accepted " | extract "from <ip> port " | stats count_uniq(ip) n`},
	// Better Auth answers a wrong or used-up code 400 or 403, a missing session 401, a rate limit 429.
	// Anyone can turn this red with 20 bad requests: that is what it reports.
	{title: "Sign-in attempts fail", what: "refused sign-in requests in 15 minutes", min: 20,
		logs: `_time:15m source:="access" path:~"^/api/auth/" status:~"^(400|401|403|429)$" | stats count() n`},
	// Not the gateway's host and not the file API: there a learner's own VM decides
	// the status (a stopped agent is a 502), and the lab alerts above watch that side.
	{title: "Server errors", what: "responses with a 5xx status in 5 minutes", min: 10,
		logs: `_time:5m source:="access" status:~"^5[0-9][0-9]$" !host:~"^gateway[.]" !path:~"^/api/env/files" | stats count() n`},
	// slog's JSON handler (main.go) starts every line with time, level and msg,
	// before any text a learner's VM chose. Left out: what one learner's broken
	// lab logs. "Labs do not start" counts those by learner.
	{title: "Orchestrator errors", what: "error lines in the orchestrator's log in 15 minutes", min: 5,
		logs: `_time:15m source:="pod" namespace:="kubelab" container:="orchestrator" _msg:~"^[{]\"time\":\"[^\"]*\",\"level\":\"ERROR\"" !_msg:~"^[{]\"time\":\"[^\"]*\",\"level\":\"ERROR\",\"msg\":\"(start ran past its deadline|restore failed|cluster did not start|archive failed)" | stats count() n`},
	{title: "Out of memory", what: "processes the kernel killed for memory in 60 minutes", min: 1,
		logs: `_time:60m source:="journal" transport:="kernel" _msg:~"^(Memory cgroup out|Out) of memory: Killed process " | stats count() n`},
	// k3s writes to the journal every minute and Postgres to its pod log every five.
	// Fewer than both: the collector, one of its sources or the store is down.
	{title: "Logs stopped arriving", what: "of the sources journal and pod sent lines in 15 minutes", below: 2,
		logs: `_time:15m (source:="journal" OR source:="pod") | stats count_uniq(source) n`},
}

const runbook = "https://github.com/natrontech/kubelab/blob/main/docs/runbooks/platform.md#lab-alerts"

// Slack answers within a second. No redirects: Go would send the webhook URL,
// which is the secret, as the Referer to wherever it points.
var alertClient = &http.Client{Timeout: 5 * time.Second,
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

// alert checks the lab plane once a minute. Run's goroutine only. The checks
// share 20 seconds, and the post has its own 5 (alertClient): a slow database
// or log store must not cost the message about the checks that did answer.
func (o *O) alert(ctx context.Context) {
	if o.cfg.AlertWebhook == "" {
		return
	}
	qctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	now, counts := time.Now(), make([]int, len(alerts))
	storeDown := false
	for i := range alerts {
		n, err := -1, error(nil)
		// One failed query is enough for this minute: the others would wait as long.
		if alerts[i].logs == "" {
			n, err = o.count(qctx, i)
		} else if !storeDown {
			// Not the shared 20 seconds: a slow database must not read as a dead
			// log store. The client's own 5 seconds bound the query.
			n, err = o.count(ctx, i)
		}
		if err != nil {
			slog.Warn("alert check failed", "check", alerts[i].title, "err", err)
			n, storeDown = -1, storeDown || alerts[i].logs != ""
		}
		if alerts[i].query == "" && alerts[i].logs == "" {
			n = o.providerErrorsSince(now)
		}
		counts[i] = n
	}
	// A store that has not answered for 5 minutes has no lines to search either.
	// One missed minute is a restart and changes nothing.
	if o.logsDown++; !storeDown {
		o.logsDown = 0
	}
	for i := range alerts {
		if alerts[i].below > 0 && o.logsDown >= 5 {
			counts[i] = 0
		}
	}
	o.notify(ctx, counts)
}

func (o *O) count(ctx context.Context, i int) (n int, err error) {
	switch {
	case alerts[i].logs != "":
		return o.logCount(ctx, alerts[i].logs)
	case alerts[i].query != "":
		err = o.cfg.DB.QueryRow(ctx, alerts[i].query).Scan(&n)
	}
	return n, err
}

// logCount asks the log store how many lines match q, or returns -1 (not
// readable, so no colour changes) without a store. Only the number is read:
// no log text reaches Slack or this process's own log, and neither does an
// error's text, because the store's errors quote the query's matches.
func (o *O) logCount(ctx context.Context, q string) (int, error) {
	if o.cfg.LogsURL == "" {
		return -1, nil
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, o.cfg.LogsURL+"/select/logsql/stats_query?query="+url.QueryEscape(q), nil)
	if err != nil {
		return 0, errors.New("LAB_LOGS_URL does not parse")
	}
	res, err := alertClient.Do(req)
	if err != nil {
		return 0, errors.New("log store not reachable")
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("log store answered %d", res.StatusCode)
	}
	// Prometheus' instant vector: the value is [time, "count"]. No rows: nothing matched.
	var out struct {
		Data struct {
			Result []struct {
				Value [2]any `json:"value"`
			} `json:"result"`
		} `json:"data"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<16)).Decode(&out); err != nil {
		return 0, errors.New("log store answer does not parse")
	}
	if len(out.Data.Result) == 0 {
		return 0, nil
	}
	v, _ := out.Data.Result[0].Value[1].(string)
	n, err := strconv.Atoi(v)
	if err != nil || n < 0 {
		return 0, errors.New("log store answer is not a count")
	}
	return n, nil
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
		if a.below > 0 {
			next[i] = counts[i] < a.below
		}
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
