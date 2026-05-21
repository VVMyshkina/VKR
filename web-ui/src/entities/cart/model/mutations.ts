import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/queryKeys';
import { cartApi } from '../api/cartApi';

const invalidateCart = async (queryClient: ReturnType<typeof useQueryClient>) => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.cart.current });
};

export const useAddCartItemMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ productId, quantity = 1 }: { productId: number; quantity?: number }) =>
            cartApi.addItem(productId, quantity),
        onSuccess: () => invalidateCart(queryClient),
    });
};

export const useUpdateCartItemMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ productId, quantity }: { productId: number; quantity: number }) =>
            cartApi.updateItemQuantity(productId, quantity),
        onSuccess: () => invalidateCart(queryClient),
    });
};

export const useRemoveCartItemMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (productId: number) => cartApi.removeItem(productId),
        onSuccess: () => invalidateCart(queryClient),
    });
};

export const useClearCartMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: () => cartApi.clear(),
        onSuccess: () => invalidateCart(queryClient),
    });
};

export const useCheckoutCartMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: () => cartApi.checkout(),
        onSuccess: () => invalidateCart(queryClient),
    });
};
