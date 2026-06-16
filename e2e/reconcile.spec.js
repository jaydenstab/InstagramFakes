import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.resolve(__dirname, '../test');

test('export upload reconciles to Instagram following count', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: /Who's not following you back/i })).toBeVisible({
    timeout: 30_000,
  });

  const workflow = page.getByRole('list', { name: 'Workflow steps' });
  await workflow.getByRole('button', { name: /Review files/i }).click();
  await workflow.getByPlaceholder('e.g. 396').fill('392');

  const jsonInputs = page.locator('input[type="file"][accept=".json"]');
  await jsonInputs.nth(0).setInputFiles(path.join(fixtureDir, 'followers_1.json'));
  await jsonInputs.nth(1).setInputFiles(path.join(fixtureDir, 'following.json'));

  await page.getByRole('button', { name: /Check follow-back/i }).click();

  await expect(page.getByRole('heading', { name: /Analysis complete/i })).toBeVisible({
    timeout: 45_000,
  });

  await expect(page.getByText(/Instagram-aligned/i)).toBeVisible({ timeout: 90_000 });
});
