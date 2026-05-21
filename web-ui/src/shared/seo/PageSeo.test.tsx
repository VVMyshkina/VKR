import { render, waitFor } from '@testing-library/react';
import { PageSeo } from './PageSeo';

describe('PageSeo', () => {
    it('renders title, description, robots and canonical tags', async () => {
        render(<PageSeo title="Catalog" description="Catalog description" path="/" robots="noindex,nofollow" />);

        await waitFor(() => expect(document.title).toContain('Catalog'));
        expect(document.querySelector('meta[name="description"]')).toHaveAttribute('content', 'Catalog description');
        expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
        expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://petelka.shop/');
    });
});
