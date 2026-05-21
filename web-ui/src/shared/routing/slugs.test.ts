import { buildCategoryPath, buildProductPath, parseEntityIdFromSlugParam, slugify } from './slugs';

describe('slug routing helpers', () => {
    it('slugifies names into URL-safe segments', () => {
        expect(slugify('Warm Cardigan')).toBe('warm-cardigan');
    });

    it('builds canonical category and product paths', () => {
        expect(buildCategoryPath({ id: 5, name: 'Yarn', slug: 'soft-yarn' })).toBe('/category/soft-yarn-5');
        expect(buildProductPath({ id: 8, name: 'Merino', slug: 'merino' })).toBe('/product/merino-8');
    });

    it('parses ids from canonical and legacy params', () => {
        expect(parseEntityIdFromSlugParam('merino-8')).toBe(8);
        expect(parseEntityIdFromSlugParam('42')).toBe(42);
        expect(parseEntityIdFromSlugParam(undefined)).toBeNull();
    });
});
