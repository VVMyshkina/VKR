import { useQuery } from '@tanstack/react-query';
import { getStoredToken } from '../../../shared/auth/session';
import { queryKeys } from '../../../shared/api/queryKeys';
import { cartApi } from '../api/cartApi';

const emptyCart = {
    items: [],
    total: 0,
};

export const useCartQuery = () =>
    useQuery({
        queryKey: queryKeys.cart.current,
        queryFn: async () => {
            if (!getStoredToken()) {
                return emptyCart;
            }
            return cartApi.get();
        },
        gcTime: 30 * 60 * 1000,
    });
