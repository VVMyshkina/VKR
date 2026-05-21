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

func TestCartHandler_GetCart_Empty(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	token := testutils.MakeToken(t, u.ID, u.Email, "user")
	router := testutils.SetupRouter(t, db, rc, log)

	req := httptest.NewRequest(http.MethodGet, "/api/cart", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	assert.Equal(t, http.StatusOK, rr.Code)
	var resp map[string]interface{}
	require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
	assert.Equal(t, float64(0), resp["total"])
}

func TestCartHandler_GetCart_Unauthorized(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	router := testutils.SetupRouter(t, db, rc, log)

	req := httptest.NewRequest(http.MethodGet, "/api/cart", nil)
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)
	assert.Equal(t, http.StatusUnauthorized, rr.Code)
}

func TestCartHandler_AddItem(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	token := testutils.MakeToken(t, u.ID, u.Email, "user")
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success returns 204", func(t *testing.T) {
		body := fmt.Sprintf(`{"product_id":%d,"quantity":2}`, prod.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNoContent, rr.Code)
	})

	t.Run("invalid JSON returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader("{bad}"))
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})

	t.Run("zero quantity returns 400", func(t *testing.T) {
		body := fmt.Sprintf(`{"product_id":%d,"quantity":0}`, prod.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})

	t.Run("no token returns 401", func(t *testing.T) {
		body := fmt.Sprintf(`{"product_id":%d,"quantity":1}`, prod.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(body))
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusUnauthorized, rr.Code)
	})
}

func TestCartHandler_GetCart_WithItems(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	token := testutils.MakeToken(t, u.ID, u.Email, "user")
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	// Добавляем товар
	addBody := fmt.Sprintf(`{"product_id":%d,"quantity":3}`, prod.ID)
	addReq := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(addBody))
	addReq.Header.Set("Authorization", "Bearer "+token)
	router.ServeHTTP(httptest.NewRecorder(), addReq)

	// Получаем корзину
	req := httptest.NewRequest(http.MethodGet, "/api/cart", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	assert.Equal(t, http.StatusOK, rr.Code)
	var resp map[string]interface{}
	require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
	items := resp["items"].([]interface{})
	require.Len(t, items, 1)
	assert.Equal(t, prod.Price*3, resp["total"])
}

func TestCartHandler_UpdateItem(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	token := testutils.MakeToken(t, u.ID, u.Email, "user")
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	// Добавляем товар
	addBody := fmt.Sprintf(`{"product_id":%d,"quantity":5}`, prod.ID)
	addReq := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(addBody))
	addReq.Header.Set("Authorization", "Bearer "+token)
	router.ServeHTTP(httptest.NewRecorder(), addReq)

	t.Run("success returns 204", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPut, fmt.Sprintf("/api/cart/items/%d", prod.ID), strings.NewReader(`{"quantity":2}`))
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNoContent, rr.Code)
	})

	t.Run("not found returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPut, "/api/cart/items/999999", strings.NewReader(`{"quantity":1}`))
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNotFound, rr.Code)
	})

	t.Run("invalid ID returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPut, "/api/cart/items/abc", strings.NewReader(`{"quantity":1}`))
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})
}

func TestCartHandler_RemoveItem(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	token := testutils.MakeToken(t, u.ID, u.Email, "user")
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	addBody := fmt.Sprintf(`{"product_id":%d,"quantity":1}`, prod.ID)
	addReq := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(addBody))
	addReq.Header.Set("Authorization", "Bearer "+token)
	router.ServeHTTP(httptest.NewRecorder(), addReq)

	t.Run("success returns 204", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, fmt.Sprintf("/api/cart/items/%d", prod.ID), nil)
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusNoContent, rr.Code)
	})

	t.Run("invalid ID returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/cart/items/abc", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})
}

func TestCartHandler_ClearCart(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	token := testutils.MakeToken(t, u.ID, u.Email, "user")
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	addBody := fmt.Sprintf(`{"product_id":%d,"quantity":3}`, prod.ID)
	addReq := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(addBody))
	addReq.Header.Set("Authorization", "Bearer "+token)
	router.ServeHTTP(httptest.NewRecorder(), addReq)

	req := httptest.NewRequest(http.MethodDelete, "/api/cart", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)
	assert.Equal(t, http.StatusNoContent, rr.Code)

	// Проверяем, что корзина пуста
	getReq := httptest.NewRequest(http.MethodGet, "/api/cart", nil)
	getReq.Header.Set("Authorization", "Bearer "+token)
	getRR := httptest.NewRecorder()
	router.ServeHTTP(getRR, getReq)
	var resp map[string]interface{}
	require.NoError(t, json.NewDecoder(getRR.Body).Decode(&resp))
	assert.Equal(t, float64(0), resp["total"])
}

func TestCartHandler_Checkout(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	token := testutils.MakeToken(t, u.ID, u.Email, "user")
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("empty cart returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/cart/checkout", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})

	// Добавляем товар
	addBody := fmt.Sprintf(`{"product_id":%d,"quantity":2}`, prod.ID)
	addReq := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(addBody))
	addReq.Header.Set("Authorization", "Bearer "+token)
	router.ServeHTTP(httptest.NewRecorder(), addReq)

	t.Run("success returns 201 with order", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/cart/checkout", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusCreated, rr.Code)
		var order map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&order))
		assert.NotEmpty(t, order["id"])
		assert.Equal(t, prod.Price*2, order["total"])
		assert.Equal(t, "pending", order["status"])
	})

	t.Run("cart is empty after checkout", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/cart", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.Equal(t, float64(0), resp["total"])
	})

	t.Run("no token returns 401", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/cart/checkout", nil)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusUnauthorized, rr.Code)
	})
}

// TestCartHandler_PerUserIsolation проверяет, что корзины разных пользователей изолированы.
func TestCartHandler_PerUserIsolation(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	user1 := testutils.CreateUser(t, db, rc, log)
	user2 := testutils.CreateUser(t, db, rc, log)
	token1 := testutils.MakeToken(t, user1.ID, user1.Email, "user")
	token2 := testutils.MakeToken(t, user2.ID, user2.Email, "user")

	cat := testutils.CreateCategory(t, db, rc, log)
	prod1 := testutils.CreateProduct(t, db, rc, log, cat.ID)
	prod2 := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	// user1 добавляет prod1
	add1 := fmt.Sprintf(`{"product_id":%d,"quantity":1}`, prod1.ID)
	req1 := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(add1))
	req1.Header.Set("Authorization", "Bearer "+token1)
	router.ServeHTTP(httptest.NewRecorder(), req1)

	// user2 добавляет prod2 с большим количеством
	add2 := fmt.Sprintf(`{"product_id":%d,"quantity":10}`, prod2.ID)
	req2 := httptest.NewRequest(http.MethodPost, "/api/cart/items", strings.NewReader(add2))
	req2.Header.Set("Authorization", "Bearer "+token2)
	router.ServeHTTP(httptest.NewRecorder(), req2)

	// Корзина user1 содержит только prod1
	get1 := httptest.NewRequest(http.MethodGet, "/api/cart", nil)
	get1.Header.Set("Authorization", "Bearer "+token1)
	rr1 := httptest.NewRecorder()
	router.ServeHTTP(rr1, get1)
	var cart1 map[string]interface{}
	require.NoError(t, json.NewDecoder(rr1.Body).Decode(&cart1))
	items1 := cart1["items"].([]interface{})
	require.Len(t, items1, 1)
	assert.Equal(t, float64(prod1.ID), items1[0].(map[string]interface{})["product_id"])

	// Корзина user2 содержит только prod2 с qty=10
	get2 := httptest.NewRequest(http.MethodGet, "/api/cart", nil)
	get2.Header.Set("Authorization", "Bearer "+token2)
	rr2 := httptest.NewRecorder()
	router.ServeHTTP(rr2, get2)
	var cart2 map[string]interface{}
	require.NoError(t, json.NewDecoder(rr2.Body).Decode(&cart2))
	items2 := cart2["items"].([]interface{})
	require.Len(t, items2, 1)
	assert.Equal(t, float64(prod2.ID), items2[0].(map[string]interface{})["product_id"])
	assert.Equal(t, prod2.Price*10, cart2["total"])

	// Очистка корзины user1 не трогает user2
	clearReq := httptest.NewRequest(http.MethodDelete, "/api/cart", nil)
	clearReq.Header.Set("Authorization", "Bearer "+token1)
	router.ServeHTTP(httptest.NewRecorder(), clearReq)

	get2After := httptest.NewRequest(http.MethodGet, "/api/cart", nil)
	get2After.Header.Set("Authorization", "Bearer "+token2)
	rr2After := httptest.NewRecorder()
	router.ServeHTTP(rr2After, get2After)
	var cart2After map[string]interface{}
	require.NoError(t, json.NewDecoder(rr2After.Body).Decode(&cart2After))
	assert.Len(t, cart2After["items"].([]interface{}), 1)
}
