import React, { useMemo, useState } from 'react';
import Modal from './Modal';
import { useCategoriesQuery } from '../../entities/category/model/queries';
import { useUpdateCategoryMutation } from '../../entities/category/model/mutations';
import { useToast } from '../../shared/ui/ToastProvider';
import type { CategoryType } from '../../types/Category';

interface EditCategoryModalProps {
    onClose: () => void;
    token: string | null;
}

const EditCategoryModal: React.FC<EditCategoryModalProps> = ({ onClose, token }) => {
    void token;
    const categoriesQuery = useCategoriesQuery();
    const updateCategoryMutation = useUpdateCategoryMutation();
    const { pushToast } = useToast();
    const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
    const [draft, setDraft] = useState<CategoryType | null>(null);

    const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
    const selectedCategory = useMemo(
        () => categories.find((category) => category.id === selectedCategoryId) ?? null,
        [categories, selectedCategoryId]
    );

    const handleSelect = (id: number) => {
        setSelectedCategoryId(id);
        const category = categories.find((item) => item.id === id) ?? null;
        setDraft(category ? { ...category } : null);
    };

    const handleSave = async () => {
        if (!draft) {
            return;
        }

        try {
            await updateCategoryMutation.mutateAsync({
                id: draft.id,
                payload: {
                    name: draft.name,
                    type: draft.type,
                    slug: draft.slug,
                    seo_title: draft.seo_title,
                    seo_description: draft.seo_description,
                },
            });
            onClose();
        } catch {
            pushToast({ kind: 'error', message: 'Failed to update the category.' });
        }
    };

    return (
        <Modal isOpen={true} onClose={onClose}>
            <h3 className="modal-title">Edit category</h3>
            <select onChange={(event) => handleSelect(Number(event.target.value))} className="modal-select-blue" value={selectedCategoryId ?? ''}>
                <option value="">Select a category</option>
                {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                        {category.name}
                    </option>
                ))}
            </select>
            {selectedCategory && draft ? (
                <>
                    <input
                        type="text"
                        value={draft.name}
                        onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                        placeholder="Category name"
                        className="modal-input-blue"
                    />
                    <select
                        value={draft.type}
                        onChange={(event) => setDraft({ ...draft, type: event.target.value as 'yarn' | 'garment' })}
                        className="modal-select-blue"
                    >
                        <option value="garment">Garment</option>
                        <option value="yarn">Yarn</option>
                    </select>
                    <input
                        type="text"
                        value={draft.slug || ''}
                        onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
                        placeholder="Slug"
                        className="modal-input-blue"
                    />
                    <input
                        type="text"
                        value={draft.seo_title || ''}
                        onChange={(event) => setDraft({ ...draft, seo_title: event.target.value })}
                        placeholder="SEO title"
                        className="modal-input-blue"
                    />
                    <textarea
                        value={draft.seo_description || ''}
                        onChange={(event) => setDraft({ ...draft, seo_description: event.target.value })}
                        placeholder="SEO description"
                        className="modal-textarea-blue"
                        rows={3}
                    />
                    <div className="modal-actions">
                        <button onClick={() => void handleSave()} className="modal-btn-outline" disabled={updateCategoryMutation.isPending}>
                            Save
                        </button>
                        <button onClick={onClose} className="modal-btn-outline">
                            Cancel
                        </button>
                    </div>
                </>
            ) : null}
        </Modal>
    );
};

export default EditCategoryModal;

