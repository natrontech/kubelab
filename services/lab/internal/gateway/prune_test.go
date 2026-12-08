package gateway

import (
	"context"
	"fmt"
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"

	"github.com/natrontech/kubelab/services/lab/internal/token"
)

// TestPruneArchives: the archive of a deleted account goes, a live one stays.
func TestPruneArchives(t *testing.T) {
	dsn, ep := os.Getenv("DATABASE_URL"), os.Getenv("S3_ENDPOINT")
	if dsn == "" || ep == "" {
		t.Skip("DATABASE_URL or S3_ENDPOINT not set")
	}
	ctx := context.Background()
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	u, _ := url.Parse(ep)
	s3, err := minio.New(u.Host, &minio.Options{Creds: credentials.NewStaticV4(os.Getenv("S3_ACCESS_KEY"), os.Getenv("S3_SECRET_KEY"), "")})
	if err != nil {
		t.Fatal(err)
	}
	bucket := "kubelab-archives"
	if ok, _ := s3.BucketExists(ctx, bucket); !ok {
		t.Skip("bucket missing")
	}
	live := "test-" + token.Random(8)
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, 'Prune test', $1 || '@example.test', true)`, live); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, live)
	gone := "test-" + token.Random(8)
	for _, id := range []string{live, gone} {
		if _, err := s3.PutObject(ctx, bucket, "state/"+id+".tar.gz", strings.NewReader("x"), 1, minio.PutObjectOptions{}); err != nil {
			t.Fatal(err)
		}
	}
	defer s3.RemoveObject(ctx, bucket, "state/"+live+".tar.gz", minio.RemoveObjectOptions{})

	s := New(Config{DB: db, S3: s3, Bucket: bucket})
	if _, err := s.PruneArchives(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := s3.StatObject(ctx, bucket, "state/"+gone+".tar.gz", minio.StatObjectOptions{}); err == nil {
		t.Error("archive of a deleted account still exists")
	}
	if _, err := s3.StatObject(ctx, bucket, "state/"+live+".tar.gz", minio.StatObjectOptions{}); err != nil {
		t.Errorf("archive of a live account removed: %v", err)
	}
}

// bucket is an S3 that lists and deletes keys, so the test below runs without MinIO.
type bucket struct {
	mu   sync.Mutex
	keys map[string]bool
}

func (b *bucket) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if r.Method == http.MethodDelete {
		delete(b.keys, strings.TrimPrefix(r.URL.Path, "/saved-labs/"))
		w.WriteHeader(http.StatusNoContent)
		return
	}
	fmt.Fprint(w, `<ListBucketResult>`)
	for k := range b.keys {
		if strings.HasPrefix(k, r.URL.Query().Get("prefix")) {
			fmt.Fprintf(w, `<Contents><Key>%s</Key><LastModified>%s</LastModified></Contents>`, k, time.Now().UTC().Format(time.RFC3339))
		}
	}
	fmt.Fprint(w, `</ListBucketResult>`)
}

func (b *bucket) set(keys []string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.keys = map[string]bool{}
	for _, k := range keys {
		b.keys[k] = true
	}
}

func (b *bucket) list() []string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return slices.Sorted(maps.Keys(b.keys))
}

func sorted(s []string) []string { return slices.Sorted(slices.Values(s)) }

// TestPruneKeepsSavedLabsOfAnotherDatabase: on a wrong or empty database the
// saved labs have no account. Prune deletes none of them, also after one lab
// was saved against that database.
func TestPruneKeepsSavedLabsOfAnotherDatabase(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL not set")
	}
	ctx := context.Background()
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	key := func(user string) string { return "state/" + user + ".tar.gz" }
	live, gone, gone2 := "test-"+token.Random(8), "test-"+token.Random(8), "test-"+token.Random(8)
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, 'Prune test', $1 || '@example.test', true)`, live); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, live)
	b := &bucket{}
	srv := httptest.NewServer(b)
	defer srv.Close()
	s3, err := minio.New(strings.TrimPrefix(srv.URL, "http://"), &minio.Options{Creds: credentials.NewStaticV4("x", "x", ""), Region: "us-east-1"})
	if err != nil {
		t.Fatal(err)
	}
	s := New(Config{DB: db, S3: s3, Bucket: "saved-labs"})
	for _, c := range []struct {
		name    string
		keys    []string
		refused bool
		left    []string
	}{
		{"no saved lab has an account", []string{key(gone), key(gone2)}, true, []string{key(gone), key(gone2)}},
		{"one lab was saved against this database", []string{key(gone), key(gone2), key(live)}, true, []string{key(gone), key(gone2), key(live)}},
		{"one account was deleted", []string{key(gone), key(live)}, false, []string{key(live)}},
	} {
		b.set(c.keys)
		n, err := s.PruneArchives(ctx)
		if refused := err != nil && strings.Contains(err.Error(), "refused"); refused != c.refused || (err != nil) != c.refused {
			t.Fatalf("%s: pruned %d, %v; want refused %v", c.name, n, err, c.refused)
		}
		if left := b.list(); strings.Join(left, " ") != strings.Join(sorted(c.left), " ") {
			t.Fatalf("%s: left %v, want %v", c.name, left, c.left)
		}
	}
}
