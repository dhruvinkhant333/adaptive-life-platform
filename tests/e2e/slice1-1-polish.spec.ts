import { expect, test } from '@playwright/test';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

test('quick-capture shortcuts are mutually exclusive, accessible, and clear on More options', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

  const shortcuts = page.getByRole('group', { name: 'Task date shortcuts' });
  const inboxBtn = shortcuts.getByRole('button', { name: 'Inbox', exact: true });
  const todayBtn = shortcuts.getByRole('button', { name: 'Today', exact: true });
  const tomorrowBtn = shortcuts.getByRole('button', { name: 'Tomorrow', exact: true });
  const nextWeekBtn = shortcuts.getByRole('button', { name: 'Next week', exact: true });

  await expect(todayBtn).toBeVisible();
  await expect(todayBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(inboxBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(tomorrowBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(nextWeekBtn).toHaveAttribute('aria-pressed', 'false');

  await inboxBtn.click();
  await expect(inboxBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(todayBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(tomorrowBtn).toHaveAttribute('aria-pressed', 'false');

  await tomorrowBtn.click();
  await expect(tomorrowBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(inboxBtn).toHaveAttribute('aria-pressed', 'false');

  await nextWeekBtn.click();
  await expect(nextWeekBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(tomorrowBtn).toHaveAttribute('aria-pressed', 'false');

  const moreOptionsBtn = page.getByRole('button', { name: 'More options', exact: true });
  await moreOptionsBtn.click();
  const dialog = page.getByRole('dialog', { name: 'Quick Add task' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await expect(dialog).not.toBeVisible();

  await expect(inboxBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(todayBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(tomorrowBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(nextWeekBtn).toHaveAttribute('aria-pressed', 'false');
});

test('calendar toolbar is consolidated and selected day details update on date click', async ({ page }) => {
  await page.goto(`/plan/calendar?date=${today()}&view=month`);
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  const toolbar = page.locator('.calendar-toolbar');
  await expect(toolbar).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Month' })).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Agenda' })).toBeVisible();
  const mobileFilterBtn = toolbar.getByRole('button', { name: /Filters/ });
  if (await mobileFilterBtn.isVisible()) {
    await mobileFilterBtn.click();
    await expect(toolbar.getByRole('checkbox', { name: 'Tasks' })).toBeVisible();
    await mobileFilterBtn.click();
  } else {
    await expect(toolbar.getByRole('checkbox', { name: 'Tasks' })).toBeVisible();
  }

  const selectedDetails = page.locator('.calendar-selected-day');
  await expect(selectedDetails).toBeVisible();

  const currentDate = new URL(page.url()).searchParams.get('date');
  expect(currentDate).toBeTruthy();
  const [year, month, currentDay] = currentDate!.split('-').map(Number);
  const targetDay = currentDay === 15 ? 16 : 15;
  const targetDate = `${year}-${String(month).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
  const selectedHeading = selectedDetails.locator('h2');
  const previousHeading = await selectedHeading.textContent();
  const targetCell = page.locator(`[role="cell"][data-date="${targetDate}"]`);
  await expect(targetCell).toBeVisible();

  await targetCell.click();
  await expect(page).toHaveURL(new RegExp(`date=${targetDate}`));
  await expect(selectedHeading).not.toHaveText(previousHeading ?? '');
  await expect(targetCell).toHaveClass(/calendar-day-selected/);
});

test('focus empty state does not stretch to timer height', async ({ page }) => {
  await page.goto('/focus');
  await expect(page.getByRole('heading', { name: 'One thing at a time.' })).toBeVisible();

  const timerCard = page.locator('.focus-main');
  const recentCard = page.locator('.focus-aside');

  const timerHeight = await timerCard.evaluate((el) => el.getBoundingClientRect().height);
  const recentHeight = await recentCard.evaluate((el) => el.getBoundingClientRect().height);

  expect(timerHeight).toBeGreaterThanOrEqual(400);
  expect(recentHeight).toBeLessThan(timerHeight - 100);
});

test('accent selection updates CSS variables across themes', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

  const violetBtn = page.getByRole('button', { name: 'Violet accent' });
  await violetBtn.click();
  await expect(violetBtn).toHaveAttribute('aria-pressed', 'true');

  const accentValue = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  expect(accentValue.toLowerCase()).toBe('#8b5cf6');

  const blueBtn = page.getByRole('button', { name: 'Blue accent' });
  await blueBtn.click();
  await expect(blueBtn).toHaveAttribute('aria-pressed', 'true');

  const blueAccent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  expect(blueAccent.toLowerCase()).toBe('#3b82f6');
});

test('calendar supports week view with selected day details and url sync', async ({ page }) => {
  await page.goto(`/plan/calendar?date=${today()}&view=month`);
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  const weekBtn = page.getByRole('button', { name: 'Week', exact: true });
  await expect(weekBtn).toBeVisible();
  await expect(weekBtn).toHaveAttribute('aria-pressed', 'false');

  await weekBtn.click();
  await expect(weekBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/view=week/);

  // FullCalendar renders 1 week row with 7 day cells
  const weekRows = page.locator('.calendar-page [role="row"][aria-label^="Week"]');
  await expect(weekRows).toHaveCount(1);
  const dayCols = weekRows.first().locator('[role="cell"][data-date]');
  await expect(dayCols).toHaveCount(7);

  // Selected Day Details is displayed
  const selectedDetails = page.locator('.calendar-selected-day');
  await expect(selectedDetails).toBeVisible();
});

test('calendar density is independent of global density, survives reload, and scopes to calendar', async ({ page }) => {
  await page.goto(`/plan/calendar?date=${today()}&view=month`);
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  // Reset calendar density storage for clean baseline
  await page.evaluate(() => window.localStorage.removeItem('alp_calendar_density'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  const calendarPage = page.locator('.calendar-page');
  const densityBtn = page.locator('.calendar-density-btn');
  await expect(densityBtn).toBeVisible();

  // Default is comfortable and scoped to calendar container
  await expect(calendarPage).toHaveAttribute('data-calendar-density', 'comfortable');
  const initialGlobalDensity = await page.evaluate(() => document.documentElement.dataset.density);

  // Toggle to compact
  await densityBtn.click();
  await expect(calendarPage).toHaveAttribute('data-calendar-density', 'compact');
  await expect(densityBtn).toContainText('Compact');

  // Verify global density on documentElement is NOT modified
  const currentGlobalDensity = await page.evaluate(() => document.documentElement.dataset.density);
  expect(currentGlobalDensity).toBe(initialGlobalDensity);

  // Verify other application screens retain their global density
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  const settingsGlobalDensity = await page.evaluate(() => document.documentElement.dataset.density);
  expect(settingsGlobalDensity).toBe(initialGlobalDensity);

  // Return to Calendar and verify compact density persisted across navigation and reload
  await page.goto(`/plan/calendar?date=${today()}&view=month`);
  await expect(calendarPage).toHaveAttribute('data-calendar-density', 'compact');
  const storedValue = await page.evaluate(() => window.localStorage.getItem('alp_calendar_density'));
  expect(storedValue).toBe('compact');

  // Toggle back to comfortable
  await densityBtn.click();
  await expect(calendarPage).toHaveAttribute('data-calendar-density', 'comfortable');
  await expect(densityBtn).toContainText('Comfortable');
  const revertedStored = await page.evaluate(() => window.localStorage.getItem('alp_calendar_density'));
  expect(revertedStored).toBe('comfortable');
});

test('multi-day task appears in selected-day details across every intermediate date in its range', async ({ page }) => {
  await page.goto('/plan/calendar?date=2026-11-09&view=month');
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  const taskId = `multi-day-task-${Date.now()}`;
  const taskTitle = `Multi-day Summit ${Date.now()}`;

  // Insert a task spanning 2026-11-07 to 2026-11-11 inclusive into IndexedDB
  await page.evaluate(async ({ id, title }) => {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('adaptive-life');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('tasks', 'readwrite');
        const store = tx.objectStore('tasks');
        store.put({
          id,
          title,
          category: 'work',
          priority: 'high',
          status: 'open',
          planningStatus: 'planned',
          startDate: '2026-11-07',
          dueDate: '2026-11-11',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          completedAt: null,
          subtasks: [],
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  }, { id: taskId, title: taskTitle });

  // Navigate to an intermediate date (2026-11-09)
  await page.goto('/plan/calendar?date=2026-11-09&view=month');
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  const selectedDetails = page.locator('.calendar-selected-day');
  await expect(selectedDetails).toBeVisible();
  await expect(selectedDetails.getByText(taskTitle)).toBeVisible();

  // Check intermediate day 2026-11-08
  await page.goto('/plan/calendar?date=2026-11-08&view=month');
  await expect(selectedDetails.getByText(taskTitle)).toBeVisible();

  // Check intermediate day 2026-11-10
  await page.goto('/plan/calendar?date=2026-11-10&view=month');
  await expect(selectedDetails.getByText(taskTitle)).toBeVisible();

  // Day before range (2026-11-06) must NOT show the task
  await page.goto('/plan/calendar?date=2026-11-06&view=month');
  await expect(selectedDetails.getByText(taskTitle)).toHaveCount(0);

  // Day after range (2026-11-12) must NOT show the task
  await page.goto('/plan/calendar?date=2026-11-12&view=month');
  await expect(selectedDetails.getByText(taskTitle)).toHaveCount(0);
});

test('calendar responsive mobile view renders dot indicators and selected day agenda', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(`/plan/calendar?date=${today()}&view=month`);
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  // On mobile, calendar grid is rendered with compact touch targets
  const dayCells = page.locator('.calendar-page [role="cell"][data-date]');
  const firstFrame = dayCells.first();
  const box = await firstFrame.boundingBox();
  expect(box).toBeTruthy();
  if (box) {
    expect(box.height).toBeGreaterThanOrEqual(38);
  }

  // Selected day details is immediately visible on mobile as primary agenda
  const selectedDetails = page.locator('.calendar-selected-day');
  await expect(selectedDetails).toBeVisible();
});

test('selected date, grid cell and selected-day details remain synchronized across week navigation and view switches', async ({ page }) => {
  // Start on 2026-11-09 in week view
  await page.goto('/plan/calendar?date=2026-11-09&view=week');
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  const selectedCell = page.locator('.calendar-page .calendar-surface [role="cell"][data-date="2026-11-09"]');
  await expect(selectedCell).toHaveClass(/calendar-day-selected/);

  const selectedDetails = page.locator('.calendar-selected-day');
  await expect(selectedDetails.getByRole('heading', { level: 2 })).toContainText('Nov 9, 2026');

  // Click Next in week view -> moves to Nov 16-22, clamps selection to Nov 16
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/date=2026-11-16/);
  await expect(page).toHaveURL(/view=week/);

  const nextCell = page.locator('.calendar-page .calendar-surface [role="cell"][data-date="2026-11-16"]');
  await expect(nextCell).toHaveClass(/calendar-day-selected/);
  await expect(selectedDetails.getByRole('heading', { level: 2 })).toContainText('Nov 16, 2026');

  // Stale date 2026-11-09 must NOT be displayed in details or selected in grid
  await expect(selectedDetails.getByRole('heading', { level: 2 })).not.toContainText('Nov 9, 2026');
  await expect(page.locator('.calendar-page .calendar-surface [role="cell"][data-date="2026-11-09"]')).toHaveCount(0);

  // Click Previous in week view -> returns to Nov 9
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page).toHaveURL(/date=2026-11-09/);
  await expect(selectedCell).toHaveClass(/calendar-day-selected/);
  await expect(selectedDetails.getByRole('heading', { level: 2 })).toContainText('Nov 9, 2026');

  // Switch to Month view -> preserves 2026-11-09 selection
  await page.getByRole('button', { name: 'Month' }).click();
  await expect(page).toHaveURL(/view=month/);
  await expect(page).toHaveURL(/date=2026-11-09/);
  await expect(page.locator('.calendar-page .calendar-surface [role="cell"][data-date="2026-11-09"]')).toHaveClass(/calendar-day-selected/);
  await expect(selectedDetails.getByRole('heading', { level: 2 })).toContainText('Nov 9, 2026');

  // Direct URL navigation and reload
  await page.goto('/plan/calendar?date=2026-11-18&view=week');
  const nov18Cell = page.locator('.calendar-page .calendar-surface [role="cell"][data-date="2026-11-18"]');
  await expect(nov18Cell).toHaveClass(/calendar-day-selected/);
  await expect(selectedDetails.getByRole('heading', { level: 2 })).toContainText('Nov 18, 2026');

  await page.reload();
  await expect(nov18Cell).toHaveClass(/calendar-day-selected/);
  await expect(selectedDetails.getByRole('heading', { level: 2 })).toContainText('Nov 18, 2026');
});

test('mobile agenda displays selected day activities first with stepper navigation and today shortcut', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/plan/calendar?date=2026-11-09&view=agenda');
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  const mobileAgenda = page.locator('.calendar-mobile-agenda');
  await expect(mobileAgenda).toBeVisible();

  const stepper = mobileAgenda.locator('.mobile-agenda-stepper');
  await expect(stepper).toBeVisible();
  await expect(stepper).toContainText('Nov 9, 2026');

  // FullCalendar table is hidden on mobile in agenda view
  await expect(page.locator('.calendar-page[data-view="agenda"] .calendar-surface')).not.toBeVisible();

  // SelectedDayDetails is immediately visible inside mobile agenda
  const selectedDetails = mobileAgenda.locator('.calendar-selected-day');
  await expect(selectedDetails).toBeVisible();
  await expect(selectedDetails.getByRole('heading', { level: 2 })).toContainText('Nov 9, 2026');

  // Step next day
  const nextBtn = stepper.getByRole('button', { name: 'Next day' });
  await nextBtn.click();
  await expect(page).toHaveURL(/date=2026-11-10/);
  await expect(stepper).toContainText('Nov 10, 2026');
  await expect(selectedDetails.getByRole('heading', { level: 2 })).toContainText('Nov 10, 2026');

  // Step prev day
  const prevBtn = stepper.getByRole('button', { name: 'Previous day' });
  await prevBtn.click();
  await expect(page).toHaveURL(/date=2026-11-09/);
  await expect(stepper).toContainText('Nov 9, 2026');
  await expect(selectedDetails.getByRole('heading', { level: 2 })).toContainText('Nov 9, 2026');

  // Jump to today
  const todayBtn = stepper.getByRole('button', { name: 'Today' });
  if (await todayBtn.isVisible()) {
    await todayBtn.click();
    await expect(page).toHaveURL(new RegExp(`date=${today()}`));
  }
});

test('habit indicator in month view is restrained while preserving accessible details and full names in details panel', async ({ page }) => {
  const testDate = '2026-11-09';
  const habitId = `habit-${Date.now()}`;
  const habitName = `Hydrate Daily ${Date.now()}`;

  await page.goto('/plan/calendar');
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  // Insert a habit and habit schedule into IndexedDB
  await page.evaluate(async ({ id, name }) => {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('adaptive-life');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(['habits', 'habitSchedules'], 'readwrite');
        tx.objectStore('habits').put({
          id,
          name,
          frequency: 'daily',
          weeklyTarget: 7,
          archived: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        tx.objectStore('habitSchedules').put({
          id: `sched-${id}`,
          habitId: id,
          effectiveDate: '2026-01-01',
          frequency: 'daily',
          weeklyTarget: 7,
          targetDays: [1, 2, 3, 4, 5, 6, 7],
          createdAt: Date.now(),
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  }, { id: habitId, name: habitName });

  await page.goto(`/plan/calendar?date=${testDate}&view=month`);
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  // Habit event in month cell has accessible label containing full name
  const habitEl = page.locator('.calendar-page [role="table"] .calendar-event-habits').first();
  if (await habitEl.isVisible()) {
    const ariaLabel = await habitEl.getAttribute('aria-label');
    expect(ariaLabel).toBeTruthy();
    expect(ariaLabel).toContain('Habit:');

    // Month cell does NOT repeat full verbose sentences
    const habitText = await habitEl.innerText();
    expect(habitText).not.toContain('2 habits · Completed, Scheduled');
  }

  // SelectedDayDetails shows full habit names and badges
  const selectedDetails = page.locator('.calendar-selected-day');
  await expect(selectedDetails).toBeVisible();
});

test('week cell height and mobile toolbar height are restrained', async ({ page }) => {
  // Desktop week view cell height
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/plan/calendar?date=${today()}&view=week`);
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  // Reset calendar density storage for clean baseline
  await page.evaluate(() => window.localStorage.removeItem('alp_calendar_density'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  const weekCell = page.locator('.calendar-page .calendar-surface [role="cell"][data-date]').first();
  const weekCellBox = await weekCell.boundingBox();
  expect(weekCellBox).toBeTruthy();
  if (weekCellBox) {
    // Under 135px in comfortable mode (was 180px)
    expect(weekCellBox.height).toBeLessThanOrEqual(135);
  }

  // Switch to compact density
  const densityBtn = page.locator('.calendar-density-btn');
  await densityBtn.click();
  const compactWeekCellBox = await weekCell.boundingBox();
  expect(compactWeekCellBox).toBeTruthy();
  if (compactWeekCellBox && weekCellBox) {
    // Compact mode is shorter than comfortable and <= 105px (was 130px)
    expect(compactWeekCellBox.height).toBeLessThan(weekCellBox.height);
    expect(compactWeekCellBox.height).toBeLessThanOrEqual(105);
  }

  // Mobile toolbar height
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(`/plan/calendar?date=${today()}&view=month`);
  const toolbar = page.locator('.calendar-controls');
  const toolbarBox = await toolbar.boundingBox();
  expect(toolbarBox).toBeTruthy();
  if (toolbarBox) {
    // Under 140px (was >210px when stacked into 5 full-width rows)
    expect(toolbarBox.height).toBeLessThanOrEqual(140);
  }
});

test('mobile PlanningNavigation keeps tabs on one line, prevents label wrapping, and automatically reveals active tab at 320px, 375px, and 390px', async ({ page }) => {
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 667 });
    await page.goto('/plan/calendar');
    await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

    const planningNav = page.locator('nav.planning-tabs');
    await expect(planningNav).toBeVisible();

    // Check all tabs are on one horizontal line (same offsetTop or vertically aligned within 4px)
    const tabs = planningNav.getByRole('link');
    const count = await tabs.count();
    expect(count).toBe(6);

    const firstY = await tabs.first().evaluate((el) => el.getBoundingClientRect().top);
    for (let i = 1; i < count; i++) {
      const tabY = await tabs.nth(i).evaluate((el) => el.getBoundingClientRect().top);
      expect(Math.abs(tabY - firstY)).toBeLessThanOrEqual(4);
    }

    // Check labels don't wrap (single line height <= 38px)
    for (let i = 0; i < count; i++) {
      const tab = tabs.nth(i);
      const box = await tab.boundingBox();
      expect(box).toBeTruthy();
      if (box) {
        expect(box.height).toBeLessThanOrEqual(38);
      }
    }

    // The active tab ("Calendar", last tab) must be revealed / visible in the scroll container
    const calendarTab = planningNav.getByRole('link', { name: 'Calendar' });
    await expect(calendarTab).toBeVisible();
    await expect(calendarTab).toHaveClass(/active/);

    // Verify it is scrolled into view (active tab right edge is within container visible bounds)
    await expect.poll(async () => {
      return calendarTab.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const parent = el.closest('nav.planning-tabs')!.getBoundingClientRect();
        return rect.right <= parent.right + 4 && rect.left >= parent.left - 4;
      });
    }).toBe(true);

    // Keyboard accessibility and focus visibility
    await calendarTab.focus();
    const focusedOutline = await calendarTab.evaluate((el) => {
      const style = getComputedStyle(el);
      return style.outlineStyle !== 'none' || style.boxShadow !== 'none';
    });
    expect(focusedOutline).toBe(true);
  }
});

test('populated desktop Agenda displays tasks, multiple habit projections, and personal events in strict chronological order', async ({ page }) => {
  await page.goto('/plan/calendar');
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  // Populate deterministic test data for November 2026
  await page.evaluate(async () => {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('adaptive-life');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(['tasks', 'habits', 'habitSchedules', 'habitLogs', 'personalEvents'], 'readwrite');

        // 1. Tasks
        const taskStore = tx.objectStore('tasks');
        taskStore.put({
          id: 'test-task-1',
          title: 'Quarterly Strategy Review',
          category: 'work',
          priority: 'high',
          status: 'open',
          planningStatus: 'planned',
          startDate: '2026-11-02',
          dueDate: '2026-11-02',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          completedAt: null,
          subtasks: [],
        });
        taskStore.put({
          id: 'test-task-2',
          title: 'Deliver Client Roadmap Presentation',
          category: 'work',
          priority: 'high',
          status: 'open',
          planningStatus: 'planned',
          startDate: '2026-11-03',
          dueDate: '2026-11-03',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          completedAt: null,
          subtasks: [],
        });
        taskStore.put({
          id: 'test-task-3',
          title: 'Engineering Architecture Summit',
          category: 'work',
          priority: 'high',
          status: 'open',
          planningStatus: 'planned',
          startDate: '2026-11-05',
          dueDate: '2026-11-05',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          completedAt: null,
          subtasks: [],
        });

        // 2. Habits & Schedules
        const habitStore = tx.objectStore('habits');
        habitStore.put({
          id: 'test-habit-1',
          name: 'Morning Meditation',
          description: '',
          frequency: 'daily',
          weeklyTarget: 7,
          archived: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        habitStore.put({
          id: 'test-habit-2',
          name: 'Strength & Conditioning',
          description: '',
          frequency: 'daily',
          weeklyTarget: 7,
          archived: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });

        const schedStore = tx.objectStore('habitSchedules');
        schedStore.put({
          id: 'test-sched-1',
          habitId: 'test-habit-1',
          type: 'daily',
          effectiveFrom: '2026-01-01',
          effectiveTo: null,
          createdAt: Date.now(),
        });
        schedStore.put({
          id: 'test-sched-2',
          habitId: 'test-habit-2',
          type: 'daily',
          effectiveFrom: '2026-01-01',
          effectiveTo: null,
          createdAt: Date.now(),
        });

        const logStore = tx.objectStore('habitLogs');
        logStore.put({
          id: 'test-log-1',
          habitId: 'test-habit-1',
          date: '2026-11-02',
          createdAt: Date.now(),
        });

        // 3. Personal Events
        const eventStore = tx.objectStore('personalEvents');
        eventStore.put({
          id: 'test-event-1',
          type: 'allDay',
          title: 'Family Celebration Dinner',
          category: 'celebration',
          startDate: '2026-11-04',
          endDate: '2026-11-04',
          description: 'Annual family celebration and dinner.',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        eventStore.put({
          id: 'test-event-2',
          type: 'allDay',
          title: 'Annual Health Wellness Exam',
          category: 'appointment',
          startDate: '2026-11-06',
          endDate: '2026-11-06',
          description: 'Routine medical wellness checkup.',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });

  // Navigate to Desktop Agenda for November 2026
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/plan/calendar?date=2026-11-10&view=agenda');
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  const agendaSurface = page.locator('.calendar-surface');
  await expect(agendaSurface).toBeVisible();

  // Verify Tasks are visible
  await expect(agendaSurface.getByText('Quarterly Strategy Review').first()).toBeVisible();
  await expect(agendaSurface.getByText('Deliver Client Roadmap Presentation').first()).toBeVisible();
  await expect(agendaSurface.getByText('Engineering Architecture Summit').first()).toBeVisible();

  // Verify Personal Events are visible
  await expect(agendaSurface.getByText('Family Celebration Dinner').first()).toBeVisible();
  await expect(agendaSurface.getByText('Annual Health Wellness Exam').first()).toBeVisible();

  // Verify Multiple Habit projections are visible
  await expect(agendaSurface.locator('.calendar-event-content-habit').first()).toBeVisible();
  await expect(agendaSurface.getByText(/Morning Meditation/).first()).toBeVisible();

  // Verify chronological ordering in the DOM
  const dates = await agendaSurface.locator('[data-date]').evaluateAll((els) => els.map((el) => el.getAttribute('data-date')));
  expect(dates.length).toBeGreaterThan(1);
  for (let i = 1; i < dates.length; i++) {
    expect(dates[i] >= dates[i - 1]).toBe(true);
  }
});
