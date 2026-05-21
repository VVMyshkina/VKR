import { http } from '../../../shared/api/http';
import type { SeoRouteItem } from '../model/types';

export const seoApi = {
    listRoutes: async (): Promise<SeoRouteItem[]> => {
        const response = await http.get<SeoRouteItem[]>('/public/seo/routes');
        return response.data;
    },
};
