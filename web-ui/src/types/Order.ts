export interface Order {
    id: number;
    user_id?: number;
    total: number;
    status: string;
    created_at?: string;
}
