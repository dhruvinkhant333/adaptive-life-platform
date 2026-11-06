import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
});

test('create and complete a task, add and check in a habit, recover paused focus, and persist customization', async ({ page }) => {
  await page.getByRole('button', { name: 'Quick Add task' }).click();
  await page.getByLabel('Task title').fill('Review chapter');
  await expect(page.getByLabel('Project', { exact: true })).toHaveValue('');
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

test('projects create tasks, derive progress, and support task reassignment', async ({ page }) => {
  await page.goto('/plan/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Writing project');
  await page.getByLabel('Description Optional').fill('A personal project description');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await page.getByRole('link', { name: /Writing project/ }).click();
  await expect(page.getByRole('heading', { name: 'Writing project' })).toBeVisible();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task title').fill('Draft outline');
  await expect(page.getByLabel('Project', { exact: true })).toHaveValue(/.+/);
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByText('Draft outline')).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Writing project progress' })).toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('button', { name: 'Complete Draft outline' }).click();
  await expect(page.getByRole('progressbar', { name: 'Writing project progress' })).toHaveAttribute('aria-valuenow', '100');
  await page.getByLabel('Show completed').check();
  await page.getByRole('button', { name: 'Edit Draft outline' }).click();
  await page.getByRole('dialog', { name: 'Edit task' }).getByLabel('Project', { exact: true }).selectOption('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('progressbar', { name: 'Writing project progress' })).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByText('No tasks here yet')).toBeVisible();
  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Learning project');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await page.getByRole('link', { name: 'Plan' }).first().click();
  await expect(page.getByRole('heading', { name: 'Your tasks' })).toBeVisible();
  await page.getByLabel('Show completed').check();
  await page.getByRole('button', { name: 'Edit Draft outline' }).click();
  await page.getByRole('dialog', { name: 'Edit task' }).getByLabel('Project', { exact: true }).selectOption({ label: 'Learning project' });
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('link', { name: /Learning project/ }).click();
  await expect(page.getByRole('heading', { name: 'Learning project' })).toBeVisible();
  await page.getByLabel('Show completed').check();
  await expect(page.getByText('Draft outline')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Your tasks' })).toBeVisible();
});

test('project edits validate accessibly and persist after reload', async ({ page }) => {
  await page.goto('/plan/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Original project');
  await page.getByRole('button', { name: 'Create project', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('link', { name: /Original project/ }).click();
  await page.getByRole('button', { name: 'Edit project' }).click();

  const dialog = page.getByRole('dialog', { name: 'Edit project' });
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: 'Edit project' }).click();
  const name = dialog.getByLabel('Project name');
  await name.fill('   ');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Project name is required');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAttribute('aria-describedby', 'project-form-error');

  await name.fill('Updated project');
  await dialog.getByLabel('Description Optional').fill('Updated project description');
  await dialog.getByLabel('Project color').fill('#FF5733');
  await dialog.getByRole('button', { name: 'Save changes' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Updated project' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Updated project' })).toBeVisible();
  await expect(page.getByText('Updated project description')).toBeVisible();
  await expect(page.locator('.project-mark.large')).toHaveCSS('background-color', 'rgb(255, 87, 51)');
});

test('top-bar Quick Add inside a project preselects and assigns that project', async ({ page }) => {
  await page.goto('/plan/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Top-bar project');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await page.getByRole('link', { name: /Top-bar project/ }).click();
  await page.getByRole('button', { name: 'Quick Add task' }).click();

  const projectSelect = page.getByRole('dialog', { name: 'Quick Add task' }).getByLabel('Project', { exact: true });
  const projectOptionValue = await projectSelect.locator('option').filter({ hasText: 'Top-bar project' }).getAttribute('value');
  await expect(projectSelect).toHaveValue(projectOptionValue ?? '');
  await page.getByLabel('Task title').fill('Top-bar task');
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByText('Top-bar task')).toBeVisible();
  await expect(page.getByRole('link', { name: /Top-bar project/ })).toBeVisible();
});

test('global tasks remain optional, completed tasks are reviewable, and deletion can be undone', async ({ page }) => {
  await page.goto('/plan');
  await page.getByRole('button', { name: 'Quick Add task' }).click();
  await expect(page.getByLabel('Project', { exact: true })).toHaveValue('');
  await page.getByLabel('Task title').fill('Unassigned task');
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByRole('button', { name: 'Complete Unassigned task' })).toBeVisible();
  await page.getByRole('button', { name: 'Complete Unassigned task' }).click();
  await page.getByLabel('Show completed').check();
  await expect(page.getByRole('button', { name: 'Reopen Unassigned task' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete Unassigned task' }).click();
  await page.getByRole('dialog', { name: 'Delete task?' }).getByRole('button', { name: 'Delete task' }).click();
  await page.getByRole('button', { name: 'Undo delete' }).click();
  await expect(page.getByRole('button', { name: 'Reopen Unassigned task' })).toBeVisible();
});

test('desktop and tablet navigation provide access to Projects', async ({ page }) => {
  const sidebar = page.getByRole('complementary', { name: 'Main navigation' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/plan/projects');
  await expect(sidebar.getByRole('link', { name: 'Projects' })).toBeVisible();
  await sidebar.getByRole('link', { name: 'Projects' }).click();
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.getByRole('button', { name: 'Expand navigation rail' }).click();
  await expect(sidebar.getByRole('link', { name: 'Projects' })).toBeVisible();
  await sidebar.getByRole('link', { name: 'Projects' }).click();
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
});

test('archiving and restoring a project preserves its task history', async ({ page }) => {
  await page.goto('/plan/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Long-term project');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await page.getByRole('link', { name: /Long-term project/ }).click();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task title').fill('Historical project task');
  await page.getByRole('button', { name: 'Create task' }).click();
  await page.getByRole('button', { name: 'Complete Historical project task' }).click();
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByRole('button', { name: 'Archive project', exact: true }).click();
  await expect(page.getByText('ARCHIVED PROJECT', { exact: true })).toBeVisible();
  await expect(page.getByText('Historical project task')).toBeVisible();
  await page.getByRole('button', { name: 'Restore project' }).click();
  await expect(page.getByText('ACTIVE PROJECT', { exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Long-term project progress' })).toHaveAttribute('aria-valuenow', '100');
  await page.getByLabel('Show completed').check();
  await expect(page.getByText('Historical project task')).toBeVisible();
});

test('mobile Plan navigation provides access to project creation and project tasks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/plan');
  const nav = page.getByRole('navigation', { name: 'Mobile navigation' });
  await expect(nav.getByRole('link')).toHaveText(['Today', 'Plan', 'Focus', 'Discover', 'More']);
  await page.locator('.page-heading').getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
  await page.getByRole('button', { name: 'New project' }).click();
  await expect(page.getByRole('dialog', { name: 'Create project' })).toBeVisible();
  await page.getByLabel('Project name').fill('Mobile project');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await page.getByRole('link', { name: /Mobile project/ }).click();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task title').fill('Mobile task');
  await expect(page.getByLabel('Project', { exact: true })).toHaveValue(/.+/);
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByText('Mobile task')).toBeVisible();
  await expect(nav.getByRole('link')).toHaveCount(5);
});
