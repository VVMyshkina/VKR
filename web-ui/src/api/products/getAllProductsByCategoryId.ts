import {$host} from "../index.ts";
import type {Product} from "../../types/Product.ts";

const getAllProductsByCategoryId = async(id: number, token: string | null) => {
    try {
        const config = {
            method: 'get',
            maxBodyLength: Infinity,
            url: `/products/category/${id}`,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token?.toString()}`
            },
        };
        const response = await $host.request<Product[]>(config);
        return response.data;
    } catch (error) {
        console.error("Ошибка при сохранении данных:", error);
    }
}

export default getAllProductsByCategoryId;