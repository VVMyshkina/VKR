import { buildApiUrl } from '../shared/config/env';

const TOKEN_QUERY_KEYS = ['token', 'access_token', 'jwt'] as const;

export type OAuthProvider = 'google' | 'vk' | 'yandex' | 'mailru';

export const extractTokenFromUrl = (href: string): string | null => {
    const url = new URL(href);

    for (const key of TOKEN_QUERY_KEYS) {
        const queryToken = url.searchParams.get(key);
        if (queryToken) {
            return queryToken;
        }
    }

    const hash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
    const hashParams = new URLSearchParams(hash);

    for (const key of TOKEN_QUERY_KEYS) {
        const hashToken = hashParams.get(key);
        if (hashToken) {
            return hashToken;
        }
    }

    if (hash && !hash.includes('=')) {
        return hash;
    }

    return null;
};

export const stripTokenFromUrl = (href: string): string => {
    const url = new URL(href);

    for (const key of TOKEN_QUERY_KEYS) {
        url.searchParams.delete(key);
    }

    const hash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
    const hashParams = new URLSearchParams(hash);
    let hasHashToken = false;

    for (const key of TOKEN_QUERY_KEYS) {
        if (hashParams.has(key)) {
            hasHashToken = true;
        }
        hashParams.delete(key);
    }

    if (hash && !hash.includes('=')) {
        hasHashToken = true;
    }

    if (hasHashToken) {
        const nextHash = hashParams.toString();
        url.hash = nextHash ? `#${nextHash}` : '';
    }

    return `${url.pathname}${url.search}${url.hash}`;
};

export const getOAuthStartUrl = (provider: OAuthProvider): string => buildApiUrl(`/auth/${provider}`);

export const getJwtPayload = <T>(token: string | null): T | null => {
    if (!token) {
        return null;
    }

    try {
        const [, payload = ''] = token.split('.');
        return JSON.parse(atob(payload)) as T;
    } catch {
        return null;
    }
};

export const isAdminToken = (token: string | null): boolean => {
    const payload = getJwtPayload<{ role?: string }>(token);
    return payload?.role === 'admin';
};
