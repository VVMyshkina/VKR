import { $host } from '../index';

const addCartItem = async (token: string, productId: number, quantity = 1): Promise<void> => {
    await $host.post(
        '/cart/items',
        {
            product_id: productId,
            quantity,
        },
        {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        }
    );
};

export default addCartItem;
