import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AddCategoryModal from '../components/modals/AddCategoryModal';
import DeleteCategoryModal from '../components/modals/DeleteCategoryModal';
import EditCategoryModal from '../components/modals/EditCategoryModal';
import { PageSeo } from '../shared/seo/PageSeo';
import '../styles/CategoryManagement.css';
import back from '../assets/left-arrow-6166.svg';

interface CategoryManagementProps {
    token: string | null;
}

const CategoryManagement: React.FC<CategoryManagementProps> = ({ token }) => {
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const navigate = useNavigate();

    return (
        <div className="category-management">
            <PageSeo title="Category management" description="Petelka category management." path="/admin/categories" robots="noindex,nofollow" />
            <div className="category-header">
                <button className="category-back-button" onClick={() => navigate(-1)}>
                    <img src={back} alt="Back" className="category-back-icon" />
                </button>
                <h1 className="category-title">Category management</h1>
            </div>
            <button className="category-button" onClick={() => setIsAddModalOpen(true)}>
                Add category
            </button>
            <button className="category-button" onClick={() => setIsDeleteModalOpen(true)}>
                Delete category
            </button>
            <button className="category-button" onClick={() => setIsEditModalOpen(true)}>
                Edit category
            </button>

            {isAddModalOpen ? <AddCategoryModal token={token} onClose={() => setIsAddModalOpen(false)} /> : null}
            {isDeleteModalOpen ? <DeleteCategoryModal token={token} onClose={() => setIsDeleteModalOpen(false)} /> : null}
            {isEditModalOpen ? <EditCategoryModal token={token} onClose={() => setIsEditModalOpen(false)} /> : null}
        </div>
    );
};

export default CategoryManagement;
