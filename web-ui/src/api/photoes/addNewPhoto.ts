import { $host_photo_upload} from "../index.ts";


export const uploadPhoto = async (file: File) => {
    try {
        const formData = new FormData();
        formData.append("file", file);

        const { data } = await $host_photo_upload.post("/", formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });

        return data;
    } catch (error) {
        console.error("Ошибка при загрузке фото:", error);
        throw error;
    }
};
