import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
});

test('create and complete a task, add and check in a habit, recover paused focus, and persist customization', async ({ page }) => {
  await page.getByRole('button', { name: 'Quick Add task' }).click();
  await page.getByLabel('Task title').fill('Review chapter');
  const date = await page.evaluate(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  await page.getByLabel('Due date Optional').fill(date);
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByText('Task created successfully.')).toBeVisible();
  await page.reload();

  await page.getByRole('link', { name: 'Plan' }).first().click();
  await expect(page.getByText('Review chapter')).toBeVisible();
  await page.getByRole('button', { name: 'Complete Review chapter' }).click();
  await page.getByLabel('Show completed').check();
  await expect(page.getByRole('button', { name: 'Reopen Review chapter' })).toBeVisible();

  await page.goto('/habits');
  await page.getByLabel('Habit name').fill('Drink water');
  await page.getByRole('button', { name: 'Create habit' }).click();
  await page.getByRole('button', { name: 'Complete Drink water today' }).click();
  await expect(page.getByRole('button', { name: 'Undo Drink water today' })).toBeVisible();

  await page.goto('/focus');
  await page.getByLabel('Session length').selectOption('15');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByText('PAUSED SESSION')).toBeVisible();
  await page.reload();
  await expect(page.getByText('PAUSED SESSION')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();

  await page.getByRole('button', { name: 'Resume' }).click();
  await page.goto('/');
  await page.getByLabel('Experience preset').selectOption('analyst');
  await page.getByRole('button', { name: 'Edit dashboard' }).click();
  const removeQuest = page.getByRole('button', { name: 'Remove Quests' });
  if (await removeQuest.count()) await removeQuest.click();
  await page.reload();
  await expect(page.getByLabel('Experience preset')).toHaveValue('analyst');
  await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
});

test('mobile Discover opens the module hub and More opens secondary destinations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const nav = page.getByRole('navigation', { name: 'Mobile navigation' });
  await expect(nav.getByRole('link')).toHaveText(['Today', 'Plan', 'Focus', 'Discover', 'More']);
  await nav.getByRole('link', { name: 'Discover' }).click();
  await expect(page.getByRole('heading', { name: 'Your module hub' })).toBeVisible();
  await nav.getByRole('link', { name: 'More' }).click();
  await expect(page.getByRole('heading', { name: 'More for your workspace' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Settings & customization/ })).toBeVisible();
});

test('search stays usable as results update and appearance persists after reload', async ({ page }) => {
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox', { name: 'Search your workspace' });
  const results = page.getByRole('listbox', { name: 'Search results' });
  await search.fill('Focus');
  await expect(results.getByRole('option').first()).toBeVisible();
  await search.press('ArrowDown');
  await expect(results.getByRole('option', { selected: true })).toBeVisible();
  await search.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Global search' })).not.toBeVisible();

  await page.goto('/settings');
  await page.getByLabel('Theme').selectOption('light');
  await expect(page.getByRole('status')).toContainText('Preference saved on this device.');
  await page.reload();
  await expect(page.getByLabel('Theme')).toHaveValue('light');
});
