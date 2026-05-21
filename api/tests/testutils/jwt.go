package testutils

import (
	"os"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// MakeToken creates a signed HS256 JWT using the same JWT_SECRET that
// handler.jwtKey is initialised with. Both read os.Getenv("JWT_SECRET")
// so they will always agree.
func MakeToken(t *testing.T, userID int, email, role string) string {
	t.Helper()
	secret := os.Getenv("JWT_SECRET")
	claims := jwt.MapClaims{
		"user_id": float64(userID),
		"email":   email,
		"role":    role,
		"exp":     time.Now().Add(time.Hour).Unix(),
		"iat":     time.Now().Unix(),
		"iss":     "online-store",
	}
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := tok.SignedString([]byte(secret))
	if err != nil {
		t.Fatalf("testutils.MakeToken: %v", err)
	}
	return signed
}
