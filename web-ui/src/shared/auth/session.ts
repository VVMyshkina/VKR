const TOKEN_STORAGE_KEY = 'petelka.token';
const SESSION_EVENT = 'petelka:session-change';
const UNAUTHORIZED_EVENT = 'petelka:unauthorized';

const dispatchWindowEvent = (name: string, detail?: unknown) => {
    if (typeof window === 'undefined') {
        return;
    }

    window.dispatchEvent(new CustomEvent(name, { detail }));
};

export const getStoredToken = (): string | null => {
    if (typeof window === 'undefined') {
        return null;
    }

    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
};

export const setStoredToken = (token: string | null) => {
    if (typeof window === 'undefined') {
        return;
    }

    if (token) {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }

    dispatchWindowEvent(SESSION_EVENT, token);
};

export const clearStoredToken = () => {
    setStoredToken(null);
};

export const notifyUnauthorized = () => {
    dispatchWindowEvent(UNAUTHORIZED_EVENT);
};

export const subscribeToSessionChanges = (listener: (token: string | null) => void) => {
    if (typeof window === 'undefined') {
        return () => undefined;
    }

    const handler = (event: Event) => {
        const customEvent = event as CustomEvent<string | null>;
        listener(customEvent.detail ?? null);
    };

    window.addEventListener(SESSION_EVENT, handler as EventListener);
    return () => window.removeEventListener(SESSION_EVENT, handler as EventListener);
};

export const subscribeToUnauthorized = (listener: () => void) => {
    if (typeof window === 'undefined') {
        return () => undefined;
    }

    window.addEventListener(UNAUTHORIZED_EVENT, listener);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, listener);
};
