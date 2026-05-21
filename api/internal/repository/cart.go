package repository

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
	"petelka/internal/models"
)

// CartRepository управляет корзиной пользователя в Redis.
type CartRepository struct {
	redis *redis.Client
}

// NewCartRepository создаёт новый репозиторий корзины.
func NewCartRepository(redis *redis.Client) *CartRepository {
	return &CartRepository{redis: redis}
}

func (r *CartRepository) cartKey(userID int) string {
	return fmt.Sprintf("cart:%d", userID)
}

// GetItems возвращает список позиций корзины пользователя.
func (r *CartRepository) GetItems(ctx context.Context, userID int) ([]*models.CartItem, error) {
	data, err := r.redis.Get(ctx, r.cartKey(userID)).Bytes()
	if err == redis.Nil {
		return []*models.CartItem{}, nil
	}
	if err != nil {
		return nil, err
	}

	var items []*models.CartItem
	if err := json.Unmarshal(data, &items); err != nil {
		return nil, err
	}
	return items, nil
}

// SaveItems сохраняет список позиций корзины пользователя (TTL 30 дней).
func (r *CartRepository) SaveItems(ctx context.Context, userID int, items []*models.CartItem) error {
	data, err := json.Marshal(items)
	if err != nil {
		return err
	}
	return r.redis.Set(ctx, r.cartKey(userID), data, 30*24*time.Hour).Err()
}

// ClearItems удаляет корзину пользователя.
func (r *CartRepository) ClearItems(ctx context.Context, userID int) error {
	return r.redis.Del(ctx, r.cartKey(userID)).Err()
}
