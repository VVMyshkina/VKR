import { $host } from '../index';

const clearCart = async (token: string): Promise<void> => {
    await $host.delete('/cart', {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });
};

export default clearCart;
