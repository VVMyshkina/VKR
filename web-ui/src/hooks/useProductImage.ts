import { useQuery } from "@tanstack/react-query";

export const useProductImage = (imageId?: string) => {
    return useQuery({
        queryKey: ["productImage", imageId],
        queryFn: async () => {
            if (!imageId) return null;
            const res = await fetch(
                `${import.meta.env.VITE_API_PHOTO}${imageId}`
            );
            if (!res.ok) throw new Error("Ошибка загрузки изображения");

            const data = await res.json();
            return data.url as string; // берем прямую ссылку
        },
        enabled: !!imageId, // не запускаем без id
        staleTime: 5 * 60 * 1000, // 5 минут кэш
        gcTime: 30 * 60 * 1000,
    });
};
