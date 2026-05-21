import { $host } from '../index';

const removeCartItem = async (token: string, productId: number): Promise<void> => {
    await $host.delete(`/cart/items/${productId}`, {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });
};

export default removeCartItem;
