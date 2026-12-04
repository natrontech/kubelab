package gateway

import (
	"bytes"
	"context"
	"encoding/binary"
	"net"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/natrontech/kubelab/services/lab/internal/proto"
)

// frames decodes fuzz input as frames: one type byte (odd = binary), a
// big-endian uint16 length, then the payload.
func frames(in []byte) (out []struct {
	typ  websocket.MessageType
	data []byte
}) {
	for len(in) >= 3 {
		typ := websocket.MessageText
		if in[0]%2 == 1 {
			typ = websocket.MessageBinary
		}
		n := min(int(binary.BigEndian.Uint16(in[1:3])), len(in)-3)
		out = append(out, struct {
			typ  websocket.MessageType
			data []byte
		}{typ, in[3 : 3+n]})
		in = in[3+n:]
	}
	return out
}

type pipeListener struct {
	conns chan net.Conn
	done  chan struct{}
	once  sync.Once
}

func (l *pipeListener) Accept() (net.Conn, error) {
	select {
	case c := <-l.conns:
		return c, nil
	case <-l.done:
		return nil, net.ErrClosed
	}
}

func (l *pipeListener) Close() error   { l.once.Do(func() { close(l.done) }); return nil }
func (l *pipeListener) Addr() net.Addr { return &net.UnixAddr{Name: "pipe", Net: "pipe"} }

func (l *pipeListener) dial(ctx context.Context, _, _ string) (net.Conn, error) {
	a, b := net.Pipe()
	select {
	case l.conns <- b:
		return a, nil
	case <-l.done:
		return nil, net.ErrClosed
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

func frame(typ byte, data []byte) []byte {
	return append([]byte{typ, byte(len(data) >> 8), byte(len(data))}, data...)
}

// The agent is hostile: whatever it sends, collect must not panic and the
// gateway must keep stdout and stderr within their limits.
func FuzzCollect(f *testing.F) {
	f.Add(slices.Concat(frame(1, []byte("hello")), frame(0, []byte(`{"type":"exit","code":3,"stderr":"oops"}`))))
	f.Add(frame(0, []byte(`{"type":"exit","code":0,"stderr":"`+strings.Repeat("x", proto.MaxStderr+100)+`"}`)))
	big := bytes.Repeat([]byte("y"), 60_000)
	f.Add(slices.Concat(frame(1, big), frame(1, big), frame(0, []byte(`{"type":"exit"}`))))
	f.Add(slices.Concat(frame(0, []byte(`{"type":"resize","cols":80}`)), frame(0, []byte(`not json`)), frame(0, []byte(`{"type":"exit","code":-1}`))))
	f.Add([]byte{})

	// One server for the whole run, reached over in-memory pipes: a TCP
	// connection per input would exhaust local ports.
	var inputs sync.Map
	var seq atomic.Int64
	l := &pipeListener{conns: make(chan net.Conn), done: make(chan struct{})}
	srv := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		v, _ := inputs.Load(r.URL.Query().Get("id"))
		c, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		defer c.CloseNow()
		for _, fr := range frames(v.([]byte)) {
			if c.Write(r.Context(), fr.typ, fr.data) != nil {
				return
			}
		}
		c.Close(websocket.StatusNormalClosure, "")
	})}
	go srv.Serve(l)
	f.Cleanup(func() { srv.Close() })
	client := &http.Client{Transport: &http.Transport{DialContext: l.dial}}

	f.Fuzz(func(t *testing.T, in []byte) {
		id := strconv.FormatInt(seq.Add(1), 10)
		inputs.Store(id, in)
		defer inputs.Delete(id)

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		c, _, err := websocket.Dial(ctx, "ws://pipe/?id="+id, &websocket.DialOptions{HTTPClient: client})
		if err != nil {
			t.Fatal(err)
		}
		defer c.CloseNow()
		c.SetReadLimit(1 << 20)

		var buf []byte
		var cut bool
		end, err := collect(ctx, c, func(b []byte) error {
			buf, cut = capOutput(buf, b, cut)
			return nil
		})
		if len(buf) > proto.MaxExecOutput {
			t.Fatalf("stdout %d bytes, limit %d", len(buf), proto.MaxExecOutput)
		}
		if len(buf) == proto.MaxExecOutput && !cut {
			t.Fatal("stdout at the limit but not marked truncated")
		}
		if err == nil && len(end.Stderr) > proto.MaxStderr {
			t.Fatalf("stderr %d bytes, limit %d", len(end.Stderr), proto.MaxStderr)
		}
	})
}
