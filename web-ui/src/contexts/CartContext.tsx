/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useMemo } from 'react';
import type { Cart } from '../types/Cart';
import type { Order } from '../types/Order';
import { getStoredToken } from '../shared/auth/session';
import { getUserFacingErrorMessage } from '../shared/api/errors';
import { useCartQuery } from '../entities/cart/model/queries';
import {
    useAddCartItemMutation,
    useCheckoutCartMutation,
    useClearCartMutation,
    useRemoveCartItemMutation,
    useUpdateCartItemMutation,
} from '../entities/cart/model/mutations';

const emptyCart: Cart = {
    items: [],
    total: 0,
};

interface CartContextValue {
    cart: Cart;
    totalItems: number;
    isLoading: boolean;
    error: string | null;
    refreshCart: () => Promise<void>;
    addItem: (productId: number, quantity?: number) => Promise<void>;
    updateItemQuantity: (productId: number, quantity: number) => Promise<void>;
    removeItem: (productId: number) => Promise<void>;
    clearCart: () => Promise<void>;
    checkoutCart: () => Promise<Order>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

/*
export const CartProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
    const { token } = useAuth();
    const [cart, setCart] = useState<Cart>(emptyCart);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const refreshCart = async () => {
        if (!token) {
            setCart(emptyCart);
            setError(null);
            return;
        }

        setIsLoading(true);
        try {
            const nextCart = await getCart(token);
            setCart(nextCart ?? emptyCart);
            setError(null);
        } catch (nextError) {
            const message = nextError instanceof Error ? nextError.message : 'РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ РєРѕСЂР·РёРЅСѓ.';
            setError(message);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        void refreshCart();
    }, [token]);

    const requireToken = (): string => {
        if (!token) {
            throw new Error('AUTH_REQUIRED');
        }

        return token;
    };

    const addItem = async (productId: number, quantity = 1) => {
        const authToken = requireToken();
        await addCartItem(authToken, productId, quantity);
        await refreshCart();
    };

    const updateItemQuantity = async (productId: number, quantity: number) => {
        const authToken = requireToken();
        await updateCartItemQuantityRequest(authToken, productId, quantity);
        await refreshCart();
    };

    const removeItem = async (productId: number) => {
        const authToken = requireToken();
        await removeCartItemRequest(authToken, productId);
        await refreshCart();
    };

    const clearCart = async () => {
        const authToken = requireToken();
        await clearCartRequest(authToken);
        await refreshCart();
    };

    const checkoutCart = async () => {
        const authToken = requireToken();
        const order = await checkoutCartRequest(authToken);
        await refreshCart();
        return order;
    };

    const totalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0);

    return (
        <CartContext.Provider
            value={{
                cart,
                totalItems,
                isLoading,
                error,
                refreshCart,
                addItem,
                updateItemQuantity,
                removeItem,
                clearCart,
                checkoutCart,
            }}
        >
            {children}
        </CartContext.Provider>
    );
};
*/

export const CartProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
    const cartQuery = useCartQuery();
    const addItemMutation = useAddCartItemMutation();
    const updateItemMutation = useUpdateCartItemMutation();
    const removeItemMutation = useRemoveCartItemMutation();
    const clearCartMutation = useClearCartMutation();
    const checkoutCartMutation = useCheckoutCartMutation();

    const requireSession = () => {
        if (!getStoredToken()) {
            throw new Error('AUTH_REQUIRED');
        }
    };

    const cart = cartQuery.data ?? emptyCart;
    const totalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0);
    const error = useMemo(() => {
        if (cartQuery.error) {
            return getUserFacingErrorMessage(cartQuery.error, 'Failed to load the cart.');
        }
        return null;
    }, [cartQuery.error]);

    return (
        <CartContext.Provider
            value={{
                cart,
                totalItems,
                isLoading: cartQuery.isPending,
                error,
                refreshCart: async () => {
                    await cartQuery.refetch();
                },
                addItem: async (productId, quantity = 1) => {
                    requireSession();
                    await addItemMutation.mutateAsync({ productId, quantity });
                },
                updateItemQuantity: async (productId, quantity) => {
                    requireSession();
                    await updateItemMutation.mutateAsync({ productId, quantity });
                },
                removeItem: async (productId) => {
                    requireSession();
                    await removeItemMutation.mutateAsync(productId);
                },
                clearCart: async () => {
                    requireSession();
                    await clearCartMutation.mutateAsync();
                },
                checkoutCart: async () => {
                    requireSession();
                    return checkoutCartMutation.mutateAsync();
                },
            }}
        >
            {children}
        </CartContext.Provider>
    );
};

export const useCart = (): CartContextValue => {
    const context = useContext(CartContext);

    if (!context) {
        throw new Error('useCart must be used within CartProvider');
    }

    return context;
};

