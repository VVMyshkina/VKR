import {$host} from "../index.ts";
import type {Product} from "../../types/Product.ts";

const getProductById = async(id: number) => {
    try {
        const config = {
            method: 'get',
            maxBodyLength: Infinity,
            url: `/products/${id}`,
            headers: {
                'Content-Type': 'application/json'
            },
        };
        const response = await $host.request<Product>(config);
        return response.data;
    } catch (error) {
        console.error("Ошибка при сохранении данных:", error);
    }
}

export default getProductById;