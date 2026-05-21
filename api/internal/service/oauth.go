package service

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"petelka/internal/logger"
	"petelka/internal/models"
	"petelka/internal/repository"
)

const oauthStateTTL = 10 * time.Minute

// OAuthService управляет OAuth-авторизацией: state, поиск/создание/управление провайдерами.
type OAuthService struct {
	oauthRepo *repository.OAuthRepository
	userRepo  *repository.UserRepository
	redis     *redis.Client
	log       *logger.Logger
}

// NewOAuthService создаёт новый OAuthService.
func NewOAuthService(
	oauthRepo *repository.OAuthRepository,
	userRepo *repository.UserRepository,
	redis *redis.Client,
	log *logger.Logger,
) *OAuthService {
	return &OAuthService{oauthRepo: oauthRepo, userRepo: userRepo, redis: redis, log: log}
}

// ─────────────────────────────────────────────
// State (CSRF-защита)
// ─────────────────────────────────────────────

// GenerateState создаёт одноразовый state-токен и кладёт его в Redis (TTL 10 мин).
func (s *OAuthService) GenerateState(ctx context.Context) (string, error) {
	state := uuid.New().String()
	if err := s.redis.Set(ctx, oauthStateKey(state), "1", oauthStateTTL).Err(); err != nil {
		return "", fmt.Errorf("failed to save oauth state: %w", err)
	}
	return state, nil
}

// ValidateState проверяет state и удаляет его из Redis (одноразовый).
func (s *OAuthService) ValidateState(ctx context.Context, state string) error {
	deleted, err := s.redis.Del(ctx, oauthStateKey(state)).Result()
	if err != nil {
		return fmt.Errorf("failed to validate oauth state: %w", err)
	}
	if deleted == 0 {
		return fmt.Errorf("invalid or expired oauth state")
	}
	return nil
}

// ─────────────────────────────────────────────
// Авторизация — найти или создать пользователя
// ─────────────────────────────────────────────

// FindOrCreate находит или создаёт пользователя по данным от OAuth-провайдера.
//
//  1. Ищем по (provider, providerUserID) → существующий аккаунт.
//  2. Ищем по email → привязываем провайдера к существующему пользователю.
//  3. Создаём нового пользователя без пароля + запись oauth_accounts.
func (s *OAuthService) FindOrCreate(
	ctx context.Context,
	provider, providerUserID, email, name string,
) (*models.User, error) {
	s.log.Infof("OAuth FindOrCreate: provider=%s email=%s", provider, email)

	// 1. По провайдеру
	user, err := s.oauthRepo.FindUserByProvider(ctx, provider, providerUserID)
	if err == nil {
		return user, nil
	}
	if err != sql.ErrNoRows {
		return nil, fmt.Errorf("failed to find user by provider: %w", err)
	}

	// 2. По email — привязываем провайдера
	user, err = s.oauthRepo.FindUserByEmail(ctx, email)
	if err == nil {
		acc := &models.OAuthAccount{UserID: user.ID, Provider: provider, ProviderUserID: providerUserID}
		if err := s.oauthRepo.CreateOAuthAccount(ctx, acc); err != nil {
			return nil, fmt.Errorf("failed to link oauth account: %w", err)
		}
		s.log.Infof("OAuth: linked provider %s to existing user ID=%d", provider, user.ID)
		return user, nil
	}
	if err != sql.ErrNoRows {
		return nil, fmt.Errorf("failed to find user by email: %w", err)
	}

	// 3. Новый пользователь
	s.log.Infof("OAuth: creating new user email=%s provider=%s", email, provider)
	newUser := &models.User{Email: email, Name: name, Role: "user", CreatedAt: time.Now()}
	if err := s.userRepo.CreateUserOAuth(ctx, newUser); err != nil {
		return nil, fmt.Errorf("failed to create oauth user: %w", err)
	}

	acc := &models.OAuthAccount{UserID: newUser.ID, Provider: provider, ProviderUserID: providerUserID}
	if err := s.oauthRepo.CreateOAuthAccount(ctx, acc); err != nil {
		return nil, fmt.Errorf("failed to create oauth account: %w", err)
	}

	s.log.Infof("OAuth: new user created ID=%d", newUser.ID)
	return newUser, nil
}

// ─────────────────────────────────────────────
// Управление привязанными провайдерами
// ─────────────────────────────────────────────

// GetLinkedProviders возвращает список OAuth-провайдеров, привязанных к пользователю.
func (s *OAuthService) GetLinkedProviders(ctx context.Context, userID int) ([]*models.OAuthAccount, error) {
	accounts, err := s.oauthRepo.ListUserProviders(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to list providers: %w", err)
	}
	return accounts, nil
}

// UnlinkProvider отвязывает OAuth-провайдера от пользователя.
//
// Запрещает отвязку если:
//   - у пользователя нет пароля И это последний провайдер (потеряет доступ к аккаунту).
func (s *OAuthService) UnlinkProvider(ctx context.Context, userID int, provider string) error {
	s.log.Infof("UnlinkProvider: userID=%d provider=%s", userID, provider)

	hasPassword, err := s.oauthRepo.UserHasPassword(ctx, userID)
	if err != nil {
		return fmt.Errorf("failed to check user password: %w", err)
	}

	if !hasPassword {
		count, err := s.oauthRepo.CountUserProviders(ctx, userID)
		if err != nil {
			return fmt.Errorf("failed to count providers: %w", err)
		}
		if count <= 1 {
			return fmt.Errorf("cannot unlink the only login method: set a password first")
		}
	}

	if err := s.oauthRepo.UnlinkProvider(ctx, userID, provider); err != nil {
		if err == sql.ErrNoRows {
			return fmt.Errorf("provider %s is not linked to this account", provider)
		}
		return fmt.Errorf("failed to unlink provider: %w", err)
	}

	s.log.Infof("UnlinkProvider: successfully unlinked provider=%s from userID=%d", provider, userID)
	return nil
}

// UserHasPassword проверяет, установлен ли пароль у пользователя.
// Используется в handler перед вызовом SetPassword.
func (s *OAuthService) UserHasPassword(ctx context.Context, userID int) (bool, error) {
	return s.oauthRepo.UserHasPassword(ctx, userID)
}

func oauthStateKey(state string) string {
	return "oauth:state:" + state
}
