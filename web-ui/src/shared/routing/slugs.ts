import type { Category } from '../../entities/category/model/types';
import type { Product } from '../../entities/product/model/types';

export const slugify = (value: string): string =>
    value
        .normalize('NFKD')
        .toLowerCase()
        .trim()
        .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
        .replace(/^-+|-+$/g, '');

export const ensureEntitySlug = (slug: string | undefined, fallbackValue: string): string =>
    slug && slug.trim().length > 0 ? slug : slugify(fallbackValue);

export const buildCategoryPath = (category: Pick<Category, 'id' | 'name' | 'slug'>): string =>
    `/category/${ensureEntitySlug(category.slug, category.name)}-${category.id}`;

export const buildProductPath = (product: Pick<Product, 'id' | 'name' | 'slug'>): string =>
    `/product/${ensureEntitySlug(product.slug, product.name)}-${product.id}`;

export const parseEntityIdFromSlugParam = (value: string | undefined): number | null => {
    if (!value) {
        return null;
    }

    const match = value.match(/-(\d+)$/);
    if (!match) {
        return Number.isFinite(Number(value)) ? Number(value) : null;
    }

    return Number(match[1]);
};
