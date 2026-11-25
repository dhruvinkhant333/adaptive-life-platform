import { expect, test } from '@playwright/test';

const taskTitle = 'Prepare comprehensive revision notes for Operating Systems lecture 5';

for (const width of [360, 375]) {
  test(`Today task actions and heading remain clear at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');

    const capture = page.getByRole('textbox', { name: 'Quick capture task', exact: true });
    await capture.fill(taskTitle);
    await capture.press('Enter');

    const taskRow = page.locator('.alp-daily-row').filter({ hasText: taskTitle });
    await expect(taskRow).toHaveCount(1);

    const startFocus = taskRow.locator('.focus-task-start');
    const focusList = taskRow.locator('.focus-task-toggle');
    await expect(startFocus).toHaveAttribute('aria-label', `Start focus on ${taskTitle}`);
    await expect(focusList).toHaveAttribute('aria-label', `Add ${taskTitle} to today's Focus list`);
    await expect(taskRow.locator('.focus-task-start span')).toBeHidden();
    await expect(taskRow.locator('.focus-task-toggle span')).toBeHidden();

    await focusList.click();
    await expect(focusList).toHaveAttribute('aria-label', `Remove ${taskTitle} from today's Focus list`);

    const rowMetrics = await taskRow.evaluate((row) => ({
      copyWidth: row.querySelector('.alp-daily-row-copy')!.getBoundingClientRect().width,
      focusButtonWidth: row.querySelector('.focus-task-toggle')!.getBoundingClientRect().width,
    }));
    expect(rowMetrics.copyWidth).toBeGreaterThanOrEqual(140);
    expect(rowMetrics.focusButtonWidth).toBeCloseTo(30, 0);

    const heading = page.locator('.alp-section-heading');
    const headingMetrics = await heading.evaluate((element) => {
      const title = element.children.item(0)!.getBoundingClientRect();
      const summary = element.children.item(1)!.getBoundingClientRect();
      const showCompleted = element.querySelector('.alp-show-completed')!.getBoundingClientRect();
      return {
        overlap: title.left < summary.right && title.right > summary.left && title.top < summary.bottom && title.bottom > summary.top,
        summaryRight: summary.right,
        headerRight: element.getBoundingClientRect().right,
        showCompletedWidth: showCompleted.width,
      };
    });
    expect(headingMetrics.overlap).toBe(false);
    expect(headingMetrics.summaryRight).toBeLessThanOrEqual(headingMetrics.headerRight + 1);
    expect(headingMetrics.showCompletedWidth).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
