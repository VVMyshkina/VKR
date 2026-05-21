package testutils

import (
	"context"
	"database/sql"
	"fmt"
	"testing"
	"time"

	"petelka/internal/logger"
	"petelka/internal/models"
	"petelka/internal/repository"
	"petelka/internal/service"

	"github.com/redis/go-redis/v9"
)

// UniqueEmail returns a collision-free email address for test fixtures.
func UniqueEmail(prefix string) string {
	return fmt.Sprintf("%s_%d@test.com", prefix, time.Now().UnixNano())
}

// UniqueName returns a collision-free string for name fields.
func UniqueName(prefix string) string {
	return fmt.Sprintf("%s_%d", prefix, time.Now().UnixNano())
}

// CreateUser inserts a regular user via the service layer and returns it.
func CreateUser(t *testing.T, db *sql.DB, rc *redis.Client, log *logger.Logger) *models.User {
	t.Helper()
	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)
	u := &models.User{
		Email:    UniqueEmail("user"),
		Name:     "Fixture User",
		Role:     "user",
		Password: "fixture_pass",
	}
	if err := svc.CreateUser(context.Background(), u); err != nil {
		t.Fatalf("testutils.CreateUser: %v", err)
	}
	return u
}

// CreateAdminUser inserts an admin user via the service layer and returns it.
func CreateAdminUser(t *testing.T, db *sql.DB, rc *redis.Client, log *logger.Logger) *models.User {
	t.Helper()
	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)
	u := &models.User{
		Email:    UniqueEmail("admin"),
		Name:     "Admin User",
		Role:     "admin",
		Password: "admin_pass",
	}
	if err := svc.CreateUser(context.Background(), u); err != nil {
		t.Fatalf("testutils.CreateAdminUser: %v", err)
	}
	return u
}

// CreateCategory inserts a yarn category and returns it.
func CreateCategory(t *testing.T, db *sql.DB, rc *redis.Client, log *logger.Logger) *models.Category {
	t.Helper()
	svc := service.NewCategoryService(repository.NewCategoryRepository(db, rc), log)
	cat := &models.Category{Name: UniqueName("cat"), Type: "yarn"}
	if err := svc.CreateCategory(context.Background(), cat); err != nil {
		t.Fatalf("testutils.CreateCategory: %v", err)
	}
	return cat
}

// CreateProduct inserts a yarn product under catID and returns it.
func CreateProduct(t *testing.T, db *sql.DB, rc *redis.Client, log *logger.Logger, catID int) *models.Product {
	t.Helper()
	svc := service.NewProductService(repository.NewProductRepository(db, rc), log)
	prod := &models.Product{
		Name:            UniqueName("prod"),
		Description:     "test description",
		Price:           100.0,
		CategoryID:      catID,
		Type:            "yarn",
		Images:          []string{"img.jpg"},
		Composition:     "100% wool",
		CountryOfOrigin: "Russia",
		LengthIn100g:    200,
		Color:           "red",
	}
	if err := svc.CreateProduct(context.Background(), prod); err != nil {
		t.Fatalf("testutils.CreateProduct: %v", err)
	}
	return prod
}
