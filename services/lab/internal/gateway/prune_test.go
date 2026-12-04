package gateway

import (
	"context"
	"net/url"
	"os"
	"strings"
	"testing"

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
