import axios, { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { env } from '../config/env';
import { getStoredToken, notifyUnauthorized } from '../auth/session';
import { normalizeApiError } from './errors';

export const http = axios.create({
    baseURL: env.apiBaseUrl,
    headers: {
        'Content-Type': 'application/json',
    },
});

export const uploadHttp = axios.create({
    baseURL: env.uploadBaseUrl,
});

const applyAuthorizationHeader = (config: InternalAxiosRequestConfig, token: string) => {
    const headers = AxiosHeaders.from(config.headers);
    headers.set('Authorization', `Bearer ${token}`);
    config.headers = headers;
    return config;
};

http.interceptors.request.use((config) => {
    const token = getStoredToken();
    if (token) {
        return applyAuthorizationHeader(config, token);
    }
    return config;
});

uploadHttp.interceptors.request.use((config) => {
    const token = getStoredToken();
    if (token) {
        return applyAuthorizationHeader(config, token);
    }
    return config;
});

const responseErrorHandler = (error: unknown) => {
    const apiError = normalizeApiError(error);
    if (apiError.status === 401) {
        notifyUnauthorized();
    }
    return Promise.reject(apiError);
};

http.interceptors.response.use((response) => response, responseErrorHandler);
uploadHttp.interceptors.response.use((response) => response, responseErrorHandler);
