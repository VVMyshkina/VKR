import { $host } from "../index.ts";
import { isAxiosError } from "axios";
import type {Product} from "../../types/Product.ts";


export interface SearchProductsParams {
    name?: string | null;
    type?: 'yarn' | 'garment';
    categoryId?: number | null;
    color?: string | null;
    page?: number | null;
    limit?: number | null;
}

export interface SearchProductsResponse {
    products: Product[];
    total_count: number;
    page: number;
    limit: number;
}

const searchProducts = async(params: SearchProductsParams): Promise<SearchProductsResponse | undefined> => {
    const config = {
        method: 'get',
        url: '/products/search',
        params: {
            name: params.name,
            type: params.type,
            category_id: (params.categoryId),
            color: params.color,
            page: params.page,
            limit: params.limit,
        },
        headers: {
            'Content-Type': 'application/json',
        },
    };

    try {
        const response = await $host.request<SearchProductsResponse>(config);

        return response.data;

    } catch (error) {
        if (isAxiosError(error)) {
            console.error("Ошибка при поиске товаров:", error.response?.data || error.message);
        } else {
            console.error("Произошла непредвиденная ошибка:", error);
        }
        return undefined;
    }
}

export default searchProducts;