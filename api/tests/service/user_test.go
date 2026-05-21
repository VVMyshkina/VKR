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

func TestUserService_Create(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)

	u := &models.User{Email: testutils.UniqueEmail("create"), Name: "Create User", Role: "user", Password: "pass123"}
	require.NoError(t, svc.CreateUser(context.Background(), u))
	assert.NotZero(t, u.ID)
	assert.NotEqual(t, "pass123", u.Password, "password must be hashed")
}

func TestUserService_Get(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)

	u := &models.User{Email: testutils.UniqueEmail("get"), Name: "Get User", Role: "user", Password: "pass123"}
	require.NoError(t, svc.CreateUser(context.Background(), u))

	fetched, err := svc.GetUser(context.Background(), u.ID)
	require.NoError(t, err)
	assert.Equal(t, u.Email, fetched.Email)
	assert.Equal(t, "Get User", fetched.Name)
}

func TestUserService_Get_NotFound(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)

	_, err := svc.GetUser(context.Background(), 999999)
	assert.Error(t, err)
}

func TestUserService_GetByEmail(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)

	email := testutils.UniqueEmail("byemail")
	u := &models.User{Email: email, Name: "Email User", Role: "user", Password: "pass123"}
	require.NoError(t, svc.CreateUser(context.Background(), u))

	fetched, err := svc.GetUserByEmail(context.Background(), email)
	require.NoError(t, err)
	assert.Equal(t, u.ID, fetched.ID)
}

func TestUserService_List(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)

	require.NoError(t, svc.CreateUser(context.Background(), &models.User{Email: testutils.UniqueEmail("list1"), Name: "L1", Role: "user", Password: "p1"}))
	require.NoError(t, svc.CreateUser(context.Background(), &models.User{Email: testutils.UniqueEmail("list2"), Name: "L2", Role: "user", Password: "p2"}))

	users, err := svc.ListUsers(context.Background())
	require.NoError(t, err)
	assert.GreaterOrEqual(t, len(users), 2)
}

func TestUserService_Update(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)

	u := &models.User{Email: testutils.UniqueEmail("upd"), Name: "Before", Role: "user", Password: "oldpass"}
	require.NoError(t, svc.CreateUser(context.Background(), u))

	u.Name = "After"
	u.Password = "newpass"
	require.NoError(t, svc.UpdateUser(context.Background(), u))

	fetched, err := svc.GetUser(context.Background(), u.ID)
	require.NoError(t, err)
	assert.Equal(t, "After", fetched.Name)
	assert.NotEqual(t, "newpass", fetched.Password, "password must be hashed")
}

func TestUserService_Delete(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)

	u := &models.User{Email: testutils.UniqueEmail("del"), Name: "Del User", Role: "user", Password: "pass"}
	require.NoError(t, svc.CreateUser(context.Background(), u))
	require.NoError(t, svc.DeleteUser(context.Background(), u.ID))

	_, err := svc.GetUser(context.Background(), u.ID)
	assert.Error(t, err)
}

func TestUserService_VerifyPassword(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewUserService(repository.NewUserRepository(db, rc), log)

	u := &models.User{Email: testutils.UniqueEmail("verify"), Name: "V", Role: "user", Password: "secret123"}
	require.NoError(t, svc.CreateUser(context.Background(), u))

	assert.NoError(t, svc.VerifyPassword(context.Background(), u.ID, "secret123"))
	assert.Error(t, svc.VerifyPassword(context.Background(), u.ID, "wrongpass"))
}
