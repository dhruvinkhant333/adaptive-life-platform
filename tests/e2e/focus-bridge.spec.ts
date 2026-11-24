import { expect, test } from '@playwright/test';

test('Today task starts linked focus and offers a persisted post-session review', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-24T09:00:00.000Z') });
  await page.goto('/');

  const quickCapture = page.getByRole('textbox', { name: 'Quick capture task', exact: true });
  await quickCapture.fill('Prepare release notes');
  await quickCapture.press('Enter');

  const todayTasks = page.getByRole('region', { name: 'Today’s tasks', exact: true });
  const startFocus = todayTasks.getByRole('button', { name: 'Start focus on Prepare release notes' });
  await expect(startFocus).toBeVisible();
  await startFocus.click();

  await expect(page).toHaveURL('/focus');
  await expect(page.getByText('SESSION IN PROGRESS')).toBeVisible();
  await expect(page.getByText('Working on: Prepare release notes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();

  await page.clock.fastForward(25 * 60_000);

  const review = page.getByRole('region', { name: 'Post-session review' });
  await expect(review.getByRole('heading', { name: 'How did that session go?' })).toBeVisible();
  await review.getByRole('button', { name: 'Focused', exact: true }).click();
  await expect(review).toContainText('Your reflection: Focused.');
  await review.getByRole('button', { name: 'Mark Prepare release notes complete' }).click();
  await expect(review.getByRole('button', { name: 'Mark Prepare release notes complete' })).toHaveCount(0);

  await page.reload();
  const recentSessions = page.locator('.focus-aside');
  await expect(recentSessions).toContainText('25 minute session');
  await expect(recentSessions).toContainText('Focused');

  await page.goto('/plan');
  await page.getByLabel('Show completed').check();
  await expect(page.getByRole('button', { name: 'Reopen Prepare release notes' })).toBeVisible();
});
