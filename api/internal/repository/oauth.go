package repository

import (
	"context"
	"database/sql"
	"time"

	"petelka/internal/models"
)

// OAuthRepository управляет OAuth-аккаунтами пользователей.
type OAuthRepository struct {
	db *sql.DB
}

// NewOAuthRepository создаёт новый репозиторий OAuth.
func NewOAuthRepository(db *sql.DB) *OAuthRepository {
	return &OAuthRepository{db: db}
}

// FindUserByProvider возвращает пользователя по провайдеру и ID у этого провайдера.
// Возвращает sql.ErrNoRows если аккаунт не найден.
func (r *OAuthRepository) FindUserByProvider(ctx context.Context, provider, providerUserID string) (*models.User, error) {
	query := `
		SELECT u.id, u.email, u.name, u.role, u.created_at
		FROM users u
		INNER JOIN oauth_accounts oa ON oa.user_id = u.id
		WHERE oa.provider = $1 AND oa.provider_user_id = $2`

	var u models.User
	err := r.db.QueryRowContext(ctx, query, provider, providerUserID).
		Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

// FindUserByEmail возвращает пользователя по email (без пароля).
// Возвращает sql.ErrNoRows если не найден.
func (r *OAuthRepository) FindUserByEmail(ctx context.Context, email string) (*models.User, error) {
	query := `SELECT id, email, name, role, created_at FROM users WHERE email = $1`
	var u models.User
	err := r.db.QueryRowContext(ctx, query, email).
		Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

// CreateOAuthAccount создаёт запись об OAuth-аккаунте для существующего пользователя.
func (r *OAuthRepository) CreateOAuthAccount(ctx context.Context, acc *models.OAuthAccount) error {
	query := `
		INSERT INTO oauth_accounts (user_id, provider, provider_user_id, created_at)
		VALUES ($1, $2, $3, $4)
		RETURNING id`
	return r.db.QueryRowContext(ctx, query, acc.UserID, acc.Provider, acc.ProviderUserID, time.Now()).
		Scan(&acc.ID)
}

// ListUserProviders возвращает все OAuth-провайдеры, привязанные к пользователю.
func (r *OAuthRepository) ListUserProviders(ctx context.Context, userID int) ([]*models.OAuthAccount, error) {
	query := `
		SELECT id, user_id, provider, provider_user_id, created_at
		FROM oauth_accounts
		WHERE user_id = $1
		ORDER BY created_at`

	rows, err := r.db.QueryContext(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var accounts []*models.OAuthAccount
	for rows.Next() {
		var a models.OAuthAccount
		if err := rows.Scan(&a.ID, &a.UserID, &a.Provider, &a.ProviderUserID, &a.CreatedAt); err != nil {
			return nil, err
		}
		accounts = append(accounts, &a)
	}
	return accounts, rows.Err()
}

// CountUserProviders возвращает количество OAuth-провайдеров, привязанных к пользователю.
func (r *OAuthRepository) CountUserProviders(ctx context.Context, userID int) (int, error) {
	var count int
	err := r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM oauth_accounts WHERE user_id = $1`, userID).
		Scan(&count)
	return count, err
}

// UnlinkProvider отвязывает конкретный OAuth-провайдер от пользователя.
// Возвращает sql.ErrNoRows если такой связки не было.
func (r *OAuthRepository) UnlinkProvider(ctx context.Context, userID int, provider string) error {
	result, err := r.db.ExecContext(ctx,
		`DELETE FROM oauth_accounts WHERE user_id = $1 AND provider = $2`,
		userID, provider,
	)
	if err != nil {
		return err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return sql.ErrNoRows
	}
	return nil
}

// UserHasPassword проверяет, установлен ли у пользователя пароль (не NULL и не пустая строка).
func (r *OAuthRepository) UserHasPassword(ctx context.Context, userID int) (bool, error) {
	var hasPassword bool
	err := r.db.QueryRowContext(ctx,
		`SELECT password IS NOT NULL AND password != '' FROM users WHERE id = $1`,
		userID,
	).Scan(&hasPassword)
	return hasPassword, err
}
