import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/queryKeys';
import { categoryApi } from '../api/categoryApi';
import { mapCategoryDto, mapCategoryList } from './mappers';

export const useCategoriesQuery = () =>
    useQuery({
        queryKey: queryKeys.categories.all,
        queryFn: async () => mapCategoryList(await categoryApi.list()),
        gcTime: 30 * 60 * 1000,
    });

export const useCategoryQuery = (id: number | null) =>
    useQuery({
        queryKey: id ? queryKeys.categories.detail(id) : ['categories', 'empty'],
        queryFn: async () => {
            if (!id) {
                throw new Error('Category ID is missing.');
            }
            return mapCategoryDto(await categoryApi.getById(id));
        },
        enabled: Boolean(id),
        gcTime: 30 * 60 * 1000,
    });
