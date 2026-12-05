// Package check evaluates task checks inside the learner VM (ADR 0005).
// The web app sends the rendered spec as JSON on stdin at check time
// (`lab check`); nothing is stored in the guest. Expressions are CEL.
// The learner is root here and can fake any result: certificates say
// "completed", never "verified".
package check

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"time"

	"cel.dev/cel-go/cel"
	"cel.dev/cel-go/ext"
)

type Spec struct {
	Params map[string]any `json:"params"`
	// Wait polls each check until it passes or its `within` runs out (the
	// verify ladder after a solution). Learner checks evaluate once.
	Wait   bool    `json:"wait"`
	Checks []Check `json:"checks"`
}

type Check struct {
	ID      string   `json:"id"`
	K8s     *K8s     `json:"k8s,omitempty"`
	File    *File    `json:"file,omitempty"`
	HTTP    *HTTP    `json:"http,omitempty"`
	Command *Command `json:"command,omitempty"`
	Script  string   `json:"script,omitempty"`
	Expect  string   `json:"expect,omitempty"`
	Fail    string   `json:"fail,omitempty"`
	Within  string   `json:"within,omitempty"`
}

type K8s struct {
	Kind      string `json:"kind"`
	Name      string `json:"name,omitempty"`
	Namespace string `json:"namespace,omitempty"`
	Selector  string `json:"selector,omitempty"`
}

type File struct {
	Path string `json:"path"`
}

// HTTP calls a URL, or a Service by name from the node (k3s routes ClusterIPs there).
type HTTP struct {
	URL       string `json:"url,omitempty"`
	Service   string `json:"service,omitempty"`
	Namespace string `json:"namespace,omitempty"`
	Port      int    `json:"port,omitempty"`
	Path      string `json:"path,omitempty"`
	Host      string `json:"host,omitempty"` // the Host header, for routes by host name
}

type Command struct {
	Run string `json:"run"`
}

type Result struct {
	ID      string         `json:"id"`
	Passed  bool           `json:"passed"`
	Message string         `json:"message,omitempty"`
	Values  map[string]any `json:"values,omitempty"`
}

// Kubectl runs kubectl and returns stdout. Tests replace it.
var Kubectl = func(ctx context.Context, args ...string) ([]byte, error) {
	var out, errb bytes.Buffer
	c := exec.CommandContext(ctx, "kubectl", args...)
	c.Stdout, c.Stderr = &out, &errb
	if err := c.Run(); err != nil {
		return nil, fmt.Errorf("%s", strings.TrimSpace(errb.String()))
	}
	return out.Bytes(), nil
}

var env = func() *cel.Env {
	vars := []cel.EnvOption{cel.OptionalTypes(), ext.Strings()}
	for _, v := range []string{"object", "objects", "params", "exists", "content", "mode", "dir",
		"status", "body", "json", "exit", "stdout", "stderr"} {
		vars = append(vars, cel.Variable(v, cel.DynType))
	}
	e, err := cel.NewEnv(vars...)
	if err != nil {
		panic(err)
	}
	return e
}()

// Run reads a spec from r and writes one Result per check to w as JSON.
func Run(ctx context.Context, r io.Reader, w io.Writer) error {
	var s Spec
	if err := json.NewDecoder(r).Decode(&s); err != nil {
		return fmt.Errorf("spec: %w", err)
	}
	res, err := Eval(ctx, s)
	if err != nil {
		return err
	}
	return json.NewEncoder(w).Encode(res)
}

// Eval checks every expression first, so a broken spec fails as a whole.
func Eval(ctx context.Context, s Spec) ([]Result, error) {
	progs := make([]cel.Program, len(s.Checks))
	deadlines := make([]time.Time, len(s.Checks))
	start := time.Now()
	for i, c := range s.Checks {
		expect := c.Expect
		if expect == "" {
			expect = defaultExpect(c)
		}
		ast, iss := env.Compile(expect)
		if iss.Err() != nil {
			return nil, fmt.Errorf("check %s: %w", c.ID, iss.Err())
		}
		p, err := env.Program(ast, cel.CostLimit(1_000_000))
		if err != nil {
			return nil, fmt.Errorf("check %s: %w", c.ID, err)
		}
		progs[i] = p
		within := 60 * time.Second
		if c.Within != "" {
			d, err := time.ParseDuration(c.Within)
			if err != nil {
				return nil, fmt.Errorf("check %s: within: %w", c.ID, err)
			}
			within = d
		}
		deadlines[i] = start.Add(within)
	}
	params := normalize(s.Params)
	res := make([]Result, len(s.Checks))
	for {
		open := false
		for i, c := range s.Checks {
			if res[i].Passed || (res[i].ID != "" && time.Now().After(deadlines[i])) {
				continue
			}
			res[i] = evalOne(ctx, c, progs[i], params)
			if !res[i].Passed && s.Wait && time.Now().Before(deadlines[i]) {
				open = true
			}
		}
		if !open || ctx.Err() != nil {
			return res, nil
		}
		select {
		case <-ctx.Done():
			return res, nil
		case <-time.After(2 * time.Second):
		}
	}
}

func defaultExpect(c Check) string {
	switch {
	case c.HTTP != nil:
		return "status == 200"
	case c.Command != nil, c.Script != "":
		return "exit == 0"
	default:
		return "exists"
	}
}

func evalOne(ctx context.Context, c Check, p cel.Program, params any) Result {
	vars, err := gather(ctx, c)
	if err != nil {
		return Result{ID: c.ID, Message: err.Error()}
	}
	vars["params"] = params
	for _, k := range []string{"object", "objects", "exists", "content", "mode", "dir", "status", "body", "json", "exit", "stdout", "stderr"} {
		if _, ok := vars[k]; !ok {
			vars[k] = nil
		}
	}
	out, _, err := p.Eval(vars)
	passed := err == nil && out.Value() == true
	r := Result{ID: c.ID, Passed: passed, Values: small(vars)}
	if !passed {
		switch {
		case c.Fail != "":
			r.Message = Render(c.Fail, vars)
			if len(r.Message) > 500 {
				r.Message = r.Message[:500] // the gateway cuts stdout at 64 KiB
			}
		case c.Script != "" || c.Command != nil:
			r.Message = tail(fmt.Sprint(vars["stdout"]) + fmt.Sprint(vars["stderr"]))
		case err != nil:
			r.Message = err.Error()
		}
	}
	return r
}

func gather(ctx context.Context, c Check) (map[string]any, error) {
	switch {
	case c.K8s != nil:
		return getK8s(ctx, *c.K8s)
	case c.File != nil:
		st, err := os.Stat(c.File.Path)
		if err != nil {
			return map[string]any{"exists": false}, nil
		}
		v := map[string]any{"exists": true, "mode": int64(st.Mode().Perm()), "dir": st.IsDir()}
		if !st.IsDir() && st.Size() <= 1<<20 {
			b, _ := os.ReadFile(c.File.Path)
			v["content"] = string(b)
		}
		return v, nil
	case c.HTTP != nil:
		return getHTTP(ctx, *c.HTTP)
	case c.Command != nil:
		return run(ctx, c.Command.Run), nil
	case c.Script != "":
		return run(ctx, c.Script), nil
	}
	return nil, fmt.Errorf("check %s has no kind", c.ID)
}

func getK8s(ctx context.Context, k K8s) (map[string]any, error) {
	args := []string{"get", k.Kind, "-o", "json"}
	if k.Name != "" {
		args = append(args, k.Name)
	}
	if k.Namespace != "" {
		args = append(args, "-n", k.Namespace)
	}
	if k.Selector != "" {
		args = append(args, "-l", k.Selector)
	}
	b, err := Kubectl(ctx, args...)
	if err != nil {
		if strings.Contains(err.Error(), "NotFound") || strings.Contains(err.Error(), "not found") {
			return map[string]any{"exists": false, "objects": []any{}}, nil
		}
		return nil, fmt.Errorf("kubectl %s: %v", strings.Join(args, " "), err)
	}
	var obj map[string]any
	if err := json.Unmarshal(b, &obj); err != nil {
		return nil, err
	}
	o := normalize(obj)
	if k.Name != "" {
		return map[string]any{"exists": true, "object": o, "objects": []any{o}}, nil
	}
	items, _ := o.(map[string]any)["items"].([]any)
	v := map[string]any{"exists": len(items) > 0, "objects": items}
	if len(items) > 0 {
		v["object"] = items[0]
	}
	return v, nil
}

func getHTTP(ctx context.Context, h HTTP) (map[string]any, error) {
	url := h.URL
	if h.Service != "" {
		ns := h.Namespace
		if ns == "" {
			ns = "default"
		}
		b, err := Kubectl(ctx, "get", "service", h.Service, "-n", ns, "-o", "jsonpath={.spec.clusterIP}")
		if err != nil {
			return map[string]any{"status": int64(0), "body": err.Error()}, nil
		}
		host := strings.TrimSpace(string(b))
		if strings.Contains(host, ":") {
			host = "[" + host + "]"
		}
		port := h.Port
		if port == 0 {
			port = 80
		}
		url = fmt.Sprintf("http://%s:%d%s", host, port, h.Path)
	}
	cctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	if h.Host != "" {
		req.Host = h.Host
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		// Not reachable yet is a failing check, not a broken spec.
		return map[string]any{"status": int64(0), "body": err.Error()}, nil
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	v := map[string]any{"status": int64(resp.StatusCode), "body": string(b)}
	var j any
	if json.Unmarshal(b, &j) == nil {
		v["json"] = normalize(j)
	}
	return v, nil
}

func run(ctx context.Context, script string) map[string]any {
	cctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	var out, errb bytes.Buffer
	c := exec.CommandContext(cctx, "bash", "-c", script)
	c.Stdout, c.Stderr = &out, &errb
	c.WaitDelay = 2 * time.Second // a background child must not hold stdout open past the timeout
	_ = c.Run()                   // the exit code says it all; -1 when it never ran or was killed
	code := int64(-1)
	if c.ProcessState != nil {
		code = int64(c.ProcessState.ExitCode())
	}
	return map[string]any{"exit": code, "stdout": out.String(), "stderr": errb.String()}
}

// normalize turns whole JSON numbers into int64, so `replicas == 3` holds.
func normalize(v any) any {
	switch t := v.(type) {
	case map[string]any:
		m := make(map[string]any, len(t))
		for k, x := range t {
			m[k] = normalize(x)
		}
		return m
	case []any:
		l := make([]any, len(t))
		for i, x := range t {
			l[i] = normalize(x)
		}
		return l
	case float64:
		if t == float64(int64(t)) {
			return int64(t)
		}
	case int:
		return int64(t)
	}
	return v
}

// small keeps scalars only: enough for a tutor to see why, nothing bulky.
func small(vars map[string]any) map[string]any {
	m := map[string]any{}
	for _, k := range []string{"exists", "mode", "dir", "status", "exit"} {
		if v, ok := vars[k]; ok && v != nil {
			m[k] = v
		}
	}
	return m
}

var placeholder = regexp.MustCompile(`\{\{\s*([a-zA-Z_][\w.]*)\s*\}\}`)

// Render fills {{a.b.c}} and {{a.0.b}} from vars; a missing value reads "none".
func Render(s string, vars map[string]any) string {
	return placeholder.ReplaceAllStringFunc(s, func(m string) string {
		var cur any = vars
		for _, part := range strings.Split(placeholder.FindStringSubmatch(m)[1], ".") {
			switch c := cur.(type) {
			case map[string]any:
				cur = c[part]
			case []any:
				i, err := strconv.Atoi(part)
				if err != nil || i < 0 || i >= len(c) {
					return "none"
				}
				cur = c[i]
			default:
				return "none"
			}
			if cur == nil {
				return "none"
			}
		}
		if s, ok := cur.(string); ok {
			return s
		}
		b, _ := json.Marshal(cur)
		return string(b)
	})
}

func tail(s string) string {
	s = strings.TrimSpace(s)
	if len(s) > 500 {
		return s[len(s)-500:]
	}
	return s
}
