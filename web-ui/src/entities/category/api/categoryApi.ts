import { http } from '../../../shared/api/http';
import type { CategoryDto } from './category.dto';
import type { CategoryFormValues } from '../model/types';

export const categoryApi = {
    list: async (): Promise<CategoryDto[]> => {
        const response = await http.get<CategoryDto[]>('/categories');
        return response.data;
    },
    getById: async (id: number): Promise<CategoryDto> => {
        const response = await http.get<CategoryDto>(`/categories/${id}`);
        return response.data;
    },
    create: async (payload: CategoryFormValues): Promise<CategoryDto> => {
        const response = await http.post<CategoryDto>('/categories', payload);
        return response.data;
    },
    update: async (id: number, payload: CategoryFormValues): Promise<CategoryDto> => {
        const response = await http.put<CategoryDto>(`/categories/${id}`, payload);
        return response.data;
    },
    remove: async (id: number): Promise<void> => {
        await http.delete(`/categories/${id}`);
    },
};
