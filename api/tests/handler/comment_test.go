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

func TestCommentHandler_Create(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)
	u := testutils.CreateUser(t, db, rc, log)
	userToken := testutils.MakeToken(t, u.ID, u.Email, "user")
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	t.Run("success", func(t *testing.T) {
		body := fmt.Sprintf(`{"product_id":%d,"user_id":%d,"text":"Great!"}`, prod.ID, u.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/comments", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+userToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusCreated, rr.Code)
		var resp map[string]interface{}
		require.NoError(t, json.NewDecoder(rr.Body).Decode(&resp))
		assert.NotEmpty(t, resp["id"])
	})

	t.Run("invalid JSON returns 400", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/comments", strings.NewReader("{bad}"))
		req.Header.Set("Authorization", "Bearer "+userToken)
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusBadRequest, rr.Code)
	})

	t.Run("no token returns 401", func(t *testing.T) {
		body := fmt.Sprintf(`{"product_id":%d,"user_id":%d,"text":"Hi"}`, prod.ID, u.ID)
		req := httptest.NewRequest(http.MethodPost, "/api/comments", strings.NewReader(body))
		rr := httptest.NewRecorder()
		router.ServeHTTP(rr, req)
		assert.Equal(t, http.StatusUnauthorized, rr.Code)
	})
}
