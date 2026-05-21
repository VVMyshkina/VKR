import type { CategoryDto } from '../api/category.dto';
import type { Category } from './types';

export const mapCategoryDto = (dto: CategoryDto): Category => ({
    ...dto,
});

export const mapCategoryList = (categories: CategoryDto[] | undefined): Category[] =>
    Array.isArray(categories) ? categories.map(mapCategoryDto) : [];
