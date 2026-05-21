import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/queryKeys';
import { categoryApi } from '../api/categoryApi';
import { mapCategoryDto } from './mappers';
import type { CategoryFormValues } from './types';

export const useCreateCategoryMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (payload: CategoryFormValues) => mapCategoryDto(await categoryApi.create(payload)),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
        },
    });
};

export const useUpdateCategoryMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ id, payload }: { id: number; payload: CategoryFormValues }) =>
            mapCategoryDto(await categoryApi.update(id, payload)),
        onSuccess: (category) => {
            queryClient.setQueryData(queryKeys.categories.detail(category.id), category);
            void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
        },
    });
};

export const useDeleteCategoryMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: number) => categoryApi.remove(id),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
        },
    });
};
