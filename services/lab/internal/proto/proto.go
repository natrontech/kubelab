// Package proto holds the few messages agent and gateway exchange.
//
// The agent keeps one control WebSocket to the gateway. For every terminal or
// script run the gateway sends an Open on the control socket and the agent
// dials a separate stream socket for it, so no multiplexing is needed.
// On a stream, binary frames carry bytes and text frames carry Ctrl JSON.
package proto

const (
	KindPTY  = "pty"
	KindExec = "exec"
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
}

// Ctrl is a text frame on a stream.
type Ctrl struct {
	Type   string `json:"type"` // resize | eof | exit
	Cols   uint16 `json:"cols,omitempty"`
	Rows   uint16 `json:"rows,omitempty"`
	Code   int    `json:"code"`
	Stderr string `json:"stderr,omitempty"`
}

// Limits for hostile input from the guest.
const (
	MaxExecOutput = 64 << 10
	MaxStderr     = 16 << 10
)
