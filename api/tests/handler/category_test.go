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

func TestCategoryHandler_Create(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success", func(t *testing.T) {
		body := fmt.Sprintf(`{"name":%q,"type":"yarn"}`, testutils.UniqueName("create"))
		req := httptest.NewRequest(http.MethodPost, "/api/categories", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusCreated, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.NotEmpty(t, resp["id"])
	})

	t.Run("invalid body returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/categories", strings.NewReader("{bad}"))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})

	t.Run("no token returns 401", func(t *testing.T) {
		body := fmt.Sprintf(`{"name":%q,"type":"yarn"}`, testutils.UniqueName("noauth"))
		req := httptest.NewRequest(http.MethodPost, "/api/categories", strings.NewReader(body))
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusUnauthorized, rr.Code)
	})

	t.Run("regular user returns 403", func(t *testing.T) {
		u := testutils.CreateUser(t, db, rc, log)
		userToken := testutils.MakeToken(t, u.ID, u.Email, "user")
		body := fmt.Sprintf(`{"name":%q,"type":"yarn"}`, testutils.UniqueName("forbidden"))
		req := httptest.NewRequest(http.MethodPost, "/api/categories", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+userToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusForbidden, rr.Code)
	})
}

func TestCategoryHandler_Get(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	cat := testutils.CreateCategory(t, db, rc, log)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/categories/%d", cat.ID), nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusOK, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.Equal(t, cat.Name, resp["name"])
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/categories/999999", nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})

	t.Run("invalid ID returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/categories/abc", nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})
}

func TestCategoryHandler_List(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	testutils.CreateCategory(t, db, rc, log)
	testutils.CreateCategory(t, db, rc, log)
	router := testutils.SetupRouter(t, db, rc, log)

	req := httptest.NewRequest(http.MethodGet, "/api/categories", nil)
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)
	assert.Equal(t, http.StatusOK, rr.Code)
	var cats []interface{}
	require.NoError(t, json.NewDecoder(rr.Body).Decode(&cats))
	assert.GreaterOrEqual(t, len(cats), 2)
}

func TestCategoryHandler_Update(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	cat := testutils.CreateCategory(t, db, rc, log)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success", func(t *testing.T) {
		newName := testutils.UniqueName("updated")
		body := fmt.Sprintf(`{"name":%q,"type":"garment"}`, newName)
		req := httptest.NewRequest(http.MethodPut, fmt.Sprintf("/api/categories/%d", cat.ID), strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusOK, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.Equal(t, newName, resp["name"])
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPut, "/api/categories/999999", strings.NewReader(`{"name":"X","type":"yarn"}`))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})
}

func TestCategoryHandler_Delete(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	cat := testutils.CreateCategory(t, db, rc, log)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success returns 204", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, fmt.Sprintf("/api/categories/%d", cat.ID), nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNoContent, rr.Code)
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/categories/999999", nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})
}
