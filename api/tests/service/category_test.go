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

func TestCategoryService_Create(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewCategoryService(repository.NewCategoryRepository(db, rc), log)

	cat := &models.Category{Name: testutils.UniqueName("create"), Type: "yarn"}
	require.NoError(t, svc.CreateCategory(context.Background(), cat))
	assert.NotZero(t, cat.ID)
}

func TestCategoryService_Get(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewCategoryService(repository.NewCategoryRepository(db, rc), log)

	cat := &models.Category{Name: testutils.UniqueName("get"), Type: "garment"}
	require.NoError(t, svc.CreateCategory(context.Background(), cat))

	fetched, err := svc.GetCategory(context.Background(), cat.ID)
	require.NoError(t, err)
	assert.Equal(t, cat.Name, fetched.Name)
	assert.Equal(t, "garment", fetched.Type)
}

func TestCategoryService_Get_NotFound(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewCategoryService(repository.NewCategoryRepository(db, rc), log)

	_, err := svc.GetCategory(context.Background(), 999999)
	assert.Error(t, err)
}

func TestCategoryService_List(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewCategoryService(repository.NewCategoryRepository(db, rc), log)

	require.NoError(t, svc.CreateCategory(context.Background(), &models.Category{Name: testutils.UniqueName("list1"), Type: "yarn"}))
	require.NoError(t, svc.CreateCategory(context.Background(), &models.Category{Name: testutils.UniqueName("list2"), Type: "garment"}))

	cats, err := svc.ListCategories(context.Background())
	require.NoError(t, err)
	assert.GreaterOrEqual(t, len(cats), 2)
}

func TestCategoryService_Update(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewCategoryService(repository.NewCategoryRepository(db, rc), log)

	cat := &models.Category{Name: testutils.UniqueName("upd"), Type: "yarn"}
	require.NoError(t, svc.CreateCategory(context.Background(), cat))

	newName := testutils.UniqueName("updated")
	cat.Name = newName
	cat.Type = "garment"
	require.NoError(t, svc.UpdateCategory(context.Background(), cat))

	fetched, err := svc.GetCategory(context.Background(), cat.ID)
	require.NoError(t, err)
	assert.Equal(t, newName, fetched.Name)
	assert.Equal(t, "garment", fetched.Type)
}

func TestCategoryService_Delete(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewCategoryService(repository.NewCategoryRepository(db, rc), log)

	cat := &models.Category{Name: testutils.UniqueName("del"), Type: "yarn"}
	require.NoError(t, svc.CreateCategory(context.Background(), cat))
	require.NoError(t, svc.DeleteCategory(context.Background(), cat.ID))

	_, err := svc.GetCategory(context.Background(), cat.ID)
	assert.Error(t, err)
}
