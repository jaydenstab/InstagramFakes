import { test, expect } from '@playwright/test';

test('demo-first flow shows results with aligned following count', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: /Who's not following you back/i })).toBeVisible({
    timeout: 30_000,
  });

  await page.getByRole('button', { name: /Try demo — see how it works/i }).click();

  await expect(page.getByRole('heading', { name: /Analysis complete/i })).toBeVisible({
    timeout: 30_000,
  });

  await expect(page.getByText(/Instagram-aligned/i)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Upload your export/i)).toBeVisible();
});
