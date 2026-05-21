import React, { useCallback, useMemo, memo } from 'react';
import { Link } from 'react-router-dom';
import CatalogItem from '../components/CatalogItem';
import StatusState from '../components/feedback/StatusState';
import '../styles/ProductCatalog.css';
import type { CategoryType } from '../types/Category';
import arrow from '../assets/Arrow 1.svg';
import { useHomeCatalogSectionsQuery, type HomeCatalogSections } from '../entities/product/model/queries';
import { PageSeo } from '../shared/seo/PageSeo';
import { buildCategoryPath } from '../shared/routing/slugs';

const PlaceholderCatalogItem: React.FC = () => (
    <div className="placeholder-card">
        <div className="spinner" />
        <div className="placeholder-text" />
        <div className="placeholder-text description" />
        <div className="placeholder-button" />
    </div>
);

const PlaceholderCategorySection: React.FC = () => (
    <section className="category-section">
        <div className="placeholder-title" />
        <div className="products-scroll-container">
            {Array.from({ length: 4 }).map((_, index) => (
                <PlaceholderCatalogItem key={`placeholder-${index}`} />
            ))}
        </div>
    </section>
);

const MemoizedCatalogItem = memo(CatalogItem);

const ProductCatalog: React.FC = () => {
    const { data, isPending, isError, error, refetch } = useHomeCatalogSectionsQuery();

    const garmentSections = useMemo(() => data?.garmentSections ?? [], [data]);
    const yarnSections = useMemo(() => data?.yarnSections ?? [], [data]);
    const allCategories = useMemo<CategoryType[]>(
        () => [...garmentSections, ...yarnSections].map((section) => section.category),
        [garmentSections, yarnSections]
    );

    const renderCategorySection = useCallback(
        (
            sections: HomeCatalogSections['garmentSections'],
            type: 'garment' | 'yarn',
            placeholderCount: number
        ) => {
            if (isError) {
                return (
                    <section className="category-section">
                        <StatusState
                            title={error?.message || 'Failed to load catalog sections.'}
                            actionLabel="Retry"
                            onAction={() => void refetch()}
                            tone="error"
                        />
                    </section>
                );
            }

            if (isPending && sections.length === 0) {
                return Array.from({ length: placeholderCount }).map((_, index) => (
                    <PlaceholderCategorySection key={`placeholder-section-${type}-${index}`} />
                ));
            }

            if (sections.length === 0) {
                return (
                    <section className="category-section">
                        <p className="info-sign">
                            {type === 'garment' ? 'No garment categories available yet.' : 'No yarn categories available yet.'}
                        </p>
                    </section>
                );
            }

            return sections.map(({ category, products }) => {
                const hasProducts = products.length > 0;

                return (
                    <section key={category.id} className="category-section">
                        <h2 className="category-name">{category.name || 'Untitled category'}</h2>

                        <div className="products-scroll-container">
                            {hasProducts ? (
                                products.slice(0, 5).map((product) => (
                                    <MemoizedCatalogItem
                                        key={product.id}
                                        id={product.id}
                                        slug={product.slug}
                                        imageId={product.images[0]}
                                        imageAlt={product.image_alt}
                                        name={product.name || 'Untitled product'}
                                        composition={product.description || 'Description is not available.'}
                                        price={product.price ?? 0}
                                    />
                                ))
                            ) : (
                                <p className="info-sign">There are no products in this category yet.</p>
                            )}
                        </div>

                        {hasProducts ? (
                            <Link to={buildCategoryPath(category)} className="more-link-wrapper">
                                <span className="more-text">more</span>
                                <div className="arrow-container">
                                    <img src={arrow} className="arrow-icon" alt="Open category" />
                                </div>
                            </Link>
                        ) : null}
                    </section>
                );
            });
        },
        [error?.message, isError, isPending, refetch]
    );

    return (
        <div className="product-catalog">
            <PageSeo
                title="Petelka catalog"
                description="Browse knitwear and yarn collections from Petelka."
                path="/"
            />

            <h1 className="catalog-title">Catalog</h1>

            {allCategories.length > 0 ? (
                <div className="category-nav-tags">
                    {allCategories.map((category) => (
                        <Link key={category.id} to={buildCategoryPath(category)} className="category-nav-tag">
                            {category.name}
                        </Link>
                    ))}
                </div>
            ) : null}

            {renderCategorySection(garmentSections, 'garment', 3)}
            {renderCategorySection(yarnSections, 'yarn', 2)}
        </div>
    );
};

export default ProductCatalog;
