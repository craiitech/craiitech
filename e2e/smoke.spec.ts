import { expect, test } from '@playwright/test';

test.describe('UAQA Portal public smoke tests', () => {
  test('landing page loads with UAQA Portal branding and login navigation', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.ok()).toBeTruthy();

    await expect(page.getByRole('heading', { level: 1 })).toContainText(/UAQA/i);
    const loginLink = page.getByRole('link', { name: /sign in|login|enter|portal/i }).first();
    await expect(loginLink).toBeVisible();
  });

  test('login page renders sign-in interface cleanly', async ({ page }) => {
    const response = await page.goto('/login');
    expect(response?.ok()).toBeTruthy();

    await expect(page.getByRole('heading', { name: /UAQA/i })).toBeVisible();
  });

  test('unknown route displays branded 404 recovery page', async ({ page }) => {
    const response = await page.goto('/e2e-non-existent-route');
    expect(response?.status()).toBe(404);

    await expect(page.getByText('Error 404')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Page Not Found' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Portal Home/i })).toHaveAttribute('href', '/');
    await expect(page.getByRole('link', { name: /Go to Dashboard/i })).toHaveAttribute('href', '/dashboard');
  });

  test('legal pages (/privacy and /terms) load with HTTP 200', async ({ page }) => {
    const privacyResponse = await page.goto('/privacy');
    expect(privacyResponse?.status()).toBe(200);
    await expect(page.locator('body')).not.toBeEmpty();
    await expect(page.getByRole('heading').first()).toBeVisible();

    const termsResponse = await page.goto('/terms');
    expect(termsResponse?.status()).toBe(200);
    await expect(page.locator('body')).not.toBeEmpty();
    await expect(page.getByRole('heading').first()).toBeVisible();
  });
});
