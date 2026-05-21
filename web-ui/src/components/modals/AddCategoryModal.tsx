import React, { useState } from 'react';
import Modal from './Modal';
import { useCreateCategoryMutation } from '../../entities/category/model/mutations';
import { useToast } from '../../shared/ui/ToastProvider';
import type { CategoryType } from '../../types/Category.ts';

interface AddCategoryModalProps {
    onClose: () => void;
    token: string | null;
}

const AddCategoryModal: React.FC<AddCategoryModalProps> = ({ onClose, token }) => {
    void token;
    const [newCategory, setNewCategory] = useState<Omit<CategoryType, 'id'>>({
        name: '',
        type: 'garment',
        slug: '',
        seo_title: '',
        seo_description: '',
    });
    const createCategoryMutation = useCreateCategoryMutation();
    const { pushToast } = useToast();

    const handleSubmit = async () => {
        if (!newCategory.name.trim()) {
            pushToast({ kind: 'error', message: 'Category name is required.' });
            return;
        }

        try {
            await createCategoryMutation.mutateAsync(newCategory);
            onClose();
        } catch {
            pushToast({ kind: 'error', message: 'Failed to create the category.' });
        }
    };

    return (
        <Modal isOpen={true} onClose={onClose}>
            <h3 className="modal-title">Add category</h3>
            <input
                type="text"
                value={newCategory.name}
                onChange={(event) => setNewCategory({ ...newCategory, name: event.target.value })}
                placeholder="Name"
                className="modal-input-blue"
            />
            <select
                value={newCategory.type}
                onChange={(event) => setNewCategory({ ...newCategory, type: event.target.value as 'yarn' | 'garment' })}
                className="modal-select-blue"
            >
                <option value="garment">Garment</option>
                <option value="yarn">Yarn</option>
            </select>
            <input
                type="text"
                value={newCategory.slug || ''}
                onChange={(event) => setNewCategory({ ...newCategory, slug: event.target.value })}
                placeholder="Slug"
                className="modal-input-blue"
            />
            <input
                type="text"
                value={newCategory.seo_title || ''}
                onChange={(event) => setNewCategory({ ...newCategory, seo_title: event.target.value })}
                placeholder="SEO title"
                className="modal-input-blue"
            />
            <textarea
                value={newCategory.seo_description || ''}
                onChange={(event) => setNewCategory({ ...newCategory, seo_description: event.target.value })}
                placeholder="SEO description"
                className="modal-textarea-blue"
                rows={3}
            />

            <div className="modal-actions">
                <button className="modal-btn-outline" onClick={() => void handleSubmit()} disabled={createCategoryMutation.isPending}>
                    Save
                </button>
                <button className="modal-btn-outline" onClick={onClose}>
                    Cancel
                </button>
            </div>
        </Modal>
    );
};

export default AddCategoryModal;

