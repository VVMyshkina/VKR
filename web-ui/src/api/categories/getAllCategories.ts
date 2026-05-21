import {$host} from "../index.ts";
import type {CategoryType} from "../../types/Category.ts";

const getAllCategories= async() => {

    try {
            const config = {
                method: 'get',
                maxBodyLength: Infinity,
                url: '/categories',
                headers: {
                    'Content-Type': 'application/json'
                },
            };
            const response = await $host.request<CategoryType[]>(config);
            return response.data;
        } catch (error) {
            console.error("Ошибка при сохранении данных:", error);
        }
}

export default getAllCategories;