package service

import (
	"context"
	"fmt"
	"time"

	"petelka/internal/logger"
	"petelka/internal/models"
	"petelka/internal/repository"
)

// CartService предоставляет бизнес-логику для корзины пользователя.
type CartService struct {
	cartRepo    *repository.CartRepository
	productRepo *repository.ProductRepository
	orderRepo   *repository.OrderRepository
	log         *logger.Logger
}

// NewCartService создаёт новый сервис корзины.
func NewCartService(
	cartRepo *repository.CartRepository,
	productRepo *repository.ProductRepository,
	orderRepo *repository.OrderRepository,
	log *logger.Logger,
) *CartService {
	return &CartService{
		cartRepo:    cartRepo,
		productRepo: productRepo,
		orderRepo:   orderRepo,
		log:         log,
	}
}

// GetCart возвращает корзину пользователя с информацией о товарах и итоговой суммой.
func (s *CartService) GetCart(ctx context.Context, userID int) (*models.Cart, error) {
	s.log.Infof("Getting cart for user ID: %d", userID)

	items, err := s.cartRepo.GetItems(ctx, userID)
	if err != nil {
		s.log.Errorf("Failed to get cart items for user ID %d: %v", userID, err)
		return nil, fmt.Errorf("failed to get cart: %w", err)
	}

	cart := &models.Cart{Items: items}
	var total float64
	for _, item := range items {
		product, err := s.productRepo.GetProduct(ctx, item.ProductID)
		if err != nil {
			s.log.Warningf("Product %d not found for cart item, skipping: %v", item.ProductID, err)
			continue
		}
		item.Product = product
		total += product.Price * float64(item.Quantity)
	}
	cart.Total = total
	return cart, nil
}

// AddItem добавляет товар в корзину. Если товар уже есть — увеличивает количество.
func (s *CartService) AddItem(ctx context.Context, userID, productID, quantity int) error {
	s.log.Infof("Adding product %d (qty %d) to cart for user %d", productID, quantity, userID)

	if quantity <= 0 {
		return fmt.Errorf("quantity must be greater than 0")
	}

	items, err := s.cartRepo.GetItems(ctx, userID)
	if err != nil {
		return fmt.Errorf("failed to get cart: %w", err)
	}

	for _, item := range items {
		if item.ProductID == productID {
			item.Quantity += quantity
			return s.cartRepo.SaveItems(ctx, userID, items)
		}
	}

	items = append(items, &models.CartItem{ProductID: productID, Quantity: quantity})
	return s.cartRepo.SaveItems(ctx, userID, items)
}

// UpdateItem устанавливает точное количество товара в корзине. При quantity <= 0 удаляет товар.
func (s *CartService) UpdateItem(ctx context.Context, userID, productID, quantity int) error {
	s.log.Infof("Updating product %d to qty %d in cart for user %d", productID, quantity, userID)

	if quantity <= 0 {
		return s.RemoveItem(ctx, userID, productID)
	}

	items, err := s.cartRepo.GetItems(ctx, userID)
	if err != nil {
		return fmt.Errorf("failed to get cart: %w", err)
	}

	for _, item := range items {
		if item.ProductID == productID {
			item.Quantity = quantity
			return s.cartRepo.SaveItems(ctx, userID, items)
		}
	}

	return fmt.Errorf("product not found in cart")
}

// RemoveItem удаляет товар из корзины.
func (s *CartService) RemoveItem(ctx context.Context, userID, productID int) error {
	s.log.Infof("Removing product %d from cart for user %d", productID, userID)

	items, err := s.cartRepo.GetItems(ctx, userID)
	if err != nil {
		return fmt.Errorf("failed to get cart: %w", err)
	}

	filtered := items[:0]
	for _, item := range items {
		if item.ProductID != productID {
			filtered = append(filtered, item)
		}
	}

	return s.cartRepo.SaveItems(ctx, userID, filtered)
}

// ClearCart очищает корзину пользователя.
func (s *CartService) ClearCart(ctx context.Context, userID int) error {
	s.log.Infof("Clearing cart for user %d", userID)
	return s.cartRepo.ClearItems(ctx, userID)
}

// Checkout создаёт заказ из текущей корзины и очищает её.
func (s *CartService) Checkout(ctx context.Context, userID int) (*models.Order, error) {
	s.log.Infof("Checking out cart for user %d", userID)

	items, err := s.cartRepo.GetItems(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get cart: %w", err)
	}
	if len(items) == 0 {
		return nil, fmt.Errorf("cart is empty")
	}

	type enriched struct {
		item  *models.CartItem
		price float64
	}
	var enrichedItems []enriched
	var total float64

	for _, item := range items {
		product, err := s.productRepo.GetProduct(ctx, item.ProductID)
		if err != nil {
			return nil, fmt.Errorf("product %d not found: %w", item.ProductID, err)
		}
		total += product.Price * float64(item.Quantity)
		enrichedItems = append(enrichedItems, enriched{item: item, price: product.Price})
	}

	order := &models.Order{
		UserID:    userID,
		Total:     total,
		Status:    "pending",
		CreatedAt: time.Now(),
	}
	if err := s.orderRepo.CreateOrder(ctx, order); err != nil {
		return nil, fmt.Errorf("failed to create order: %w", err)
	}

	for _, e := range enrichedItems {
		orderItem := &models.OrderItem{
			OrderID:   order.ID,
			ProductID: e.item.ProductID,
			Quantity:  e.item.Quantity,
			Price:     e.price,
		}
		if err := s.orderRepo.CreateOrderItem(ctx, orderItem); err != nil {
			s.log.Errorf("Failed to create order item for product %d: %v", e.item.ProductID, err)
			return nil, fmt.Errorf("failed to create order item: %w", err)
		}
	}

	if err := s.cartRepo.ClearItems(ctx, userID); err != nil {
		s.log.Warningf("Failed to clear cart after checkout for user %d: %v", userID, err)
	}

	s.log.Infof("Successfully checked out cart for user %d, order ID: %d", userID, order.ID)
	return order, nil
}
