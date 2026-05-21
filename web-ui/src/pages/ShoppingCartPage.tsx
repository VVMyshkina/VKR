import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useCart } from '../contexts/CartContext.tsx';
import '../styles/ShoppingCart.css';
import ResponsiveImage from '../components/ResponsiveImage';
import { PageSeo } from '../shared/seo/PageSeo';
import { useToast } from '../shared/ui/ToastProvider';
import StatusState from '../components/feedback/StatusState';

const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('ru-RU', {
        style: 'currency',
        currency: 'RUB',
        minimumFractionDigits: 0,
    }).format(amount);

/*
const ShoppingCartPage: React.FC = () => {
    const navigate = useNavigate();
    const { token } = useAuth();
    const { cart, error, isLoading, removeItem, updateItemQuantity, clearCart, checkoutCart } = useCart();
    const [selectedItems, setSelectedItems] = useState<Record<number, boolean>>({});
    const [statusMessage, setStatusMessage] = useState<string | null>(null);

    useEffect(() => {
        setSelectedItems((prev) => {
            const nextState: Record<number, boolean> = {};
            cart.items.forEach((item) => {
                nextState[item.product_id] = prev[item.product_id] ?? true;
            });
            return nextState;
        });
    }, [cart.items]);

    const imageQueries = useQueries({
        queries: cart.items.map((item) => {
            const imageId = item.product?.images?.[0];

            return {
                queryKey: ['cartImage', item.product_id, imageId],
                queryFn: async () => {
                    if (!imageId) {
                        return null;
                    }

                    if (imageId.startsWith('http') || imageId.startsWith('data:')) {
                        return imageId;
                    }

                    const response = await $host_photo.get(`/${imageId}`);
                    return response.data as string;
                },
                enabled: Boolean(imageId),
                staleTime: 5 * 60 * 1000,
                gcTime: 30 * 60 * 1000,
            };
        }),
    });

    const cartItems = cart.items.map((item, index) => ({
        ...item,
        id: item.product_id,
        name: item.product?.name ?? `РўРѕРІР°СЂ #${item.product_id}`,
        price: item.product?.price ?? 0,
        imageUrl: imageQueries[index]?.data ?? imagePlaceholder,
        selected: selectedItems[item.product_id] ?? true,
    }));

    const totalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0);
    const total = cart.total || cart.items.reduce((sum, item) => sum + (item.product?.price ?? 0) * item.quantity, 0);
    const areAllSelected = cartItems.length > 0 && cartItems.every((item) => item.selected);
    const hasSelectedItems = cartItems.some((item) => item.selected);

    const toggleSelect = (productId: number) => {
        setSelectedItems((prev) => ({
            ...prev,
            [productId]: !prev[productId],
        }));
    };

    const toggleSelectAll = () => {
        const nextSelected = !areAllSelected;
        setSelectedItems(
            cartItems.reduce<Record<number, boolean>>((acc, item) => {
                acc[item.product_id] = nextSelected;
                return acc;
            }, {})
        );
    };

    const handleQuantityChange = async (productId: number, nextQuantity: number) => {
        setStatusMessage(null);

        try {
            if (nextQuantity <= 0) {
                await removeItem(productId);
                return;
            }

            await updateItemQuantity(productId, nextQuantity);
        } catch (nextError) {
            console.error('РќРµ СѓРґР°Р»РѕСЃСЊ РѕР±РЅРѕРІРёС‚СЊ РєРѕР»РёС‡РµСЃС‚РІРѕ:', nextError);
            setStatusMessage('РќРµ СѓРґР°Р»РѕСЃСЊ РѕР±РЅРѕРІРёС‚СЊ РєРѕР»РёС‡РµСЃС‚РІРѕ С‚РѕРІР°СЂР°.');
        }
    };

    const handleDeleteSelected = async () => {
        setStatusMessage(null);

        try {
            await Promise.all(
                cartItems
                    .filter((item) => item.selected)
                    .map((item) => removeItem(item.product_id))
            );
        } catch (nextError) {
            console.error('РќРµ СѓРґР°Р»РѕСЃСЊ СѓРґР°Р»РёС‚СЊ РІС‹Р±СЂР°РЅРЅС‹Рµ С‚РѕРІР°СЂС‹:', nextError);
            setStatusMessage('РќРµ СѓРґР°Р»РѕСЃСЊ СѓРґР°Р»РёС‚СЊ РІС‹Р±СЂР°РЅРЅС‹Рµ С‚РѕРІР°СЂС‹.');
        }
    };

    const handleCheckout = async () => {
        setStatusMessage(null);

        if (!token) {
            navigate('/login');
            return;
        }

        try {
            const order = await checkoutCart();
            setStatusMessage(`Р—Р°РєР°Р· #${order.id} РѕС„РѕСЂРјР»РµРЅ.`);
        } catch (nextError) {
            console.error('РќРµ СѓРґР°Р»РѕСЃСЊ РѕС„РѕСЂРјРёС‚СЊ Р·Р°РєР°Р·:', nextError);
            setStatusMessage('РќРµ СѓРґР°Р»РѕСЃСЊ РѕС„РѕСЂРјРёС‚СЊ Р·Р°РєР°Р·.');
        }
    };

    if (!token) {
        return (
            <div className="cart-container">
                <div className="cart-empty">
                    <p className="cart-empty-text">Р§С‚РѕР±С‹ РїРѕР»СЊР·РѕРІР°С‚СЊСЃСЏ РєРѕСЂР·РёРЅРѕР№, СЃРЅР°С‡Р°Р»Р° РІРѕР№РґРёС‚Рµ РІ Р°РєРєР°СѓРЅС‚.</p>
                    <Link to="/login" className="cart-shop-button">
                        РџРµСЂРµР№С‚Рё РєРѕ РІС…РѕРґСѓ
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="cart-container">
            <div className="cart-header">
                <div>
                    <h1 className="cart-title">
                        РљРѕСЂР·РёРЅР°
                        <span className="cart-item-count">{totalItems} С€С‚</span>
                    </h1>
                </div>
                <Link to="/" className="cart-continue-shopping">
                    РџСЂРѕРґРѕР»Р¶РёС‚СЊ РїРѕРєСѓРїРєРё
                </Link>
            </div>

            {(statusMessage || error) && (
                <p className="cart-status-message">{statusMessage || error}</p>
            )}

            {isLoading && cartItems.length === 0 ? (
                <div className="cart-empty">
                    <p className="cart-empty-text">Р—Р°РіСЂСѓР¶Р°РµРј РєРѕСЂР·РёРЅСѓ...</p>
                </div>
            ) : cartItems.length === 0 ? (
                <div className="cart-empty">
                    <p className="cart-empty-text">Р’Р°С€Р° РєРѕСЂР·РёРЅР° РїСѓСЃС‚Р°.</p>
                    <Link to="/" className="cart-shop-button">
                        РџРµСЂРµР№С‚Рё Рє РїРѕРєСѓРїРєР°Рј
                    </Link>
                </div>
            ) : (
                <>
                    <div className="cart-actions-top">
                        <label className="cart-select-all">
                            <input type="checkbox" checked={areAllSelected} onChange={toggleSelectAll} />
                            Р’С‹Р±СЂР°С‚СЊ РІСЃРµ
                        </label>
                        <div className="cart-action-buttons">
                            {hasSelectedItems && (
                                <button className="cart-delete-selected" onClick={() => void handleDeleteSelected()}>
                                    РЈРґР°Р»РёС‚СЊ РІС‹Р±СЂР°РЅРЅРѕРµ
                                </button>
                            )}
                            <button className="cart-delete-selected" onClick={() => void clearCart()}>
                                РћС‡РёСЃС‚РёС‚СЊ РєРѕСЂР·РёРЅСѓ
                            </button>
                        </div>
                    </div>

                    <div className="cart-layout">
                        <div className="cart-items-list">
                            {cartItems.map((item) => (
                                <div key={item.id} className="cart-item">
                                    <input
                                        type="checkbox"
                                        className="cart-item-checkbox"
                                        checked={item.selected}
                                        onChange={() => toggleSelect(item.product_id)}
                                    />
                                    <img src={item.imageUrl} alt={item.name} className="cart-item-image" />
                                    <div className="cart-item-info">
                                        <h2 className="cart-item-name">{item.name}</h2>
                                        <p className="cart-item-price">{formatCurrency(item.price)}</p>
                                    </div>
                                    <div className="cart-quantity-control">
                                        <button
                                            onClick={() => void handleQuantityChange(item.product_id, item.quantity - 1)}
                                            className="cart-quantity-button"
                                        >
                                            -
                                        </button>
                                        <span className="cart-quantity">{item.quantity}</span>
                                        <button
                                            onClick={() => void handleQuantityChange(item.product_id, item.quantity + 1)}
                                            className="cart-quantity-button"
                                        >
                                            +
                                        </button>
                                    </div>
                                    <p className="cart-item-total">{formatCurrency(item.price * item.quantity)}</p>
                                    <button
                                        className="cart-remove-button"
                                        onClick={() => void removeItem(item.product_id)}
                                        aria-label={`РЈРґР°Р»РёС‚СЊ ${item.name}`}
                                    >
                                        Г—
                                    </button>
                                </div>
                            ))}
                        </div>

                        <div className="order-summary">
                            <h2 className="summary-title">РЎСѓРјРјР° Р·Р°РєР°Р·Р°</h2>
                            <div className="summary-row">
                                <span>РўРѕРІР°СЂРѕРІ: {totalItems} С€С‚</span>
                                <span>{formatCurrency(total)}</span>
                            </div>
                            <div className="summary-row">
                                <span>Р”РѕСЃС‚Р°РІРєР°</span>
                                <span>РџРѕ РґРѕРіРѕРІРѕСЂРµРЅРЅРѕСЃС‚Рё</span>
                            </div>
                            <div className="summary-row summary-total">
                                <span>РС‚РѕРіРѕ</span>
                                <span>{formatCurrency(total)}</span>
                            </div>
                            <button className="cart-checkout-button" onClick={() => void handleCheckout()}>
                                РћС„РѕСЂРјРёС‚СЊ Р·Р°РєР°Р·
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default ShoppingCartPage;
*/

const ShoppingCartPage: React.FC = () => {
    const navigate = useNavigate();
    const { token } = useAuth();
    const { pushToast } = useToast();
    const { cart, error, isLoading, removeItem, updateItemQuantity, clearCart, checkoutCart } = useCart();
    const [selectedItems, setSelectedItems] = useState<Record<number, boolean>>({});

    useEffect(() => {
        setSelectedItems((prev) => {
            const nextState: Record<number, boolean> = {};
            cart.items.forEach((item) => {
                nextState[item.product_id] = prev[item.product_id] ?? true;
            });
            return nextState;
        });
    }, [cart.items]);

    const cartItems = cart.items.map((item) => ({
        ...item,
        id: item.product_id,
        name: item.product?.name ?? `Item #${item.product_id}`,
        price: item.product?.price ?? 0,
        imageId: item.product?.images?.[0] ?? null,
        imageAlt: item.product?.image_alt || item.product?.name || `Item ${item.product_id}`,
        selected: selectedItems[item.product_id] ?? true,
    }));

    const totalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0);
    const total = cart.total || cart.items.reduce((sum, item) => sum + (item.product?.price ?? 0) * item.quantity, 0);
    const areAllSelected = cartItems.length > 0 && cartItems.every((item) => item.selected);
    const hasSelectedItems = cartItems.some((item) => item.selected);

    const toggleSelect = (productId: number) => {
        setSelectedItems((prev) => ({
            ...prev,
            [productId]: !prev[productId],
        }));
    };

    const toggleSelectAll = () => {
        const nextSelected = !areAllSelected;
        setSelectedItems(
            cartItems.reduce<Record<number, boolean>>((acc, item) => {
                acc[item.product_id] = nextSelected;
                return acc;
            }, {})
        );
    };

    const handleQuantityChange = async (productId: number, nextQuantity: number) => {
        try {
            if (nextQuantity <= 0) {
                await removeItem(productId);
                return;
            }

            await updateItemQuantity(productId, nextQuantity);
        } catch {
            pushToast({ kind: 'error', message: 'Failed to update the cart item quantity.' });
        }
    };

    const handleDeleteSelected = async () => {
        try {
            await Promise.all(
                cartItems.filter((item) => item.selected).map((item) => removeItem(item.product_id))
            );
        } catch {
            pushToast({ kind: 'error', message: 'Failed to delete selected cart items.' });
        }
    };

    const handleCheckout = async () => {
        if (!token) {
            navigate('/login');
            return;
        }

        try {
            const order = await checkoutCart();
            pushToast({ kind: 'success', message: `Order #${order.id} has been created.` });
        } catch {
            pushToast({ kind: 'error', message: 'Failed to create the order.' });
        }
    };

    if (!token) {
        return (
            <div className="cart-container">
                <PageSeo title="Cart" description="Sign in to access your Petelka cart." path="/cart" robots="noindex,nofollow" />
                <div className="cart-empty">
                    <p className="cart-empty-text">Sign in to use your cart.</p>
                    <Link to="/login" className="cart-shop-button">
                        Go to login
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="cart-container">
            <PageSeo title="Cart" description="Manage your Petelka cart." path="/cart" robots="noindex,nofollow" />

            <div className="cart-header">
                <div>
                    <h1 className="cart-title">
                        Cart
                        <span className="cart-item-count">{totalItems} pcs</span>
                    </h1>
                </div>
                <Link to="/" className="cart-continue-shopping">
                    Continue shopping
                </Link>
            </div>

            {error ? <StatusState title={error} tone="error" /> : null}

            {isLoading && cartItems.length === 0 ? (
                <div className="cart-empty">
                    <p className="cart-empty-text">Loading your cart...</p>
                </div>
            ) : cartItems.length === 0 ? (
                <div className="cart-empty">
                    <p className="cart-empty-text">Your cart is empty.</p>
                    <Link to="/" className="cart-shop-button">
                        Go shopping
                    </Link>
                </div>
            ) : (
                <>
                    <div className="cart-actions-top">
                        <label className="cart-select-all">
                            <input type="checkbox" checked={areAllSelected} onChange={toggleSelectAll} />
                            Select all
                        </label>
                        <div className="cart-action-buttons">
                            {hasSelectedItems ? (
                                <button className="cart-delete-selected" onClick={() => void handleDeleteSelected()}>
                                    Delete selected
                                </button>
                            ) : null}
                            <button className="cart-delete-selected" onClick={() => void clearCart()}>
                                Clear cart
                            </button>
                        </div>
                    </div>

                    <div className="cart-layout">
                        <div className="cart-items-list">
                            {cartItems.map((item) => (
                                <div key={item.id} className="cart-item">
                                    <input
                                        type="checkbox"
                                        className="cart-item-checkbox"
                                        checked={item.selected}
                                        onChange={() => toggleSelect(item.product_id)}
                                    />
                                    <ResponsiveImage
                                        objectName={item.imageId}
                                        alt={item.imageAlt}
                                        preset="thumb"
                                        className="cart-item-image"
                                    />
                                    <div className="cart-item-info">
                                        <h2 className="cart-item-name">{item.name}</h2>
                                        <p className="cart-item-price">{formatCurrency(item.price)}</p>
                                    </div>
                                    <div className="cart-quantity-control">
                                        <button
                                            onClick={() => void handleQuantityChange(item.product_id, item.quantity - 1)}
                                            className="cart-quantity-button"
                                        >
                                            -
                                        </button>
                                        <span className="cart-quantity">{item.quantity}</span>
                                        <button
                                            onClick={() => void handleQuantityChange(item.product_id, item.quantity + 1)}
                                            className="cart-quantity-button"
                                        >
                                            +
                                        </button>
                                    </div>
                                    <p className="cart-item-total">{formatCurrency(item.price * item.quantity)}</p>
                                    <button
                                        className="cart-remove-button"
                                        onClick={() => void removeItem(item.product_id)}
                                        aria-label={`Delete ${item.name}`}
                                    >
                                        x
                                    </button>
                                </div>
                            ))}
                        </div>

                        <div className="order-summary">
                            <h2 className="summary-title">Order total</h2>
                            <div className="summary-row">
                                <span>Items: {totalItems} pcs</span>
                                <span>{formatCurrency(total)}</span>
                            </div>
                            <div className="summary-row">
                                <span>Delivery</span>
                                <span>By agreement</span>
                            </div>
                            <div className="summary-row summary-total">
                                <span>Total</span>
                                <span>{formatCurrency(total)}</span>
                            </div>
                            <button className="cart-checkout-button" onClick={() => void handleCheckout()}>
                                Place order
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default ShoppingCartPage;

