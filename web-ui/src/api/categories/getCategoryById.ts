import { buildApiUrl } from '../../shared/config/env';
import type { CategoryType } from '../../types/Category';

export default async function getCategoryById(id: number, token: string | null): Promise<CategoryType> {
    try {
        const response = await fetch(buildApiUrl(`/categories/${id}`), {
            method: 'GET',
            headers: {
                'Authorization': token ? `Bearer ${token}` : '',
                'Content-Type': 'application/json',
            },
        });

        if (!response.ok) {
            if (response.status === 404) {
                throw new Error('РљР°С‚РµРіРѕСЂРёСЏ РЅРµ РЅР°Р№РґРµРЅР°.');
            }
            throw new Error(`РћС€РёР±РєР° HTTP: ${response.status}`);
        }

        const data: CategoryType = await response.json();
        return data;
    } catch (error) {
        throw new Error(`РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ РєР°С‚РµРіРѕСЂРёСЋ: ${error instanceof Error ? error.message : 'РќРµРёР·РІРµСЃС‚РЅР°СЏ РѕС€РёР±РєР°'}`);
    }
}
