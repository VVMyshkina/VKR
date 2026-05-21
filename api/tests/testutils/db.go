// Package testutils provides shared helpers for integration tests.
// It is a regular Go package (not _test files) so that it can be imported
// by both tests/service and tests/handler packages.
package testutils

import (
	"context"
	"database/sql"
	"os"
	"testing"

	"petelka/internal/logger"

	_ "github.com/lib/pq"
	"github.com/redis/go-redis/v9"
)

// SetupDB opens a connection to the test PostgreSQL database.
// It skips the test if the DB is unavailable (so local devs without
// Postgres are not blocked). The returned teardown closes the connection.
func SetupDB(t *testing.T) (*sql.DB, func()) {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://postgres:supersecret@localhost:5432/petelka_test?sslmode=disable"
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatalf("testutils.SetupDB: open: %v", err)
	}
	if err := db.Ping(); err != nil {
		t.Skipf("test DB unavailable: %v", err)
	}
	return db, func() { db.Close() }
}

// SetupRedis creates a Redis client for tests and skips if unavailable.
func SetupRedis(t *testing.T) *redis.Client {
	t.Helper()
	addr := os.Getenv("TEST_REDIS_URL")
	if addr == "" {
		addr = "localhost:6379"
	}
	pass := os.Getenv("TEST_REDIS_PASS")
	rc := redis.NewClient(&redis.Options{Addr: addr, Password: pass})
	if err := rc.Ping(context.Background()).Err(); err != nil {
		t.Skipf("Redis unavailable: %v", err)
	}
	return rc
}

// SetupLogger creates a zap logger for tests.
func SetupLogger(t *testing.T) *logger.Logger {
	t.Helper()
	log, err := logger.NewLogger()
	if err != nil {
		t.Fatalf("testutils.SetupLogger: %v", err)
	}
	return log
}
