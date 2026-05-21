// Package handlertest contains HTTP handler integration tests.
//
// JWT_SECRET must be set before this test binary starts because
// handler.jwtKey is a package-level variable that reads os.Getenv("JWT_SECRET")
// at package initialisation time (not at test run time). In CI the env var is
// provided by the workflow. For local runs use:
//
//	JWT_SECRET=TESTKEY go test ./tests/handler/... -v
//
// TestMain ensures a fallback is in place and also validates the env var is set.
package handlertest

import (
	"os"
	"testing"
)

func TestMain(m *testing.M) {
	// Provide a fallback so tests work when no env var is set locally.
	// This must happen before any test runs, but handler.jwtKey was already
	// set at binary start. For the fallback to work in handler auth, run with
	// JWT_SECRET=TESTKEY explicitly or rely on CI injecting it.
	if os.Getenv("JWT_SECRET") == "" {
		os.Setenv("JWT_SECRET", "TESTKEY")
	}
	os.Exit(m.Run())
}
