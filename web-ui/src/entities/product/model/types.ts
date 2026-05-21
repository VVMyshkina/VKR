import type { CategoryKind } from '../../category/model/types';

export interface Product {
    id: number;
    name: string;
    description: string;
    price: number;
    images: string[];
    category_id: number;
    type: CategoryKind;
    composition?: string;
    country_of_origin?: string;
    length_in_100g?: number;
    size?: string;
    garment_length?: string;
    color?: string;
    slug?: string;
    seo_title?: string;
    seo_description?: string;
    image_alt?: string;
    updated_at?: string;
}

export interface ProductSearchFilters {
    name?: string | null;
    type?: CategoryKind;
    categoryId?: number | null;
    color?: string | null;
    page?: number | null;
    limit?: number | null;
}

export interface ProductSearchResult {
    products: Product[];
    total_count: number;
    page: number;
    limit: number;
}

export type ProductFormValues = Omit<Product, 'id'>;
