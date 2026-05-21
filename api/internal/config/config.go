package config

import (
	"context"
	"database/sql"
	"fmt"
	"os"

	"github.com/joho/godotenv"
	_ "github.com/lib/pq"
	"github.com/redis/go-redis/v9"
	"golang.org/x/oauth2"
	"golang.org/x/oauth2/google"
	"petelka/internal/logger"
)

// OAuthProviderConfig хранит конфигурацию одного OAuth-провайдера.
type OAuthProviderConfig struct {
	Config *oauth2.Config
}

// OAuthConfig хранит конфигурации всех провайдеров и URL фронтенда.
type OAuthConfig struct {
	Google      *OAuthProviderConfig
	Yandex      *OAuthProviderConfig
	VK          *OAuthProviderConfig
	MailRu      *OAuthProviderConfig
	FrontendURL string // куда редиректить после успешного OAuth (?token=...)
	AppBaseURL  string // base URL бэкенда (для построения callback URL)
}

type Config struct {
	DB             *sql.DB
	Redis          *redis.Client
	MinioEndpoint  string
	MinioAccessKey string
	MinioSecretKey string
	MinioBucket    string
	MinioUseSSL    bool
	OAuth          *OAuthConfig
}

// yandexEndpoint — OAuth2-эндпоинты Яндекса.
var yandexEndpoint = oauth2.Endpoint{
	AuthURL:  "https://oauth.yandex.ru/authorize",
	TokenURL: "https://oauth.yandex.ru/token",
}

// vkEndpoint — OAuth2-эндпоинты ВКонтакте.
var vkEndpoint = oauth2.Endpoint{
	AuthURL:  "https://oauth.vk.com/authorize",
	TokenURL: "https://oauth.vk.com/access_token",
}

// mailRuEndpoint — OAuth2-эндпоинты Mail.ru.
var mailRuEndpoint = oauth2.Endpoint{
	AuthURL:  "https://oauth.mail.ru/login",
	TokenURL: "https://oauth.mail.ru/token",
}

func NewConfig(log *logger.Logger) (*Config, error) {
	if err := godotenv.Load(); err != nil {
		log.Warningf("Failed to load .env file: %v", err)
	}

	// --- PostgreSQL ---
	dbConnStr := os.Getenv("DATABASE_URL")
	if dbConnStr == "" {
		log.Fatal("DATABASE_URL is not set")
	}
	db, err := sql.Open("postgres", dbConnStr)
	if err != nil {
		log.Errorf("Failed to open PostgreSQL connection: %v", err)
		return nil, err
	}
	if err := db.Ping(); err != nil {
		log.Errorf("Failed to ping PostgreSQL: %v", err)
		return nil, err
	}
	log.Info("Connected to PostgreSQL successfully")

	// --- Redis ---
	redisAddr := os.Getenv("REDIS_URL")
	redisPass := os.Getenv("REDIS_PASS")
	if redisAddr == "" || redisPass == "" {
		log.Fatal("REDIS_URL or REDIS_PASS is not set")
	}
	redisClient := redis.NewClient(&redis.Options{
		Addr:     redisAddr,
		Password: redisPass,
		DB:       0,
	})
	if _, err := redisClient.Ping(context.Background()).Result(); err != nil {
		log.Errorf("Failed to ping Redis: %v", err)
		return nil, err
	}
	log.Info("Connected to Redis successfully")

	// --- MinIO ---
	minioEndpoint := os.Getenv("MINIO_ENDPOINT")
	minioAccessKey := os.Getenv("MINIO_ACCESS_KEY")
	minioSecretKey := os.Getenv("MINIO_SECRET_KEY")
	minioBucket := os.Getenv("MINIO_BUCKET")
	minioUseSSL := os.Getenv("MINIO_USE_SSL") == "true"

	if minioEndpoint == "" || minioAccessKey == "" || minioSecretKey == "" || minioBucket == "" {
		return nil, fmt.Errorf("MinIO config missing: MINIO_ENDPOINT, MINIO_ACCESS_KEY, MINIO_SECRET_KEY, MINIO_BUCKET")
	}
	log.Info("MinIO configuration loaded")

	// --- OAuth ---
	appBaseURL := os.Getenv("APP_BASE_URL")
	frontendURL := os.Getenv("FRONTEND_URL")
	if appBaseURL == "" {
		appBaseURL = "https://petelka.shop"
	}
	if frontendURL == "" {
		frontendURL = "https://petelka.shop"
	}

	oauthCfg := &OAuthConfig{
		AppBaseURL:  appBaseURL,
		FrontendURL: frontendURL,
	}

	if id := os.Getenv("GOOGLE_CLIENT_ID"); id != "" {
		oauthCfg.Google = &OAuthProviderConfig{Config: &oauth2.Config{
			ClientID:     id,
			ClientSecret: os.Getenv("GOOGLE_CLIENT_SECRET"),
			RedirectURL:  appBaseURL + "/api/auth/google/callback",
			Scopes:       []string{"openid", "email", "profile"},
			Endpoint:     google.Endpoint,
		}}
		log.Info("Google OAuth configured")
	}

	if id := os.Getenv("YANDEX_CLIENT_ID"); id != "" {
		oauthCfg.Yandex = &OAuthProviderConfig{Config: &oauth2.Config{
			ClientID:     id,
			ClientSecret: os.Getenv("YANDEX_CLIENT_SECRET"),
			RedirectURL:  appBaseURL + "/api/auth/yandex/callback",
			Scopes:       []string{"login:email", "login:info"},
			Endpoint:     yandexEndpoint,
		}}
		log.Info("Yandex OAuth configured")
	}

	if id := os.Getenv("VK_CLIENT_ID"); id != "" {
		oauthCfg.VK = &OAuthProviderConfig{Config: &oauth2.Config{
			ClientID:     id,
			ClientSecret: os.Getenv("VK_CLIENT_SECRET"),
			RedirectURL:  appBaseURL + "/api/auth/vk/callback",
			Scopes:       []string{"email"},
			Endpoint:     vkEndpoint,
		}}
		log.Info("VK OAuth configured")
	}

	if id := os.Getenv("MAILRU_CLIENT_ID"); id != "" {
		oauthCfg.MailRu = &OAuthProviderConfig{Config: &oauth2.Config{
			ClientID:     id,
			ClientSecret: os.Getenv("MAILRU_CLIENT_SECRET"),
			RedirectURL:  appBaseURL + "/api/auth/mailru/callback",
			Scopes:       []string{"userinfo"},
			Endpoint:     mailRuEndpoint,
		}}
		log.Info("Mail.ru OAuth configured")
	}

	return &Config{
		DB:             db,
		Redis:          redisClient,
		MinioEndpoint:  minioEndpoint,
		MinioAccessKey: minioAccessKey,
		MinioSecretKey: minioSecretKey,
		MinioBucket:    minioBucket,
		MinioUseSSL:    minioUseSSL,
		OAuth:          oauthCfg,
	}, nil
}
