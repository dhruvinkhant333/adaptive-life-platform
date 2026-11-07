import { expect, test } from '@playwright/test';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/plan/calendar');
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();
});

test('desktop calendar switches between Month and Agenda and restores URL state', async ({ page }) => {
  await page.goto(`/plan/calendar?date=${today()}&view=month`);
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByText('Nothing here yet')).toHaveCount(0);
  await page.getByRole('button', { name: 'Agenda' }).click();
  await expect(page.getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/view=agenda/);
  await page.getByRole('button', { name: 'Month' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page).toHaveURL(/view=month/);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page).toHaveURL(new RegExp(`date=${today()}`));
});

test('empty month keeps the grid and agenda has one compact empty message', async ({ page }) => {
  await page.goto(`/plan/calendar?date=${today()}&view=month&categories=`);
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByTestId('calendar-agenda-empty')).toHaveCount(0);
  await expect(page.locator('.empty-state')).toHaveCount(0);

  await page.getByRole('button', { name: 'Agenda' }).click();
  await expect(page.getByTestId('calendar-agenda-empty')).toHaveCount(1);
  await expect(page.getByText('Select a category to show calendar records.')).toHaveCount(1);
  await expect(page.getByText('No records in this range', { exact: true })).toHaveCount(0);
});

test('month view exposes seven separated columns, week boundaries, today and outside-month styling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/plan/calendar?date=${today()}&view=month&categories=`);
  const firstWeek = page.locator('[role="row"][aria-label^="Week"]').first();
  await expect(firstWeek.locator('[role="cell"][data-date]')).toHaveCount(7);
  expect(await page.locator('[role="row"][aria-label^="Week"]').count()).toBeGreaterThan(3);

  const gridStyles = await page.locator('[role="cell"][data-date]').first().evaluate((cell) => {
    const row = cell.parentElement;
    const table = row?.parentElement?.parentElement?.parentElement;
    const style = getComputedStyle(cell);
    return {
      cellRightBorder: style.borderRightWidth,
      cellBorderColor: style.borderRightColor,
      rowBottomBorder: row ? getComputedStyle(row).borderBottomWidth : '0px',
      rowBorderColor: row ? getComputedStyle(row).borderBottomColor : '',
      tableBorder: table ? getComputedStyle(table).borderTopWidth : '0px',
      tableBorderColor: table ? getComputedStyle(table).borderTopColor : '',
      headerBorderColor: getComputedStyle(document.querySelector('[role="columnheader"]')!).borderBottomColor,
    };
  });
  expect(gridStyles.cellRightBorder).toBe('1px');
  expect(gridStyles.rowBottomBorder).toBe('1px');
  expect(gridStyles.tableBorder).toBe('1px');
  expect(gridStyles.cellBorderColor).not.toBe(gridStyles.rowBorderColor);
  expect(gridStyles.rowBorderColor).not.toBe(gridStyles.headerBorderColor);
  expect(gridStyles.headerBorderColor).not.toBe(gridStyles.tableBorderColor);
  await expect(page.locator('[role="cell"][aria-current="date"]')).toHaveCount(1);
  expect(await page.locator('.calendar-day-other').count()).toBeGreaterThan(0);
});

test('calendar filters preserve the single filtered-empty state', async ({ page }) => {
  await page.goto(`/plan/calendar?date=${today()}&view=agenda`);
  await expect(page.getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('checkbox', { name: 'Tasks' }).uncheck();
  await page.getByRole('checkbox', { name: 'Habits' }).uncheck();
  await page.getByRole('checkbox', { name: 'Personal events' }).uncheck();
  await expect(page.getByTestId('calendar-agenda-empty')).toContainText('Select a category to show calendar records.');
  await expect(page.getByTestId('calendar-agenda-empty')).toHaveCount(1);
  await page.getByRole('checkbox', { name: 'Tasks' }).check();
  await expect(page).toHaveURL(/categories=tasks/);
  await expect(page.getByRole('checkbox', { name: 'Tasks' })).toBeChecked();
  await expect(page.getByTestId('calendar-agenda-empty')).toHaveCount(1);
  await expect(page.getByTestId('calendar-agenda-empty')).toContainText('No records in this range for the selected categories.');

  await page.goBack();
  await expect(page).toHaveURL(/categories=$/);
  await expect(page.getByRole('checkbox', { name: 'Tasks' })).not.toBeChecked();
  await expect(page.getByTestId('calendar-agenda-empty')).toContainText('Select a category to show calendar records.');
  await page.goForward();
  await expect(page).toHaveURL(/categories=tasks/);
  await expect(page.getByRole('checkbox', { name: 'Tasks' })).toBeChecked();
});

test('mobile defaults to Agenda and remains usable without horizontal overflow', async ({ page }) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/plan/calendar');
    await expect(page.getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Month' }).click();
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).resolves.toBe(true);
    await page.getByRole('button', { name: 'Agenda' }).click();
    await expect(page.getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'true');
  }
});

test('task events navigate read-only and do not duplicate records', async ({ page }) => {
  const dueDate = today();
  const title = `Calendar test ${Date.now()}`;
  await page.getByRole('button', { name: 'Quick Add task' }).click();
  await page.getByLabel('Task title').fill(title);
  await page.getByLabel('Due date Optional').fill(dueDate);
  await page.getByRole('button', { name: 'Create task' }).click();
  const successToast = page.getByRole('status').filter({ hasText: 'Task created successfully.' });
  await expect(successToast).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Quick Add task' })).not.toBeVisible();
  await page.goto(`/plan/calendar?date=${dueDate}&view=month`);
  const event = page.getByRole('button', { name: new RegExp(title) });
  await expect(event).toBeVisible();
  await event.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/plan\/task\//);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.goto('/plan');
  await expect(page.getByText(title, { exact: true })).toHaveCount(1);
});
