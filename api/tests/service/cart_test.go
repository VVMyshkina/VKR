package servicetest

import (
	"context"
	"testing"

	"petelka/internal/repository"
	"petelka/internal/service"
	"petelka/tests/testutils"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func setupCartSvc(t *testing.T) (*service.CartService, func()) {
	t.Helper()
	db, teardown := testutils.SetupDB(t)
	rc := testutils.SetupRedis(t)
	log := testutils.SetupLogger(t)

	cartRepo := repository.NewCartRepository(rc)
	productRepo := repository.NewProductRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	svc := service.NewCartService(cartRepo, productRepo, orderRepo, log)

	return svc, func() {
		teardown()
		rc.Close()
	}
}

func TestCartService_EmptyCart(t *testing.T) {
	svc, teardown := setupCartSvc(t)
	defer teardown()

	cart, err := svc.GetCart(context.Background(), 99999)
	require.NoError(t, err)
	assert.Empty(t, cart.Items)
	assert.Equal(t, 0.0, cart.Total)
}

func TestCartService_AddItem(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)

	cartRepo := repository.NewCartRepository(rc)
	productRepo := repository.NewProductRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	svc := service.NewCartService(cartRepo, productRepo, orderRepo, log)

	u := testutils.CreateUser(t, db, rc, log)

	require.NoError(t, svc.AddItem(context.Background(), u.ID, prod.ID, 2))

	cart, err := svc.GetCart(context.Background(), u.ID)
	require.NoError(t, err)
	require.Len(t, cart.Items, 1)
	assert.Equal(t, prod.ID, cart.Items[0].ProductID)
	assert.Equal(t, 2, cart.Items[0].Quantity)
	assert.Equal(t, prod.Price*2, cart.Total)
}

func TestCartService_AddItem_Accumulates(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)

	cartRepo := repository.NewCartRepository(rc)
	productRepo := repository.NewProductRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	svc := service.NewCartService(cartRepo, productRepo, orderRepo, log)

	u := testutils.CreateUser(t, db, rc, log)

	require.NoError(t, svc.AddItem(context.Background(), u.ID, prod.ID, 1))
	require.NoError(t, svc.AddItem(context.Background(), u.ID, prod.ID, 3))

	cart, err := svc.GetCart(context.Background(), u.ID)
	require.NoError(t, err)
	require.Len(t, cart.Items, 1)
	assert.Equal(t, 4, cart.Items[0].Quantity)
}

func TestCartService_AddItem_InvalidQuantity(t *testing.T) {
	svc, teardown := setupCartSvc(t)
	defer teardown()

	err := svc.AddItem(context.Background(), 1, 1, 0)
	assert.Error(t, err)
}

func TestCartService_UpdateItem(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)

	cartRepo := repository.NewCartRepository(rc)
	productRepo := repository.NewProductRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	svc := service.NewCartService(cartRepo, productRepo, orderRepo, log)

	u := testutils.CreateUser(t, db, rc, log)

	require.NoError(t, svc.AddItem(context.Background(), u.ID, prod.ID, 5))
	require.NoError(t, svc.UpdateItem(context.Background(), u.ID, prod.ID, 2))

	cart, err := svc.GetCart(context.Background(), u.ID)
	require.NoError(t, err)
	assert.Equal(t, 2, cart.Items[0].Quantity)
}

func TestCartService_UpdateItem_ZeroRemovesItem(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)

	cartRepo := repository.NewCartRepository(rc)
	productRepo := repository.NewProductRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	svc := service.NewCartService(cartRepo, productRepo, orderRepo, log)

	u := testutils.CreateUser(t, db, rc, log)

	require.NoError(t, svc.AddItem(context.Background(), u.ID, prod.ID, 3))
	require.NoError(t, svc.UpdateItem(context.Background(), u.ID, prod.ID, 0))

	cart, err := svc.GetCart(context.Background(), u.ID)
	require.NoError(t, err)
	assert.Empty(t, cart.Items)
}

func TestCartService_UpdateItem_NotFound(t *testing.T) {
	svc, teardown := setupCartSvc(t)
	defer teardown()

	err := svc.UpdateItem(context.Background(), 99999, 1, 5)
	assert.Error(t, err)
}

func TestCartService_RemoveItem(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)

	cartRepo := repository.NewCartRepository(rc)
	productRepo := repository.NewProductRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	svc := service.NewCartService(cartRepo, productRepo, orderRepo, log)

	u := testutils.CreateUser(t, db, rc, log)

	require.NoError(t, svc.AddItem(context.Background(), u.ID, prod.ID, 2))
	require.NoError(t, svc.RemoveItem(context.Background(), u.ID, prod.ID))

	cart, err := svc.GetCart(context.Background(), u.ID)
	require.NoError(t, err)
	assert.Empty(t, cart.Items)
}

func TestCartService_ClearCart(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	prod1 := testutils.CreateProduct(t, db, rc, log, cat.ID)
	prod2 := testutils.CreateProduct(t, db, rc, log, cat.ID)

	cartRepo := repository.NewCartRepository(rc)
	productRepo := repository.NewProductRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	svc := service.NewCartService(cartRepo, productRepo, orderRepo, log)

	u := testutils.CreateUser(t, db, rc, log)

	require.NoError(t, svc.AddItem(context.Background(), u.ID, prod1.ID, 1))
	require.NoError(t, svc.AddItem(context.Background(), u.ID, prod2.ID, 2))
	require.NoError(t, svc.ClearCart(context.Background(), u.ID))

	cart, err := svc.GetCart(context.Background(), u.ID)
	require.NoError(t, err)
	assert.Empty(t, cart.Items)
	assert.Equal(t, 0.0, cart.Total)
}

func TestCartService_Checkout(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)

	cartRepo := repository.NewCartRepository(rc)
	productRepo := repository.NewProductRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	svc := service.NewCartService(cartRepo, productRepo, orderRepo, log)

	u := testutils.CreateUser(t, db, rc, log)

	require.NoError(t, svc.AddItem(context.Background(), u.ID, prod.ID, 3))

	order, err := svc.Checkout(context.Background(), u.ID)
	require.NoError(t, err)
	assert.NotZero(t, order.ID)
	assert.Equal(t, u.ID, order.UserID)
	assert.Equal(t, prod.Price*3, order.Total)
	assert.Equal(t, "pending", order.Status)

	// Корзина должна быть очищена после оформления заказа
	cart, err := svc.GetCart(context.Background(), u.ID)
	require.NoError(t, err)
	assert.Empty(t, cart.Items)
}

func TestCartService_Checkout_EmptyCart(t *testing.T) {
	svc, teardown := setupCartSvc(t)
	defer teardown()

	_, err := svc.Checkout(context.Background(), 99999)
	assert.Error(t, err)
}

// TestCartService_PerUserIsolation проверяет, что корзины разных пользователей независимы.
func TestCartService_PerUserIsolation(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	cat := testutils.CreateCategory(t, db, rc, log)
	prod1 := testutils.CreateProduct(t, db, rc, log, cat.ID)
	prod2 := testutils.CreateProduct(t, db, rc, log, cat.ID)

	cartRepo := repository.NewCartRepository(rc)
	productRepo := repository.NewProductRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	svc := service.NewCartService(cartRepo, productRepo, orderRepo, log)

	user1 := testutils.CreateUser(t, db, rc, log)
	user2 := testutils.CreateUser(t, db, rc, log)

	// user1 добавляет prod1, user2 добавляет prod2
	require.NoError(t, svc.AddItem(context.Background(), user1.ID, prod1.ID, 1))
	require.NoError(t, svc.AddItem(context.Background(), user2.ID, prod2.ID, 5))

	cart1, err := svc.GetCart(context.Background(), user1.ID)
	require.NoError(t, err)
	require.Len(t, cart1.Items, 1)
	assert.Equal(t, prod1.ID, cart1.Items[0].ProductID)

	cart2, err := svc.GetCart(context.Background(), user2.ID)
	require.NoError(t, err)
	require.Len(t, cart2.Items, 1)
	assert.Equal(t, prod2.ID, cart2.Items[0].ProductID)
	assert.Equal(t, 5, cart2.Items[0].Quantity)

	// Очистка корзины user1 не затрагивает user2
	require.NoError(t, svc.ClearCart(context.Background(), user1.ID))

	cart1After, err := svc.GetCart(context.Background(), user1.ID)
	require.NoError(t, err)
	assert.Empty(t, cart1After.Items)

	cart2After, err := svc.GetCart(context.Background(), user2.ID)
	require.NoError(t, err)
	assert.Len(t, cart2After.Items, 1)
}
