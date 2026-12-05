package gateway

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"

	"github.com/natrontech/kubelab/services/lab/internal/token"
)

// TestDiscard: a saved lab goes, but never while an environment is active,
// and only with the internal token.
func TestDiscard(t *testing.T) {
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
	user := "test-" + token.Random(8)
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, 'Discard test', $1 || '@example.test', true)`, user); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, user)
	key := "state/" + user + ".tar.gz"
	if _, err := s3.PutObject(ctx, bucket, key, strings.NewReader("x"), 1, minio.PutObjectOptions{}); err != nil {
		t.Fatal(err)
	}
	defer s3.RemoveObject(ctx, bucket, key, minio.RemoveObjectOptions{})

	h := New(Config{DB: db, S3: s3, Bucket: bucket, InternalToken: "secret"}).Handler()
	call := func(tok, body string) int {
		r := httptest.NewRequest("POST", "/internal/discard", strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer "+tok)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Code
	}
	body := `{"user_id":"` + user + `"}`
	if c := call("wrong", body); c != http.StatusForbidden {
		t.Errorf("wrong token: %d", c)
	}
	if c := call("secret", `{"user_id":"../x"}`); c != http.StatusBadRequest {
		t.Errorf("bad user id: %d", c)
	}
	if _, err := db.Exec(ctx, `INSERT INTO environment (user_id, state, expires_at) VALUES ($1, 'stopping', now() + interval '1 hour')`, user); err != nil {
		t.Fatal(err)
	}
	if c := call("secret", body); c != http.StatusConflict {
		t.Errorf("active environment: %d", c)
	}
	if _, err := s3.StatObject(ctx, bucket, key, minio.StatObjectOptions{}); err != nil {
		t.Fatalf("saved lab removed while active: %v", err)
	}
	db.Exec(ctx, `UPDATE environment SET state = 'stopped' WHERE user_id = $1`, user)
	if c := call("secret", body); c != http.StatusNoContent {
		t.Errorf("discard: %d", c)
	}
	if _, err := s3.StatObject(ctx, bucket, key, minio.StatObjectOptions{}); err == nil {
		t.Error("saved lab still exists")
	}
	if c := call("secret", body); c != http.StatusNoContent {
		t.Errorf("discard with nothing saved: %d", c)
	}
}
