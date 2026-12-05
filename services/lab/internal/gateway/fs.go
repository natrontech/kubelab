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
	Content *string `json:"content"`
}

type fsResp struct {
	Content *string         `json:"content,omitempty"`
	Listing json.RawMessage `json:"listing,omitempty"`
	Version string          `json:"version,omitempty"`
	Error   string          `json:"error,omitempty"`
}

// fsCodes are the statuses an agent may answer with. Anything else from the
// guest becomes a 502.
var fsCodes = []int{200, 400, 403, 404, 409, 413, 415, 500}

// fs serves the learner's file editor: the web app has checked the session
// and passes the user, so the environment must be theirs.
func (s *Server) fs(w http.ResponseWriter, r *http.Request) {
	var q fsReq
	if json.NewDecoder(r.Body).Decode(&q) != nil || !isUUID(q.Env) || !userID.MatchString(q.User) ||
		!slices.Contains([]string{"list", "read", "write"}, q.Op) || q.Path == "" || len(q.Path) > 4096 ||
		(q.Op == "write") != (q.Content != nil) {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	if q.Content != nil && len(*q.Content) > proto.MaxFile {
		writeFS(w, http.StatusRequestEntityTooLarge, fsResp{Error: "file is larger than 1 MB"})
		return
	}
	if !s.fsByEnv.allow(q.Env, time.Now()) {
		http.Error(w, "too many file requests", http.StatusTooManyRequests)
		return
	}
	vm, err := s.readyVM(r.Context(), q.Env, q.User)
	if err != nil {
		http.Error(w, err.Error(), http.StatusConflict)
		return
	}
	s.touch(r.Context(), q.Env)
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	sc, err := s.open(ctx, vm, proto.Open{Kind: proto.KindFS, FS: q.Op, Path: q.Path, Version: q.Version, Force: q.Force})
	if err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	defer close(sc.done)
	defer sc.c.CloseNow()
	if q.Content != nil {
		b := []byte(*q.Content)
		for len(b) > 0 {
			n := min(len(b), 256<<10)
			if sc.c.Write(ctx, websocket.MessageBinary, b[:n]) != nil {
				break
			}
			b = b[n:]
		}
		wsjson.Write(ctx, sc.c, proto.Ctrl{Type: "eof"})
	}
	var buf []byte
	end, err := collect(ctx, sc.c, func(b []byte) error {
		// A listing of MaxEntries long names stays well under 4 MB.
		if buf = append(buf, b...); len(buf) > 4*proto.MaxFile {
			return errors.New("answer too large")
		}
		return nil
	})
	if err != nil {
		http.Error(w, "the environment did not answer", http.StatusBadGateway)
		return
	}
	if !slices.Contains(fsCodes, end.Code) {
		http.Error(w, "bad answer from the environment", http.StatusBadGateway)
		return
	}
	res := fsResp{Version: end.Version, Error: end.Stderr}
	if len(res.Version) > 64 || len(res.Error) > 200 {
		http.Error(w, "bad answer from the environment", http.StatusBadGateway)
		return
	}
	if end.Code == http.StatusOK {
		switch q.Op {
		case "list":
			if !json.Valid(buf) {
				http.Error(w, "bad answer from the environment", http.StatusBadGateway)
				return
			}
			res.Listing = buf
		case "read":
			if len(buf) > proto.MaxFile {
				http.Error(w, "bad answer from the environment", http.StatusBadGateway)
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
	json.NewEncoder(w).Encode(res)
}
