package main

import (
	"net/http"
	"os"
	"time"

	"github.com/gorilla/mux"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	httpSwagger "github.com/swaggo/http-swagger"

	"petelka/internal/config"
	"petelka/internal/handler"
	"petelka/internal/logger"
	"petelka/internal/repository"
	"petelka/internal/service"

	_ "petelka/docs"
)

func main() {
	// Инициализация логгера
	log, err := logger.NewLogger()
	if err != nil {
		panic(err)
	}

	// Инициализация конфигурации (DB, Redis, MinIO)
	cfg, err := config.NewConfig(log)
	if err != nil {
		log.Fatalf("Error initializing config: %v", err)
	}
	defer cfg.DB.Close()
	defer cfg.Redis.Close()
	log.Info("Connected to PostgreSQL and Redis successfully")

	// === Репозитории ===
	userRepo := repository.NewUserRepository(cfg.DB, cfg.Redis)
	productRepo := repository.NewProductRepository(cfg.DB, cfg.Redis)
	categoryRepo := repository.NewCategoryRepository(cfg.DB, cfg.Redis)
	orderRepo := repository.NewOrderRepository(cfg.DB, cfg.Redis)
	commentRepo := repository.NewCommentRepository(cfg.DB, cfg.Redis)
	cartRepo := repository.NewCartRepository(cfg.Redis)
	oauthRepo := repository.NewOAuthRepository(cfg.DB)

	// MinIO как репозиторий
	photoRepo, err := repository.NewPhotoRepository(
		cfg.MinioEndpoint,
		cfg.MinioAccessKey,
		cfg.MinioSecretKey,
		cfg.MinioBucket,
		cfg.MinioUseSSL,
		cfg.Redis, // только Redis для кэша
	)
	if err != nil {
		log.Fatalf("Failed to initialize PhotoRepository: %v", err)
	}

	// === Сервисы ===
	userService := service.NewUserService(userRepo, log)
	productService := service.NewProductService(productRepo, log)
	categoryService := service.NewCategoryService(categoryRepo, log)
	orderService := service.NewOrderService(orderRepo, log)
	commentService := service.NewCommentService(commentRepo, log)
	photoService := service.NewPhotoService(photoRepo, log)
	cartService := service.NewCartService(cartRepo, productRepo, orderRepo, log)
	oauthService := service.NewOAuthService(oauthRepo, userRepo, cfg.Redis, log)

	// === Хендлеры ===
	userHandler := handler.NewUserHandler(userService)
	productHandler := handler.NewProductHandler(productService)
	categoryHandler := handler.NewCategoryHandler(categoryService)
	orderHandler := handler.NewOrderHandler(orderService)
	commentHandler := handler.NewCommentHandler(commentService)
	authHandler := handler.NewAuthHandler(userService)
	photoHandler := handler.NewPhotoHandler(photoService)
	cartHandler := handler.NewCartHandler(cartService)
	oauthHandler := handler.NewOAuthHandler(oauthService, userService, cfg.OAuth, log)
	seoHandler := handler.NewSEOHandler(productService, categoryService)

	// === Роутинг ===
	router := mux.NewRouter()
	router.Use(handler.CorsMiddleware)
	api := router.PathPrefix("/api").Subrouter()

	// --- Публичные маршруты ---
	public := api.PathPrefix("").Subrouter()
	public.HandleFunc("/auth/register", authHandler.Register).Methods("POST")
	public.HandleFunc("/auth/login", authHandler.Login).Methods("POST")
	// OAuth — редиректы и callbacks (публичные, без JWT)
	public.HandleFunc("/auth/google", oauthHandler.GoogleRedirect).Methods("GET")
	public.HandleFunc("/auth/google/callback", oauthHandler.GoogleCallback).Methods("GET")
	public.HandleFunc("/auth/yandex", oauthHandler.YandexRedirect).Methods("GET")
	public.HandleFunc("/auth/yandex/callback", oauthHandler.YandexCallback).Methods("GET")
	public.HandleFunc("/auth/vk", oauthHandler.VKRedirect).Methods("GET")
	public.HandleFunc("/auth/vk/callback", oauthHandler.VKCallback).Methods("GET")
	public.HandleFunc("/auth/mailru", oauthHandler.MailRuRedirect).Methods("GET")
	public.HandleFunc("/auth/mailru/callback", oauthHandler.MailRuCallback).Methods("GET")
	public.HandleFunc("/products", productHandler.ListProducts).Methods("GET")
	public.HandleFunc("/products/search", productHandler.SearchProducts).Methods("GET")
	public.HandleFunc("/products/{id}", productHandler.GetProduct).Methods("GET")
	public.HandleFunc("/categories", categoryHandler.ListCategories).Methods("GET")
	public.HandleFunc("/categories/{id}", categoryHandler.GetCategory).Methods("GET")
	public.HandleFunc("/photos/{objectName}", photoHandler.Download).Methods("GET")
	public.HandleFunc("/media/{objectName}", photoHandler.Media).Methods("GET")
	public.HandleFunc("/public/seo/routes", seoHandler.ListRoutes).Methods("GET")

	// --- Защищённые маршруты ---
	protected := api.PathPrefix("").Subrouter()
	protected.Use(handler.AuthMiddleware(log))
	protected.HandleFunc("/comments", commentHandler.CreateComment).Methods("POST")
	protected.HandleFunc("/orders", orderHandler.CreateOrder).Methods("POST")
	protected.HandleFunc("/cart", cartHandler.GetCart).Methods("GET")
	protected.HandleFunc("/cart", cartHandler.ClearCart).Methods("DELETE")
	protected.HandleFunc("/cart/items", cartHandler.AddItem).Methods("POST")
	protected.HandleFunc("/cart/items/{product_id}", cartHandler.UpdateItem).Methods("PUT")
	protected.HandleFunc("/cart/items/{product_id}", cartHandler.RemoveItem).Methods("DELETE")
	protected.HandleFunc("/cart/checkout", cartHandler.Checkout).Methods("POST")
	// Управление OAuth-провайдерами и паролем текущего пользователя
	protected.HandleFunc("/me/oauth", oauthHandler.GetLinkedProviders).Methods("GET")
	protected.HandleFunc("/me/oauth/{provider}", oauthHandler.UnlinkProvider).Methods("DELETE")
	protected.HandleFunc("/me/password", oauthHandler.SetPassword).Methods("PUT")

	// --- Админские маршруты ---
	admin := api.PathPrefix("").Subrouter()
	admin.Use(handler.AuthMiddleware(log), handler.AdminMiddleware(log))
	admin.HandleFunc("/products", productHandler.CreateProduct).Methods("POST")
	admin.HandleFunc("/products/{id}", productHandler.UpdateProduct).Methods("PUT")
	admin.HandleFunc("/products/{id}", productHandler.DeleteProduct).Methods("DELETE")
	admin.HandleFunc("/categories", categoryHandler.CreateCategory).Methods("POST")
	admin.HandleFunc("/categories/{id}", categoryHandler.UpdateCategory).Methods("PUT")
	admin.HandleFunc("/categories/{id}", categoryHandler.DeleteCategory).Methods("DELETE")
	admin.HandleFunc("/orders", orderHandler.ListOrders).Methods("GET")
	admin.HandleFunc("/orders/{id}", orderHandler.GetOrder).Methods("GET")
	admin.HandleFunc("/orders/{id}", orderHandler.UpdateOrder).Methods("PUT")
	admin.HandleFunc("/orders/{id}", orderHandler.DeleteOrder).Methods("DELETE")
	admin.HandleFunc("/users", userHandler.ListUsers).Methods("GET")
	admin.HandleFunc("/users/{id}", userHandler.GetUser).Methods("GET")
	admin.HandleFunc("/users/{id}", userHandler.UpdateUser).Methods("PUT")
	admin.HandleFunc("/users/{id}", userHandler.DeleteUser).Methods("DELETE")
	admin.HandleFunc("/photos", photoHandler.Upload).Methods("POST")

	// --- Технические ---
	router.Handle("/metrics", promhttp.Handler())
	router.PathPrefix("/swagger/").Handler(httpSwagger.WrapHandler)
	router.HandleFunc("/sitemap.xml", seoHandler.Sitemap).Methods("GET")

	// --- Алиасы для фронтенда (без префикса /api) ---
	router.HandleFunc("/photos/{objectName}", photoHandler.Download).Methods("GET")
	router.HandleFunc("/media/{objectName}", photoHandler.Media).Methods("GET")
	uploadRouter := router.PathPrefix("").Subrouter()
	uploadRouter.Use(handler.AuthMiddleware(log), handler.AdminMiddleware(log))
	uploadRouter.HandleFunc("/upload", photoHandler.Upload).Methods("POST")

	// --- Статические файлы фронтенда (./web при запуске в Docker) ---
	if _, statErr := os.Stat("./web"); statErr == nil {
		fileServer := http.FileServer(http.Dir("./web"))
		router.PathPrefix("/").HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			f, err := http.Dir("./web").Open(r.URL.Path)
			if err != nil {
				http.ServeFile(w, r, "./web/index.html")
				return
			}
			f.Close()
			fileServer.ServeHTTP(w, r)
		})
	}

	log.Infof("Server starting on :8080 at %s", time.Now().Format("2006-01-02 15:04:05"))
	if err := http.ListenAndServe(":8080", router); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
