package gateway

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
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

func (b *bucket) has(key string) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.keys[key]
}

// TestPruneKeepsSavedLabsOfAnotherDatabase: on a wrong or empty database no
// saved lab has an account. Prune deletes none of them.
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
	b := &bucket{keys: map[string]bool{key(gone): true, key(gone2): true}}
	srv := httptest.NewServer(b)
	defer srv.Close()
	s3, err := minio.New(strings.TrimPrefix(srv.URL, "http://"), &minio.Options{Creds: credentials.NewStaticV4("x", "x", ""), Region: "us-east-1"})
	if err != nil {
		t.Fatal(err)
	}
	s := New(Config{DB: db, S3: s3, Bucket: "saved-labs"})
	if n, err := s.PruneArchives(ctx); err == nil || !strings.Contains(err.Error(), "refused") || n != 0 || !b.has(key(gone)) || !b.has(key(gone2)) {
		t.Fatalf("pruned %d, %v, left %v; want a refusal and both saved labs", n, err, b.keys)
	}

	// One account is deleted, the other exists: the usual hour.
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, 'Prune test', $1 || '@example.test', true)`, live); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, live)
	b.mu.Lock()
	b.keys = map[string]bool{key(gone): true, key(live): true}
	b.mu.Unlock()
	if n, err := s.PruneArchives(ctx); err != nil || n != 1 || b.has(key(gone)) || !b.has(key(live)) {
		t.Fatalf("pruned %d, %v, left %v; want the deleted account's saved lab gone, the other kept", n, err, b.keys)
	}
}
