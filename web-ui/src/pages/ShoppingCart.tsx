import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import '../styles/ShoppingCart.css';
import im1 from "../assets/hat.jpg";
import im2 from "../assets/scarf.jpg"

interface CartItem {
    id: number;
    name: string;
    price: number;
    imageUrl: string;
    quantity: number;
    selected: boolean;
}

const ShoppingCart: React.FC = () => {
    const [cartItems, setCartItems] = useState<CartItem[]>([
        { id: 1, name: 'Мягкий шарф из мериноса', price: 2500, imageUrl: im2, quantity: 1, selected: false },
        { id: 2, name: 'Шапка бини из альпаки', price: 1800, imageUrl: im1, quantity: 2, selected: false },
    ]);

    // Функция для форматирования чисел в валюту
    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('ru-RU', {
            style: 'currency',
            currency: 'RUB',
            minimumFractionDigits: 0
        }).format(amount);
    };

    const updateQuantity = (id: number, delta: number) => {
        setCartItems(prevItems =>
            prevItems.map(item =>
                item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item
            ).filter(item => item.quantity > 0)
        );
    };

    const removeItem = (id: number) => {
        setCartItems(prevItems => prevItems.filter(item => item.id !== id));
    };
    void removeItem;

    const toggleSelect = (id: number) => {
        setCartItems(prevItems =>
            prevItems.map(item =>
                item.id === id ? { ...item, selected: !item.selected } : item
            )
        );
    };

    const toggleSelectAll = () => {
        const allSelected = cartItems.every(item => item.selected);
        setCartItems(prevItems =>
            prevItems.map(item => ({ ...item, selected: !allSelected }))
        );
    };

    const deleteSelected = () => {
        setCartItems(prevItems => prevItems.filter(item => !item.selected));
    };

    const totalItems = cartItems.reduce((sum, item) => sum + item.quantity, 0);
    const total = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

    return (
        <div className="cart-container">
            <div className="cart-header">
                <div>
                    <h1 className="cart-title">
                        Корзина
                        <span className="cart-item-count">{totalItems} шт</span>
                    </h1>
                </div>
                <Link to="/" className="cart-continue-shopping">
                    Продолжить покупки
                </Link>
            </div>

            {cartItems.length === 0 ? (
                <div className="cart-empty">
                    <p className="cart-empty-text">Ваша корзина пуста.</p>
                    <Link to="/" className="cart-shop-button">
                        Перейти к покупкам
                    </Link>
                </div>
            ) : (
                <>
                    <div className="cart-actions-top">
                        <label className="cart-select-all">
                            <input
                                type="checkbox"
                                checked={cartItems.every(item => item.selected)}
                                onChange={toggleSelectAll}
                            />
                            Выбрать все
                        </label>
                        {cartItems.some(item => item.selected) && (
                            <button className="cart-delete-selected" onClick={deleteSelected}>
                                Удалить выбранное
                            </button>
                        )}
                    </div>

                    <div className="cart-layout">
                        {/* Колонка со списком товаров */}
                        <div className="cart-items-list">
                            {cartItems.map(item => (
                                <div key={item.id} className="cart-item">
                                    <input
                                        type="checkbox"
                                        className="cart-item-checkbox"
                                        checked={item.selected}
                                        onChange={() => toggleSelect(item.id)}
                                    />
                                    <img src={item.imageUrl} alt={item.name} className="cart-item-image" />
                                    <div className="cart-item-info">
                                        <h2 className="cart-item-name">{item.name}</h2>
                                    </div>
                                    <div className="cart-quantity-control">
                                        <button onClick={() => updateQuantity(item.id, -1)} className="cart-quantity-button">-</button>
                                        <span className="cart-quantity">{item.quantity}</span>
                                        <button onClick={() => updateQuantity(item.id, 1)} className="cart-quantity-button">+</button>
                                    </div>
                                    <p className="cart-item-total">
                                        {formatCurrency(item.price * item.quantity)}
                                    </p>
                                </div>
                            ))}
                        </div>

                        {/* Колонка с итоговой суммой */}
                        <div className="order-summary">
                            <h2 className="summary-title">Сумма заказа</h2>
                            <div className="summary-row">
                                <span>Товаров: {totalItems} шт</span>
                                <span>{formatCurrency(total)}</span>
                            </div>
                            <div className="summary-row">
                                <span>Скидки и акции</span>
                                <span>{formatCurrency(0)}</span>
                            </div>
                            <div className="summary-row summary-total">
                                <span>Итого</span>
                                <span>{formatCurrency(total)}</span>
                            </div>
                            <button className="cart-checkout-button">
                                Оформить заказ
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default ShoppingCart;
