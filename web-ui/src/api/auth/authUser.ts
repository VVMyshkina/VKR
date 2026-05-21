import { http } from '../../shared/api/http';
import type { LoginResponse, RegisterPayload } from '../../entities/auth/model/types';
import type { User } from '../../types/User.ts';

export interface RegisterResponse extends User {
    token?: string;
}

export const authUser = async (login: string, password: string): Promise<LoginResponse> => {
    const response = await http.post<LoginResponse>('/auth/login', {
        email: login,
        password,
    });

    return response.data;
};

export const registerUser = async (
    payloadOrEmail: RegisterPayload | string,
    maybePassword?: string,
    maybeName?: string
): Promise<RegisterResponse> => {
    const payload: RegisterPayload =
        typeof payloadOrEmail === 'string'
            ? {
                  email: payloadOrEmail,
                  password: maybePassword ?? '',
                  name: maybeName ?? '',
              }
            : payloadOrEmail;

    const response = await http.post<RegisterResponse>('/auth/register', payload);
    return response.data;
};
