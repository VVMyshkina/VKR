import React, { useState } from 'react';
import Modal from './Modal';
import { useCategoriesQuery } from '../../entities/category/model/queries';
import { useDeleteCategoryMutation } from '../../entities/category/model/mutations';
import { useToast } from '../../shared/ui/ToastProvider';

interface DeleteCategoryModalProps {
    onClose: () => void;
    token: string | null;
}

const DeleteCategoryModal: React.FC<DeleteCategoryModalProps> = ({ onClose, token }) => {
    void token;
    const categoriesQuery = useCategoriesQuery();
    const deleteCategoryMutation = useDeleteCategoryMutation();
    const { pushToast } = useToast();
    const [selectedCategory, setSelectedCategory] = useState<number | null>(null);

    const categories = categoriesQuery.data ?? [];

    const handleDelete = async () => {
        if (!selectedCategory) {
            return;
        }

        try {
            await deleteCategoryMutation.mutateAsync(selectedCategory);
            onClose();
        } catch {
            pushToast({ kind: 'error', message: 'Failed to delete the category.' });
        }
    };

    return (
        <Modal isOpen={true} onClose={onClose}>
            <h3 className="modal-title">Delete category</h3>
            <select
                onChange={(event) => setSelectedCategory(Number(event.target.value))}
                className="modal-select-blue"
                value={selectedCategory ?? ''}
            >
                <option value="">Select a category</option>
                {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                        {category.name}
                    </option>
                ))}
            </select>
            <div className="modal-actions">
                <button
                    onClick={() => void handleDelete()}
                    disabled={!selectedCategory || deleteCategoryMutation.isPending}
                    className="modal-btn-outline modal-btn-danger"
                >
                    Delete
                </button>
                <button onClick={onClose} className="modal-btn-outline">
                    Cancel
                </button>
            </div>
        </Modal>
    );
};

export default DeleteCategoryModal;

