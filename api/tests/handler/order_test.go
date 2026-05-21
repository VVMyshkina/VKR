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

func TestOrderHandler_Create(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	userToken := testutils.MakeToken(t, u.ID, u.Email, "user")
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success", func(t *testing.T) {
		body := fmt.Sprintf(`{"user_id":%d,"total":150.0,"status":"pending"}`, u.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/orders", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+userToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusCreated, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.NotEmpty(t, resp["id"])
	})

	t.Run("invalid JSON returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/orders", strings.NewReader("{bad}"))
		req.Header.Set("Authorization", "Bearer "+userToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})

	t.Run("no token returns 401", func(t *testing.T) {
		body := fmt.Sprintf(`{"user_id":%d,"total":10,"status":"pending"}`, u.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/orders", strings.NewReader(body))
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusUnauthorized, rr.Code)
	})
}

func TestOrderHandler_Get(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	userToken := testutils.MakeToken(t, u.ID, u.Email, "user")
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	router := testutils.SetupRouter(t, db, rc, log)

	// Create an order to retrieve.
	body := fmt.Sprintf(`{"user_id":%d,"total":200.0,"status":"pending"}`, u.ID)
	createReq := httptest.NewRequest(http.MethodPost, "/api/orders", strings.NewReader(body))
	createReq.Header.Set("Authorization", "Bearer "+userToken)
	createRR := httptest.NewRecorder()
	router.ServeHTTP(createRR, createReq)
	require.Equal(t, http.StatusCreated, createRR.Code)
	var created map[string]interface{}
	require.NoError(t, json.NewDecoder(createRR.Body).Decode(&created))
	orderID := int(created["id"].(float64))

	t.Run("success", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/orders/%d", orderID), nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusOK, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.Equal(t, float64(orderID), resp["id"])
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/orders/999999", nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})

	t.Run("invalid ID returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/orders/nope", nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})
}

func TestOrderHandler_List(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	userToken := testutils.MakeToken(t, u.ID, u.Email, "user")
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	router := testutils.SetupRouter(t, db, rc, log)

	for range [2]struct{}{} {
		body := fmt.Sprintf(`{"user_id":%d,"total":100,"status":"pending"}`, u.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/orders", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+userToken)
		router.ServeHTTP(httptest.NewRecorder(), req)
	}

	req := httptest.NewRequest(http.MethodGet, "/api/orders", nil)
	req.Header.Set("Authorization", "Bearer "+adminToken)
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)
	assert.Equal(t, http.StatusOK, rr.Code)
	var orders []interface{}
	require.NoError(t, json.NewDecoder(rr.Body).Decode(&orders))
	assert.GreaterOrEqual(t, len(orders), 2)
}

func TestOrderHandler_Update(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	userToken := testutils.MakeToken(t, u.ID, u.Email, "user")
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	router := testutils.SetupRouter(t, db, rc, log)

	body := fmt.Sprintf(`{"user_id":%d,"total":100,"status":"pending"}`, u.ID)
	createReq := httptest.NewRequest(http.MethodPost, "/api/orders", strings.NewReader(body))
	createReq.Header.Set("Authorization", "Bearer "+userToken)
	createRR := httptest.NewRecorder()
	router.ServeHTTP(createRR, createReq)
	var created map[string]interface{}
	require.NoError(t, json.NewDecoder(createRR.Body).Decode(&created))
	orderID := int(created["id"].(float64))

	t.Run("success", func(t *testing.T) {
		upd := fmt.Sprintf(`{"user_id":%d,"total":999,"status":"completed"}`, u.ID)
		req := httptest.NewRequest(http.MethodPut, fmt.Sprintf("/api/orders/%d", orderID), strings.NewReader(upd))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusOK, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.Equal(t, "completed", resp["status"])
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPut, "/api/orders/999999", strings.NewReader(`{"status":"x"}`))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})
}

func TestOrderHandler_Delete(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	userToken := testutils.MakeToken(t, u.ID, u.Email, "user")
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	router := testutils.SetupRouter(t, db, rc, log)

	body := fmt.Sprintf(`{"user_id":%d,"total":100,"status":"pending"}`, u.ID)
	createReq := httptest.NewRequest(http.MethodPost, "/api/orders", strings.NewReader(body))
	createReq.Header.Set("Authorization", "Bearer "+userToken)
	createRR := httptest.NewRecorder()
	router.ServeHTTP(createRR, createReq)
	var created map[string]interface{}
	require.NoError(t, json.NewDecoder(createRR.Body).Decode(&created))
	orderID := int(created["id"].(float64))

	t.Run("success returns 204", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, fmt.Sprintf("/api/orders/%d", orderID), nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNoContent, rr.Code)
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/orders/999999", nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})
}
