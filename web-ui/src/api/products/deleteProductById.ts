import { $host } from '../index';

export default async function deleteProductById(id: number, token: string | null): Promise<void> {
    await $host.delete(`/products/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` , 'Content-Type': 'application/json'}
                        : {'Content-Type': 'application/json'},
    });
}