import axios, { AxiosError } from 'axios';

export class ApiError extends Error {
    public readonly status?: number;
    public readonly code?: string;
    public readonly details?: unknown;

    constructor(message: string, options: { status?: number; code?: string; details?: unknown } = {}) {
        super(message);
        this.name = 'ApiError';
        this.status = options.status;
        this.code = options.code;
        this.details = options.details;
    }
}

const getMessageFromPayload = (data: unknown): string | null => {
    if (typeof data === 'string' && data.trim().length > 0) {
        return data;
    }

    if (data && typeof data === 'object') {
        const message = Reflect.get(data, 'message');
        if (typeof message === 'string' && message.trim().length > 0) {
            return message;
        }

        const error = Reflect.get(data, 'error');
        if (typeof error === 'string' && error.trim().length > 0) {
            return error;
        }
    }

    return null;
};

export const normalizeApiError = (error: unknown): ApiError => {
    if (error instanceof ApiError) {
        return error;
    }

    if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        const status = axiosError.response?.status;
        const message =
            getMessageFromPayload(axiosError.response?.data) ??
            axiosError.message ??
            'Failed to complete the request.';

        return new ApiError(message, {
            status,
            code: axiosError.code,
            details: axiosError.response?.data,
        });
    }

    if (error instanceof Error) {
        return new ApiError(error.message);
    }

    return new ApiError('An unexpected error occurred.');
};

export const getUserFacingErrorMessage = (error: unknown, fallback = 'Something went wrong.'): string => {
    const apiError = normalizeApiError(error);
    return apiError.message || fallback;
};
