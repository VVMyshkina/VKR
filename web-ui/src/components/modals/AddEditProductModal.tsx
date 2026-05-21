import React, { useEffect, useState } from 'react';
import Modal from './Modal';
import type { Product } from '../../types/Product';
import type { CategoryType } from '../../types/Category';
import ResponsiveImage from '../ResponsiveImage';
import { useUploadImageMutation } from '../../entities/image/model/mutations';
import { useToast } from '../../shared/ui/ToastProvider';
import '../../styles/Modal.css';

interface AddEditProductModalProps {
    product: Product | null;
    categories: CategoryType[];
    token: string | null;
    onSave: (product: Product) => Promise<void>;
    onClose: () => void;
}

const buildEmptyProduct = (categories: CategoryType[]): Product => ({
    id: 0,
    name: '',
    description: '',
    price: 0,
    images: [],
    category_id: categories[0]?.id || 1,
    type: categories[0]?.type || 'garment',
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
});

const AddEditProductModal: React.FC<AddEditProductModalProps> = ({ product, categories, token, onSave, onClose }) => {
    void token;
    const [formData, setFormData] = useState<Product>(product ?? buildEmptyProduct(categories));
    const uploadImageMutation = useUploadImageMutation();
    const { pushToast } = useToast();

    useEffect(() => {
        setFormData(product ?? buildEmptyProduct(categories));
    }, [categories, product]);

    const update = (partial: Partial<Product>) => {
        setFormData((current) => ({ ...current, ...partial }));
    };

    const handleCategoryChange = (nextCategoryId: number) => {
        const category = categories.find((item) => item.id === nextCategoryId);
        update({
            category_id: nextCategoryId,
            type: category?.type || formData.type,
        });
    };

    const handleImagesUpload = async (files: FileList | null) => {
        if (!files) {
            return;
        }

        try {
            const uploaded = await uploadImageMutation.mutateAsync(files);
            update({ images: [...formData.images, ...uploaded] });
        } catch {
            pushToast({ kind: 'error', message: 'Failed to upload images.' });
        }
    };

    const handleRemoveImage = (index: number) => {
        update({ images: formData.images.filter((_, currentIndex) => currentIndex !== index) });
    };

    const handleSubmit = async () => {
        if (!formData.name.trim()) {
            pushToast({ kind: 'error', message: 'Product name is required.' });
            return;
        }

        if (!formData.category_id) {
            pushToast({ kind: 'error', message: 'Category is required.' });
            return;
        }

        try {
            await onSave({
                ...formData,
                price: Number(formData.price) || 0,
                length_in_100g: Number(formData.length_in_100g) || 0,
            });
        } catch {
            pushToast({ kind: 'error', message: 'Failed to save the product.' });
        }
    };

    return (
        <Modal isOpen={true} onClose={onClose}>
            <h3 className="modal-title">{formData.id ? 'Edit product' : 'Add product'}</h3>

            <div className="modal-images-gallery">
                {formData.images.map((imageId, index) => (
                    <div key={`${imageId}-${index}`} className="modal-image-thumb">
                        <ResponsiveImage objectName={imageId} alt={formData.image_alt || formData.name || 'Product image'} preset="thumb" />
                        <button type="button" className="modal-image-remove" onClick={() => handleRemoveImage(index)}>
                            &times;
                        </button>
                    </div>
                ))}
            </div>

            <label className="modal-upload-btn">
                {uploadImageMutation.isPending ? 'Uploading...' : 'Upload images'}
                <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={(event) => void handleImagesUpload(event.target.files)}
                    disabled={uploadImageMutation.isPending}
                    style={{ display: 'none' }}
                />
            </label>

            <div className="modal-row">
                <select
                    className="modal-select-blue"
                    value={formData.category_id}
                    onChange={(event) => handleCategoryChange(Number(event.target.value))}
                >
                    {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                            {category.name}
                        </option>
                    ))}
                </select>
                <select
                    className="modal-select-blue"
                    value={formData.type}
                    onChange={(event) => update({ type: event.target.value as Product['type'] })}
                >
                    <option value="garment">Garment</option>
                    <option value="yarn">Yarn</option>
                </select>
            </div>

            <div className="modal-row">
                <input
                    className="modal-input-blue"
                    value={formData.name}
                    onChange={(event) => update({ name: event.target.value })}
                    placeholder="Name"
                />
                <input
                    className="modal-input-blue"
                    type="number"
                    value={formData.price || ''}
                    onChange={(event) => update({ price: Number(event.target.value) })}
                    placeholder="Price"
                />
            </div>

            <textarea
                className="modal-textarea-blue"
                value={formData.description}
                onChange={(event) => update({ description: event.target.value })}
                placeholder="Description"
                rows={4}
            />

            <div className="modal-row">
                <input
                    className="modal-input-blue"
                    value={formData.slug || ''}
                    onChange={(event) => update({ slug: event.target.value })}
                    placeholder="Slug"
                />
                <input
                    className="modal-input-blue"
                    value={formData.image_alt || ''}
                    onChange={(event) => update({ image_alt: event.target.value })}
                    placeholder="Image alt"
                />
            </div>

            <div className="modal-row">
                <input
                    className="modal-input-blue"
                    value={formData.seo_title || ''}
                    onChange={(event) => update({ seo_title: event.target.value })}
                    placeholder="SEO title"
                />
                <input
                    className="modal-input-blue"
                    value={formData.seo_description || ''}
                    onChange={(event) => update({ seo_description: event.target.value })}
                    placeholder="SEO description"
                />
            </div>

            <h4 className="modal-section-title">Attributes</h4>
            <div className="modal-row modal-row-3">
                <input
                    className="modal-input-blue"
                    value={formData.composition || ''}
                    onChange={(event) => update({ composition: event.target.value })}
                    placeholder="Composition"
                />
                <input
                    className="modal-input-blue"
                    value={formData.color || ''}
                    onChange={(event) => update({ color: event.target.value })}
                    placeholder="Color"
                />
                <input
                    className="modal-input-blue"
                    value={formData.country_of_origin || ''}
                    onChange={(event) => update({ country_of_origin: event.target.value })}
                    placeholder="Country"
                />
            </div>

            <div className="modal-row modal-row-3">
                <input
                    className="modal-input-blue"
                    value={formData.size || ''}
                    onChange={(event) => update({ size: event.target.value })}
                    placeholder="Size"
                />
                <input
                    className="modal-input-blue"
                    value={formData.garment_length || ''}
                    onChange={(event) => update({ garment_length: event.target.value })}
                    placeholder="Garment length"
                />
                <input
                    className="modal-input-blue"
                    type="number"
                    value={formData.length_in_100g || ''}
                    onChange={(event) => update({ length_in_100g: Number(event.target.value) })}
                    placeholder="Length in 100g"
                />
            </div>

            <div className="modal-actions">
                <button className="modal-btn-outline" onClick={() => void handleSubmit()} disabled={uploadImageMutation.isPending}>
                    Save
                </button>
                <button className="modal-btn-outline" onClick={onClose}>
                    Cancel
                </button>
            </div>
        </Modal>
    );
};

export default AddEditProductModal;

