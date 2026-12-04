package gateway

import (
	"net/netip"
	"sync"
	"time"
)

// limiter allows n hits per key in a fixed window.
// ponytail: in memory, one gateway process. Move it to Postgres if the gateway
// ever runs more than one replica.
type limiter struct {
	mu    sync.Mutex
	n     int
	win   time.Duration
	keys  map[string]*window
	swept time.Time
}

type window struct {
	start time.Time
	hits  int
}

// maxKeys bounds memory under a flood of distinct sources. Past it, new keys
// pass unlimited until old windows expire: the limiter shields the database,
// it is not authentication, and real agents must still get through.
const maxKeys = 100_000

func newLimiter(n int, win time.Duration) *limiter {
	return &limiter{n: n, win: win, keys: map[string]*window{}}
}

func (l *limiter) allow(key string, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	w := l.keys[key]
	if w == nil || now.Sub(w.start) >= l.win {
		if w == nil && len(l.keys) >= maxKeys {
			// Scan at most once per window: under a flood, a scan per
			// request would stall every caller on the mutex.
			if now.Sub(l.swept) < l.win {
				return true
			}
			l.swept = now
			for k, x := range l.keys {
				if now.Sub(x.start) >= l.win {
					delete(l.keys, k)
				}
			}
			if len(l.keys) >= maxKeys {
				return true
			}
		}
		w = &window{start: now}
		l.keys[key] = w
	}
	w.hits++
	return w.hits <= l.n
}

// sourceKey groups IPv6 sources by /64, the block one host controls.
func sourceKey(addr string) string {
	a, err := netip.ParseAddr(addr)
	if err != nil {
		return addr
	}
	a = a.Unmap()
	if a.Is6() {
		p, _ := a.Prefix(64)
		return p.String()
	}
	return a.String()
}
