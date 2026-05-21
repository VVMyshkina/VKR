/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState } from 'react';
import { extractTokenFromUrl, stripTokenFromUrl } from '../utils/auth';
import {
    clearStoredToken,
    getStoredToken,
    setStoredToken,
    subscribeToSessionChanges,
    subscribeToUnauthorized,
} from '../shared/auth/session';

interface AuthContextValue {
    token: string | null;
    setToken: (token: string | null) => void;
    logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const getInitialToken = (): string | null => {
    if (typeof window === 'undefined') {
        return null;
    }

    return extractTokenFromUrl(window.location.href) ?? getStoredToken();
};

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
    const [token, setTokenState] = useState<string | null>(getInitialToken);

    useEffect(() => {
        if (typeof window === 'undefined') {
            return;
        }

        const urlToken = extractTokenFromUrl(window.location.href);
        if (!urlToken) {
            return;
        }

        const cleanUrl = stripTokenFromUrl(window.location.href);
        window.history.replaceState({}, document.title, cleanUrl);
    }, []);

    useEffect(() => {
        setStoredToken(token);
    }, [token]);

    useEffect(() => subscribeToSessionChanges(setTokenState), []);

    useEffect(
        () =>
            subscribeToUnauthorized(() => {
                setTokenState(null);
                clearStoredToken();
            }),
        []
    );

    const setToken = (nextToken: string | null) => {
        setTokenState(nextToken);
    };

    const logout = () => {
        setTokenState(null);
        clearStoredToken();
    };

    return (
        <AuthContext.Provider
            value={{
                token,
                setToken,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = (): AuthContextValue => {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error('useAuth must be used within AuthProvider');
    }

    return context;
};

