import { expect, test } from '@playwright/test';

test('desktop dashboard honors the saved 12-column widget coordinates', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'The 12-column layout is a desktop-only behavior.');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await page.getByLabel('Experience preset').selectOption('balanced');

  const grid = page.locator('.alp-dashboard-canvas');
  await expect(grid).toBeVisible();

  const expectedWidgets = [
    { id: 'welcome', column: '1', span: 'span 7' },
    { id: 'calendarCompact', column: '8', span: 'span 5' },
    { id: 'dailyPlan', column: '1', span: 'span 7' },
    { id: 'focus', column: '8', span: 'span 5' },
    { id: 'habits', column: '8', span: 'span 5' },
    { id: 'upNext', column: '8', span: 'span 5' },
    { id: 'weekly', column: '1', span: 'span 6' },
  ];

  for (const expected of expectedWidgets) {
    const widget = page.locator(`#widget-${expected.id}`);
    await expect(widget).toBeVisible();
    await expect.poll(async () => widget.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        columnStart: style.gridColumnStart,
        columnEnd: style.gridColumnEnd,
        width: element.getBoundingClientRect().width,
      };
    })).toMatchObject({
      columnStart: expected.column,
      columnEnd: expected.span,
    });
    await expect.poll(() => widget.evaluate((element) => element.getBoundingClientRect().width)).toBeGreaterThan(300);
  }

  const gridColumns = await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.trim().split(' ').filter(Boolean).length);
  expect(gridColumns).toBe(12);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
});
