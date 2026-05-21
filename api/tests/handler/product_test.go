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

func yarnProductJSON(name string, catID int) string {
	return fmt.Sprintf(`{
		"name":%q,
		"description":"desc",
		"price":100.0,
		"category_id":%d,
		"type":"yarn",
		"images":["img.jpg"],
		"composition":"100%% wool",
		"country_of_origin":"Russia",
		"length_in_100g":200,
		"color":"red"
	}`, name, catID)
}

func TestProductHandler_Create(t *testing.T) {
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
		body := yarnProductJSON(testutils.UniqueName("create"), cat.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/products", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusCreated, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.NotEmpty(t, resp["id"])
	})

	t.Run("invalid type returns 400", func(t *testing.T) {
		body := fmt.Sprintf(`{"name":%q,"price":10,"category_id":%d,"type":"invalid","images":["x.jpg"]}`,
			testutils.UniqueName("badtype"), cat.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/products", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})

	t.Run("invalid JSON returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/products", strings.NewReader("{bad}"))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})

	t.Run("no token returns 401", func(t *testing.T) {
		body := yarnProductJSON(testutils.UniqueName("noauth"), cat.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/products", strings.NewReader(body))
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusUnauthorized, rr.Code)
	})
}

func TestProductHandler_Get(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/products/%d", prod.ID), nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusOK, rr.Code)
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/products/999999", nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})

	t.Run("invalid ID returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/products/abc", nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})
}

func TestProductHandler_List(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	cat := testutils.CreateCategory(t, db, rc, log)
	testutils.CreateProduct(t, db, rc, log, cat.ID)
	testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	req := httptest.NewRequest(http.MethodGet, "/api/products", nil)
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)
	assert.Equal(t, http.StatusOK, rr.Code)
	var products []interface{}
	require.NoError(t, json.NewDecoder(rr.Body).Decode(&products))
	assert.GreaterOrEqual(t, len(products), 2)
}

func TestProductHandler_Search(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	cat := testutils.CreateCategory(t, db, rc, log)
	router := testutils.SetupRouter(t, db, rc, log)

	searchName := testutils.UniqueName("searchable")
	body := fmt.Sprintf(`{
		"name":%q,"description":"d","price":99,"category_id":%d,
		"type":"yarn","images":["x.jpg"],"composition":"wool",
		"country_of_origin":"Russia","length_in_100g":100,"color":"green"
	}`, searchName, cat.ID)
	req := httptest.NewRequest(http.MethodPost, "/api/products", strings.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+adminToken)
	router.ServeHTTP(httptest.NewRecorder(), req)

	t.Run("search by name", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet,
			"/api/products/search?name="+searchName+"&type=yarn&page=1&limit=10", nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusOK, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.GreaterOrEqual(t, int(resp["total_count"].(float64)), 1)
	})

	t.Run("invalid category_id returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/products/search?category_id=abc", nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})
}

func TestProductHandler_Update(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success", func(t *testing.T) {
		newName := testutils.UniqueName("updated")
		body := fmt.Sprintf(`{
			"name":%q,"description":"new desc","price":200,"category_id":%d,
			"type":"yarn","images":["img2.jpg"],"composition":"cotton",
			"country_of_origin":"Russia","length_in_100g":300,"color":"blue"
		}`, newName, cat.ID)
		req := httptest.NewRequest(http.MethodPut, fmt.Sprintf("/api/products/%d", prod.ID), strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusOK, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.Equal(t, newName, resp["name"])
	})

	t.Run("invalid type returns 400", func(t *testing.T) {
		body := fmt.Sprintf(`{"name":"x","price":1,"category_id":%d,"type":"bad","images":["x.jpg"]}`, cat.ID)
		req := httptest.NewRequest(http.MethodPut, fmt.Sprintf("/api/products/%d", prod.ID), strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})
}

func TestProductHandler_Delete(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	admin := testutils.CreateAdminUser(t, db, rc, log)
	adminToken := testutils.MakeToken(t, admin.ID, admin.Email, "admin")
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success returns 204", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, fmt.Sprintf("/api/products/%d", prod.ID), nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNoContent, rr.Code)
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/products/999999", nil)
		req.Header.Set("Authorization", "Bearer "+adminToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})
}
