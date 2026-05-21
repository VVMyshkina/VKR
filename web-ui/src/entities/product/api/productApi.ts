import { http } from '../../../shared/api/http';
import type { ProductDto } from './product.dto';
import type { ProductFormValues, ProductSearchFilters, ProductSearchResult } from '../model/types';

const buildSearchParams = (filters: ProductSearchFilters) => ({
    name: filters.name,
    type: filters.type,
    category_id: filters.categoryId,
    color: filters.color,
    page: filters.page,
    limit: filters.limit,
});

export const productApi = {
    list: async (): Promise<ProductDto[]> => {
        const response = await http.get<ProductDto[]>('/products');
        return response.data;
    },
    getById: async (id: number): Promise<ProductDto> => {
        const response = await http.get<ProductDto>(`/products/${id}`);
        return response.data;
    },
    search: async (filters: ProductSearchFilters): Promise<ProductSearchResult> => {
        const response = await http.get<ProductSearchResult>('/products/search', {
            params: buildSearchParams(filters),
        });
        return response.data;
    },
    create: async (payload: ProductFormValues): Promise<ProductDto> => {
        const response = await http.post<ProductDto>('/products', payload);
        return response.data;
    },
    update: async (id: number, payload: ProductFormValues): Promise<ProductDto> => {
        const response = await http.put<ProductDto>(`/products/${id}`, payload);
        return response.data;
    },
    remove: async (id: number): Promise<void> => {
        await http.delete(`/products/${id}`);
    },
};
