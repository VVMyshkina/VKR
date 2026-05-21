export type CategoryKind = 'yarn' | 'garment';

export interface Category {
    id: number;
    name: string;
    type: CategoryKind;
    slug?: string;
    seo_title?: string;
    seo_description?: string;
    updated_at?: string;
}

export interface CategoryFormValues {
    name: string;
    type: CategoryKind;
    slug?: string;
    seo_title?: string;
    seo_description?: string;
}
