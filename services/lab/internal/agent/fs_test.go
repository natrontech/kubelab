package agent

import (
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
)

func code(err error) int {
	var fe fsErr
	if errors.As(err, &fe) {
		return fe.code
	}
	if err == nil {
		return 200
	}
	return 500
}

func TestCleanPath(t *testing.T) {
	home = "/root"
	for in, want := range map[string]string{
		"~": "/root", "~/exercise/pod.yaml": "/root/exercise/pod.yaml",
		"/root/../etc/hosts": "/etc/hosts", "/a//b/./c/": "/a/b/c",
	} {
		if got, err := cleanPath(in); err != nil || got != want {
			t.Errorf("cleanPath(%q) = %q, %v; want %q", in, got, err, want)
		}
	}
	for _, in := range []string{"", "relative/x", "~other/x", "/a\x00b", "/" + strings.Repeat("a", 5000)} {
		if _, err := cleanPath(in); code(err) != 400 {
			t.Errorf("cleanPath(%q) = %v, want 400", in, err)
		}
	}
}

func TestFSReadWrite(t *testing.T) {
	home = t.TempDir()
	p := "~/exercise/pod.yaml"
	os.Mkdir(filepath.Join(home, "exercise"), 0o755)

	// New file: base "" creates it; a second create with "" conflicts.
	v1, err := fsWrite(p, []byte("a: 1\n"), "", false)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fsWrite(p, []byte("x"), "", false); code(err) != http.StatusConflict {
		t.Fatalf("create over existing: %v, want 409", err)
	}
	b, v, err := fsRead(p)
	if err != nil || string(b) != "a: 1\n" || v != v1 {
		t.Fatalf("read = %q %q %v", b, v, err)
	}
	os.Chmod(filepath.Join(home, "exercise/pod.yaml"), 0o600)
	fi, _ := os.Stat(filepath.Join(home, "exercise/pod.yaml"))
	v1 = version(fi)
	v2, err := fsWrite(p, []byte("a: 22\n"), v1, false)
	if err != nil || v2 == v1 {
		t.Fatalf("write: %q %v", v2, err)
	}
	if fi, _ := os.Stat(filepath.Join(home, "exercise/pod.yaml")); fi.Mode().Perm() != 0o600 {
		t.Errorf("mode %v, want 0600 kept", fi.Mode().Perm())
	}
	// Stale version: refused, unless forced.
	if _, err := fsWrite(p, []byte("b\n"), v1, false); code(err) != http.StatusConflict {
		t.Fatalf("stale write: %v, want 409", err)
	}
	if _, err := fsWrite(p, []byte("b\n"), v1, true); err != nil {
		t.Fatal(err)
	}
	// No temp files left behind.
	des, _ := os.ReadDir(filepath.Join(home, "exercise"))
	if len(des) != 1 {
		t.Errorf("dir holds %d entries, want 1", len(des))
	}
	// Deleted since opened.
	os.Remove(filepath.Join(home, "exercise/pod.yaml"))
	if _, err := fsWrite(p, []byte("c"), v2, false); code(err) != http.StatusConflict {
		t.Errorf("write after delete: %v, want 409", err)
	}
	if _, _, err := fsRead(p); code(err) != 404 {
		t.Errorf("read missing: %v, want 404", err)
	}
}

func TestFSLimits(t *testing.T) {
	home = t.TempDir()
	big := filepath.Join(home, "big")
	os.WriteFile(big, make([]byte, proto.MaxFile+1), 0o644)
	if _, _, err := fsRead("~/big"); code(err) != 413 {
		t.Errorf("big read: %v, want 413", err)
	}
	if _, err := fsWrite("~/new", []byte(strings.Repeat("a", proto.MaxFile+1)), "", false); code(err) != 413 {
		t.Errorf("big write: %v, want 413", err)
	}
	os.WriteFile(filepath.Join(home, "bin"), []byte("ELF\x00\x01"), 0o644)
	if _, _, err := fsRead("~/bin"); code(err) != 415 {
		t.Errorf("binary read: %v, want 415", err)
	}
	if _, err := fsWrite("~/bin2", []byte{0xff, 0xfe}, "", false); code(err) != 415 {
		t.Errorf("binary write: %v, want 415", err)
	}
	fifo := filepath.Join(home, "fifo")
	syscall.Mkfifo(fifo, 0o644)
	if _, _, err := fsRead("~/fifo"); code(err) != 400 {
		t.Errorf("fifo read: %v, want 400", err)
	}
	if _, err := fsWrite("~/fifo", []byte("x"), "", true); code(err) != 400 {
		t.Errorf("fifo write: %v, want 400", err)
	}
	if _, _, err := fsRead("/dev/zero"); code(err) != 400 {
		t.Errorf("/dev/zero: %v, want 400", err)
	}
	if _, err := fsList("~/big"); code(err) != 400 {
		t.Errorf("list a file: %v, want 400", err)
	}
}

func TestFSList(t *testing.T) {
	home = t.TempDir()
	os.Mkdir(filepath.Join(home, "zdir"), 0o755)
	os.WriteFile(filepath.Join(home, "a.yaml"), []byte("x"), 0o644)
	os.Symlink(filepath.Join(home, "zdir"), filepath.Join(home, "link"))
	l, err := fsList("~")
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, e := range l.Entries {
		got = append(got, e.Name)
	}
	if strings.Join(got, ",") != "link,zdir,a.yaml" || l.Path != home || l.Truncated {
		t.Errorf("list = %v %q %v", got, l.Path, l.Truncated)
	}
	for i := range proto.MaxEntries + 5 {
		os.WriteFile(filepath.Join(home, "zdir", "f"+string(rune('a'+i%26))+strings.Repeat("x", i/26)), nil, 0o644)
	}
	if l, _ := fsList("~/zdir"); !l.Truncated || len(l.Entries) != proto.MaxEntries {
		t.Errorf("truncation: %d entries, truncated %v", len(l.Entries), l.Truncated)
	}
}
