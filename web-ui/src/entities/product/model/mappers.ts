import type { ProductDto } from '../api/product.dto';
import type { Product, ProductSearchResult } from './types';

export const mapProductDto = (dto: ProductDto): Product => ({
    ...dto,
    images: Array.isArray(dto.images) ? dto.images : [],
});

export const mapProductList = (products: ProductDto[] | undefined): Product[] =>
    Array.isArray(products) ? products.map(mapProductDto) : [];

export const mapProductSearchResult = (result: ProductSearchResult | undefined): ProductSearchResult => ({
    products: mapProductList(result?.products),
    total_count: result?.total_count ?? 0,
    page: result?.page ?? 1,
    limit: result?.limit ?? 10,
});
