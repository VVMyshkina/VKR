import { useQuery, useQueries } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/queryKeys';
import { buildImageUrl, type ImageVariant } from '../api/imageApi';

export const useImageQuery = (objectName: string | undefined, variant: ImageVariant = {}) =>
    useQuery({
        queryKey: objectName ? queryKeys.images.detail(objectName) : ['images', 'empty'],
        queryFn: async () => {
            if (!objectName) {
                return null;
            }
            return buildImageUrl(objectName, variant);
        },
        enabled: Boolean(objectName),
        staleTime: 30 * 60 * 1000,
        gcTime: 30 * 60 * 1000,
    });

export const useImagesQuery = (objectNames: string[], variant: ImageVariant = {}) =>
    useQueries({
        queries: objectNames.map((objectName) => ({
            queryKey: queryKeys.images.detail(objectName),
            queryFn: async () => buildImageUrl(objectName, variant),
            enabled: Boolean(objectName),
            staleTime: 30 * 60 * 1000,
            gcTime: 30 * 60 * 1000,
        })),
    });
