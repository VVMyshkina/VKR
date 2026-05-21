import { env } from '../../../shared/config/env';

export interface ImageVariant {
    width?: number;
    quality?: number;
    format?: string;
}

export const buildImageUrl = (objectName: string, variant: ImageVariant = {}): string => {
    if (!objectName) {
        return '';
    }

    if (objectName.startsWith('http') || objectName.startsWith('data:')) {
        return objectName;
    }

    const url = new URL(`${env.mediaBaseUrl}/${objectName}`, env.siteUrl);

    if (variant.width) {
        url.searchParams.set('w', String(variant.width));
    }
    if (variant.quality) {
        url.searchParams.set('q', String(variant.quality));
    }
    if (variant.format) {
        url.searchParams.set('format', variant.format);
    }

    if (url.origin === new URL(env.siteUrl).origin) {
        return `${url.pathname}${url.search}`;
    }

    return url.toString();
};
