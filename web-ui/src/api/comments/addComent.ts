import type { Comment} from "../../types/Comment.ts";

export default async function addComent(productId: number, review: { text: string }, token: string | null): Promise<Comment | undefined> {
    console.log(`Заглушка: отправка отзыва для продукта ${productId}`, review, token);
    // Пример: return Promise.resolve({ id: Date.now(), author: 'User', rating, comment });
    return undefined;
}