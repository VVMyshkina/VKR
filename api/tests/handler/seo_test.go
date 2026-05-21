package handlertest

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"petelka/tests/testutils"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestSEOHandler_ListRoutes(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	category := testutils.CreateCategory(t, db, rc, log)
	_ = testutils.CreateProduct(t, db, rc, log, category.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	req := httptest.NewRequest(http.MethodGet, "/api/public/seo/routes", nil)
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	assert.Equal(t, http.StatusOK, rr.Code)

	var routes []map[string]any
	require.NoError(t, json.NewDecoder(rr.Body).Decode(&routes))
	assert.NotEmpty(t, routes)

	paths := make([]string, 0, len(routes))
	for _, route := range routes {
		if path, ok := route["path"].(string); ok {
			paths = append(paths, path)
		}
	}

	assert.Contains(t, paths, "/")
	assert.Contains(t, paths, "/contact-info")
}

func TestSEOHandler_Sitemap(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	category := testutils.CreateCategory(t, db, rc, log)
	_ = testutils.CreateProduct(t, db, rc, log, category.ID)
	router := testutils.SetupRouter(t, db, rc, log)

	req := httptest.NewRequest(http.MethodGet, "/sitemap.xml", nil)
	req.Host = "petelka.test"
	rr := httptest.NewRecorder()
	router.ServeHTTP(rr, req)

	assert.Equal(t, http.StatusOK, rr.Code)
	assert.Contains(t, rr.Header().Get("Content-Type"), "application/xml")
	assert.Contains(t, rr.Body.String(), "https://petelka.test/")
	assert.Contains(t, rr.Body.String(), "/product/")
	assert.Contains(t, rr.Body.String(), "/category/")
}
