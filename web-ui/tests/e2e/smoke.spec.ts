import { expect, test } from '@playwright/test';

test('static public routes render', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Petelka/i);

    await page.goto('/contact-info');
    await expect(page.locator('h1')).toContainText(/Contacts/i);

    await page.goto('/order-info');
    await expect(page.locator('h1')).toContainText(/How to order/i);
});
