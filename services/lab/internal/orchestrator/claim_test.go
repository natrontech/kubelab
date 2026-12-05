package orchestrator

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

// TestClaimSkipsSilentWarmVM: a warm VM whose agent the gateway has not seen
// lately (gone at the provider) is never handed to a learner.
func TestClaimSkipsSilentWarmVM(t *testing.T) {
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
	// A size no pool uses: an orchestrator on the same database leaves these rows alone.
	const size = "claim-test"
	var silent, alive, env string
	insert := `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until, last_seen_at)
		VALUES ('docker', $1, 'ready', 'x', now() + interval '1 hour', now() - $2::interval) RETURNING id::text`
	if err := db.QueryRow(ctx, insert, size, "10 minutes").Scan(&silent); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRow(ctx, insert, size, "10 seconds").Scan(&alive); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE size = $1`, size)
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES ('claim-test', 'Claim test', 'claim-test@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM "user" WHERE id = 'claim-test'`)
	if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, persist, idle_minutes, expires_at)
		VALUES ('claim-test', $1, false, 10, now() + interval '1 hour') RETURNING id::text`, size).Scan(&env); err != nil {
		t.Fatal(err)
	}

	o := New(Config{DB: db})
	ok, err := o.claim(ctx, env, size)
	if err != nil || !ok {
		t.Fatalf("claim: %v %v", ok, err)
	}
	var got string
	if err := db.QueryRow(ctx, `SELECT vm_id::text FROM environment WHERE id = $1::uuid`, env).Scan(&got); err != nil {
		t.Fatal(err)
	}
	if got != alive {
		t.Fatalf("claimed %s, want the VM seen 10 seconds ago (%s), never the silent one (%s)", got, alive, silent)
	}
}
