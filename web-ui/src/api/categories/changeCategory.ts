import {$host} from "../index.ts";
import type {CategoryType} from "../../types/Category.ts";

const changeCategory = async(categoryUnit: CategoryType, token: string | null): Promise<void> => {
    if (token) {
        try {
            const config = {
                method: 'put',
                maxBodyLength: Infinity,
                url: `/categories/${categoryUnit.id}`,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token.toString()}`
                },
                data: categoryUnit
            };
            const response = await $host.request(config);
            if (response.status === 200) {
                console.log("Данные сохранены успешно");
            } else {
                console.error("Ошибка при сохранении данных:", response.data);
            }
        } catch (error) {
            console.error("Ошибка при сохранении данных:", error);
        }
    }
}

export default changeCategory;