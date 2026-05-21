import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import '../styles/CatalogItem.css';
import basket from '../assets/basket.svg';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useCart } from '../contexts/CartContext.tsx';
import { buildImageUrl } from '../entities/image/api/imageApi';
import { buildProductPath } from '../shared/routing/slugs';
import { useToast } from '../shared/ui/ToastProvider';
import { imagePlaceholder } from './ResponsiveImage';

interface CatalogItemProps {
    id: number;
    slug?: string;
    imageId?: string;
    name: string;
    composition: string;
    price: number;
    imageAlt?: string;
    onAddToCart?: () => void;
    className?: string;
}

const CatalogItem: React.FC<CatalogItemProps> = ({
    id,
    slug,
    imageId,
    name,
    price,
    imageAlt,
    className = '',
}) => {
    const navigate = useNavigate();
    const { token } = useAuth();
    const { addItem } = useCart();
    const { pushToast } = useToast();
    const [hasImageError, setHasImageError] = useState(false);
    const productPath = buildProductPath({ id, name, slug });
    const imageSrc = useMemo(() => {
        if (!imageId || hasImageError) {
            return imagePlaceholder;
        }

        return buildImageUrl(imageId, {
            width: className.includes('--large') ? 640 : 360,
            quality: 78,
        });
    }, [className, hasImageError, imageId]);

    const handleAddToCart = async (event: React.MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();

        if (!token) {
            navigate('/login');
            return;
        }

        try {
            await addItem(id);
            pushToast({
                kind: 'success',
                message: 'Item added to cart.',
            });
        } catch {
            pushToast({
                kind: 'error',
                message: 'Failed to add the item to the cart.',
            });
        }
    };

    return (
        <div className={`product-card ${className}`}>
            <button
                type="button"
                className="cart-icon-overlay"
                onClick={handleAddToCart}
                aria-label={`Добавить ${name} в корзину`}
            >
                <img src={basket} alt="" className="cart-icon-catalog-item" />
            </button>

            <Link to={productPath} className="product-link">
                <div className={`product-image-container ${className}`}>
                    <div className={`product-image ${className}`}>
                        <img
                            src={imageSrc}
                            alt={imageAlt || name}
                            className={className}
                            loading="lazy"
                            decoding="async"
                            onError={() => setHasImageError(true)}
                        />
                    </div>
                </div>

                <div className="product-info-bottom-catalogitem">
                    <p className="product-price-catalogitem">{price.toLocaleString('ru-RU')} руб</p>
                    <p className="product-name-bottom-catalogitem">{name.toUpperCase()}</p>
                </div>
            </Link>
        </div>
    );
};

export default CatalogItem;

