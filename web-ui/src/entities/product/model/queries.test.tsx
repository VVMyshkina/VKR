import type { PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { useProductQuery } from './queries';

vi.mock('../api/productApi', () => ({
    productApi: {
        getById: vi.fn(async (id: number) => ({
            id,
            name: 'Test product',
            description: 'Description',
            price: 100,
            images: ['image.jpg'],
            category_id: 1,
            type: 'yarn',
        })),
        search: vi.fn(),
    },
}));

vi.mock('../../category/api/categoryApi', () => ({
    categoryApi: {
        list: vi.fn(async () => []),
    },
}));

describe('useProductQuery', () => {
    it('loads and maps a product by id', async () => {
        const queryClient = new QueryClient({
            defaultOptions: {
                queries: { retry: false },
            },
        });

        const wrapper = ({ children }: PropsWithChildren) => (
            <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        );

        const { result } = renderHook(() => useProductQuery(7), { wrapper });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data).toMatchObject({
            id: 7,
            name: 'Test product',
            images: ['image.jpg'],
        });
    });
});
