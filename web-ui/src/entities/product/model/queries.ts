import { useQuery } from '@tanstack/react-query';
import { categoryApi } from '../../category/api/categoryApi';
import { mapCategoryList } from '../../category/model/mappers';
import type { Category } from '../../category/model/types';
import { queryKeys } from '../../../shared/api/queryKeys';
import { productApi } from '../api/productApi';
import { mapProductDto, mapProductSearchResult } from './mappers';
import type { ProductSearchFilters, ProductSearchResult } from './types';

interface CatalogSection {
    category: Category;
    products: ProductSearchResult['products'];
}

export interface HomeCatalogSections {
    garmentSections: CatalogSection[];
    yarnSections: CatalogSection[];
}

const normalizeFilters = (filters: ProductSearchFilters): ProductSearchFilters => ({
    name: filters.name ?? null,
    type: filters.type,
    categoryId: filters.categoryId ?? null,
    color: filters.color ?? null,
    page: filters.page ?? 1,
    limit: filters.limit ?? 10,
});

export const useProductQuery = (id: number | null) =>
    useQuery({
        queryKey: id ? queryKeys.products.detail(id) : ['products', 'empty'],
        queryFn: async () => {
            if (!id) {
                throw new Error('Product ID is missing.');
            }
            return mapProductDto(await productApi.getById(id));
        },
        enabled: Boolean(id),
        gcTime: 30 * 60 * 1000,
    });

export const useProductsSearchQuery = (filters: ProductSearchFilters) => {
    const normalizedFilters = normalizeFilters(filters);

    return useQuery({
        queryKey: queryKeys.products.list(normalizedFilters),
        queryFn: async () => mapProductSearchResult(await productApi.search(normalizedFilters)),
        placeholderData: (previous) => previous,
        gcTime: 30 * 60 * 1000,
    });
};

export const useHomeCatalogSectionsQuery = () =>
    useQuery<HomeCatalogSections>({
        queryKey: queryKeys.products.homeSections,
        queryFn: async () => {
            const categories = mapCategoryList(await categoryApi.list()).sort((a, b) => a.id - b.id);
            const garmentCategories = categories.filter((category) => category.type === 'garment').slice(0, 5);
            const yarnCategories = categories.filter((category) => category.type === 'yarn').slice(0, 5);
            const allCategories = [...garmentCategories, ...yarnCategories];

            const productsByCategory = await Promise.all(
                allCategories.map(async (category) => {
                    const result = mapProductSearchResult(
                        await productApi.search({
                            categoryId: category.id,
                            page: 1,
                            limit: 7,
                        })
                    );

                    return [category.id, result.products] as const;
                })
            );

            const categoryProductsMap = new Map(productsByCategory);

            const buildSections = (sourceCategories: Category[]) =>
                sourceCategories.map((category) => ({
                    category,
                    products: categoryProductsMap.get(category.id) ?? [],
                }));

            return {
                garmentSections: buildSections(garmentCategories),
                yarnSections: buildSections(yarnCategories),
            };
        },
        gcTime: 30 * 60 * 1000,
    });
