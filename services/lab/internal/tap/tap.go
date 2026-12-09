// Package tap watches a terminal for lines that match abuse rules (ADR 0026).
// It rebuilds the line a learner ran from the shell's output and checks it
// when the shell ends it after an Enter. It never blocks the relay: frames go
// through a buffered channel and are dropped when the channel is full. Files
// saved in the web editor go through the same rules.
//
// The tap is a tripwire, not a boundary. It sees the line as the terminal
// shows it, not what a script, vim or a container image runs.
package tap

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path"
	"regexp"
	"regexp/syntax"
	"slices"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
)

type rule struct {
	Name   string `json:"name"`
	Match  string `json:"match"`
	Unless string `json:"unless,omitempty"`

	match, unless *regexp.Regexp
}

// Rules is a loaded rule set. Check is safe for concurrent use.
type Rules struct{ rs []rule }

// Load reads a JSON list of {"name", "match", "unless"}. Patterns are RE2 and
// match case-insensitively. A line matches a rule when it matches `match` and
// not `unless`.
func Load(path string) (*Rules, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var rs []rule
	if err := json.Unmarshal(b, &rs); err != nil {
		return nil, err
	}
	if len(rs) == 0 {
		return nil, errors.New("no rules")
	}
	for i := range rs {
		r := &rs[i]
		if r.Name == "" || r.Match == "" {
			return nil, fmt.Errorf("rule %d: name and match are required", i)
		}
		if r.match, err = compile(r.Match); err != nil {
			return nil, fmt.Errorf("rule %d (%s): %w", i, r.Name, err)
		}
		if r.Unless != "" {
			if r.unless, err = compile(r.Unless); err != nil {
				return nil, fmt.Errorf("rule %d (%s) unless: %w", i, r.Name, err)
			}
		}
	}
	return &Rules{rs}, nil
}

// compile reads a pattern. Its error names the fault without the pattern: the
// rules are private and the error ends up in the logs.
func compile(p string) (*regexp.Regexp, error) {
	re, err := regexp.Compile("(?i)" + p)
	var se *syntax.Error
	if errors.As(err, &se) {
		err = errors.New(string(se.Code))
	}
	return re, err
}

// Check returns the names of the rules a line matches, each once, in file order.
func (r *Rules) Check(line string) []string {
	var hit []string
	for _, x := range r.rs {
		if !slices.Contains(hit, x.Name) && x.match.MatchString(line) && (x.unless == nil || !x.unless.MatchString(line)) {
			hit = append(hit, x.Name)
		}
	}
	return hit
}

const (
	maxLine     = 2048      // runes kept of one line
	maxEnters   = 64        // Enters waiting for their line, so a paste of many lines still maps
	maxParams   = 32        // bytes of one escape sequence's parameters
	minCols     = 20        // the agent's smallest terminal
	maxQueued   = 256 << 10 // output bytes waiting for the tap, per terminal
	maxChecks   = 8192      // runes checked per second and terminal: about 9 ms of rules (BenchmarkCheck)
	maxBatch    = 8         // distinct matching lines in one flag write
	maxEvidence = 200       // runes stored of one line
	maxWork     = 2 << 20   // runes the line rebuild may touch per second and terminal
	maxSaved    = 32 << 10  // bytes checked of one saved file: at most about 60 ms of rules (BenchmarkSaved)
	maxName     = 60        // bytes kept of a saved file's name
)

// Saved checks a file saved in the web editor. It returns the distinct
// matching lines, each as "rules: in name: line", cut and with secrets masked.
// whole is false when it skipped a part: past maxSaved bytes or maxBatch lines.
func (r *Rules) Saved(file string, b []byte) (lines []string, whole bool) {
	whole = len(b) <= maxSaved
	name := path.Base(file)
	from := "in " + evidence(name[:min(len(name), maxName)]) + ": "
	for ln := range strings.Lines(string(b[:min(len(b), maxSaved)])) {
		var ok bool
		if lines, ok = r.add(lines, from, strings.TrimSpace(ln)); !ok {
			return lines, false
		}
	}
	return lines, whole
}

// add appends a line that matches to lines, once, as "rules: line". It
// reports false for a line the batch has no room for.
func (r *Rules) add(lines []string, from, ln string) ([]string, bool) {
	m := r.Check(ln)
	if m == nil {
		return lines, true
	}
	e := strings.Join(m, ", ") + ": " + from + evidence(ln)
	if slices.Contains(lines, e) {
		return lines, true
	}
	if len(lines) == maxBatch {
		return lines, false
	}
	return append(lines, e), true
}

var blanks = [maxLine]rune{} // filled with spaces in init

func init() {
	for i := range blanks {
		blanks[i] = ' '
	}
}

type escState int

const (
	escNone escState = iota
	escStart
	escCSI
	escOSC
	escOSCEnd // ESC seen inside an OSC string
)

// line rebuilds the line a shell shows from its output: printable text, the
// moves and edits readline makes, and the rows a long line wraps into. It is
// not a terminal emulator: full-screen programs are skipped, colours and
// titles dropped.
type line struct {
	buf    []rune // the logical line, rows of cols runes
	cur    int    // cursor index into buf
	cols   int
	enters int  // Enters typed whose line the shell has not ended yet
	alt    bool // a full-screen program owns the terminal
	esc    escState
	params []byte
	work   int // runes touched, for the session's budget
}

func (l *line) resize(cols int) { l.cols = min(max(cols, minCols), maxLine) }

// input counts n Enters the browser typed.
func (l *line) input(n int) {
	if !l.alt { // Enter in vim or less is not a command
		l.enters = min(l.enters+n, maxEnters)
	}
}

// output feeds shell output. done gets each line the shell ends after an
// Enter, without the prompt.
func (l *line) output(p []byte, done func(string)) {
	if l.cols == 0 {
		l.resize(maxLine)
	}
	l.work += len(p)
	for len(p) > 0 {
		if l.esc != escNone {
			l.escape(p[0])
			p = p[1:]
			continue
		}
		r, n := utf8.DecodeRune(p)
		p = p[n:]
		switch {
		case r == 0x1b:
			l.esc = escStart
		case l.alt:
		case r == '\r':
			l.cur -= l.cur % l.cols
		case r == '\n':
			if end := l.cur - l.cur%l.cols + l.cols; end < len(l.buf) {
				l.cur += l.cols // readline moving down its own wrapped line
				continue
			}
			if l.enters > 0 {
				l.enters--
				l.work += 8 * len(l.buf) // string, prompt and trim
				if s := strings.TrimSpace(prompt.ReplaceAllString(string(l.buf), "")); s != "" {
					done(s)
				}
			}
			l.buf, l.cur = l.buf[:0], 0
		case r == '\b':
			if l.cur%l.cols > 0 {
				l.cur--
			}
		case r == '\t':
			l.put(' ')
		case !unicode.IsPrint(r) || r == utf8.RuneError: // controls, and bidi overrides that would garble the evidence
		default:
			l.put(r)
		}
	}
}

// prompt is the image's PS1 (`kubelab:~# `), anything shaped like it, and PS2.
var prompt = regexp.MustCompile(`^([^\s#$]*[#$]|>) `)

func (l *line) put(r rune) {
	if l.cur >= maxLine {
		return
	}
	if n := l.cur - len(l.buf); n > 0 {
		l.buf = append(l.buf, blanks[:n]...) // no allocation once buf has grown
		l.work += n
	}
	if l.cur < len(l.buf) {
		l.buf[l.cur] = r
	} else {
		l.buf = append(l.buf, r)
	}
	l.cur++
}

func (l *line) escape(c byte) {
	switch l.esc {
	case escStart:
		switch c {
		case '[':
			l.esc, l.params = escCSI, l.params[:0]
		case ']', 'P', '_', '^', 'X': // OSC, DCS, APC, PM, SOS: strings up to ST, never text
			l.esc = escOSC
		default:
			l.esc = escNone // a two-byte sequence such as ESC =
		}
	case escOSC:
		if c == 0x07 {
			l.esc = escNone
		} else if c == 0x1b {
			l.esc = escOSCEnd
		}
	case escOSCEnd:
		l.esc = escNone // ESC \ ends the string; anything else ends it too
	case escCSI:
		if c >= 0x40 && c <= 0x7e {
			l.esc = escNone
			l.csi(c)
		} else if len(l.params) < maxParams {
			l.params = append(l.params, c)
		}
	}
}

// csi applies the modes and the edits readline uses. Edits stay in the
// cursor's row, as in a terminal.
func (l *line) csi(final byte) {
	switch p := string(l.params); {
	case final == 'h' || final == 'l':
		switch p {
		case "?1049", "?1047", "?47": // alternate screen: a full-screen program starts or ends
			l.alt, l.enters = final == 'h', 0
			l.buf, l.cur = l.buf[:0], 0
		case "?2004": // bash asks for a new line: Enters before it were not commands (`read -s`)
			if final == 'h' {
				l.enters = 0
			}
		}
		return
	}
	if l.alt {
		return
	}
	n, err := strconv.Atoi(string(l.params))
	if err != nil {
		n = 0 // lists (`1;36`) and private parameters are not line edits
	}
	count := min(max(n, 1), maxLine) // a count can be MaxInt64; uncapped it wraps the cursor below zero
	l.work += l.cols                 // the row edits below touch at most a row
	defer func() { l.cur = min(max(l.cur, 0), maxLine) }()
	start := l.cur - l.cur%l.cols                    // the cursor's row
	end := max(min(start+l.cols, len(l.buf)), l.cur) // its last rune
	last := start+l.cols >= len(l.buf)               // no row below it
	switch final {
	case 'A':
		l.cur = max(l.cur-count*l.cols, l.cur%l.cols)
	case 'B':
		l.cur = min(l.cur+count*l.cols, maxLine-1)
	case 'C':
		l.cur = min(l.cur+count, start+l.cols-1)
	case 'D':
		l.cur = max(l.cur-count, start)
	case 'G':
		l.cur = start + min(count, l.cols) - 1
	case 'K': // erase in row
		from, to := l.cur, end
		switch n {
		case 1:
			from, to = start, min(l.cur+1, end)
		case 2:
			from = start
		}
		if last && to == end {
			l.buf = l.buf[:min(from, len(l.buf))]
		} else {
			l.blank(from, to)
		}
	case 'P': // delete characters
		if l.cur < end {
			k := min(count, end-l.cur)
			copy(l.buf[l.cur:end], l.buf[l.cur+k:end])
			if last {
				l.buf = l.buf[:end-k]
			} else {
				l.blank(end-k, end)
			}
		}
	case '@': // insert blanks; what passes the row's end is lost
		if l.cur < end {
			k := min(count, end-l.cur)
			if last {
				l.buf = append(l.buf, blanks[:max(min(k, start+l.cols-end, maxLine-end), 0)]...)
			}
			e := min(start+l.cols, len(l.buf))
			copy(l.buf[l.cur+k:e], l.buf[l.cur:e-k])
			l.blank(l.cur, l.cur+k)
		}
	case 'X': // erase characters
		l.blank(l.cur, min(l.cur+count, end))
	}
}

func (l *line) blank(from, to int) {
	for i := from; i < min(to, len(l.buf)); i++ {
		l.buf[i] = ' '
	}
}

type frame struct {
	enters int    // Enters typed
	resize []byte // a control message from the browser
	out    []byte // shell output
}

// Session taps one terminal. A nil Session does nothing, so callers need no
// check when the tap is off.
type Session struct {
	ch      chan frame
	queued  atomic.Int64 // output bytes in ch
	dropped func()
}

// Start taps a terminal of cols columns until ctx ends. Once a second at most,
// hit gets the distinct matching lines, each as "rules: line", cut and with
// secrets masked. It runs on the tap's goroutine, never the relay's. dropped
// is called for each message or line the tap skipped.
//
// ponytail: the budgets are per terminal; a global cap on tap work and memory
// once many labs run at once.
func Start(ctx context.Context, r *Rules, cols int, hit func(lines []string), dropped func()) *Session {
	s := &Session{ch: make(chan frame, 256), dropped: dropped}
	go func() {
		defer func() {
			// The tap reads hostile bytes: a bug must cost this terminal's tap, never the gateway.
			// Sends keep dropping once nobody reads.
			if v := recover(); v != nil {
				slog.Error("terminal tap stopped", "panic", v)
			}
		}()
		var l line
		l.resize(cols)
		var lines []string
		flush := func() {
			if len(lines) > 0 {
				hit(lines)
				lines = nil
			}
		}
		var window time.Time
		checks := 0
		check := func(ln string) {
			if checks += utf8.RuneCountInString(ln); checks > maxChecks {
				dropped()
				return
			}
			var ok bool
			if lines, ok = r.add(lines, "", ln); !ok {
				dropped()
			}
		}
		tick := time.NewTicker(time.Second)
		defer tick.Stop()
		for {
			select {
			case <-ctx.Done():
				flush()
				return
			case <-tick.C:
				flush()
			case f := <-s.ch:
				switch {
				case f.resize != nil:
					var m proto.Ctrl
					if json.Unmarshal(f.resize, &m) == nil && m.Type == "resize" {
						l.resize(int(m.Cols))
					}
				case f.out != nil:
					if now := time.Now(); now.Sub(window) >= time.Second {
						window, checks, l.work = now, 0, 0
					}
					// Past the budget the line goes stale until its next newline; hostile output costs the tap this frame, not the gateway.
					if l.work < maxWork {
						l.output(f.out, check)
					} else {
						dropped()
					}
					s.queued.Add(-int64(len(f.out)))
				default:
					l.input(f.enters)
				}
			}
		}
	}()
	return s
}

// In passes a message from the browser: keystrokes, or a control message
// such as a resize. Call it before the message goes on, so the tap sees the
// Enter before its echo. Only the count of Enters and small control messages
// are queued. It never blocks.
func (s *Session) In(ctrl bool, p []byte) {
	switch {
	case s == nil:
	case ctrl && len(p) <= 256:
		s.send(frame{resize: p})
	case !ctrl:
		// xterm.js sends \r for Enter; a scripted client may send \n.
		if n := bytes.Count(p, []byte{'\r'}) + bytes.Count(p, []byte{'\n'}); n > 0 {
			s.send(frame{enters: n})
		}
	}
}

// Out passes a message from the shell. Past maxQueued bytes waiting it drops
// the message. It never blocks.
func (s *Session) Out(ctrl bool, p []byte) {
	if s == nil || ctrl || len(p) == 0 {
		return
	}
	if s.queued.Add(int64(len(p))) > maxQueued {
		s.queued.Add(-int64(len(p)))
		s.dropped()
		return
	}
	if !s.send(frame{out: p}) {
		s.queued.Add(-int64(len(p)))
	}
}

// send keeps a reference to p: websocket reads return a new slice for every
// message, and nothing writes to it afterwards.
func (s *Session) send(f frame) bool {
	select {
	case s.ch <- f:
		return true
	default:
		s.dropped()
		return false
	}
}

// secrets are credentials people type on a command line. Stored lines mask them.
var secrets = []struct {
	re   *regexp.Regexp
	with string
}{
	{regexp.MustCompile(`(://[^/\s:@]+:)[^/\s@]+@`), "${1}***@"},
	{regexp.MustCompile(`(?i)((?:authorization|cookie|private-token|x-api-key)\s*:\s*)[^'"]+`), "${1}***"},
	{regexp.MustCompile(`(?i)((?:password|passwd|token|secret|api[_-]?key|access[_-]?key)["']?\s*[=:]\s*)["']?[^\s'"&]+`), "${1}***"},
	{regexp.MustCompile(`(--password[=\s]+|\s-u\s+[^:\s]+:|(?:mysql|mariadb|mysqldump|sshpass)\b.*?\s-p\s?)\S+`), "${1}***"},
}

// evidence is a line as an admin may read it: secrets masked, printable
// ASCII only (no right-to-left text, lookalike or invisible letters), and cut
// to maxEvidence runes.
func evidence(ln string) string {
	ln = ln[:min(len(ln), 5*maxEvidence)] // the masks are quadratic in the line's length
	for _, x := range secrets {
		ln = x.re.ReplaceAllString(ln, x.with)
	}
	b := []byte(ln)
	for i, c := range b {
		if c < 0x20 || c > 0x7e {
			b[i] = '?'
		}
	}
	if len(b) > maxEvidence {
		return string(b[:maxEvidence]) + "..."
	}
	return string(b)
}
