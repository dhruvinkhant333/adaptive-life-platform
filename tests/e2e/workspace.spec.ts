import { expect, test } from '@playwright/test';

const responsiveWidths = [320, 375, 390, 768, 1280, 1440];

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

  await page.goto('/habits');
  await expect(nav.getByRole('link', { name: 'Discover' })).toHaveAttribute('aria-current', 'page');
  await page.goto('/learn');
  await expect(nav.getByRole('link', { name: 'Discover' })).toHaveAttribute('aria-current', 'page');

  await nav.getByRole('link', { name: 'More' }).click();
  await expect(page.getByRole('heading', { name: 'More for your workspace' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Settings & customization/ })).toBeVisible();
});

test('desktop Calendar navigation, Quick capture naming, and daily task region remain distinct', async ({ page }) => {
  const desktopCalendarLink = page.locator('.sidebar').getByRole('link', { name: 'Calendar', exact: true });
  if ((page.viewportSize()?.width ?? 0) >= 768) await expect(desktopCalendarLink).toBeVisible();
  const quickCapture = page.getByRole('textbox', { name: 'Quick capture task', exact: true });
  await expect(quickCapture).toBeVisible();
  await page.getByRole('button', { name: 'Quick Add task' }).click();
  const dialog = page.getByRole('dialog', { name: 'Quick Add task' });
  await expect(dialog.getByRole('textbox', { name: 'Task title', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close dialog' }).click();

  await quickCapture.fill('One daily task');
  await quickCapture.press('Enter');
  const todayTasks = page.getByRole('region', { name: 'Today’s tasks' });
  await expect(todayTasks.getByRole('link', { name: /^One daily task/ })).toBeVisible();
  const upNext = page.locator('.alp-up-next-card');
  await expect(upNext.getByText('One daily task', { exact: true })).toHaveCount(0);
  await expect(upNext).toContainText('No personal events scheduled this month.');
  await expect(upNext.getByRole('link', { name: /Calendar/ })).toHaveAttribute('href', /\/plan\/calendar/);

  if ((page.viewportSize()?.width ?? 0) >= 768) await desktopCalendarLink.click();
  else await page.goto('/plan/calendar');
  await expect(page).toHaveURL(/\/plan\/calendar/);
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();
});

for (const width of responsiveWidths) {
  test(`Today workspace remains usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    if (width <= 640) {
      const nav = page.getByRole('navigation', { name: 'Mobile navigation' });
      await expect(nav.getByRole('link', { name: 'Today' })).toBeVisible();
    } else {
      const nav = page.getByRole('complementary', { name: 'Main navigation' });
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Today', exact: true })).toBeVisible();
    }

    const searchAction = page.getByRole('button', { name: 'Search (Control K)' });
    await expect(searchAction).toBeVisible();
    await expect(searchAction).toBeEnabled();
    await searchAction.click();
    await expect(page.getByRole('combobox', { name: 'Search your workspace' })).toBeVisible();
    await page.keyboard.press('Escape');

    const quickAdd = page.getByRole('button', { name: 'Quick Add task' });
    await expect(quickAdd).toBeVisible();
    await expect(quickAdd).toBeEnabled();
    await quickAdd.click();
    const dialog = page.getByRole('dialog', { name: 'Quick Add task' });
    await expect(dialog.getByRole('textbox', { name: 'Task title', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Close dialog' }).click();

    const taskRegion = page.getByRole('region', { name: 'Today’s tasks', exact: true });
    await expect(taskRegion).toBeVisible();
    const capture = page.getByRole('textbox', { name: 'Quick capture task', exact: true });
    await expect(capture).toBeVisible();
    await expect(capture).toBeEnabled();

    const sideWidgets = page.locator('.alp-mini-calendar, .alp-focus-card');
    await expect(sideWidgets).toHaveCount(2);
    const containment = await sideWidgets.evaluateAll((elements) => elements.map((element) => {
      const box = element.getBoundingClientRect();
      const parent = element.parentElement!.getBoundingClientRect();
      return { left: box.left >= parent.left - 1, right: box.right <= parent.right + 1, width: element.scrollWidth <= element.clientWidth + 1 };
    }));
    expect(containment).toEqual([{ left: true, right: true, width: true }, { left: true, right: true, width: true }]);
  });
}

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

test('Today keeps focus markers inside the same task list and shares them across presets', async ({ page }) => {
  const today = await page.evaluate(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  for (const title of ['Focus A', 'Focus B', 'Focus C', 'Focus D']) {
    await page.getByRole('button', { name: 'Quick Add task' }).click();
    await page.getByLabel('Task title').fill(title);
    await page.getByLabel('Due date Optional').fill(today);
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByText('Task created successfully.')).toBeVisible();
  }

  const todayTasks = page.getByRole('region', { name: 'Today’s tasks', exact: true });
  await expect(todayTasks).toBeVisible();
  await expect(page.getByRole('region', { name: 'Today’s Focus' })).toHaveCount(0);
  for (const title of ['Focus A', 'Focus B', 'Focus C', 'Focus D']) {
    await expect(todayTasks.getByRole('link', { name: title })).toBeVisible();
    const marker = todayTasks.getByRole('button', { name: `Add ${title} to today's Focus list` });
    await marker.click();
    await expect(todayTasks.getByRole('button', { name: `Remove ${title} from today's Focus list` })).toHaveAttribute('aria-pressed', 'true');
  }

  await page.getByLabel('Experience preset').selectOption('analyst');
  await page.reload();
  const restoredTasks = page.getByRole('region', { name: 'Today’s tasks', exact: true });
  for (const title of ['Focus A', 'Focus B', 'Focus C', 'Focus D']) {
    await expect(restoredTasks.getByRole('link', { name: title })).toBeVisible();
    await expect(restoredTasks.getByRole('button', { name: `Remove ${title} from today's Focus list` })).toHaveAttribute('aria-pressed', 'true');
  }
  await restoredTasks.getByRole('button', { name: "Remove Focus A from today's Focus list" }).click();
  await expect(restoredTasks.getByRole('button', { name: "Add Focus A to today's Focus list" })).toBeVisible();
});

test('non-today Focus controls cannot alter today’s existing marker', async ({ page }) => {
  const dates = await page.evaluate(() => {
    const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const today = new Date();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${format(tomorrow)}T12:00:00`));
    return { today: format(today), tomorrow: format(tomorrow), tomorrowLabel };
  });
  const addTask = async (title: string, dueDate: string) => {
    await page.getByRole('button', { name: 'Quick Add task' }).click();
    const dialog = page.getByRole('dialog', { name: 'Quick Add task' });
    await dialog.getByLabel('Task title', { exact: true }).fill(title);
    await dialog.getByLabel('Due date Optional').fill(dueDate);
    await dialog.getByRole('button', { name: 'Create task' }).click();
    await expect(dialog).not.toBeVisible();
  };
  await addTask('Today focus stays selected', dates.today);
  await addTask('Future task cannot be focused', dates.tomorrow);

  const todayRegion = page.getByRole('region', { name: 'Today’s tasks', exact: true });
  await todayRegion.getByRole('button', { name: "Add Today focus stays selected to today's Focus list", exact: true }).click();
  const todayMarker = todayRegion.getByRole('button', { name: "Remove Today focus stays selected from today's Focus list", exact: true });
  await expect(todayMarker).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('gridcell', { name: new RegExp(dates.tomorrowLabel) }).click();
  const otherDateRegion = page.getByRole('region', { name: 'Daily plan', exact: true });
  await expect(otherDateRegion.getByRole('heading', { name: 'Daily plan', exact: true })).toBeVisible();
  const disabledMarker = otherDateRegion.getByRole('button', { name: "Add Future task cannot be focused to today's Focus list", exact: true });
  await expect(disabledMarker).toBeDisabled();
  await expect(disabledMarker).toHaveAttribute('aria-description', 'The Focus list can only be changed while viewing today');
  await disabledMarker.dispatchEvent('click');

  await page.locator('.alp-calendar-footer').getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Today’s tasks', exact: true }).getByRole('button', { name: "Remove Today focus stays selected from today's Focus list", exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('Quick Add closes through supported paths and can reopen for repeated submissions', async ({ page }) => {
  const openQuickAdd = async () => {
    await page.getByRole('button', { name: 'Quick Add task' }).click();
    return page.getByRole('dialog', { name: 'Quick Add task' });
  };

  let dialog = await openQuickAdd();
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await expect(dialog).not.toBeVisible();

  dialog = await openQuickAdd();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();

  dialog = await openQuickAdd();
  await page.mouse.click(1, 1);
  await expect(dialog).not.toBeVisible();

  for (const title of ['Repeated Quick Add A', 'Repeated Quick Add B']) {
    dialog = await openQuickAdd();
    await dialog.getByLabel('Task title').fill(title);
    await dialog.getByRole('button', { name: 'Create task' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('status')).toContainText('Task created successfully.');
  }
  await page.goto('/plan');
  const allTasks = page.locator('.full-task-list');
  await expect(allTasks.getByText('Repeated Quick Add A', { exact: true })).toBeVisible();
  await expect(allTasks.getByText('Repeated Quick Add B', { exact: true })).toBeVisible();
});

test('task details show current timestamps and Focus setup controls align responsively', async ({ page }) => {
  await expect(page.getByRole('progressbar', { name: 'Today’s task completion' })).toHaveCount(0);
  const today = await page.evaluate(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  await page.getByRole('button', { name: 'Quick Add task' }).click();
  await page.getByLabel('Task title').fill('Timestamp task');
  await page.getByLabel('Due date Optional').fill(today);
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByText('Task created successfully.')).toBeVisible();
  await page.goto('/');
  await page.getByRole('link', { name: 'Timestamp task' }).click();
  await expect(page).toHaveURL(/\/plan\/task\//);
  await expect(page.getByRole('dialog', { name: 'Edit task' })).toHaveCount(0);
  const activity = page.getByRole('region', { name: 'Task activity' });
  await expect(activity.getByText('Created')).toBeVisible();
  await expect(activity.getByText('Last updated')).toBeVisible();
  await page.getByRole('button', { name: 'Complete Timestamp task' }).click();
  const reopen = page.getByRole('button', { name: 'Reopen Timestamp task' });
  await expect(reopen).toBeVisible();
  await expect(activity.getByText('Completed')).toBeVisible();
  await reopen.click();
  await expect(activity.getByText('Completed')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Complete Timestamp task' })).toBeVisible();
  await page.getByRole('button', { name: 'Complete Timestamp task' }).click();
  await expect(page.getByRole('button', { name: 'Reopen Timestamp task' })).toBeVisible();
  await expect(activity.getByText('Completed')).toBeVisible();

  await page.goto('/focus');
  await expect(page.getByRole('heading', { name: 'One thing at a time.' })).toBeVisible();
  const duration = page.getByLabel('Session length');
  const taskLink = page.getByLabel('Link a task');
  // Normalize the starting viewport: mobile-chromium starts narrow, but this assertion is for desktop.
  await page.setViewportSize({ width: 1280, height: 900 });
  const desktopDuration = await duration.boundingBox();
  const desktopTask = await taskLink.boundingBox();
  expect(desktopDuration).not.toBeNull();
  expect(desktopTask).not.toBeNull();
  expect(Math.abs(desktopDuration!.y - desktopTask!.y)).toBeLessThan(4);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileDuration = await duration.boundingBox();
  const mobileTask = await taskLink.boundingBox();
  expect(mobileDuration).not.toBeNull();
  expect(mobileTask).not.toBeNull();
  expect(mobileTask!.y).toBeGreaterThan(mobileDuration!.y);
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
  await page.getByLabel('Show completed').check();
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByRole('button', { name: 'Archive project', exact: true }).click();
  await expect(page.getByText('ARCHIVED PROJECT', { exact: true })).toBeVisible();
  await expect(page.getByText('Historical project task')).toBeVisible();
  await page.getByRole('button', { name: 'Restore project' }).click();
  await expect(page.getByText('ACTIVE PROJECT', { exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Long-term project progress' })).toHaveAttribute('aria-valuenow', '100');
  await expect(page.getByLabel('Show completed')).toBeChecked();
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

test('capture an Inbox task, organize it into a project, and see it on Today', async ({ page }) => {
  await page.goto('/plan/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Everyday project');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Create project' })).not.toBeVisible();

  await page.goto('/plan/inbox');
  await page.getByLabel('Quick capture').fill('Plan a review session');
  await page.getByRole('button', { name: 'Capture' }).click();
  await expect(page.getByText('Captured in Inbox. Organize it whenever you’re ready.')).toBeVisible();
  await page.getByRole('button', { name: 'Edit Plan a review session' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit task' });
  const today = await page.evaluate(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  await editor.getByLabel('Priority').selectOption('high');
  await editor.getByLabel('Category').selectOption('academic');
  await editor.getByLabel('Start date').fill(today);
  await editor.getByLabel('Due date').fill(today);
  await editor.getByLabel('Project', { exact: true }).selectOption({ label: 'Everyday project' });
  await editor.getByLabel('Description').fill('Review the key notes');
  await editor.getByLabel('Tags Optional · comma separated').fill('study, review');
  await editor.getByRole('button', { name: 'Add subtask' }).click();
  await editor.getByLabel('Subtask title').fill('Gather notes');
  await editor.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Plan a review session')).toBeVisible();
  await page.getByRole('button', { name: 'Add to plan' }).click();
  await expect(page.getByRole('status')).toContainText('Task added to your plan.');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: "Today's tasks" })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Plan a review session' })).toBeVisible();
});

test('Upcoming shows future work and overdue tasks can be rescheduled', async ({ page }) => {
  const dates = await page.evaluate(() => {
    const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const future = new Date();
    future.setDate(future.getDate() + 3);
    const rescheduled = new Date();
    rescheduled.setDate(rescheduled.getDate() + 1);
    return { yesterday: format(yesterday), future: format(future), rescheduled: format(rescheduled) };
  });
  await page.getByRole('button', { name: 'Quick Add task' }).click();
  await page.getByLabel('Task title').fill('Reschedule this responsibility');
  await page.getByLabel('Due date Optional').fill(dates.yesterday);
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByRole('status')).toContainText('Task created successfully.');
  await expect(page.getByRole('dialog', { name: 'Quick Add task' })).not.toBeVisible();
  await page.getByRole('button', { name: 'Quick Add task' }).click();
  await page.getByLabel('Task title').fill('Future responsibility');
  await page.getByLabel('Due date Optional').fill(dates.future);
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByRole('status')).toContainText('Task created successfully.');
  await expect(page.getByRole('dialog', { name: 'Quick Add task' })).not.toBeVisible();

  await page.goto('/plan/upcoming');
  await expect(page.getByText('Future responsibility')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Next 7 days' })).toBeVisible();
  const rollingDates = await page.locator('.weekly-agenda-day time').evaluateAll((nodes) => nodes.map((node) => (node as HTMLTimeElement).dateTime));
  const expectedDates = await page.evaluate(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + index);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }));
  expect(rollingDates).toEqual(expectedDates);
  await expect(page.locator('.weekly-agenda-day').filter({ has: page.locator(`time[datetime="${dates.future}"]`) })).toContainText('1 open · 0 done');
  await page.goto('/plan/overdue');
  await expect(page.getByText('Reschedule this responsibility')).toBeVisible();
  await expect(page.getByText('1 day late')).toBeVisible();
  await page.getByRole('button', { name: 'Edit Reschedule this responsibility' }).click();
  await page.getByRole('dialog', { name: 'Edit task' }).getByLabel('Due date').fill(dates.rescheduled);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('No tasks here yet')).toBeVisible();
});

test('task filters and sorting combine, and search opens task details and project pages', async ({ page }) => {
  await page.goto('/plan');
  const addTask = async (title: string, priority: string) => {
    await page.getByRole('button', { name: 'Quick Add task' }).click();
    await page.getByLabel('Task title').fill(title);
    await page.getByRole('dialog', { name: 'Quick Add task' }).getByLabel('Priority').selectOption(priority);
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByRole('dialog', { name: 'Quick Add task' })).not.toBeVisible();
  };
  await addTask('Filter Zebra', 'high');
  await addTask('Filter Alpha', 'low');
  await page.getByLabel('Sort tasks').selectOption('title');
  const listTitles = page.locator('.full-task-list > li strong');
  await expect(listTitles).toHaveText(['Filter Alpha', 'Filter Zebra']);
  await page.getByText('Filters', { exact: true }).click();
  await expect(page.getByLabel('Filter by priority')).toBeVisible();
  await page.getByLabel('Filter by priority').selectOption('high');
  await expect(listTitles).toHaveText(['Filter Zebra']);
  await page.locator('.task-filter-grid').getByRole('button', { name: 'Clear filters' }).click();
  await expect(listTitles).toHaveCount(2);

  await page.getByRole('button', { name: 'Edit Filter Zebra' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit task' });
  await editor.getByLabel('Description').fill('Searchable detail phrase');
  await editor.getByLabel('Tags Optional · comma separated').fill('distinctive tag');
  await editor.getByRole('button', { name: 'Save changes' }).click();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search your workspace' }).fill('searchable detail');
  await page.getByRole('option', { name: /Filter Zebra/ }).click();
  await expect(page).toHaveURL(/\/plan\/task\/.+/);
  await expect(page.getByRole('heading', { name: 'Filter Zebra' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Edit task' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit Filter Zebra' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit task' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/plan/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Searchable project destination');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search your workspace' }).fill('Searchable project destination');
  await page.getByRole('option', { name: /Searchable project destination/ }).click();
  await expect(page).toHaveURL(/\/plan\/projects\/.+/);
  await expect(page.getByRole('heading', { name: 'Searchable project destination' })).toBeVisible();
});

test('Show completed preferences persist independently for each planning context', async ({ page }) => {
  const dates = await page.evaluate(() => {
    const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const today = new Date();
    const future = new Date();
    future.setDate(future.getDate() + 3);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return { today: format(today), future: format(future), yesterday: format(yesterday) };
  });
  const createTask = async (title: string, dueDate: string) => {
    await page.getByRole('button', { name: 'Quick Add task' }).click();
    await page.getByLabel('Task title').fill(title);
    await page.getByLabel('Due date Optional').fill(dueDate);
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByRole('dialog', { name: 'Quick Add task' })).not.toBeVisible();
  };
  const planningView = page.getByRole('navigation', { name: 'Planning views' });

  await createTask('Completed future task', dates.future);
  await createTask('Completed today task', dates.today);
  await page.goto('/plan');
  await planningView.getByRole('link', { name: 'All tasks' }).click();
  const completedPreference = page.getByLabel('Show completed');
  await expect(completedPreference).not.toBeChecked();
  await page.getByRole('button', { name: 'Complete Completed future task' }).click();
  await page.getByRole('button', { name: 'Complete Completed today task' }).click();
  await expect(page.getByText('Completed future task')).not.toBeVisible();
  await completedPreference.click();
  await expect(completedPreference).toBeChecked();
  await expect(page.getByRole('button', { name: 'Reopen Completed future task' })).toBeVisible();

  await page.goto('/');
  const todayPreference = page.getByLabel('Show completed');
  await expect(todayPreference).not.toBeChecked();
  await todayPreference.click();
  await expect(page.getByRole('button', { name: 'Reopen Completed today task' })).toBeVisible();
  await page.goto('/plan');
  await expect(page.getByLabel('Show completed')).toBeChecked();
  await page.goto('/');
  await expect(page.getByLabel('Show completed')).toBeChecked();

  await page.goto('/plan');
  await planningView.getByRole('link', { name: 'Inbox' }).click();
  const inboxPreference = page.getByLabel('Show completed');
  await expect(inboxPreference).not.toBeChecked();
  await expect(page.getByText('Completed future task')).not.toBeVisible();
  await page.getByLabel('Quick capture').fill('Completed Inbox task');
  await page.getByRole('button', { name: 'Capture' }).click();
  await page.getByRole('button', { name: 'Complete Completed Inbox task' }).click();
  await expect(page.getByRole('button', { name: 'Reopen Completed Inbox task' })).not.toBeVisible();
  await inboxPreference.click();
  await expect(page.getByRole('button', { name: 'Reopen Completed Inbox task' })).toBeVisible();

  await planningView.getByRole('link', { name: 'All tasks' }).click();
  await expect(page.getByLabel('Show completed')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Reopen Completed future task' })).toBeVisible();
  await planningView.getByRole('link', { name: 'Upcoming' }).click();
  const upcomingPreference = page.getByLabel('Show completed');
  await expect(upcomingPreference).not.toBeChecked();
  await upcomingPreference.click();
  await expect(page.getByRole('button', { name: 'Reopen Completed future task' })).toBeVisible();

  await planningView.getByRole('link', { name: 'All tasks' }).click();
  await createTask('Completed overdue task', dates.yesterday);
  await page.getByRole('button', { name: 'Complete Completed overdue task' }).click();
  await planningView.getByRole('link', { name: 'Overdue' }).click();
  const overduePreference = page.getByLabel('Show completed');
  await expect(overduePreference).not.toBeChecked();
  await overduePreference.click();
  await expect(page.getByRole('button', { name: 'Reopen Completed overdue task' })).toBeVisible();

  await planningView.getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Preference project A');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Create project' })).not.toBeVisible();
  await page.getByRole('link', { name: /Preference project A/ }).click();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task title').fill('Completed project A task');
  await page.getByLabel('Due date Optional').fill(dates.future);
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByRole('dialog', { name: 'Quick Add task' })).not.toBeVisible();
  await page.getByRole('button', { name: 'Complete Completed project A task' }).click();
  const projectAPreference = page.getByLabel('Show completed');
  await expect(projectAPreference).not.toBeChecked();
  await projectAPreference.click();
  await expect(page.getByRole('button', { name: 'Reopen Completed project A task' })).toBeVisible();
  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Preference project B');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await page.getByRole('link', { name: /Preference project B/ }).click();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task title').fill('Completed project B task');
  await page.getByLabel('Due date Optional').fill(dates.future);
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByRole('dialog', { name: 'Quick Add task' })).not.toBeVisible();
  await page.getByRole('button', { name: 'Complete Completed project B task' }).click();
  const projectBPreference = page.getByLabel('Show completed');
  await expect(projectBPreference).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Reopen Completed project B task' })).not.toBeVisible();
  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByRole('link', { name: /Preference project A/ }).click();
  await expect(page.getByLabel('Show completed')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Reopen Completed project A task' })).toBeVisible();
  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByRole('link', { name: /Preference project B/ }).click();
  await expect(page.getByLabel('Show completed')).not.toBeChecked();
  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByRole('link', { name: /Preference project A/ }).click();
  await page.reload();
  await expect(page.getByLabel('Show completed')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Reopen Completed project A task' })).toBeVisible();
});

test('create, check in, edit schedules, archive, restore, and persist habits', async ({ page }) => {
  await page.goto('/habits');
  await expect(page.getByRole('heading', { name: 'Active habits' })).toBeVisible();
  const weekdays = await page.evaluate(() => (new Date().getDay() + 6) % 7 + 1);
  const weekdayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  await page.getByLabel('Habit name').fill('Phase 2 habit');
  await page.getByLabel('Description Optional').fill('A habit used for the management journey');
  await page.getByLabel('Schedule type').selectOption('selectedWeekdays');
  for (let weekday = 1; weekday <= 7; weekday++) {
    const control = page.getByLabel(weekdayNames[weekday - 1], { exact: true });
    if (weekday === weekdays) await control.check();
    else if (await control.isChecked()) await control.uncheck();
  }
  await page.getByRole('button', { name: 'Create habit' }).click();
  await expect(page.getByRole('status')).toContainText('Habit created.');
  const checkIn = page.getByRole('button', { name: 'Complete Phase 2 habit today' });
  await expect(checkIn).toBeVisible();
  await checkIn.click();
  await expect(page.getByRole('button', { name: 'Undo Phase 2 habit today' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo Phase 2 habit today' }).click();
  await page.getByRole('button', { name: 'Complete Phase 2 habit today' }).click();

  await page.getByRole('button', { name: 'Edit details' }).click();
  const detailsDialog = page.getByRole('dialog', { name: 'Edit Phase 2 habit details' });
  await detailsDialog.getByLabel('Habit name').fill('Phase 2 habit updated');
  await detailsDialog.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByRole('status')).toContainText('Habit details saved.');

  const tomorrow = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  });
  await page.getByRole('button', { name: 'Edit schedule' }).click();
  const scheduleDialog = page.getByRole('dialog', { name: 'Edit Phase 2 habit updated schedule' });
  await scheduleDialog.getByLabel('Schedule type').selectOption('weeklyTarget');
  await scheduleDialog.getByLabel('Check-ins per calendar week').selectOption('3');
  await scheduleDialog.getByLabel('Effective date').fill(tomorrow);
  await scheduleDialog.getByRole('button', { name: 'Save schedule' }).click();
  await expect(page.getByRole('status')).toContainText(`Schedule change saved for ${tomorrow}.`);
  await expect(page.getByText(`Starts ${tomorrow}: 3 check-ins per week`)).toBeVisible();

  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  const archiveDialog = page.getByRole('dialog', { name: 'Archive Phase 2 habit updated?' });
  await archiveDialog.getByRole('button', { name: 'Archive habit' }).click();
  await expect(page.getByRole('button', { name: 'Complete Phase 2 habit updated today' })).not.toBeVisible();
  await page.locator('details.archived-habits > summary').click();
  await expect(page.getByText('Phase 2 habit updated', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('button', { name: 'Undo Phase 2 habit updated today' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Undo Phase 2 habit updated today' })).toBeVisible();
  await expect(page.getByText(`Starts ${tomorrow}: 3 check-ins per week`)).toBeVisible();
});

test('edit one queued future habit schedule without changing later schedule periods', async ({ page }) => {
  const futureDate = (offset: number) => page.evaluate((days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }, offset);
  const firstDate = await futureDate(2);
  const laterDate = await futureDate(6);

  await page.goto('/habits');
  await page.getByLabel('Habit name').fill('Future schedule editing');
  await page.getByLabel('Schedule type').selectOption('weeklyTarget');
  await page.getByLabel('Check-ins per calendar week').selectOption('3');
  await page.getByRole('button', { name: 'Create habit' }).click();
  await expect(page.getByRole('status')).toContainText('Habit created.');
  const todayKey = await page.evaluate(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  });
  const indicators = page.getByRole('group', {
    name: 'Weekly date indicators for Future schedule editing; each day identifies fixed schedule days, flexible check-in opportunities, and recorded check-ins',
  }).getByRole('img');
  await expect(indicators).toHaveCount(7);
  for (let index = 0; index < 7; index++) {
    const indicator = indicators.nth(index);
    const label = await indicator.getAttribute('aria-label');
    const indicatorDate = label?.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    expect(indicatorDate).toBeTruthy();
    expect(label).toContain(indicatorDate && indicatorDate < todayKey
      ? 'Before schedule began; not scheduled'
      : 'flexible check-in opportunity');
    await expect(indicator).not.toHaveAttribute('aria-label', /fixed scheduled day/);
  }
  await page.getByRole('button', { name: 'Complete Future schedule editing today' }).click();
  await expect(page.getByRole('img', { name: new RegExp(`${todayKey}: flexible check-in opportunity; check-in recorded`) })).toBeVisible();

  const queueChange = async (date: string, target: string) => {
    await page.getByRole('button', { name: 'Edit schedule' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit Future schedule editing schedule' });
    await dialog.getByLabel('Schedule type').selectOption('weeklyTarget');
    await dialog.getByLabel('Check-ins per calendar week').selectOption(target);
    await dialog.getByLabel('Effective date').fill(date);
    await dialog.getByRole('button', { name: 'Save schedule' }).click();
  };
  await queueChange(firstDate, '3');
  await queueChange(laterDate, '5');
  const activeHabit = page.locator('.habit-management');
  await expect(activeHabit.getByText(`Starts ${firstDate}: 3 check-ins per week`)).toBeVisible();
  await expect(activeHabit.getByText(`Starts ${laterDate}: 5 check-ins per week`)).toBeVisible();

  await page.getByRole('button', { name: `Edit this change for ${firstDate}` }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit Future schedule editing schedule' });
  await expect(editDialog.getByLabel('Effective date')).toHaveValue(firstDate);
  await expect(editDialog.getByLabel('Check-ins per calendar week')).toHaveValue('3');
  await expect(editDialog.getByText(/replaces that scheduled rule/)).toBeVisible();
  await editDialog.getByLabel('Check-ins per calendar week').selectOption('4');
  await editDialog.getByRole('button', { name: 'Save schedule' }).click();

  await expect(page.getByRole('status')).toContainText(`Scheduled rule replaced for ${firstDate}.`);
  await expect(activeHabit.getByText(`Starts ${firstDate}: 4 check-ins per week`)).toBeVisible();
  await expect(activeHabit.getByText(`Starts ${laterDate}: 5 check-ins per week`)).toBeVisible();
});


test('Today task actions and heading remain clear at 360px and 375px', async ({ page }) => {
  for (const width of [360, 375]) {
    const taskTitle = `Prepare comprehensive revision notes for Operating Systems lecture 5 at ${width}px`;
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
  }
});
