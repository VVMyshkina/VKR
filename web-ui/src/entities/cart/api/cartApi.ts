import { http } from '../../../shared/api/http';
import type { Cart } from '../model/types';
import type { Order } from '../../../types/Order';

export const cartApi = {
    get: async (): Promise<Cart> => {
        const response = await http.get<Cart>('/cart');
        return response.data;
    },
    addItem: async (productId: number, quantity = 1): Promise<void> => {
        await http.post('/cart/items', {
            product_id: productId,
            quantity,
        });
    },
    updateItemQuantity: async (productId: number, quantity: number): Promise<void> => {
        await http.put(`/cart/items/${productId}`, {
            quantity,
        });
    },
    removeItem: async (productId: number): Promise<void> => {
        await http.delete(`/cart/items/${productId}`);
    },
    clear: async (): Promise<void> => {
        await http.delete('/cart');
    },
    checkout: async (): Promise<Order> => {
        const response = await http.post<Order>('/cart/checkout');
        return response.data;
    },
};
