const getStringEnv = (value: string | undefined, fallback: string): string =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;

const trimTrailingSlashes = (value: string): string => value.replace(/\/+$/, '');

export const env = {
    apiBaseUrl: getStringEnv(import.meta.env.VITE_API_BASE_URL, '/api'),
    uploadBaseUrl: getStringEnv(import.meta.env.VITE_UPLOAD_BASE_URL, '/upload'),
    mediaBaseUrl: getStringEnv(import.meta.env.VITE_MEDIA_BASE_URL, '/media'),
    siteUrl: getStringEnv(import.meta.env.VITE_SITE_URL, 'https://petelka.shop'),
    siteName: getStringEnv(import.meta.env.VITE_SITE_NAME, 'Petelka'),
    defaultTitle: getStringEnv(import.meta.env.VITE_DEFAULT_TITLE, 'Petelka'),
    defaultDescription: getStringEnv(
        import.meta.env.VITE_DEFAULT_DESCRIPTION,
        'Petelka catalog of handmade knitwear and yarn.'
    ),
};

const buildBaseUrl = (baseUrl: string, path: string): string => {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${trimTrailingSlashes(baseUrl)}${normalizedPath}`;
};

export const buildApiUrl = (path: string): string => buildBaseUrl(env.apiBaseUrl, path);

export const buildUploadUrl = (path: string): string => buildBaseUrl(env.uploadBaseUrl, path);

export const buildMediaUrl = (path: string): string => buildBaseUrl(env.mediaBaseUrl, path);

export const buildAbsoluteUrl = (path: string): string => {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return new URL(normalizedPath, env.siteUrl).toString();
};
