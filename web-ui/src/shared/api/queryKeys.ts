import type { ProductSearchFilters } from '../../entities/product/model/types';

export const queryKeys = {
    auth: {
        session: ['auth', 'session'] as const,
    },
    categories: {
        all: ['categories'] as const,
        detail: (id: number) => ['categories', id] as const,
    },
    products: {
        all: ['products'] as const,
        detail: (id: number) => ['products', id] as const,
        list: (filters: ProductSearchFilters) => ['products', 'list', filters] as const,
        homeSections: ['products', 'home-sections'] as const,
    },
    cart: {
        current: ['cart'] as const,
    },
    images: {
        detail: (objectName: string) => ['images', objectName] as const,
        batch: (objectNames: string[]) => ['images', 'batch', objectNames] as const,
    },
    seo: {
        routes: ['seo', 'routes'] as const,
    },
};
