import { $host } from '../index';
import type { Cart } from '../../types/Cart';

const getCart = async (token: string): Promise<Cart> => {
    const response = await $host.get<Cart>('/cart', {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });

    return response.data;
};

export default getCart;
