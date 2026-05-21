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

// yarnProduct builds a valid yarn product fixture for catID.
func yarnProduct(name string, catID int) *models.Product {
	return &models.Product{
		Name:            name,
		Description:     "desc",
		Price:           100.0,
		CategoryID:      catID,
		Type:            "yarn",
		Images:          []string{"img.jpg"},
		Composition:     "100% wool",
		CountryOfOrigin: "Russia",
		LengthIn100g:    200,
		Color:           "red",
	}
}

func TestProductService_Create(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	prod := yarnProduct(testutils.UniqueName("create"), cat.ID)
	require.NoError(t, svc.CreateProduct(context.Background(), prod))
	assert.NotZero(t, prod.ID)
}

func TestProductService_Create_InvalidType(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	prod := &models.Product{Name: testutils.UniqueName("badtype"), Price: 10, CategoryID: cat.ID, Type: "invalid"}
	assert.Error(t, svc.CreateProduct(context.Background(), prod))
}

func TestProductService_Create_MissingName(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	prod := yarnProduct("", cat.ID)
	assert.Error(t, svc.CreateProduct(context.Background(), prod))
}

func TestProductService_Create_ZeroPrice(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	prod := yarnProduct(testutils.UniqueName("zeroprice"), cat.ID)
	prod.Price = 0
	assert.Error(t, svc.CreateProduct(context.Background(), prod))
}

func TestProductService_Get(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	prod := yarnProduct(testutils.UniqueName("get"), cat.ID)
	require.NoError(t, svc.CreateProduct(context.Background(), prod))

	fetched, err := svc.GetProduct(context.Background(), prod.ID)
	require.NoError(t, err)
	assert.Equal(t, prod.Name, fetched.Name)
}

func TestProductService_Get_NotFound(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	_, err := svc.GetProduct(context.Background(), 999999)
	assert.Error(t, err)
}

func TestProductService_List(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	require.NoError(t, svc.CreateProduct(context.Background(), yarnProduct(testutils.UniqueName("list1"), cat.ID)))
	require.NoError(t, svc.CreateProduct(context.Background(), yarnProduct(testutils.UniqueName("list2"), cat.ID)))

	products, err := svc.ListProducts(context.Background())
	require.NoError(t, err)
	assert.GreaterOrEqual(t, len(products), 2)
}

func TestProductService_Update(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	prod := yarnProduct(testutils.UniqueName("upd"), cat.ID)
	require.NoError(t, svc.CreateProduct(context.Background(), prod))

	prod.Description = "updated description"
	require.NoError(t, svc.UpdateProduct(context.Background(), prod))

	fetched, err := svc.GetProduct(context.Background(), prod.ID)
	require.NoError(t, err)
	assert.Equal(t, "updated description", fetched.Description)
}

func TestProductService_Delete(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	prod := yarnProduct(testutils.UniqueName("del"), cat.ID)
	require.NoError(t, svc.CreateProduct(context.Background(), prod))
	require.NoError(t, svc.DeleteProduct(context.Background(), prod.ID))

	_, err := svc.GetProduct(context.Background(), prod.ID)
	assert.Error(t, err)
}

func TestProductService_Search(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)

	name := testutils.UniqueName("searchable")
	prod := yarnProduct(name, cat.ID)
	require.NoError(t, svc.CreateProduct(context.Background(), prod))

	results, total, err := svc.SearchProducts(context.Background(), name, "yarn", 0, "", 1, 10)
	require.NoError(t, err)
	assert.GreaterOrEqual(t, total, 1)
	assert.NotEmpty(t, results)
}
