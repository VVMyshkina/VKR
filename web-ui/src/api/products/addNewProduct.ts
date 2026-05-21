import { $host } from '../index';
import type { Product } from '../../types/Product';

export default async function addNewProduct(product: Product, token: string | null): Promise<void> {
    await $host.post('/products', product, {
        headers: token ? { Authorization: `Bearer ${token}` , 'Content-Type': 'application/json'}
                        : {'Content-Type': 'application/json'},
    });
}