import { useEffect } from 'react';
import { buildAbsoluteUrl, env } from '../config/env';

export interface PageSeoProps {
    title: string;
    description?: string;
    path: string;
    image?: string;
    robots?: string;
    type?: 'website' | 'product' | 'article';
    jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

const SEO_ATTRIBUTE = 'data-petelka-seo';

const upsertMeta = (attribute: 'name' | 'property', key: string, content: string) => {
    let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);

    if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
    }

    element.setAttribute('content', content);
    element.setAttribute(SEO_ATTRIBUTE, 'true');
};

const upsertCanonical = (href: string) => {
    let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');

    if (!element) {
        element = document.createElement('link');
        element.setAttribute('rel', 'canonical');
        document.head.appendChild(element);
    }

    element.setAttribute('href', href);
    element.setAttribute(SEO_ATTRIBUTE, 'true');
};

const removeManagedSeo = () => {
    document.head.querySelectorAll(`[${SEO_ATTRIBUTE}="true"]`).forEach((node) => node.remove());
};

export const PageSeo: React.FC<PageSeoProps> = ({
    title,
    description = env.defaultDescription,
    path,
    image,
    robots = 'index,follow',
    type = 'website',
    jsonLd,
}) => {
    useEffect(() => {
        const canonical = buildAbsoluteUrl(path);
        const absoluteImage = image ? buildAbsoluteUrl(image) : undefined;
        const pageTitle = title.includes(env.siteName) ? title : `${title} | ${env.siteName}`;
        const jsonLdItems = Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : [];
        const previousTitle = document.title;

        document.title = pageTitle;
        removeManagedSeo();

        upsertMeta('name', 'description', description);
        upsertMeta('name', 'robots', robots);
        upsertCanonical(canonical);

        upsertMeta('property', 'og:site_name', env.siteName);
        upsertMeta('property', 'og:type', type);
        upsertMeta('property', 'og:title', pageTitle);
        upsertMeta('property', 'og:description', description);
        upsertMeta('property', 'og:url', canonical);

        upsertMeta('name', 'twitter:card', absoluteImage ? 'summary_large_image' : 'summary');
        upsertMeta('name', 'twitter:title', pageTitle);
        upsertMeta('name', 'twitter:description', description);

        if (absoluteImage) {
            upsertMeta('property', 'og:image', absoluteImage);
            upsertMeta('name', 'twitter:image', absoluteImage);
        }

        jsonLdItems.forEach((item) => {
            const script = document.createElement('script');
            script.type = 'application/ld+json';
            script.text = JSON.stringify(item);
            script.setAttribute(SEO_ATTRIBUTE, 'true');
            document.head.appendChild(script);
        });

        return () => {
            removeManagedSeo();
            document.title = previousTitle;
        };
    }, [description, image, jsonLd, path, robots, title, type]);

    return null;
};
