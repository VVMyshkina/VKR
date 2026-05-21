export interface UserSession {
    token: string | null;
    isAuthenticated: boolean;
    isAdmin: boolean;
}

export interface LoginResponse {
    token?: string;
}

export interface RegisterPayload {
    email: string;
    password: string;
    name: string;
}
