import { $host } from '../index';

const updateCartItemQuantity = async (token: string, productId: number, quantity: number): Promise<void> => {
    await $host.put(
        `/cart/items/${productId}`,
        { quantity },
        {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        }
    );
};

export default updateCartItemQuantity;
