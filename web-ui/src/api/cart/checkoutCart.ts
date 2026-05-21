import { $host } from '../index';
import type { Order } from '../../types/Order';

const checkoutCart = async (token: string): Promise<Order> => {
    const response = await $host.post<Order>(
        '/cart/checkout',
        {},
        {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        }
    );

    return response.data;
};

export default checkoutCart;
