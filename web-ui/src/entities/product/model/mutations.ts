import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/queryKeys';
import { productApi } from '../api/productApi';
import { mapProductDto } from './mappers';
import type { ProductFormValues } from './types';

export const useCreateProductMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (payload: ProductFormValues) => mapProductDto(await productApi.create(payload)),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
        },
    });
};

export const useUpdateProductMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ id, payload }: { id: number; payload: ProductFormValues }) =>
            mapProductDto(await productApi.update(id, payload)),
        onSuccess: (product) => {
            queryClient.setQueryData(queryKeys.products.detail(product.id), product);
            void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
        },
    });
};

export const useDeleteProductMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: number) => productApi.remove(id),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
        },
    });
};
