import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import '../styles/ProductCard.css';
import type { Product } from '../types/Product';
import { useCart } from '../contexts/CartContext.tsx';
import StatusState from '../components/feedback/StatusState';
import ResponsiveImage from '../components/ResponsiveImage';
import { useCategoriesQuery } from '../entities/category/model/queries';
import { buildImageUrl } from '../entities/image/api/imageApi';
import { useUploadImageMutation } from '../entities/image/model/mutations';
import { useUpdateProductMutation } from '../entities/product/model/mutations';
import { useProductQuery } from '../entities/product/model/queries';
import { buildAbsoluteUrl } from '../shared/config/env';
import { buildCategoryPath, buildProductPath, parseEntityIdFromSlugParam } from '../shared/routing/slugs';
import { PageSeo } from '../shared/seo/PageSeo';
import { useToast } from '../shared/ui/ToastProvider';
import { isAdminToken } from '../utils/auth';

interface ProductCardProps {
    token: string | null;
}

const ProductCard: React.FC<ProductCardProps> = ({ token }) => {
    const navigate = useNavigate();
    const { slug } = useParams<{ slug?: string }>();
    const productId = parseEntityIdFromSlugParam(slug);
    const { addItem } = useCart();
    const { pushToast } = useToast();
    const [isEditing, setIsEditing] = useState(false);
    const [activeImageIndex, setActiveImageIndex] = useState(0);
    const [draft, setDraft] = useState<Product | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const productQuery = useProductQuery(productId);
    const categoriesQuery = useCategoriesQuery();
    const updateProductMutation = useUpdateProductMutation();
    const uploadImageMutation = useUploadImageMutation();

    const product = productQuery.data ?? null;
    const categories = categoriesQuery.data ?? [];
    const currentProduct = isEditing && draft ? draft : product;
    const canonicalPath = currentProduct ? buildProductPath(currentProduct) : null;
    const shouldRedirect = Boolean(currentProduct && slug && canonicalPath && canonicalPath !== `/product/${slug}`);
    const category = categories.find((item) => item.id === currentProduct?.category_id) ?? null;
    const categoryName = category?.name || 'Category';
    const categoryPath = currentProduct
        ? buildCategoryPath({
              id: currentProduct.category_id,
              name: categoryName,
              slug: category?.slug,
          })
        : '/';
    const images = currentProduct?.images ?? [];
    const activeImage = images[activeImageIndex] ?? images[0] ?? null;
    const seoImage = activeImage ? buildImageUrl(activeImage, { width: 1200, quality: 80 }) : undefined;

    useEffect(() => {
        if (product) {
            setDraft(product);
        }
    }, [product]);

    const productJsonLd = useMemo(() => {
        if (!currentProduct || !canonicalPath) {
            return [] as Array<Record<string, unknown>>;
        }

        const canonicalUrl = buildAbsoluteUrl(canonicalPath);
        const imageUrls = currentProduct.images.map((image) => buildAbsoluteUrl(buildImageUrl(image, { width: 1200, quality: 80 })));

        return [
            {
                '@context': 'https://schema.org',
                '@type': 'Product',
                name: currentProduct.name,
                image: imageUrls,
                description: currentProduct.description,
                sku: String(currentProduct.id),
                offers: {
                    '@type': 'Offer',
                    priceCurrency: 'RUB',
                    price: currentProduct.price,
                    availability: 'https://schema.org/InStock',
                    url: canonicalUrl,
                },
            },
            {
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                    {
                        '@type': 'ListItem',
                        position: 1,
                        name: 'Home',
                        item: buildAbsoluteUrl('/'),
                    },
                    {
                        '@type': 'ListItem',
                        position: 2,
                        name: categoryName,
                        item: buildAbsoluteUrl(categoryPath),
                    },
                    {
                        '@type': 'ListItem',
                        position: 3,
                        name: currentProduct.name,
                        item: canonicalUrl,
                    },
                ],
            },
            {
                '@context': 'https://schema.org',
                '@type': 'Organization',
                name: 'Petelka',
                url: buildAbsoluteUrl('/'),
            },
        ];
    }, [canonicalPath, categoryName, categoryPath, currentProduct]);

    const handleAddToCart = useCallback(async () => {
        if (!product) {
            return;
        }

        if (!token) {
            navigate('/login');
            return;
        }

        try {
            await addItem(product.id);
            pushToast({ kind: 'success', message: 'Item added to cart.' });
        } catch {
            pushToast({ kind: 'error', message: 'Failed to add the item to the cart.' });
        }
    }, [addItem, navigate, product, pushToast, token]);

    const handleUploadImages = useCallback(
        async (files: FileList | null) => {
            if (!files) {
                return;
            }

            try {
                const uploadedImages = await uploadImageMutation.mutateAsync(files);
                setDraft((current) =>
                    current
                        ? {
                              ...current,
                              images: [...current.images, ...uploadedImages],
                          }
                        : current
                );
            } catch {
                pushToast({ kind: 'error', message: 'Failed to upload images.' });
            }
        },
        [pushToast, uploadImageMutation]
    );

    const handleSave = useCallback(async () => {
        if (!draft) {
            return;
        }

        try {
            const { id, ...payload } = draft;
            await updateProductMutation.mutateAsync({ id, payload });
            pushToast({ kind: 'success', message: 'Product updated.' });
            setIsEditing(false);
        } catch {
            pushToast({ kind: 'error', message: 'Failed to update the product.' });
        }
    }, [draft, pushToast, updateProductMutation]);

    const handleDraftChange = useCallback(
        <K extends keyof Product>(field: K, value: Product[K]) => {
            setDraft((current) => (current ? { ...current, [field]: value } : current));
        },
        []
    );

    if (!productId) {
        return <StatusState title="Invalid product URL." tone="error" />;
    }

    if (productQuery.isError) {
        return (
            <StatusState
                title={productQuery.error.message || 'Failed to load the product.'}
                actionLabel="Retry"
                onAction={() => void productQuery.refetch()}
                tone="error"
            />
        );
    }

    if (shouldRedirect && canonicalPath) {
        return <Navigate to={canonicalPath} replace />;
    }

    if (productQuery.isPending || !currentProduct) {
        return (
            <div className="product-container">
                <div className="placeholder-product">
                    <div className="placeholder-image-wrapper">
                        <div className="placeholder-image" />
                    </div>
                    <div className="placeholder-info">
                        <div className="placeholder-title" />
                        <div className="placeholder-price" />
                    </div>
                </div>
            </div>
        );
    }

    const isAdmin = isAdminToken(token);
    const formattedPrice = new Intl.NumberFormat('ru-RU', {
        style: 'currency',
        currency: 'RUB',
        minimumFractionDigits: 0,
    }).format(currentProduct.price);

    return (
        <div className="product-container">
            <PageSeo
                title={currentProduct.seo_title || currentProduct.name}
                description={currentProduct.seo_description || currentProduct.description || `${currentProduct.name} by Petelka.`}
                path={canonicalPath || `/product/${productId}`}
                image={seoImage}
                type="product"
                jsonLd={productJsonLd}
            />

            <div className="product-breadcrumb">
                <Link to="/">Home</Link>
                <span>&gt;</span>
                <Link to={categoryPath}>{categoryName}</Link>
            </div>

            {isAdmin ? (
                <div className="admin-actions">
                    {!isEditing ? (
                        <button className="edit-mode-btn" onClick={() => setIsEditing(true)}>
                            Edit product
                        </button>
                    ) : (
                        <div className="button-container">
                            <button className="save-btn" onClick={() => void handleSave()} disabled={updateProductMutation.isPending}>
                                {updateProductMutation.isPending ? 'Saving...' : 'Save'}
                            </button>
                            <button
                                className="cancel-btn"
                                onClick={() => {
                                    setDraft(product);
                                    setIsEditing(false);
                                }}
                            >
                                Cancel
                            </button>
                        </div>
                    )}
                </div>
            ) : null}

            <div className="product-content">
                <div className="product-image-wrapper">
                    <div className="image-gallery">
                        <div className="thumbnail-list">
                            {images.map((image, index) => (
                                <button
                                    key={`${image}-${index}`}
                                    type="button"
                                    className={`thumbnail-wrapper ${index === activeImageIndex ? 'active-thumb-wrapper' : ''}`}
                                    onClick={() => setActiveImageIndex(index)}
                                >
                                    <ResponsiveImage
                                        objectName={image}
                                        alt={currentProduct.image_alt || currentProduct.name}
                                        preset="thumb"
                                        className="thumbnail"
                                    />
                                </button>
                            ))}
                            {isEditing ? (
                                <div className="upload-photo">
                                    <button type="button" className="upload-label-mini" onClick={() => fileInputRef.current?.click()}>
                                        +
                                    </button>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        onChange={(event) => void handleUploadImages(event.target.files)}
                                        style={{ display: 'none' }}
                                    />
                                </div>
                            ) : null}
                        </div>

                        <div className="main-image-container">
                            <ResponsiveImage
                                objectName={activeImage}
                                alt={currentProduct.image_alt || currentProduct.name}
                                preset="detail"
                                priority
                                className="active-image"
                            />
                        </div>
                    </div>
                </div>

                <div className="product-details">
                    <h1 className="product-title-card">
                        {isEditing ? (
                            <input
                                type="text"
                                className="custom-input title-input"
                                value={draft?.name || ''}
                                onChange={(event) => handleDraftChange('name', event.target.value)}
                            />
                        ) : (
                            currentProduct.name
                        )}
                    </h1>

                    <div className="product-characteristics">
                        <ul className="characteristics-list">
                            <li className="characteristic-item">
                                <span className="char-label">Materials:</span>
                                {isEditing ? (
                                    <input
                                        className="custom-input-characteristics"
                                        value={draft?.composition || ''}
                                        onChange={(event) => handleDraftChange('composition', event.target.value)}
                                    />
                                ) : (
                                    <span className="char-value">{currentProduct.composition || '-'}</span>
                                )}
                            </li>
                            <li className="characteristic-item">
                                <span className="char-label">Color:</span>
                                {isEditing ? (
                                    <input
                                        className="custom-input-characteristics"
                                        value={draft?.color || ''}
                                        onChange={(event) => handleDraftChange('color', event.target.value)}
                                    />
                                ) : (
                                    <span className="char-value">{currentProduct.color || '-'}</span>
                                )}
                            </li>
                            <li className="characteristic-item">
                                <span className="char-label">Size:</span>
                                {isEditing ? (
                                    <input
                                        className="custom-input-characteristics"
                                        value={draft?.size || ''}
                                        onChange={(event) => handleDraftChange('size', event.target.value)}
                                    />
                                ) : (
                                    <span className="char-value">{currentProduct.size || '-'}</span>
                                )}
                            </li>
                            <li className="characteristic-item">
                                <span className="char-label">Length:</span>
                                {isEditing ? (
                                    <input
                                        className="custom-input-characteristics"
                                        value={draft?.garment_length || ''}
                                        onChange={(event) => handleDraftChange('garment_length', event.target.value)}
                                    />
                                ) : (
                                    <span className="char-value">{currentProduct.garment_length || '-'}</span>
                                )}
                            </li>
                        </ul>
                    </div>

                    <div className="product-actions">
                        <div className="product-price">
                            {isEditing ? (
                                <input
                                    type="number"
                                    className="custom-input-characteristics"
                                    value={draft?.price || 0}
                                    onChange={(event) => handleDraftChange('price', Number(event.target.value))}
                                />
                            ) : (
                                formattedPrice
                            )}
                        </div>
                        {!isEditing ? (
                            <button className="add-to-cart-product-card" onClick={() => void handleAddToCart()}>
                                Add to cart
                            </button>
                        ) : null}
                    </div>

                    {isEditing ? (
                        <div className="description-section">
                            <textarea
                                className="custom-input-characteristics-big"
                                value={draft?.description || ''}
                                onChange={(event) => handleDraftChange('description', event.target.value)}
                            />
                            <input
                                className="custom-input-characteristics"
                                value={draft?.slug || ''}
                                onChange={(event) => handleDraftChange('slug', event.target.value)}
                                placeholder="Slug"
                            />
                            <input
                                className="custom-input-characteristics"
                                value={draft?.seo_title || ''}
                                onChange={(event) => handleDraftChange('seo_title', event.target.value)}
                                placeholder="SEO title"
                            />
                            <textarea
                                className="custom-input-characteristics-big"
                                value={draft?.seo_description || ''}
                                onChange={(event) => handleDraftChange('seo_description', event.target.value)}
                                placeholder="SEO description"
                            />
                            <input
                                className="custom-input-characteristics"
                                value={draft?.image_alt || ''}
                                onChange={(event) => handleDraftChange('image_alt', event.target.value)}
                                placeholder="Image alt"
                            />
                        </div>
                    ) : null}
                </div>
            </div>

            {!isEditing ? (
                <div className="description-section">
                    <p className="product-description">{currentProduct.description || 'Description is not available.'}</p>
                </div>
            ) : null}
        </div>
    );
};

export default memo(ProductCard);
