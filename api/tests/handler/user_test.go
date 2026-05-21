package handlertest

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"petelka/tests/testutils"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestUserHandler_List(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	testutils.CreateUser(t, db, rc, log)
	testutils.CreateUser(t, db, rc, log)
	router := testutils.SetupRouter(t, db, rc, log)

	req := httptest.NewRequest(http.MethodGet, "/api/users", nil)
	req.Header.Set("Authorization", "Bearer "+adminToken)
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)
	assert.Equal(t, http.StatusOK, rr.Code)
	var users []interface{}
	require.NoError(t, json.NewDecoder(rr.Body).Decode(&users))
	assert.GreaterOrEqual(t, len(users), 2)
}

func TestUserHandler_Get(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	u := testutils.CreateUser(t, db, rc, log)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/users/%d", u.ID), nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusOK, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.Equal(t, u.Email, resp["email"])
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/users/999999", nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})

	t.Run("invalid ID returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/users/abc", nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})

	t.Run("no token returns 401", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/users/%d", u.ID), nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusUnauthorized, rr.Code)
	})

	t.Run("regular user returns 403", func(t *testing.T) {
		regular := testutils.CreateUser(t, db, rc, log)
		regularToken := testutils.MakeToken(t, regular.ID, regular.Email, "user")
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/users/%d", u.ID), nil)
		req.Header.Set("Authorization", "Bearer "+regularToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusForbidden, rr.Code)
	})
}

func TestUserHandler_Update(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	u := testutils.CreateUser(t, db, rc, log)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success", func(t *testing.T) {
		body := fmt.Sprintf(`{"email":%q,"name":"Updated Name","role":"user","password":"newpass"}`, u.Email)
		req := httptest.NewRequest(http.MethodPut, fmt.Sprintf("/api/users/%d", u.ID), strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusOK, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.Equal(t, "Updated Name", resp["name"])
	})

	t.Run("not found returns 404", func(t *testing.T) {
		body := `{"email":"x@x.com","name":"X","role":"user","password":"p"}`
		req := httptest.NewRequest(http.MethodPut, "/api/users/999999", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})

	t.Run("invalid ID returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPut, "/api/users/abc", strings.NewReader("{}"))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})
}

func TestUserHandler_Delete(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	u := testutils.CreateUser(t, db, rc, log)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success returns 204", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, fmt.Sprintf("/api/users/%d", u.ID), nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNoContent, rr.Code)
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/users/999999", nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})
}
