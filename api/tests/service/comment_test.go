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

func TestCommentService_Create(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	svc := service.NewCommentService(repository.NewCommentRepository(db, rc), log)

	comment := &models.Comment{ProductID: prod.ID, UserID: u.ID, Text: "Great product!"}
	require.NoError(t, svc.CreateComment(context.Background(), comment))
	assert.NotZero(t, comment.ID)
}

func TestCommentService_Get(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	svc := service.NewCommentService(repository.NewCommentRepository(db, rc), log)

	comment := &models.Comment{ProductID: prod.ID, UserID: u.ID, Text: "Get me"}
	require.NoError(t, svc.CreateComment(context.Background(), comment))

	fetched, err := svc.GetComment(context.Background(), comment.ID)
	require.NoError(t, err)
	assert.Equal(t, "Get me", fetched.Text)
}

func TestCommentService_Get_NotFound(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	svc := service.NewCommentService(repository.NewCommentRepository(db, rc), log)

	_, err := svc.GetComment(context.Background(), 999999)
	assert.Error(t, err)
}

func TestCommentService_List(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	svc := service.NewCommentService(repository.NewCommentRepository(db, rc), log)

	require.NoError(t, svc.CreateComment(context.Background(), &models.Comment{ProductID: prod.ID, UserID: u.ID, Text: "Comment 1"}))
	require.NoError(t, svc.CreateComment(context.Background(), &models.Comment{ProductID: prod.ID, UserID: u.ID, Text: "Comment 2"}))

	comments, err := svc.ListComments(context.Background())
	require.NoError(t, err)
	assert.GreaterOrEqual(t, len(comments), 2)
}

func TestCommentService_Update(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	svc := service.NewCommentService(repository.NewCommentRepository(db, rc), log)

	comment := &models.Comment{ProductID: prod.ID, UserID: u.ID, Text: "Old text"}
	require.NoError(t, svc.CreateComment(context.Background(), comment))

	comment.Text = "New text"
	require.NoError(t, svc.UpdateComment(context.Background(), comment))

	fetched, err := svc.GetComment(context.Background(), comment.ID)
	require.NoError(t, err)
	assert.Equal(t, "New text", fetched.Text)
}

func TestCommentService_Delete(t *testing.T) {
	db, teardown := testutils.SetupDB(t)
	defer teardown()
	rc := testutils.SetupRedis(t)
	defer rc.Close()
	log := testutils.SetupLogger(t)

	u := testutils.CreateUser(t, db, rc, log)
	cat := testutils.CreateCategory(t, db, rc, log)
	prod := testutils.CreateProduct(t, db, rc, log, cat.ID)
	svc := service.NewCommentService(repository.NewCommentRepository(db, rc), log)

	comment := &models.Comment{ProductID: prod.ID, UserID: u.ID, Text: "Delete me"}
	require.NoError(t, svc.CreateComment(context.Background(), comment))
	require.NoError(t, svc.DeleteComment(context.Background(), comment.ID))

	_, err := svc.GetComment(context.Background(), comment.ID)
	assert.Error(t, err)
}
