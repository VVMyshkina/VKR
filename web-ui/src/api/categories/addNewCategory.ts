import {$host} from "../index.ts";
import type {CategoryType} from "../../types/Category.ts";

const addNewCategory = async(categoryUnit: CategoryType, token: string | null): Promise<void> => {
    if (token) {
        try {
            const config = {
                method: 'post',
                maxBodyLength: Infinity,
                url: '/categories',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token.toString()}`
                },
                data: {
                    name: categoryUnit.name,
                    type: categoryUnit.type,
                }
            };
            console.log(config)
            const response = await $host.request(config);
            console.log(response)
            if (response.status === 201) {
                console.log("Данные сохранены успешно");
            } else {
                console.error("Ошибка при сохранении данных:", response.data);
            }
        } catch (error) {
            console.error("Ошибка при сохранении данных:", error);
        }
    }
}

export default addNewCategory;