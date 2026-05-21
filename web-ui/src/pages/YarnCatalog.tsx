import React, { useState } from 'react';
import CatalogItem from '../components/CatalogItem';
import StatusState from '../components/feedback/StatusState';
import '../styles/CategoryProducts.css';
import type { ProductSearchFilters } from '../entities/product/model/types';
import { useProductsSearchQuery } from '../entities/product/model/queries';
import { PageSeo } from '../shared/seo/PageSeo';

interface YarnCatalogProps {
    token: string | null;
}

const YarnCatalog: React.FC<YarnCatalogProps> = ({ token }) => {
    void token;
    const [filterModalOpen, setFilterModalOpen] = useState(false);
    const [draftFilters, setDraftFilters] = useState<ProductSearchFilters>({
        type: 'yarn',
        page: 1,
        limit: 10,
    });
    const [filters, setFilters] = useState<ProductSearchFilters>({
        type: 'yarn',
        page: 1,
        limit: 10,
    });

    const productsQuery = useProductsSearchQuery(filters);
    const products = productsQuery.data?.products ?? [];
    const totalCount = productsQuery.data?.total_count ?? 0;
    const totalPages = Math.ceil(totalCount / (filters.limit || 10));

    const handleFilterChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = event.target;
        setDraftFilters((current) => ({
            ...current,
            [name]: value || null,
            page: 1,
        }));
    };

    const applyFilters = () => {
        setFilters({
            ...draftFilters,
            type: 'yarn',
            page: 1,
        });
        setFilterModalOpen(false);
    };

    const resetFilters = () => {
        const nextFilters = {
            type: 'yarn',
            page: 1,
            limit: 10,
        } satisfies ProductSearchFilters;

        setDraftFilters(nextFilters);
        setFilters(nextFilters);
    };

    const handlePageChange = (newPage: number) => {
        setFilters((current) => ({
            ...current,
            page: newPage,
        }));
    };

    return (
        <div className="category-products">
            <PageSeo
                title="Yarn catalog"
                description="Browse Petelka yarn collections with filters and pagination."
                path="/yarn"
            />

            <div className="category-header">
                <h1 className="category-title">Yarn catalog</h1>
                <button className="filter-button" onClick={() => setFilterModalOpen(true)}>
                    Filter
                </button>
            </div>

            {productsQuery.isError ? (
                <StatusState
                    title={productsQuery.error.message || 'Failed to load yarn products.'}
                    actionLabel="Retry"
                    onAction={() => void productsQuery.refetch()}
                    tone="error"
                />
            ) : productsQuery.isPending ? (
                <div className="products-grid">
                    {Array.from({ length: 10 }).map((_, index) => (
                        <div key={index} className="placeholder-card">
                            <div className="spinner" />
                            <div className="placeholder-text" />
                            <div className="placeholder-text description" />
                            <div className="placeholder-button" />
                        </div>
                    ))}
                </div>
            ) : products.length === 0 ? (
                <p className="no-products">There is no yarn in the catalog yet.</p>
            ) : (
                <>
                    <div className="products-grid">
                        {products.map((product) => (
                            <CatalogItem
                                key={product.id}
                                id={product.id}
                                slug={product.slug}
                                imageId={product.images[0]}
                                imageAlt={product.image_alt}
                                name={product.name || 'Untitled product'}
                                composition={product.description || 'Description is not available.'}
                                price={product.price ?? 0}
                                className="--large"
                            />
                        ))}
                    </div>
                    {totalPages > 1 ? (
                        <div className="pagination">
                            {Array.from({ length: totalPages }, (_, index) => (
                                <button
                                    key={index + 1}
                                    className={`pagination-button ${filters.page === index + 1 ? 'active' : ''}`}
                                    onClick={() => handlePageChange(index + 1)}
                                >
                                    {index + 1}
                                </button>
                            ))}
                        </div>
                    ) : null}
                </>
            )}

            {filterModalOpen ? (
                <div className="filter-modal">
                    <div className="filter-modal-content">
                        <h2 className="filter-modal-title">Filters</h2>
                        <div className="filter-group">
                            <label htmlFor="name">Name</label>
                            <input
                                type="text"
                                id="name"
                                name="name"
                                value={draftFilters.name || ''}
                                onChange={handleFilterChange}
                                placeholder="Yarn name"
                            />
                        </div>
                        <div className="filter-group">
                            <label htmlFor="color">Color</label>
                            <input
                                type="text"
                                id="color"
                                name="color"
                                value={draftFilters.color || ''}
                                onChange={handleFilterChange}
                                placeholder="Yarn color"
                            />
                        </div>
                        <div className="filter-buttons">
                            <button onClick={applyFilters}>Apply</button>
                            <button onClick={resetFilters}>Reset</button>
                            <button onClick={() => setFilterModalOpen(false)}>Close</button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default YarnCatalog;

