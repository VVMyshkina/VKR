import { $host } from '../index';
import type { Product } from '../../types/Product';

export default async function changeProduct(product: Product, token: string | null): Promise<void> {
    await $host.put(`/products/${product.id}`, product, {
        headers: token ? { Authorization: `Bearer ${token}` , 'Content-Type': 'application/json'}
                        : {'Content-Type': 'application/json'},
    });
}