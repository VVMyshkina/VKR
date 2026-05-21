import {$host} from "../index.ts";

const deleteCategory = async(id: number, token: string | null): Promise<void> => {
    if (token) {
        try {
            const config = {
                method: 'delete',
                maxBodyLength: Infinity,
                url: `/categories/${id}`,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token.toString()}`
                },
            };
            const response = await $host.request(config);
            if (response.status === 204) {
                console.log("Данные сохранены успешно");
            } else {
                console.error("Ошибка при сохранении данных:", response.data);
            }
        } catch (error) {
            console.error("Ошибка при сохранении данных:", error);
        }
    }
}

export default deleteCategory;