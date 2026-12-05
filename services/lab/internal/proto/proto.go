// Package proto holds the few messages agent and gateway exchange.
//
// The agent keeps one control WebSocket to the gateway. For every terminal or
// script run the gateway sends an Open on the control socket and the agent
// dials a separate stream socket for it, so no multiplexing is needed.
// On a stream, binary frames carry bytes and text frames carry Ctrl JSON.
package proto

import "unicode/utf8"

const (
	KindPTY  = "pty"
	KindExec = "exec"
	KindFS   = "fs"
)

// Control messages, gateway to agent.
type Hello struct {
	Op       string `json:"op"` // "hello"
	AgentKey string `json:"agent_key,omitempty"`
}

type Open struct {
	Op      string `json:"op"` // "open"
	ID      string `json:"id"`
	Kind    string `json:"kind"`
	Script  string `json:"script,omitempty"`
	Stdin   bool   `json:"stdin,omitempty"`
	Timeout int    `json:"timeout,omitempty"` // seconds
	Cols    uint16 `json:"cols,omitempty"`
	Rows    uint16 `json:"rows,omitempty"`
	// KindFS: FS is list, read or write. Version is the one the editor
	// opened ("" for a new file); a write with another on disk is refused
	// unless Force. The file body follows as binary frames, then an eof.
	FS      string `json:"fs,omitempty"`
	Path    string `json:"path,omitempty"`
	Version string `json:"version,omitempty"`
	Force   bool   `json:"force,omitempty"`
}

// Ctrl is a text frame on a stream.
type Ctrl struct {
	Type   string `json:"type"` // resize | eof | exit
	Cols   uint16 `json:"cols,omitempty"`
	Rows   uint16 `json:"rows,omitempty"`
	Code   int    `json:"code"`
	Stderr string `json:"stderr,omitempty"`
	// KindFS: Code is an HTTP status, Version the file's after the call.
	Version string `json:"version,omitempty"`
}

// Entry is one row of a directory listing.
type Entry struct {
	Name string `json:"name"`
	Dir  bool   `json:"dir"`
	Size int64  `json:"size"`
}

// Listing is the agent's answer to an fs list.
type Listing struct {
	Path      string  `json:"path"`
	Entries   []Entry `json:"entries"`
	Truncated bool    `json:"truncated"`
}

// Limits for hostile input from the guest.
const (
	MaxExecOutput = 64 << 10
	MaxStderr     = 16 << 10
	MaxFile       = 1 << 20 // editor reads and writes
	MaxEntries    = 2000    // one directory listing
)

// Text reports whether b is UTF-8 without control characters other than tab,
// newline and carriage return. The editor only handles such files, and JSON
// then grows them at most twofold (each other control byte costs six).
func Text(b []byte) bool {
	for _, c := range b {
		if c < 0x20 && c != '\t' && c != '\n' && c != '\r' {
			return false
		}
	}
	return utf8.Valid(b)
}
