package gateway

import (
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
	Content *string         `json:"content,omitempty"`
	Listing json.RawMessage `json:"listing,omitempty"`
	Version *string         `json:"version,omitempty"` // set when the agent answered: a 409 with "" means deleted on disk
	Error   string          `json:"error,omitempty"`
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
	// A listing of MaxEntries long names stays under 4 MB; a write answers no body.
	limit := map[string]int{"list": 4 * proto.MaxFile, "read": proto.MaxFile, "write": 0}[q.Op]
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
	if end.Code == http.StatusOK {
		switch q.Op {
		case "list":
			if !json.Valid(buf) {
				writeFS(w, http.StatusBadGateway, fsResp{Error: "bad answer from the environment"})
				return
			}
			res.Listing = buf
		case "read":
			if len(buf) > proto.MaxFile {
				writeFS(w, http.StatusBadGateway, fsResp{Error: "bad answer from the environment"})
				return
			}
			c := string(buf)
			res.Content = &c
		}
	}
	writeFS(w, end.Code, res)
}

func writeFS(w http.ResponseWriter, code int, res fsResp) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false) // "<" would cost six bytes
	enc.Encode(res)
}
