import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CategoryType } from '../types/Category';
import type { Product } from '../types/Product';
import AddEditProductModal from '../components/modals/AddEditProductModal';
import AddCategoryModal from '../components/modals/AddCategoryModal';
import ResponsiveImage from '../components/ResponsiveImage';
import StatusState from '../components/feedback/StatusState';
import { useCategoriesQuery } from '../entities/category/model/queries';
import { useCreateProductMutation, useDeleteProductMutation, useUpdateProductMutation } from '../entities/product/model/mutations';
import { useProductsSearchQuery } from '../entities/product/model/queries';
import { useDeleteCategoryMutation, useUpdateCategoryMutation } from '../entities/category/model/mutations';
import { PageSeo } from '../shared/seo/PageSeo';
import { useToast } from '../shared/ui/ToastProvider';
import '../styles/AdminPanel.css';

interface AdminPanelProps {
    token: string | null;
}

const EditIcon: React.FC = () => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="admin-action-icon">
        <path
            d="M4 20h4.2L19 9.2 14.8 5 4 15.8V20Zm2-1.8v-1.5l8.8-8.8 1.5 1.5-8.8 8.8H6Zm10-11.4 1-1a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4l-1 1-3.2-3.2Z"
            fill="currentColor"
        />
    </svg>
);

const DeleteIcon: React.FC = () => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="admin-action-icon">
        <path
            d="M8.3 4.6h7.4l.6 1.6H20v1.7H4V6.2h3.7l.6-1.6Zm.5 5.1h1.8v7.7H8.8V9.7Zm4.2 0h1.8v7.7H13V9.7Zm-7.2.3h12l-.8 9.1c-.1 1-.9 1.7-1.9 1.7H8.9c-1 0-1.8-.7-1.9-1.7L6 10Z"
            fill="currentColor"
        />
    </svg>
);

const AdminPanel: React.FC<AdminPanelProps> = ({ token }) => {
    const navigate = useNavigate();
    const { pushToast } = useToast();
    const [activeSection, setActiveSection] = useState<'categories' | 'products'>('products');
    const [categorySearch, setCategorySearch] = useState('');
    const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [productModal, setProductModal] = useState<{ open: boolean; product: Product | null }>({
        open: false,
        product: null,
    });
    const [addCategoryModal, setAddCategoryModal] = useState(false);
    const [editingCategory, setEditingCategory] = useState<CategoryType | null>(null);

    const categoriesQuery = useCategoriesQuery();
    const productsQuery = useProductsSearchQuery({
        name: searchTerm || null,
        categoryId: selectedCategoryId,
        page: 1,
        limit: 50,
    });
    const createProductMutation = useCreateProductMutation();
    const updateProductMutation = useUpdateProductMutation();
    const deleteProductMutation = useDeleteProductMutation();
    const updateCategoryMutation = useUpdateCategoryMutation();
    const deleteCategoryMutation = useDeleteCategoryMutation();

    const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
    const products = productsQuery.data?.products ?? [];

    const filteredCategories = useMemo(
        () => categories.filter((category) => category.name.toLowerCase().includes(categorySearch.toLowerCase())),
        [categories, categorySearch]
    );

    const openAddProduct = () => {
        const defaultCategory = categories.find((category) => category.id === selectedCategoryId) ?? categories[0];
        setProductModal({
            open: true,
            product: {
                id: 0,
                name: '',
                description: '',
                price: 0,
                images: [],
                category_id: defaultCategory?.id || 1,
                type: defaultCategory?.type || 'garment',
                composition: '',
                color: '',
                size: '',
                garment_length: '',
                length_in_100g: 0,
                country_of_origin: '',
                slug: '',
                seo_title: '',
                seo_description: '',
                image_alt: '',
            },
        });
    };

    const handleSaveProduct = async (product: Product) => {
        const { id, ...payload } = product;

        try {
            if (id === 0) {
                await createProductMutation.mutateAsync(payload);
                pushToast({ kind: 'success', message: 'Product created.' });
            } else {
                await updateProductMutation.mutateAsync({ id, payload });
                pushToast({ kind: 'success', message: 'Product updated.' });
            }
            setProductModal({ open: false, product: null });
        } catch {
            pushToast({ kind: 'error', message: 'Failed to save the product.' });
            throw new Error('save_failed');
        }
    };

    const handleDeleteProduct = async (productId: number) => {
        try {
            await deleteProductMutation.mutateAsync(productId);
            pushToast({ kind: 'success', message: 'Product deleted.' });
        } catch {
            pushToast({ kind: 'error', message: 'Failed to delete the product.' });
        }
    };

    const handleSaveCategory = async (category: CategoryType) => {
        try {
            await updateCategoryMutation.mutateAsync({
                id: category.id,
                payload: {
                    name: category.name,
                    type: category.type,
                    slug: category.slug,
                    seo_title: category.seo_title,
                    seo_description: category.seo_description,
                },
            });
            setEditingCategory(null);
            pushToast({ kind: 'success', message: 'Category updated.' });
        } catch {
            pushToast({ kind: 'error', message: 'Failed to update the category.' });
        }
    };

    const handleDeleteCategory = async (categoryId: number) => {
        try {
            await deleteCategoryMutation.mutateAsync(categoryId);
            pushToast({ kind: 'success', message: 'Category deleted.' });
        } catch {
            pushToast({ kind: 'error', message: 'Failed to delete the category.' });
        }
    };

    if (categoriesQuery.isError) {
        return <StatusState title={categoriesQuery.error.message || 'Failed to load categories.'} tone="error" />;
    }

    if (productsQuery.isError) {
        return <StatusState title={productsQuery.error.message || 'Failed to load products.'} tone="error" />;
    }

    return (
        <div className="admin-panel">
            <PageSeo title="Admin" description="Petelka admin panel." path="/admin" robots="noindex,nofollow" />
            <div className="admin-panel-content">
                <button type="button" className="admin-back-link" onClick={() => navigate(-1)}>
                    <span className="admin-back-link-line" aria-hidden="true" />
                    <span>Back</span>
                </button>

                <h1 className="admin-page-title">Administration</h1>

                <nav className="admin-nav">
                    <button type="button" className={activeSection === 'categories' ? 'active' : ''} onClick={() => setActiveSection('categories')}>
                        Categories
                    </button>
                    <button type="button" className={activeSection === 'products' ? 'active' : ''} onClick={() => setActiveSection('products')}>
                        Products
                    </button>
                </nav>

                <main className="admin-main">
                    {activeSection === 'products' ? (
                        <section className="admin-section">
                            <h2 className="admin-section-title">Products</h2>

                            <div className="admin-toolbar">
                                <div className="admin-search">
                                    <span className="admin-search-icon">&#128269;</span>
                                    <input
                                        type="text"
                                        placeholder="Search products"
                                        value={searchTerm}
                                        onChange={(event) => setSearchTerm(event.target.value)}
                                    />
                                </div>

                                <select
                                    className="admin-inline-select"
                                    value={selectedCategoryId ?? ''}
                                    onChange={(event) => setSelectedCategoryId(event.target.value ? Number(event.target.value) : null)}
                                >
                                    <option value="">All categories</option>
                                    {categories.map((category) => (
                                        <option key={category.id} value={category.id}>
                                            {category.name}
                                        </option>
                                    ))}
                                </select>

                                <button type="button" className="admin-add-btn" onClick={openAddProduct}>
                                    Add
                                </button>
                            </div>

                            {productsQuery.isPending ? (
                                <StatusState title="Loading products..." tone="neutral" />
                            ) : products.length === 0 ? (
                                <StatusState title="No products match the current filters." tone="neutral" />
                            ) : (
                                <ul className="admin-list">
                                    {products.map((product, index) => (
                                        <li key={product.id} className="admin-list-item admin-list-item-product">
                                            <span className="admin-item-number">{index + 1}</span>

                                            <div className="admin-item-thumb">
                                                <ResponsiveImage
                                                    objectName={product.images[0]}
                                                    alt={product.image_alt || product.name}
                                                    preset="thumb"
                                                />
                                            </div>

                                            <div className="admin-item-info admin-item-info-product">
                                                <span className="admin-item-name">{product.name}</span>
                                                <span className="admin-item-price">{product.price} RUB</span>
                                            </div>

                                            <button
                                                type="button"
                                                className="admin-action-btn admin-action-btn-edit admin-product-action-btn"
                                                onClick={() => setProductModal({ open: true, product: { ...product } })}
                                                aria-label={`Edit ${product.name}`}
                                                title="Edit"
                                            >
                                                <EditIcon />
                                            </button>

                                            <button
                                                type="button"
                                                className="admin-action-btn admin-action-btn-delete admin-product-action-btn"
                                                onClick={() => void handleDeleteProduct(product.id)}
                                                aria-label={`Delete ${product.name}`}
                                                title="Delete"
                                            >
                                                <DeleteIcon />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    ) : (
                        <section className="admin-section">
                            <h2 className="admin-section-title">Categories</h2>

                            <div className="admin-toolbar">
                                <div className="admin-search">
                                    <span className="admin-search-icon">&#128269;</span>
                                    <input
                                        type="text"
                                        placeholder="Search categories"
                                        value={categorySearch}
                                        onChange={(event) => setCategorySearch(event.target.value)}
                                    />
                                </div>

                                <button type="button" className="admin-add-btn" onClick={() => setAddCategoryModal(true)}>
                                    Add
                                </button>
                            </div>

                            {categoriesQuery.isPending ? (
                                <StatusState title="Loading categories..." tone="neutral" />
                            ) : filteredCategories.length === 0 ? (
                                <StatusState title="No categories match the current search." tone="neutral" />
                            ) : (
                                <ul className="admin-list">
                                    {filteredCategories.map((category, index) => {
                                        const isEditing = editingCategory?.id === category.id;

                                        return (
                                            <li
                                                key={category.id}
                                                className={`admin-list-item admin-list-item-category ${isEditing ? 'admin-list-item-editing' : ''}`}
                                            >
                                                <span className="admin-item-number">{index + 1}</span>

                                                {isEditing && editingCategory ? (
                                                    <>
                                                        <input
                                                            className="admin-inline-input"
                                                            value={editingCategory.name}
                                                            onChange={(event) =>
                                                                setEditingCategory({
                                                                    ...editingCategory,
                                                                    name: event.target.value,
                                                                })
                                                            }
                                                        />

                                                        <select
                                                            className="admin-inline-select"
                                                            value={editingCategory.type}
                                                            onChange={(event) =>
                                                                setEditingCategory({
                                                                    ...editingCategory,
                                                                    type: event.target.value as 'yarn' | 'garment',
                                                                })
                                                            }
                                                        >
                                                            <option value="garment">Garment</option>
                                                            <option value="yarn">Yarn</option>
                                                        </select>

                                                        <input
                                                            className="admin-inline-input"
                                                            value={editingCategory.slug || ''}
                                                            onChange={(event) =>
                                                                setEditingCategory({
                                                                    ...editingCategory,
                                                                    slug: event.target.value,
                                                                })
                                                            }
                                                            placeholder="Slug"
                                                        />

                                                        <button
                                                            type="button"
                                                            className="admin-action-btn admin-action-btn-edit"
                                                            onClick={() => void handleSaveCategory(editingCategory)}
                                                        >
                                                            Save
                                                        </button>

                                                        <button
                                                            type="button"
                                                            className="admin-action-btn admin-action-btn-delete"
                                                            onClick={() => setEditingCategory(null)}
                                                        >
                                                            Cancel
                                                        </button>
                                                    </>
                                                ) : (
                                                    <>
                                                        <div className="admin-item-info admin-item-info-category">
                                                            <span className="admin-item-name">{category.name}</span>
                                                        </div>

                                                        <button
                                                            type="button"
                                                            className="admin-action-btn admin-action-btn-edit"
                                                            onClick={() => setEditingCategory({ ...category })}
                                                        >
                                                            Edit
                                                        </button>

                                                        <button
                                                            type="button"
                                                            className="admin-action-btn admin-action-btn-delete"
                                                            onClick={() => void handleDeleteCategory(category.id)}
                                                        >
                                                            Delete
                                                        </button>
                                                    </>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </section>
                    )}
                </main>

                <button type="button" className="admin-back-link admin-back-link-bottom" onClick={() => navigate(-1)}>
                    <span className="admin-back-link-line" aria-hidden="true" />
                    <span>Back</span>
                </button>
            </div>

            {productModal.open ? (
                <AddEditProductModal
                    product={productModal.product}
                    categories={categories}
                    token={token}
                    onSave={handleSaveProduct}
                    onClose={() => setProductModal({ open: false, product: null })}
                />
            ) : null}

            {addCategoryModal ? <AddCategoryModal token={token} onClose={() => setAddCategoryModal(false)} /> : null}
        </div>
    );
};

export default AdminPanel;
