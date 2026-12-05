package gateway

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
)

type fsReq struct {
	Env     string  `json:"env_id"`
	User    string  `json:"user_id"`
	Op      string  `json:"op"` // list | read | write
	Path    string  `json:"path"`
	Version string  `json:"version"`
	Force   bool    `json:"force"`
	Content *[]byte `json:"content"` // base64 in JSON, so escaping cannot grow it
}

type fsResp struct {
	Content *string        `json:"content,omitempty"`
	Listing *proto.Listing `json:"listing,omitempty"`
	Version *string        `json:"version,omitempty"` // set when the agent answered: a 409 with "" means deleted on disk
	Error   string         `json:"error,omitempty"`
}

// fsCodes are the statuses an agent may answer with. Anything else from the
// guest becomes a 502.
var fsCodes = []int{200, 400, 403, 404, 409, 413, 415, 500}

// fsInFlight is how many file requests one environment may have open at once.
const fsInFlight = 4

// fs serves the learner's file editor: the web app has checked the session
// and passes the user, so the environment must be theirs.
func (s *Server) fs(w http.ResponseWriter, r *http.Request) {
	var q fsReq
	if json.NewDecoder(r.Body).Decode(&q) != nil || !isUUID(q.Env) || !userID.MatchString(q.User) ||
		!slices.Contains([]string{"list", "read", "write"}, q.Op) || q.Path == "" || len(q.Path) > 4096 ||
		(q.Op == "write") != (q.Content != nil) {
		writeFS(w, http.StatusBadRequest, fsResp{Error: "bad request"})
		return
	}
	if q.Content != nil && len(*q.Content) > proto.MaxFile {
		writeFS(w, http.StatusRequestEntityTooLarge, fsResp{Error: "file is larger than 1 MB"})
		return
	}
	if !s.fsByEnv.allow(q.Env, time.Now()) {
		writeFS(w, http.StatusTooManyRequests, fsResp{Error: "too many file requests, wait a minute"})
		return
	}
	// Bounds gateway memory per learner: each request may buffer up to a few MB.
	s.mu.Lock()
	busy := s.fsBusy[q.Env] >= fsInFlight
	if !busy {
		s.fsBusy[q.Env]++
	}
	s.mu.Unlock()
	if busy {
		writeFS(w, http.StatusTooManyRequests, fsResp{Error: "too many file requests at once"})
		return
	}
	defer func() {
		s.mu.Lock()
		if s.fsBusy[q.Env]--; s.fsBusy[q.Env] <= 0 {
			delete(s.fsBusy, q.Env)
		}
		s.mu.Unlock()
	}()
	vm, err := s.readyVM(r.Context(), q.Env, q.User)
	if err != nil {
		writeFS(w, http.StatusConflict, fsResp{Error: err.Error()})
		return
	}
	s.touch(r.Context(), q.Env)
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	sc, err := s.open(ctx, vm, proto.Open{Kind: proto.KindFS, FS: q.Op, Path: q.Path, Version: q.Version, Force: q.Force})
	if err != nil {
		writeFS(w, http.StatusServiceUnavailable, fsResp{Error: err.Error()})
		return
	}
	defer close(sc.done)
	defer sc.c.CloseNow()
	if q.Content != nil {
		b := *q.Content
		for len(b) > 0 {
			n := min(len(b), 256<<10)
			if sc.c.Write(ctx, websocket.MessageBinary, b[:n]) != nil {
				break
			}
			b = b[n:]
		}
		wsjson.Write(ctx, sc.c, proto.Ctrl{Type: "eof"})
	}
	// MaxEntries names of 255 bytes stay under 2 MB, even with every byte escaped.
	// A write answers no body.
	limit := map[string]int{"list": 2 * proto.MaxFile, "read": proto.MaxFile, "write": 0}[q.Op]
	var buf []byte
	end, err := collect(ctx, sc.c, func(b []byte) error {
		if buf = append(buf, b...); len(buf) > limit {
			return errors.New("answer too large")
		}
		return nil
	})
	if err != nil {
		writeFS(w, http.StatusBadGateway, fsResp{Error: "the environment did not answer"})
		return
	}
	if !slices.Contains(fsCodes, end.Code) {
		writeFS(w, http.StatusBadGateway, fsResp{Error: "bad answer from the environment"})
		return
	}
	res := fsResp{Version: &end.Version, Error: end.Stderr}
	if len(end.Version) > 64 || len(res.Error) > 200 {
		writeFS(w, http.StatusBadGateway, fsResp{Error: "bad answer from the environment"})
		return
	}
	code := end.Code
	if code == http.StatusOK {
		code = shapeFS(q.Op, buf, &res)
	}
	writeFS(w, code, res)
}

// shapeFS checks an agent's 200 answer, which the guest controls, and puts it in res.
// Plain text and the known listing shape keep the JSON within about twice the bytes.
func shapeFS(op string, buf []byte, res *fsResp) int {
	bad := func(code int, msg string) int {
		*res = fsResp{Error: msg}
		return code
	}
	switch op {
	case "list":
		// Decoded and encoded again, so only the known shape reaches the web app.
		l, ok := decodeListing(buf)
		if !ok || len(l.Path) > 4096 || !proto.Text([]byte(l.Path)) {
			return bad(http.StatusBadGateway, "bad answer from the environment")
		}
		n := len(l.Entries)
		l.Entries = slices.DeleteFunc(l.Entries, func(e proto.Entry) bool {
			return e.Name == "" || len(e.Name) > 255 || !proto.Text([]byte(e.Name))
		})
		l.Truncated = l.Truncated || len(l.Entries) < n // names the editor cannot show
		res.Listing = &l
	case "read":
		if len(buf) > proto.MaxFile {
			return bad(http.StatusBadGateway, "bad answer from the environment")
		}
		if !proto.Text(buf) {
			return bad(http.StatusUnsupportedMediaType, "binary file")
		}
		c := string(buf)
		res.Content = &c
	}
	return http.StatusOK
}

func writeFS(w http.ResponseWriter, code int, res fsResp) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false) // "<" would cost six bytes
	enc.Encode(res)
}

// decodeListing stops at MaxEntries, so a list of {} cannot make the gateway
// allocate an entry for every three bytes.
func decodeListing(buf []byte) (proto.Listing, bool) {
	var raw struct {
		Path      string          `json:"path"`
		Entries   json.RawMessage `json:"entries"`
		Truncated bool            `json:"truncated"`
	}
	if json.Unmarshal(buf, &raw) != nil {
		return proto.Listing{}, false
	}
	l := proto.Listing{Path: raw.Path, Entries: []proto.Entry{}, Truncated: raw.Truncated}
	dec := json.NewDecoder(bytes.NewReader(raw.Entries))
	if t, err := dec.Token(); err != nil || t != json.Delim('[') {
		return l, false
	}
	for dec.More() {
		var e proto.Entry
		if len(l.Entries) == proto.MaxEntries || dec.Decode(&e) != nil {
			return l, false
		}
		l.Entries = append(l.Entries, e)
	}
	return l, true
}
