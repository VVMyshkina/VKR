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

func TestOrderService_Create(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	svc := service.NewOrderService(repository.NewOrderRepository(db, rc), log)

	order := &models.Order{UserID: u.ID, Total: 100.0, Status: "pending"}
	require.NoError(t, svc.CreateOrder(context.Background(), order))
	assert.NotZero(t, order.ID)
}

func TestOrderService_Get(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	svc := service.NewOrderService(repository.NewOrderRepository(db, rc), log)

	order := &models.Order{UserID: u.ID, Total: 200.0, Status: "pending"}
	require.NoError(t, svc.CreateOrder(context.Background(), order))

	fetched, err := svc.GetOrder(context.Background(), order.ID)
	require.NoError(t, err)
	assert.Equal(t, order.Total, fetched.Total)
	assert.Equal(t, "pending", fetched.Status)
}

func TestOrderService_Get_NotFound(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewOrderService(repository.NewOrderRepository(db, rc), log)

	_, err := svc.GetOrder(context.Background(), 999999)
	assert.Error(t, err)
}

func TestOrderService_List(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	svc := service.NewOrderService(repository.NewOrderRepository(db, rc), log)

	require.NoError(t, svc.CreateOrder(context.Background(), &models.Order{UserID: u.ID, Total: 100.0, Status: "pending"}))
	require.NoError(t, svc.CreateOrder(context.Background(), &models.Order{UserID: u.ID, Total: 200.0, Status: "pending"}))

	orders, err := svc.ListOrders(context.Background())
	require.NoError(t, err)
	assert.GreaterOrEqual(t, len(orders), 2)
}

func TestOrderService_Update(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	svc := service.NewOrderService(repository.NewOrderRepository(db, rc), log)

	order := &models.Order{UserID: u.ID, Total: 100.0, Status: "pending"}
	require.NoError(t, svc.CreateOrder(context.Background(), order))

	order.Status = "completed"
	require.NoError(t, svc.UpdateOrder(context.Background(), order))

	fetched, err := svc.GetOrder(context.Background(), order.ID)
	require.NoError(t, err)
	assert.Equal(t, "completed", fetched.Status)
}

func TestOrderService_Delete(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	svc := service.NewOrderService(repository.NewOrderRepository(db, rc), log)

	order := &models.Order{UserID: u.ID, Total: 100.0, Status: "pending"}
	require.NoError(t, svc.CreateOrder(context.Background(), order))
	require.NoError(t, svc.DeleteOrder(context.Background(), order.ID))

	_, err := svc.GetOrder(context.Background(), order.ID)
	assert.Error(t, err)
}
