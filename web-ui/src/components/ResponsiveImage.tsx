import React from 'react';
import { buildImageUrl } from '../entities/image/api/imageApi';

type ImagePreset = 'thumb' | 'card' | 'hero' | 'detail';

const PRESET_CONFIG: Record<
    ImagePreset,
    {
        widths: number[];
        sizes: string;
        width: number;
        height: number;
    }
> = {
    thumb: {
        widths: [120, 180, 240],
        sizes: '(max-width: 768px) 24vw, 120px',
        width: 120,
        height: 120,
    },
    card: {
        widths: [240, 360, 540],
        sizes: '(max-width: 768px) 44vw, (max-width: 1280px) 24vw, 18vw',
        width: 360,
        height: 360,
    },
    hero: {
        widths: [640, 960, 1280, 1600],
        sizes: '100vw',
        width: 1280,
        height: 720,
    },
    detail: {
        widths: [420, 640, 860, 1200],
        sizes: '(max-width: 768px) 100vw, 56vw',
        width: 860,
        height: 860,
    },
};

const placeholderSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320"><rect width="320" height="320" fill="#f2efe9"/><text x="50%" y="50%" fill="#8f8577" font-family="Arial" font-size="20" text-anchor="middle" dominant-baseline="middle">Petelka</text></svg>`
);

export const imagePlaceholder = `data:image/svg+xml;charset=UTF-8,${placeholderSvg}`;

interface ResponsiveImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'> {
    objectName?: string | null;
    alt: string;
    preset?: ImagePreset;
    priority?: boolean;
}

const ResponsiveImage: React.FC<ResponsiveImageProps> = ({
    objectName,
    alt,
    preset = 'card',
    priority = false,
    className,
    ...imgProps
}) => {
    const config = PRESET_CONFIG[preset];

    if (!objectName) {
        return (
            <img
                src={imagePlaceholder}
                alt={alt}
                width={config.width}
                height={config.height}
                className={className}
                loading={priority ? 'eager' : 'lazy'}
                decoding="async"
                {...imgProps}
            />
        );
    }

    const fallbackSrc = buildImageUrl(objectName, {
        width: config.widths[Math.min(1, config.widths.length - 1)],
        quality: 78,
    });

    const srcSet = config.widths
        .map((width) => `${buildImageUrl(objectName, { width, quality: 78 })} ${width}w`)
        .join(', ');

    const avifSrcSet = config.widths
        .map((width) => `${buildImageUrl(objectName, { width, quality: 62, format: 'avif' })} ${width}w`)
        .join(', ');

    const webpSrcSet = config.widths
        .map((width) => `${buildImageUrl(objectName, { width, quality: 72, format: 'webp' })} ${width}w`)
        .join(', ');

    return (
        <picture className={className}>
            <source type="image/avif" srcSet={avifSrcSet} sizes={config.sizes} />
            <source type="image/webp" srcSet={webpSrcSet} sizes={config.sizes} />
            <img
                src={fallbackSrc}
                srcSet={srcSet}
                sizes={config.sizes}
                width={config.width}
                height={config.height}
                alt={alt}
                loading={priority ? 'eager' : 'lazy'}
                fetchPriority={priority ? 'high' : 'auto'}
                decoding="async"
                className={className}
                {...imgProps}
            />
        </picture>
    );
};

export default ResponsiveImage;
