// Package agent runs inside the learner VM. It dials the gateway, keeps a
// control socket open and serves terminals and script runs on stream sockets.
package agent

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/creack/pty"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
)

type Config struct {
	Gateway string // http(s)://host:port
	VM      string
	BootKey string
	KeyFile string // where the agent key survives agent restarts
}

func Run(ctx context.Context, cfg Config) error {
	if cfg.Gateway == "" || cfg.VM == "" || cfg.BootKey == "" {
		return errors.New("KUBELAB_GATEWAY, KUBELAB_VM and KUBELAB_BOOT_KEY are required")
	}
	a := &agent{cfg: cfg}
	if b, err := os.ReadFile(cfg.KeyFile); err == nil {
		a.key.Store(strings.TrimSpace(string(b)))
	}
	backoff := time.Second
	for ctx.Err() == nil {
		start := time.Now()
		err := a.session(ctx)
		slog.Warn("control socket closed", "err", err)
		if time.Since(start) > time.Minute {
			backoff = time.Second
		}
		select {
		case <-ctx.Done():
		case <-time.After(backoff):
		}
		backoff = min(backoff*2, 30*time.Second)
	}
	return ctx.Err()
}

type agent struct {
	cfg Config
	key atomic.Value // string: agent key once the gateway issued one
}

func (a *agent) header(useBoot bool) http.Header {
	k, _ := a.key.Load().(string)
	if k == "" || useBoot {
		k = a.cfg.BootKey
	}
	return http.Header{"Authorization": {"Bearer " + k}, "X-Kubelab-Vm": {a.cfg.VM}}
}

func wsURL(base, path string) string {
	return strings.Replace(strings.Replace(base, "https://", "wss://", 1), "http://", "ws://", 1) + path
}

func (a *agent) session(ctx context.Context) error {
	c, _, err := websocket.Dial(ctx, wsURL(a.cfg.Gateway, "/agent/connect"), &websocket.DialOptions{HTTPHeader: a.header(false)})
	if err != nil && a.key.Load() != nil {
		// A stale agent key after a rebuild: fall back to the boot key.
		c, _, err = websocket.Dial(ctx, wsURL(a.cfg.Gateway, "/agent/connect"), &websocket.DialOptions{HTTPHeader: a.header(true)})
	}
	if err != nil {
		return err
	}
	defer c.CloseNow()
	c.SetReadLimit(1 << 20)
	slog.Info("connected", "gateway", a.cfg.Gateway)

	// Streams have their own sockets: a dropped control socket must not kill a
	// restore halfway (k3s stopped, its data deleted).
	run := ctx
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	go func() {
		for ctx.Err() == nil {
			time.Sleep(20 * time.Second)
			pctx, pc := context.WithTimeout(ctx, 10*time.Second)
			if err := c.Ping(pctx); err != nil {
				pc()
				c.CloseNow()
				return
			}
			pc()
		}
	}()

	for {
		var m proto.Open // Hello shares the op field
		var raw json.RawMessage
		if err := wsjson.Read(ctx, c, &raw); err != nil {
			return err
		}
		if err := json.Unmarshal(raw, &m); err != nil {
			continue
		}
		switch m.Op {
		case "hello":
			var h proto.Hello
			json.Unmarshal(raw, &h)
			if h.AgentKey != "" {
				a.key.Store(h.AgentKey)
				if a.cfg.KeyFile != "" {
					os.WriteFile(a.cfg.KeyFile, []byte(h.AgentKey), 0o600)
				}
			}
		case "open":
			go func() {
				if err := a.stream(run, m); err != nil {
					slog.Warn("stream failed", "kind", m.Kind, "err", err)
				}
			}()
		}
	}
}

func (a *agent) stream(ctx context.Context, o proto.Open) error {
	c, _, err := websocket.Dial(ctx, wsURL(a.cfg.Gateway, "/agent/stream?id="+o.ID), &websocket.DialOptions{HTTPHeader: a.header(false)})
	if err != nil {
		return err
	}
	defer c.CloseNow()
	c.SetReadLimit(1 << 20)
	switch o.Kind {
	case proto.KindPTY:
		return runPTY(ctx, c, o)
	case proto.KindExec:
		return runExec(ctx, c, o)
	case proto.KindFS:
		return runFS(ctx, c, o)
	}
	return errors.New("unknown kind " + o.Kind)
}

// shellEnv is the environment for learner processes, without agent secrets.
func shellEnv() []string {
	env := []string{"TERM=xterm-256color", "HOME=/root", "KUBECONFIG=/etc/rancher/k3s/k3s.yaml", "LANG=C.UTF-8"}
	for _, e := range os.Environ() {
		if !strings.HasPrefix(e, "KUBELAB_") && !strings.HasPrefix(e, "HOME=") && !strings.HasPrefix(e, "TERM=") {
			env = append(env, e)
		}
	}
	return env
}

// shellCmd attaches every terminal to one dtach session, so a reload or a dropped socket
// finds the same shell with its variables, history and running programs. dtach passes
// output through untouched (unlike tmux), so selection and scrollback stay the browser
// terminal's own. -E: no detach key, -z: Ctrl-Z goes to the shell, -r winch: full-screen
// programs repaint on attach. (ctrl_l would type ^L into vim in insert mode.) Closing the socket kills only the dtach client. A rebuild wipes the
// VM, so no session outlives its learner. Without dtach: a fresh login shell.
func shellCmd() *exec.Cmd {
	if _, err := exec.LookPath("dtach"); err == nil {
		return exec.Command("dtach", "-A", "/run/kubelab-shell", "-E", "-z", "-r", "winch", "bash", "-l")
	}
	return exec.Command("bash", "-l")
}

// home is where terminals and scripts start. A variable so tests can point it elsewhere.
var home = "/root"

func runPTY(ctx context.Context, c *websocket.Conn, o proto.Open) error {
	cmd := shellCmd()
	cmd.Dir, cmd.Env = home, shellEnv()
	f, err := pty.StartWithSize(cmd, &pty.Winsize{Cols: max(o.Cols, 20), Rows: max(o.Rows, 5)})
	if err != nil {
		return err
	}
	defer func() { cmd.Process.Kill(); cmd.Wait(); f.Close() }()
	go func() {
		buf := make([]byte, 32<<10)
		for {
			n, err := f.Read(buf)
			if n > 0 && c.Write(ctx, websocket.MessageBinary, buf[:n]) != nil {
				return
			}
			if err != nil {
				c.Close(websocket.StatusNormalClosure, "shell exited")
				return
			}
		}
	}()
	for {
		typ, data, err := c.Read(ctx)
		if err != nil {
			return nil
		}
		if typ == websocket.MessageBinary {
			f.Write(data)
			continue
		}
		var m proto.Ctrl
		if json.Unmarshal(data, &m) == nil && m.Type == "resize" && m.Cols > 0 && m.Rows > 0 {
			pty.Setsize(f, &pty.Winsize{Cols: m.Cols, Rows: m.Rows})
		}
	}
}

type capped struct {
	bytes.Buffer
	max int
}

func (b *capped) Write(p []byte) (int, error) {
	if room := b.max - b.Len(); room > 0 {
		b.Buffer.Write(p[:min(len(p), room)])
	}
	return len(p), nil
}

func runExec(ctx context.Context, c *websocket.Conn, o proto.Open) error {
	// Only the script gets the timeout. A socket read or write bound to it
	// would close the socket before the exit frame goes out.
	run, cancel := context.WithTimeout(ctx, time.Duration(max(o.Timeout, 1))*time.Second)
	defer cancel()
	cmd := exec.CommandContext(run, "bash", "-c", o.Script)
	cmd.Dir, cmd.Env = home, shellEnv()
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL) }
	cmd.WaitDelay = 3 * time.Second
	stderr := &capped{max: proto.MaxStderr}
	// Stdout is our own pipe, copied below. Through exec's copy, WaitDelay would
	// cut the stream 3 s after the script exits even while the socket is only
	// slow: the gateway stops reading while it uploads a 16 MiB archive part.
	pr, pw, err := os.Pipe()
	if err != nil {
		return err
	}
	defer pr.Close()
	cmd.Stdout, cmd.Stderr = pw, stderr
	// last is when stdout last moved, as time since t0 (monotonic). It is set
	// before writing goes false, so "not writing and silent" never sees a
	// write that just ended.
	t0 := time.Now()
	var writing atomic.Bool
	var last atomic.Int64
	copied := make(chan struct{})
	go func() {
		defer close(copied)
		buf := make([]byte, 32<<10)
		for {
			n, err := pr.Read(buf)
			if n > 0 {
				last.Store(int64(time.Since(t0)))
				writing.Store(true)
				werr := c.Write(ctx, websocket.MessageBinary, buf[:n])
				last.Store(int64(time.Since(t0)))
				writing.Store(false)
				if werr != nil {
					return
				}
			}
			if err != nil {
				return
			}
		}
	}()

	if o.Stdin {
		ir, iw := io.Pipe()
		cmd.Stdin = ir
		defer ir.Close() // a script that stops reading early must not block the writer below forever
		go func() {
			for {
				typ, data, err := c.Read(ctx)
				if err != nil {
					iw.CloseWithError(err)
					return
				}
				if typ == websocket.MessageBinary {
					if _, err := iw.Write(data); err != nil {
						return
					}
				} else {
					iw.Close()
				}
			}
		}()
	} else {
		c.CloseRead(ctx)
	}

	code := 0
	err = cmd.Start()
	pw.Close() // the script holds its own copy: EOF comes when it and its children exit
	if err == nil {
		err = cmd.Wait()
	}
	// The script exited 0 and a background process held stderr past WaitDelay:
	// its exit code stands, the rest of that stderr is dropped.
	if errors.Is(err, exec.ErrWaitDelay) {
		err = nil
	}
	if err != nil {
		var ee *exec.ExitError
		if errors.As(err, &ee) && ee.ExitCode() >= 0 {
			code = ee.ExitCode()
		} else {
			code = 124 // timeout or start failure
			stderr.Write([]byte("\n" + err.Error()))
		}
	}
	// Send the rest of stdout. A process the script left in the background may
	// hold it open: stop once it has been silent for 3 s. A socket write that
	// waits for the reader is no silence. At the script's deadline, stop in
	// any case, and never report a cut stream as a success.
	last.Store(int64(time.Since(t0)))
	for drained := false; !drained; {
		select {
		case <-copied:
			drained = true
		case <-run.Done():
			pr.Close()
			<-copied
			drained = true
			if code == 0 {
				code = 124
				stderr.Write([]byte("\nstdout still open at the timeout"))
			}
		case <-time.After(250 * time.Millisecond):
			if !writing.Load() && time.Since(t0)-time.Duration(last.Load()) > 3*time.Second {
				pr.Close()
				<-copied
				drained = true
			}
		}
	}
	wsjson.Write(context.Background(), c, proto.Ctrl{Type: "exit", Code: code, Stderr: stderr.String()})
	c.Close(websocket.StatusNormalClosure, "")
	return nil
}
