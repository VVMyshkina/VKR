package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/lib/pq"
	"github.com/redis/go-redis/v9"
	"petelka/internal/models"
)

// ProductRepository управляет доступом к данным товаров в базе данных и кэше.
type ProductRepository struct {
	db    *sql.DB
	redis *redis.Client
}

// NewProductRepository создаёт новый репозиторий для товаров.
func NewProductRepository(db *sql.DB, redis *redis.Client) *ProductRepository {
	return &ProductRepository{db: db, redis: redis}
}

// CreateProduct создаёт новый товар в базе данных.
func (r *ProductRepository) CreateProduct(ctx context.Context, product *models.Product) error {
	query := `INSERT INTO products (
	            name, description, price, category_id, images, type, composition, country_of_origin,
	            length_in_100g, size, garment_length, color, slug, seo_title, seo_description, image_alt
	          )
	          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
	          RETURNING id, TO_CHAR(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`
	err := r.db.QueryRowContext(ctx, query,
		product.Name,
		product.Description,
		product.Price,
		product.CategoryID,
		pq.Array(product.Images),
		product.Type,
		product.Composition,
		product.CountryOfOrigin,
		product.LengthIn100g,
		product.Size,
		product.GarmentLength,
		product.Color,
		product.Slug,
		product.SEOTitle,
		product.SEODescription,
		product.ImageAlt,
	).Scan(&product.ID, &product.UpdatedAt)
	if err != nil {
		return err
	}
	return nil
}

// GetProduct получает товар по ID, используя кэш Redis.
func (r *ProductRepository) GetProduct(ctx context.Context, id int) (*models.Product, error) {
	cacheKey := fmt.Sprintf("product:%d", id)
	var product models.Product

	// Попытка получить данные из кэша
	cached, err := r.redis.Get(ctx, cacheKey).Result()
	if err == nil {
		if err := json.Unmarshal([]byte(cached), &product); err == nil {
			return &product, nil
		}
	}

	// Если в кэше нет, получаем из БД
	query := `SELECT id, name, description, price, category_id, images, type, composition, country_of_origin, length_in_100g,
	          size, garment_length, color, COALESCE(slug, ''), COALESCE(seo_title, ''), COALESCE(seo_description, ''),
	          COALESCE(image_alt, ''), TO_CHAR(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	          FROM products WHERE id = $1`
	err = r.db.QueryRowContext(ctx, query, id).Scan(
		&product.ID,
		&product.Name,
		&product.Description,
		&product.Price,
		&product.CategoryID,
		pq.Array(&product.Images),
		&product.Type,
		&product.Composition,
		&product.CountryOfOrigin,
		&product.LengthIn100g,
		&product.Size,
		&product.GarmentLength,
		&product.Color,
		&product.Slug,
		&product.SEOTitle,
		&product.SEODescription,
		&product.ImageAlt,
		&product.UpdatedAt,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, sql.ErrNoRows
		}
		return nil, err
	}

	// Сохраняем в кэш
	data, err := json.Marshal(product)
	if err == nil {
		r.redis.Set(ctx, cacheKey, data, 10*time.Minute)
	}
	return &product, nil
}

// ListProducts получает список всех товаров.
func (r *ProductRepository) ListProducts(ctx context.Context) ([]*models.Product, error) {
	query := `SELECT id, name, description, price, category_id, images, type, composition, country_of_origin, length_in_100g,
	          size, garment_length, color, COALESCE(slug, ''), COALESCE(seo_title, ''), COALESCE(seo_description, ''),
	          COALESCE(image_alt, ''), TO_CHAR(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	          FROM products`
	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var products []*models.Product
	for rows.Next() {
		var p models.Product
		if err := rows.Scan(
			&p.ID,
			&p.Name,
			&p.Description,
			&p.Price,
			&p.CategoryID,
			pq.Array(&p.Images),
			&p.Type,
			&p.Composition,
			&p.CountryOfOrigin,
			&p.LengthIn100g,
			&p.Size,
			&p.GarmentLength,
			&p.Color,
			&p.Slug,
			&p.SEOTitle,
			&p.SEODescription,
			&p.ImageAlt,
			&p.UpdatedAt,
		); err != nil {
			return nil, err
		}
		products = append(products, &p)
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}
	return products, nil
}

// SearchProducts выполняет поиск товаров с фильтрацией и пагинацией.
func (r *ProductRepository) SearchProducts(
	ctx context.Context,
	name, productType string,
	categoryID int,
	color string,
	page, limit int,
) ([]*models.Product, int, error) {

	var conditions []string
	var args []interface{}
	var countQueryArgs []interface{}
	argIndex := 1

	if name != "" {
		conditions = append(conditions, fmt.Sprintf("LOWER(name) LIKE $%d", argIndex))
		args = append(args, "%"+strings.ToLower(name)+"%")
		countQueryArgs = append(countQueryArgs, "%"+strings.ToLower(name)+"%")
		argIndex++
	}
	if productType != "" {
		conditions = append(conditions, fmt.Sprintf("type = $%d", argIndex))
		args = append(args, productType)
		countQueryArgs = append(countQueryArgs, productType)
		argIndex++
	}
	if categoryID > 0 {
		conditions = append(conditions, fmt.Sprintf("category_id = $%d", argIndex))
		args = append(args, categoryID)
		countQueryArgs = append(countQueryArgs, categoryID)
		argIndex++
	}
	if color != "" {
		conditions = append(conditions, fmt.Sprintf("LOWER(color) LIKE $%d", argIndex))
		args = append(args, "%"+strings.ToLower(color)+"%")
		countQueryArgs = append(countQueryArgs, "%"+strings.ToLower(color)+"%")
		argIndex++
	}

	query := `SELECT id, name, description, price, category_id, images, type, composition, country_of_origin, length_in_100g,
	          size, garment_length, color, COALESCE(slug, ''), COALESCE(seo_title, ''), COALESCE(seo_description, ''),
	          COALESCE(image_alt, ''), TO_CHAR(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	          FROM products`
	countQuery := `SELECT COUNT(*) FROM products`

	if len(conditions) > 0 {
		where := " WHERE " + strings.Join(conditions, " AND ")
		query += where
		countQuery += where
	}

	if limit <= 0 {
		limit = 10
	}
	if page <= 0 {
		page = 1
	}
	offset := (page - 1) * limit

	query += fmt.Sprintf(" ORDER BY id LIMIT $%d OFFSET $%d", argIndex, argIndex+1)
	args = append(args, limit, offset)

	var totalCount int
	if err := r.db.QueryRowContext(ctx, countQuery, countQueryArgs...).Scan(&totalCount); err != nil {
		return nil, 0, err
	}

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var products []*models.Product
	for rows.Next() {
		var p models.Product
		if err := rows.Scan(
			&p.ID, &p.Name, &p.Description, &p.Price,
			&p.CategoryID, pq.Array(&p.Images), &p.Type, &p.Composition,
			&p.CountryOfOrigin, &p.LengthIn100g, &p.Size,
			&p.GarmentLength, &p.Color, &p.Slug, &p.SEOTitle, &p.SEODescription,
			&p.ImageAlt, &p.UpdatedAt,
		); err != nil {
			return nil, 0, err
		}
		products = append(products, &p)
	}

	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	return products, totalCount, nil
}

// UpdateProduct обновляет существующий товар.
func (r *ProductRepository) UpdateProduct(ctx context.Context, product *models.Product) error {
	query := `UPDATE products SET name = $1, description = $2, price = $3, category_id = $4, images = $5, type = $6,
	          composition = $7, country_of_origin = $8, length_in_100g = $9, size = $10, garment_length = $11, color = $12,
	          slug = $13, seo_title = $14, seo_description = $15, image_alt = $16, updated_at = CURRENT_TIMESTAMP
	          WHERE id = $17`
	result, err := r.db.ExecContext(ctx, query,
		product.Name,
		product.Description,
		product.Price,
		product.CategoryID,
		pq.Array(product.Images),
		product.Type,
		product.Composition,
		product.CountryOfOrigin,
		product.LengthIn100g,
		product.Size,
		product.GarmentLength,
		product.Color,
		product.Slug,
		product.SEOTitle,
		product.SEODescription,
		product.ImageAlt,
		product.ID,
	)
	if err != nil {
		return err
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return sql.ErrNoRows
	}

	cacheKey := fmt.Sprintf("product:%d", product.ID)
	r.redis.Del(ctx, cacheKey)

	return nil
}

// DeleteProduct удаляет товар по ID.
func (r *ProductRepository) DeleteProduct(ctx context.Context, id int) error {
	query := `DELETE FROM products WHERE id = $1`
	result, err := r.db.ExecContext(ctx, query, id)
	if err != nil {
		return err
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return sql.ErrNoRows
	}

	cacheKey := fmt.Sprintf("product:%d", id)
	r.redis.Del(ctx, cacheKey)

	return nil
}
