package agent

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"syscall"
	"unicode/utf8"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
)

// The file editor's operations. The learner is root in this VM, so paths are
// not confined: they are normalised and bounded, and only regular files are
// read or replaced (never /dev/zero or a FIFO).

type fsErr struct {
	code int
	msg  string
}

func (e fsErr) Error() string { return e.msg }

// Entry is one row of a directory listing.
type Entry struct {
	Name string `json:"name"`
	Dir  bool   `json:"dir"`
	Size int64  `json:"size"`
}

type Listing struct {
	Path      string  `json:"path"`
	Entries   []Entry `json:"entries"`
	Truncated bool    `json:"truncated"`
}

// cleanPath expands ~ to home and returns a clean absolute path.
func cleanPath(p string) (string, error) {
	if p == "~" || strings.HasPrefix(p, "~/") {
		p = home + p[1:]
	}
	if !filepath.IsAbs(p) || len(p) > 4096 || strings.ContainsRune(p, 0) {
		return "", fsErr{http.StatusBadRequest, "path must be absolute or start with ~"}
	}
	return filepath.Clean(p), nil
}

func statErr(err error) error {
	switch {
	case errors.Is(err, fs.ErrNotExist):
		return fsErr{http.StatusNotFound, "no such file or directory"}
	case errors.Is(err, fs.ErrPermission):
		return fsErr{http.StatusForbidden, "permission denied"}
	}
	return err
}

// version changes whenever a write lands: mtime in ns plus size.
func version(fi fs.FileInfo) string {
	return strconv.FormatInt(fi.ModTime().UnixNano(), 36) + "." + strconv.FormatInt(fi.Size(), 36)
}

func fsList(p string) (Listing, error) {
	p, err := cleanPath(p)
	if err != nil {
		return Listing{}, err
	}
	d, err := os.Open(p)
	if err != nil {
		return Listing{}, statErr(err)
	}
	defer d.Close()
	des, err := d.ReadDir(proto.MaxEntries + 1)
	if err != nil && err != io.EOF {
		if errors.Is(err, syscall.ENOTDIR) {
			return Listing{}, fsErr{http.StatusBadRequest, "not a directory"}
		}
		return Listing{}, statErr(err)
	}
	l := Listing{Path: p, Entries: []Entry{}, Truncated: len(des) > proto.MaxEntries}
	for _, de := range des[:min(len(des), proto.MaxEntries)] {
		e := Entry{Name: de.Name(), Dir: de.IsDir()}
		// A symlink to a directory opens like one.
		if fi, err := os.Stat(filepath.Join(p, de.Name())); err == nil {
			e.Dir, e.Size = fi.IsDir(), fi.Size()
		}
		l.Entries = append(l.Entries, e)
	}
	slices.SortFunc(l.Entries, func(a, b Entry) int {
		if a.Dir != b.Dir {
			if a.Dir {
				return -1
			}
			return 1
		}
		return strings.Compare(a.Name, b.Name)
	})
	return l, nil
}

// regular stats p and refuses anything but a regular file of at most MaxFile.
func regular(p string) (fs.FileInfo, error) {
	fi, err := os.Stat(p)
	if err != nil {
		return nil, statErr(err)
	}
	if !fi.Mode().IsRegular() {
		return nil, fsErr{http.StatusBadRequest, "not a regular file"}
	}
	if fi.Size() > proto.MaxFile {
		return nil, fsErr{http.StatusRequestEntityTooLarge, "file is larger than 1 MB"}
	}
	return fi, nil
}

// isText: valid UTF-8 without NUL bytes.
func isText(b []byte) bool {
	return !bytes.ContainsRune(b, 0) && utf8.Valid(b)
}

func fsRead(p string) ([]byte, string, error) {
	p, err := cleanPath(p)
	if err != nil {
		return nil, "", err
	}
	if _, err := regular(p); err != nil {
		return nil, "", err
	}
	f, err := os.Open(p)
	if err != nil {
		return nil, "", statErr(err)
	}
	defer f.Close()
	fi, err := f.Stat() // the file read, not the path checked above
	if err != nil {
		return nil, "", err
	}
	// The size can lie (/proc) or grow: the cap holds regardless.
	b, err := io.ReadAll(io.LimitReader(f, proto.MaxFile+1))
	if err != nil {
		return nil, "", err
	}
	if len(b) > proto.MaxFile {
		return nil, "", fsErr{http.StatusRequestEntityTooLarge, "file is larger than 1 MB"}
	}
	if !isText(b) {
		return nil, "", fsErr{http.StatusUnsupportedMediaType, "binary file"}
	}
	return b, version(fi), nil
}

// fsWrite replaces p through a temp file and a rename, so a reader never sees
// half a file. base is the version the editor opened ("" for a new file).
func fsWrite(p string, data []byte, base string, force bool) (string, error) {
	p, err := cleanPath(p)
	if err != nil {
		return "", err
	}
	if len(data) > proto.MaxFile {
		return "", fsErr{http.StatusRequestEntityTooLarge, "file is larger than 1 MB"}
	}
	if !isText(data) {
		return "", fsErr{http.StatusUnsupportedMediaType, "only text can be saved"}
	}
	// Writing through a symlink replaces its target, as an editor would. Resolve
	// first, so the version check and the rename see the same file.
	if t, err := filepath.EvalSymlinks(p); err == nil {
		p = t
	}
	mode, uid, gid := fs.FileMode(0o644), -1, -1
	fi, err := os.Stat(p)
	switch {
	case err == nil:
		if !fi.Mode().IsRegular() {
			return "", fsErr{http.StatusBadRequest, "not a regular file"}
		}
		if !force && version(fi) != base {
			return version(fi), fsErr{http.StatusConflict, "the file changed on disk since you opened it"}
		}
		mode = fi.Mode().Perm()
		if st, ok := fi.Sys().(*syscall.Stat_t); ok {
			uid, gid = int(st.Uid), int(st.Gid)
		}
	case errors.Is(err, fs.ErrNotExist):
		if !force && base != "" {
			return "", fsErr{http.StatusConflict, "the file was deleted on disk since you opened it"}
		}
	default:
		return "", statErr(err)
	}
	tmp, err := os.CreateTemp(filepath.Dir(p), "."+filepath.Base(p)+".kubelab-*")
	if err != nil {
		return "", statErr(err)
	}
	defer os.Remove(tmp.Name()) // a no-op after the rename
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return "", err
	}
	tmp.Chmod(mode)
	if uid >= 0 {
		tmp.Chown(uid, gid)
	}
	if err := tmp.Close(); err != nil {
		return "", err
	}
	if err := os.Rename(tmp.Name(), p); err != nil {
		return "", statErr(err)
	}
	fi, err = os.Stat(p)
	if err != nil {
		return "", err
	}
	return version(fi), nil
}

// runFS serves one file operation on a stream: optional body in, body and an
// exit frame (Code an HTTP status) out.
func runFS(ctx context.Context, c *websocket.Conn, o proto.Open) error {
	var out []byte
	var ver string
	var err error
	switch o.FS {
	case "list":
		var l Listing
		if l, err = fsList(o.Path); err == nil {
			out, err = json.Marshal(l)
		}
	case "read":
		out, ver, err = fsRead(o.Path)
	case "write":
		var body []byte
		if body, err = readBody(ctx, c); err == nil {
			ver, err = fsWrite(o.Path, body, o.Version, o.Force)
		}
	default:
		err = fsErr{http.StatusBadRequest, "unknown operation"}
	}
	end := proto.Ctrl{Type: "exit", Code: http.StatusOK, Version: ver}
	if err != nil {
		end.Code, end.Stderr = http.StatusInternalServerError, err.Error()
		var fe fsErr
		if errors.As(err, &fe) {
			end.Code = fe.code
		}
	} else {
		for len(out) > 0 { // frames under the gateway's read limit
			n := min(len(out), 256<<10)
			if err := c.Write(ctx, websocket.MessageBinary, out[:n]); err != nil {
				return err
			}
			out = out[n:]
		}
	}
	wsjson.Write(ctx, c, end)
	c.Close(websocket.StatusNormalClosure, "")
	return nil
}

// readBody reads binary frames up to an eof frame, at most MaxFile+1 bytes.
func readBody(ctx context.Context, c *websocket.Conn) ([]byte, error) {
	var b []byte
	for {
		typ, data, err := c.Read(ctx)
		if err != nil {
			return nil, err
		}
		if typ != websocket.MessageBinary {
			return b, nil
		}
		if b = append(b, data...); len(b) > proto.MaxFile {
			return nil, fsErr{http.StatusRequestEntityTooLarge, "file is larger than 1 MB"}
		}
	}
}
