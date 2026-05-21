package servicetest

import (
	"context"
	"testing"

	"petelka/internal/models"
	"petelka/internal/repository"
	"petelka/internal/service"
	"petelka/tests/testutils"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestCategoryService_Create_FillsSlug(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewCategoryService(repository.NewCategoryRepository(db, rc), log)

	category := &models.Category{Name: "Warm Category Name", Type: "yarn"}
	require.NoError(t, svc.CreateCategory(context.Background(), category))
	assert.NotEmpty(t, category.Slug)
}

func TestProductService_Create_FillsSEOFields(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	category := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	product := &models.Product{
		Name:            "Soft Yarn Product",
		Description:     "desc",
		Price:           100,
		CategoryID:      category.ID,
		Type:            "yarn",
		Images:          []string{"img.jpg"},
		Composition:     "100% wool",
		CountryOfOrigin: "Russia",
		LengthIn100g:    200,
		Color:           "blue",
	}

	require.NoError(t, svc.CreateProduct(context.Background(), product))
	assert.NotEmpty(t, product.Slug)
	assert.Equal(t, product.Name, product.ImageAlt)
}
