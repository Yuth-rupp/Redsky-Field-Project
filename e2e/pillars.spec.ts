import { expect, test } from '@playwright/test';

async function enterPlatform(page: import('@playwright/test').Page) {
  await page.goto('/');
  const enterBtn = page.getByRole('button', { name: /Enter Command|Enter Platform|Open Command Center/i }).first();
  if (await enterBtn.isVisible().catch(() => false)) {
    await enterBtn.click();
  }
  await expect(page.locator('#main-content')).toBeVisible({ timeout: 15_000 });
}

test('all 5 pillars load cleanly with zero page errors and reconciled KPIs', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await enterPlatform(page);

  // Pillar 1: Command Center
  await expect(page.getByRole('heading', { name: /Command Center/i })).toBeVisible();
  await expect(page.getByText('917.2')).toBeVisible();

  // Pillar 2: Blocks & Harvest + interaction
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: /Blocks & Harvest/i }).click();
  await expect(page.getByRole('heading', { name: /Blocks & Harvest/i })).toBeVisible();
  await page.getByRole('tab', { name: /Stage 8/i }).click();
  await expect(page.getByText(/weighins_for_retraining|Retrain/i).first()).toBeVisible({ timeout: 10_000 });

  // Pillar 3: Yield ML & Simulator + interaction
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: /Yield ML/i }).click();
  await expect(page.getByRole('heading', { name: /Yield ML/i })).toBeVisible();
  await page.getByRole('tab', { name: /Model Card/i }).click();
  await expect(page.getByText(/-0\.488/).first()).toBeVisible({ timeout: 10_000 });

  // Pillar 4: Cashflow Stress + interaction
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: /Cashflow Stress/i }).click();
  await expect(page.getByRole('heading', { name: /Cashflow Stress/i })).toBeVisible();
  await page.getByRole('tab', { name: /Monte Carlo/i }).click();
  await expect(page.getByText(/10,000-Run/i).first()).toBeVisible({ timeout: 10_000 });

  // Pillar 5: Data & Reports + interaction
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: /Data & Reports/i }).click();
  await expect(page.getByRole('heading', { name: /Data & Reports/i })).toBeVisible();
  await page.getByRole('tab', { name: /Trust, Diff/i }).click();
  await expect(page.getByText(/Run-to-Run Lineage Diff/i).first()).toBeVisible({ timeout: 10_000 });

  expect(pageErrors).toEqual([]);
});

test('Khmer language toggle, Escape modal close, and 360px Field Mode', async ({ page }) => {
  await enterPlatform(page);

  // Toggle EN -> Khmer
  const langToggle = page.getByTestId('lang-toggle');
  await langToggle.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'km');
  await expect(langToggle).toContainText('ខ្មែរ');
  await langToggle.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  // Open Architecture modal & close with Escape
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: /Command palette/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: /Command palette/i })).toBeHidden();

  // Switch to 360px Field Mode
  await page.setViewportSize({ width: 360, height: 740 });
  await page.locator('header').getByRole('button', { name: /Field Mode/i }).click();
  await expect(page.getByText(/Quick Packhouse Weigh-In/i)).toBeVisible();
});
