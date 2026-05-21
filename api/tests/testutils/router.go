package testutils

import (
	"database/sql"
	"testing"

	"petelka/internal/handler"
	"petelka/internal/logger"
	"petelka/internal/repository"
	"petelka/internal/service"

	"github.com/gorilla/mux"
	"github.com/redis/go-redis/v9"
)

// SetupRouter builds a full mux.Router wired with all real handlers, mirroring
// the routing in cmd/app/main.go. Used by handler-level integration tests.
func SetupRouter(t *testing.T, db *sql.DB, rc *redis.Client, log *logger.Logger) *mux.Router {
	t.Helper()

	userRepo := repository.NewUserRepository(db, rc)
	productRepo := repository.NewProductRepository(db, rc)
	categoryRepo := repository.NewCategoryRepository(db, rc)
	orderRepo := repository.NewOrderRepository(db, rc)
	commentRepo := repository.NewCommentRepository(db, rc)
	cartRepo := repository.NewCartRepository(rc)

	userSvc := service.NewUserService(userRepo, log)
	productSvc := service.NewProductService(productRepo, log)
	categorySvc := service.NewCategoryService(categoryRepo, log)
	orderSvc := service.NewOrderService(orderRepo, log)
	commentSvc := service.NewCommentService(commentRepo, log)
	cartSvc := service.NewCartService(cartRepo, productRepo, orderRepo, log)
	seoH := handler.NewSEOHandler(productSvc, categorySvc)

	userH := handler.NewUserHandler(userSvc)
	productH := handler.NewProductHandler(productSvc)
	categoryH := handler.NewCategoryHandler(categorySvc)
	orderH := handler.NewOrderHandler(orderSvc)
	commentH := handler.NewCommentHandler(commentSvc)
	authH := handler.NewAuthHandler(userSvc)
	cartH := handler.NewCartHandler(cartSvc)

	router := mux.NewRouter()
	router.Use(handler.CorsMiddleware)

	api := router.PathPrefix("/api").Subrouter()

	// Public routes
	api.HandleFunc("/auth/register", authH.Register).Methods("POST")
	api.HandleFunc("/auth/login", authH.Login).Methods("POST")
	api.HandleFunc("/products", productH.ListProducts).Methods("GET")
	api.HandleFunc("/products/search", productH.SearchProducts).Methods("GET")
	api.HandleFunc("/products/{id}", productH.GetProduct).Methods("GET")
	api.HandleFunc("/categories", categoryH.ListCategories).Methods("GET")
	api.HandleFunc("/categories/{id}", categoryH.GetCategory).Methods("GET")
	api.HandleFunc("/public/seo/routes", seoH.ListRoutes).Methods("GET")

	// Protected (JWT required)
	protected := api.PathPrefix("").Subrouter()
	protected.Use(handler.AuthMiddleware(log))
	protected.HandleFunc("/comments", commentH.CreateComment).Methods("POST")
	protected.HandleFunc("/orders", orderH.CreateOrder).Methods("POST")
	protected.HandleFunc("/cart", cartH.GetCart).Methods("GET")
	protected.HandleFunc("/cart", cartH.ClearCart).Methods("DELETE")
	protected.HandleFunc("/cart/items", cartH.AddItem).Methods("POST")
	protected.HandleFunc("/cart/items/{product_id}", cartH.UpdateItem).Methods("PUT")
	protected.HandleFunc("/cart/items/{product_id}", cartH.RemoveItem).Methods("DELETE")
	protected.HandleFunc("/cart/checkout", cartH.Checkout).Methods("POST")

	// Admin only
	admin := api.PathPrefix("").Subrouter()
	admin.Use(handler.AuthMiddleware(log), handler.AdminMiddleware(log))
	admin.HandleFunc("/products", productH.CreateProduct).Methods("POST")
	admin.HandleFunc("/products/{id}", productH.UpdateProduct).Methods("PUT")
	admin.HandleFunc("/products/{id}", productH.DeleteProduct).Methods("DELETE")
	admin.HandleFunc("/categories", categoryH.CreateCategory).Methods("POST")
	admin.HandleFunc("/categories/{id}", categoryH.UpdateCategory).Methods("PUT")
	admin.HandleFunc("/categories/{id}", categoryH.DeleteCategory).Methods("DELETE")
	admin.HandleFunc("/orders", orderH.ListOrders).Methods("GET")
	admin.HandleFunc("/orders/{id}", orderH.GetOrder).Methods("GET")
	admin.HandleFunc("/orders/{id}", orderH.UpdateOrder).Methods("PUT")
	admin.HandleFunc("/orders/{id}", orderH.DeleteOrder).Methods("DELETE")
	admin.HandleFunc("/users", userH.ListUsers).Methods("GET")
	admin.HandleFunc("/users/{id}", userH.GetUser).Methods("GET")
	admin.HandleFunc("/users/{id}", userH.UpdateUser).Methods("PUT")
	admin.HandleFunc("/users/{id}", userH.DeleteUser).Methods("DELETE")

	router.HandleFunc("/sitemap.xml", seoH.Sitemap).Methods("GET")

	return router
}
