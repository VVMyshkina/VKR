import { useMutation, useQueryClient } from '@tanstack/react-query';
import imageCompression from 'browser-image-compression';
import { uploadHttp } from '../../../shared/api/http';
import { queryKeys } from '../../../shared/api/queryKeys';

interface UploadImageResponse {
    objectName?: string;
    url?: string;
}

export const useUploadImageMutation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (files: FileList | File[]) => {
            const uploaded = [];

            for (const file of Array.from(files)) {
                const compressedFile = await imageCompression(file, {
                    maxSizeMB: 1,
                    maxWidthOrHeight: 1280,
                    useWebWorker: true,
                });

                const formData = new FormData();
                formData.append('file', compressedFile, file.name);

                const response = await uploadHttp.post<UploadImageResponse>('', formData);
                if (response.data?.objectName) {
                    uploaded.push(response.data.objectName);
                    queryClient.setQueryData(queryKeys.images.detail(response.data.objectName), response.data.url || null);
                }
            }

            return uploaded;
        },
    });
};
