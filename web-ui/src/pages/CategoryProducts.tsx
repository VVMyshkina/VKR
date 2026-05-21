import React, { useCallback, useEffect, useMemo, useState, memo } from 'react';
import { Link, useParams } from 'react-router-dom';
import CatalogItem from '../components/CatalogItem';
import StatusState from '../components/feedback/StatusState';
import '../styles/CategoryProducts.css';
import type { ProductSearchFilters } from '../entities/product/model/types';
import { useCategoryQuery } from '../entities/category/model/queries';
import { useProductsSearchQuery } from '../entities/product/model/queries';
import { PageSeo } from '../shared/seo/PageSeo';
import { buildCategoryPath, parseEntityIdFromSlugParam } from '../shared/routing/slugs';

interface CategoryProductsProps {
    token: string | null;
}

const PlaceholderCatalogItem: React.FC = () => (
    <div className="placeholder-card">
        <div className="spinner" />
        <div className="placeholder-text" />
        <div className="placeholder-text description" />
        <div className="placeholder-button" />
    </div>
);

const MemoizedCatalogItem = memo(CatalogItem);

const CategoryProducts: React.FC<CategoryProductsProps> = ({ token }) => {
    void token;
    const { slug } = useParams<{ slug?: string }>();
    const categoryId = parseEntityIdFromSlugParam(slug);
    const [filterModalOpen, setFilterModalOpen] = useState(false);
    const [draftFilters, setDraftFilters] = useState<ProductSearchFilters>({
        categoryId,
        page: 1,
        limit: 10,
    });
    const [filters, setFilters] = useState<ProductSearchFilters>({
        categoryId,
        page: 1,
        limit: 10,
    });

    useEffect(() => {
        setDraftFilters((current) => ({ ...current, categoryId }));
        setFilters((current) => ({ ...current, categoryId }));
    }, [categoryId]);

    const categoryQuery = useCategoryQuery(categoryId);
    const productsQuery = useProductsSearchQuery(filters);
    const category = categoryQuery.data ?? null;
    const products = productsQuery.data?.products ?? [];
    const pagePath = useMemo(() => (category ? buildCategoryPath(category) : '/category'), [category]);

    const handleFilterChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = event.target;
        setDraftFilters((current) => ({
            ...current,
            [name]: value || null,
        }));
    }, []);

    const applyFilters = useCallback(() => {
        setFilters({
            ...draftFilters,
            categoryId,
            page: 1,
        });
        setFilterModalOpen(false);
    }, [categoryId, draftFilters]);

    const resetFilters = useCallback(() => {
        const nextFilters = {
            categoryId,
            page: 1,
            limit: 10,
        } satisfies ProductSearchFilters;

        setDraftFilters(nextFilters);
        setFilters(nextFilters);
    }, [categoryId]);

    if (!categoryId) {
        return <StatusState title="Invalid category URL." tone="error" />;
    }

    if (categoryQuery.isError) {
        return (
            <StatusState
                title={categoryQuery.error.message || 'Failed to load the category.'}
                actionLabel="Retry"
                onAction={() => void categoryQuery.refetch()}
                tone="error"
            />
        );
    }

    return (
        <div className="category-products">
            {category ? (
                <PageSeo
                    title={category.seo_title || category.name}
                    description={category.seo_description || `Discover products from the ${category.name} category.`}
                    path={pagePath}
                />
            ) : null}

            <div className="category-breadcrumb">
                <Link to="/">Home</Link>
                <span>&gt;</span>
                <span>{category?.name || 'Category'}</span>
            </div>

            <div className="category-header">
                {categoryQuery.isPending ? (
                    <div className="placeholder-title" />
                ) : (
                    <h1 className="category-title">{category?.name || 'Category'}</h1>
                )}
                <button className="filter-button" onClick={() => setFilterModalOpen(true)}>
                    Filter
                </button>
            </div>

            {productsQuery.isError ? (
                <StatusState
                    title={productsQuery.error.message || 'Failed to load products.'}
                    actionLabel="Retry"
                    onAction={() => void productsQuery.refetch()}
                    tone="error"
                />
            ) : productsQuery.isPending ? (
                <div className="products-grid">
                    {Array.from({ length: 10 }).map((_, index) => (
                        <PlaceholderCatalogItem key={`placeholder-${index}`} />
                    ))}
                </div>
            ) : products.length === 0 ? (
                <p className="no-products">There are no products in this category yet.</p>
            ) : (
                <div className="products-grid">
                    {products.map((product) => (
                        <MemoizedCatalogItem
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
                                placeholder="Product name"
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
                                placeholder="Product color"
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

export default CategoryProducts;

