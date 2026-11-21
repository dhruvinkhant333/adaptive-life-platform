import { expect, test } from '@playwright/test';

const responsiveWidths = [320, 375, 390, 768, 1280, 1440];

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
  await expect(page).not.toHaveURL(new RegExp(`date=${today()}`));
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

test('month grid starts Monday for Sunday, Monday, leap-year and year-transition months', async ({ page }) => {
  const cases = [
    ['2023-01-01', '2022-12-26'],
    ['2024-01-01', '2024-01-01'],
    ['2024-02-29', '2024-01-29'],
    ['2025-01-01', '2024-12-30'],
  ];
  for (const [month, expectedMonday] of cases) {
    await page.goto(`/plan/calendar?date=${month}&view=month&categories=`);
    await expect(page.locator('[role="row"][aria-label^="Week"]').first().locator('[role="cell"][data-date]').first()).toHaveAttribute('data-date', expectedMonday);
  }
});

for (const width of responsiveWidths) {
  test(`Calendar remains accessible and contained at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/plan/calendar?date=${today()}&view=month`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    if (width <= 640) {
      const nav = page.getByRole('navigation', { name: 'Mobile navigation' });
      await expect(nav.getByRole('link', { name: 'Plan' })).toBeVisible();
    } else {
      const nav = page.getByRole('complementary', { name: 'Main navigation' });
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Plan', exact: true })).toBeVisible();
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

    await expect(page.getByRole('button', { name: 'Month' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Agenda' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Previous' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
    await expect(page.getByRole('table')).toBeVisible();
    const contained = await page.locator('.calendar-surface').evaluate((surface) => {
      const grid = surface.querySelector('[role="table"]');
      if (!grid) return { present: false };
      const bounds = grid.getBoundingClientRect();
      const container = surface.getBoundingClientRect();
      return { present: true, overflow: surface.scrollWidth - surface.clientWidth, gridWidth: bounds.width, containerWidth: container.width, leftOffset: bounds.left - container.left, rightOverflow: bounds.right - container.right };
    });
    expect(contained, JSON.stringify(contained)).toMatchObject({ present: true, overflow: 0, rightOverflow: expect.any(Number) });
    expect((contained as { rightOverflow: number }).rightOverflow).toBeLessThanOrEqual(1);
  });
}

test('calendar filters preserve the single filtered-empty state', async ({ page }) => {
  await page.goto(`/plan/calendar?date=${today()}&view=agenda`);
  await expect(page.getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'true');
  const mobileFilterToggle = page.getByRole('button', { name: /Filters/ });
  if (await mobileFilterToggle.isVisible()) {
    await mobileFilterToggle.click();
  }
  await page.getByRole('checkbox', { name: 'Tasks' }).uncheck();
  await page.getByRole('checkbox', { name: 'Habits' }).uncheck();
  await page.getByRole('checkbox', { name: 'Personal events' }).uncheck();
  await page.getByRole('checkbox', { name: 'Assessments' }).uncheck();
  await page.getByRole('checkbox', { name: 'Study blocks' }).uncheck();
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

test('unified calendar displays academic assessments and scheduled study blocks with category toggles', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const date = today();
  const now = Date.now();
  const subjectId = `sub_e2e_${now}`;
  const assessId = `assess_e2e_${now}`;
  const timedBlockId = `block_timed_${now}`;
  const flexBlockId = `block_flex_${now}`;

  // Seed academic profile, subject, assessment and study blocks
  await page.evaluate(async (payload) => {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('adaptive-life');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction([
          'academicProfiles',
          'subjects',
          'academicAssessments',
          'studyPlanBlocks',
        ], 'readwrite');

        tx.objectStore('academicProfiles').put({
          id: payload.profileId,
          institution: 'Stanford University',
          degree: 'Computer Science',
          currentSemester: 1,
          totalSemesters: 8,
          createdAt: payload.now,
          updatedAt: payload.now,
        });

        tx.objectStore('subjects').put({
          id: payload.subjectId,
          profileId: payload.profileId,
          name: 'Algorithms & Data Structures',
          code: 'CS161',
          color: '#4f46e5',
          semester: 1,
          status: 'active',
          createdAt: payload.now,
          updatedAt: payload.now,
        });

        tx.objectStore('academicAssessments').put({
          id: payload.assessId,
          subjectId: payload.subjectId,
          title: 'CS161 Midterm Examination',
          type: 'exam',
          date: payload.date,
          time: null,
          endTime: null,
          timeZone: 'UTC',
          location: 'Hewlett 200',
          weightage: 25,
          maxScore: 100,
          score: null,
          status: 'upcoming',
          unitIds: [],
          topicIds: [],
          description: 'Covers divide-and-conquer, graph algorithms and dynamic programming.',
          createdAt: payload.now,
          updatedAt: payload.now,
        });

        tx.objectStore('studyPlanBlocks').put({
          id: payload.timedBlockId,
          subjectId: payload.subjectId,
          topicId: null,
          assessmentId: payload.assessId,
          title: 'Dynamic Programming Practice',
          blockType: 'revision',
          status: 'scheduled',
          date: payload.date,
          startTime: '14:00',
          endTime: '15:30',
          plannedDurationMinutes: 90,
          actualMinutes: 0,
          notes: 'Solve LeetCode hard problems',
          completedAt: null,
          schedulingMode: 'timed',
          timeZone: 'UTC',
          createdAt: payload.now,
          updatedAt: payload.now,
        });

        tx.objectStore('studyPlanBlocks').put({
          id: payload.flexBlockId,
          subjectId: payload.subjectId,
          topicId: null,
          assessmentId: payload.assessId,
          title: 'Review Greedy Proofs',
          blockType: 'study',
          status: 'scheduled',
          date: payload.date,
          startTime: null,
          endTime: null,
          plannedDurationMinutes: 45,
          actualMinutes: 0,
          notes: 'Read chapter 16',
          completedAt: null,
          schedulingMode: 'date_only',
          timeZone: 'UTC',
          createdAt: payload.now,
          updatedAt: payload.now,
        });

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  }, {
    profileId: `prof_e2e_${now}`,
    subjectId,
    assessId,
    timedBlockId,
    flexBlockId,
    date,
    now,
  });

  await page.goto(`/plan/calendar?date=${date}&view=month`);
  await expect(page.getByRole('table')).toBeVisible();

  // 1. Assessment and timed block appear on the month grid
  const assessEvent = page.locator('.calendar-event-content-academic', { hasText: 'CS161 Midterm Examination' });
  await expect(assessEvent).toBeVisible();

  const timedBlockEvent = page.locator('.calendar-event-content-study', { hasText: 'Dynamic Programming Practice' });
  await expect(timedBlockEvent).toBeVisible();

  // 2. Flexible block (date_only) does NOT appear in the month grid (does not pollute all-day lane)
  const flexGridEvent = page.locator('.calendar-event-content-study', { hasText: 'Review Greedy Proofs' });
  await expect(flexGridEvent).toHaveCount(0);

  // 3. SelectedDayDetails shows all 3 sections
  const dayDetails = page.locator('.calendar-selected-day');
  await expect(dayDetails.getByText('Assessments (1)')).toBeVisible();
  await expect(dayDetails.getByText('CS161 Midterm Examination')).toBeVisible();
  await expect(dayDetails.getByText('Study Blocks (1)')).toBeVisible();
  await expect(dayDetails.getByText('Dynamic Programming Practice')).toBeVisible();
  await expect(dayDetails.getByText('Anytime / Flexible Study (1)')).toBeVisible();
  await expect(dayDetails.getByText('Review Greedy Proofs')).toBeVisible();

  // 4. Clicking the assessment opens the detail modal with subject and weightage
  await dayDetails.getByRole('button', { name: /CS161 Midterm Examination/ }).click();
  const modal = page.getByRole('dialog', { name: 'CS161 Midterm Examination' });
  await expect(modal).toBeVisible();
  await expect(modal.getByText('CS161 · Algorithms & Data Structures')).toBeVisible();
  await expect(modal.getByText('25%')).toBeVisible();
  await modal.getByRole('button', { name: 'Close dialog' }).click();
  await expect(modal).not.toBeVisible();

  // 5. Category toggling: unchecking Assessments hides assessment
  await page.getByRole('checkbox', { name: 'Assessments' }).uncheck();
  await expect(assessEvent).not.toBeVisible();
  await expect(dayDetails.getByText('Assessments (1)')).not.toBeVisible();

  // Unchecking Study blocks hides study block
  await page.getByRole('checkbox', { name: 'Study blocks' }).uncheck();
  await expect(timedBlockEvent).not.toBeVisible();
  await expect(dayDetails.getByText('Study Blocks (1)')).not.toBeVisible();

  // Re-checking both restores them
  await page.getByRole('checkbox', { name: 'Assessments' }).check();
  await page.getByRole('checkbox', { name: 'Study blocks' }).check();
  await expect(assessEvent).toBeVisible();
  await expect(timedBlockEvent).toBeVisible();
});

test('unified calendar supports orthogonal subject filtering', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const date = today();
  const now = Date.now();
  const subAId = `sub_a_${now}`;
  const subBId = `sub_b_${now}`;
  const assessAId = `assess_a_${now}`;
  const assessBId = `assess_b_${now}`;
  const peId = `pe_ortho_${now}`;

  // Seed 2 subjects, 2 assessments, and 1 personal event
  await page.evaluate(async (payload) => {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('adaptive-life');
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction([
            'academicProfiles',
            'subjects',
            'academicAssessments',
            'personalEvents',
          ], 'readwrite');

          tx.objectStore('academicProfiles').put({
            id: payload.profileId,
            institution: 'MIT',
            degree: 'Engineering',
            currentSemester: 1,
            totalSemesters: 8,
            createdAt: payload.now,
            updatedAt: payload.now,
          });

          tx.objectStore('subjects').put({
            id: payload.subAId,
            profileId: payload.profileId,
            name: 'Computer Systems',
            code: 'CS107',
            color: '#10b981',
            semester: 1,
            status: 'active',
            createdAt: payload.now,
            updatedAt: payload.now,
          });

          tx.objectStore('subjects').put({
            id: payload.subBId,
            profileId: payload.profileId,
            name: 'Linear Algebra',
            code: 'MATH51',
            color: '#f59e0b',
            semester: 1,
            status: 'active',
            createdAt: payload.now,
            updatedAt: payload.now,
          });

          tx.objectStore('academicAssessments').put({
            id: payload.assessAId,
            subjectId: payload.subAId,
            title: 'CS107 Systems Benchmark',
            type: 'assignment',
            date: payload.date,
            time: null,
            endTime: null,
            timeZone: 'UTC',
            location: 'Gates B02',
            weightage: 15,
            maxScore: 50,
            score: null,
            status: 'upcoming',
            unitIds: [],
            topicIds: [],
            description: '',
            createdAt: payload.now,
            updatedAt: payload.now,
          });

          tx.objectStore('academicAssessments').put({
            id: payload.assessBId,
            subjectId: payload.subBId,
            title: 'MATH51 Eigenvalue Exam',
            type: 'exam',
            date: payload.date,
            time: null,
            endTime: null,
            timeZone: 'UTC',
            location: 'Cemex Hall',
            weightage: 35,
            maxScore: 100,
            score: null,
            status: 'upcoming',
            unitIds: [],
            topicIds: [],
            description: '',
            createdAt: payload.now,
            updatedAt: payload.now,
          });

          tx.objectStore('personalEvents').put({
            id: payload.peId,
            title: 'Orthogonal Doctor Visit',
            description: 'Routine checkup',
            category: 'appointment',
            type: 'allDay',
            startDate: payload.date,
            endDate: payload.date,
            recurrence: null,
            location: null,
            color: null,
            reminderOffsets: [],
            createdAt: payload.now,
            updatedAt: payload.now,
          });

          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        } catch (e: unknown) {
          reject(e);
        }
      };
      req.onerror = () => reject(req.error);
    });
  }, {
    profileId: `prof_ortho_${now}`,
    subAId,
    subBId,
    assessAId,
    assessBId,
    peId,
    date,
    now,
  });

  await page.goto(`/plan/calendar?date=${date}&view=month`);
  await expect(page.getByRole('table')).toBeVisible();

  // Both assessments are visible in month grid, and personal event is visible in SelectedDayDetails
  const dayDetails = page.locator('.calendar-selected-day');
  const eventA = page.locator('.calendar-event-content-academic', { hasText: 'CS107 Systems Benchmark' });
  const eventB = page.locator('.calendar-event-content-academic', { hasText: 'MATH51 Eigenvalue Exam' });

  await expect(eventA).toBeVisible();
  await expect(eventB).toBeVisible();
  await expect(dayDetails.getByText('Orthogonal Doctor Visit')).toBeVisible();

  // Filter to Subject A (CS107)
  const subjectSelect = page.getByLabel('Filter by subject');
  await expect(subjectSelect).toBeVisible();
  await subjectSelect.selectOption(subAId);

  // URL updates with subject query param
  await expect(page).toHaveURL(new RegExp(`subject=${subAId}`));

  // CS107 is visible, MATH51 is filtered out, personal event REMAINS VISIBLE (orthogonal)
  await expect(eventA).toBeVisible();
  await expect(eventB).not.toBeVisible();
  await expect(dayDetails.getByText('Orthogonal Doctor Visit')).toBeVisible();

  // Reset filter to All subjects
  await subjectSelect.selectOption('all');
  await expect(page).not.toHaveURL(/subject=/);
  await expect(eventA).toBeVisible();
  await expect(eventB).toBeVisible();
  await expect(dayDetails.getByText('Orthogonal Doctor Visit')).toBeVisible();
});

test('mobile calendar filter disclosure opens, updates filters, resets, and preserves containment', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const date = today();
  await page.goto(`/plan/calendar?date=${date}&view=month`);
  await expect(page.getByRole('table')).toBeVisible();

  // 1. On mobile, the compact Filters toggle button is visible
  const filterToggle = page.getByRole('button', { name: /Filters/ });
  await expect(filterToggle).toBeVisible();

  // Initially, the mobile-expanded panel is not open
  const filterPanel = page.locator('#calendar-filter-panel');
  await expect(filterPanel).not.toHaveClass(/mobile-expanded/);

  // 2. Open Filters disclosure
  await filterToggle.click();
  await expect(filterPanel).toHaveClass(/mobile-expanded/);
  await expect(filterPanel).toBeVisible();

  // 3. Uncheck Tasks filter and confirm state update
  const tasksCheckbox = filterPanel.getByRole('checkbox', { name: 'Tasks' });
  await expect(tasksCheckbox).toBeVisible();
  await tasksCheckbox.uncheck();
  await expect(tasksCheckbox).not.toBeChecked();

  // 4. Click Reset filters button
  const resetBtn = filterPanel.getByRole('button', { name: 'Reset filters' });
  await expect(resetBtn).toBeVisible();
  await resetBtn.click();

  // 5. Confirm Tasks is restored to checked
  await expect(tasksCheckbox).toBeChecked();

  // Verify zero horizontal overflow at 375px
  const isContained = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(isContained).toBe(true);
});
