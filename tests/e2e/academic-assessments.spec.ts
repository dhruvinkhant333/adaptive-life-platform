import { expect, test, type Page } from '@playwright/test';

test.describe('Academic Assessments & Study Commitment Workspace (Slice 3.3)', () => {
  test.beforeEach(async ({ page }) => {
    // Clear IndexedDB before each test to guarantee fresh local state
    await page.goto('/');
    await page.evaluate(async () => {
      const dbs = await window.indexedDB.databases();
      for (const db of dbs) {
        if (db.name) window.indexedDB.deleteDatabase(db.name);
      }
    });
  });

  // Helper to quickly initialize an academic profile and subject with a unit and topic
  async function setupAcademicEnvironment(page: Page) {
    await page.goto('/learn');

    // 1. Setup profile
    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const profileDialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await profileDialog.getByLabel('Institution / University').fill('MIT');
    await profileDialog.getByLabel('Degree / Program Name').fill('Computer Science');
    await profileDialog.getByLabel('Current Semester').fill('3');
    await profileDialog.getByLabel('Total Semesters').fill('8');
    await profileDialog.getByLabel('Grading Scale').selectOption('gpa_4');
    await profileDialog.getByLabel(/Target GPA/).fill('3.9');
    await profileDialog.getByRole('button', { name: 'Complete Setup' }).click();
    await expect(profileDialog).not.toBeVisible();

    // 2. Create Subject
    await page.getByRole('button', { name: 'Add Subject' }).click();
    const subjectDialog = page.getByRole('dialog', { name: 'Add New Subject' });
    await subjectDialog.getByLabel('Subject Name').fill('Operating Systems');
    await subjectDialog.getByLabel('Course Code').fill('CS304');
    await subjectDialog.getByLabel('Credits').fill('4');
    await subjectDialog.getByLabel('Semester').fill('3');
    await subjectDialog.getByRole('button', { name: 'Add Subject' }).click();
    await expect(subjectDialog).not.toBeVisible();

    // 3. Enter Subject Workspace
    await page.getByRole('button', { name: /Operating Systems/ }).click();
    await expect(page).toHaveURL(/\/learn\/subjects\//);
    await expect(page.getByRole('heading', { name: 'Operating Systems' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No syllabus units yet' })).toBeVisible();

    // 4. Add Unit
    await page.getByRole('button', { name: 'Add First Unit' }).click();
    const unitDialog = page.getByRole('dialog', { name: 'Add Syllabus Unit' });
    await unitDialog.getByLabel('Unit Title').fill('Memory Management');
    await unitDialog.getByRole('button', { name: 'Add Unit' }).click();
    await expect(unitDialog).not.toBeVisible();

    // 5. Add Topic
    await page.getByRole('button', { name: 'Add Topic to Unit 1', exact: true }).click();
    const topicDialog = page.getByRole('dialog', { name: 'Add Syllabus Topic' });
    await topicDialog.getByLabel('Topic Title / Concept').fill('Virtual Memory & Paging');
    await topicDialog.getByRole('button', { name: 'Add Topic' }).click();
    await expect(topicDialog).not.toBeVisible();
  }

  test('Workstream A & B: creates, edits, grades assessment and manages prep tasks', async ({ page }) => {
    await setupAcademicEnvironment(page);

    // 1. Navigate to Assessments Tab
    const assessmentsTab = page.getByRole('tab', { name: /Assessments/ });
    await assessmentsTab.click();
    await expect(assessmentsTab).toHaveAttribute('aria-selected', 'true');

    // 2. Open Assessment Dialog
    await page.getByRole('button', { name: 'New Assessment' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'New Academic Assessment' });
    await expect(dialog).toBeVisible();

    // 3. Fill Assessment details
    await dialog.getByLabel(/Assessment Title/).fill('CS304 Midterm Exam');
    await dialog.getByLabel('Assessment Type').selectOption('exam');
    await dialog.getByLabel(/Date/).fill('2026-11-25');
    await dialog.getByLabel(/Weightage/).fill('25');

    // Enable timed
    await dialog.getByLabel(/Timed assessment/).check();
    await dialog.getByLabel('Start Time').fill('10:00');
    await dialog.getByLabel('End Time').fill('12:00');

    // Select syllabus topic checkbox
    await dialog.getByLabel('Virtual Memory & Paging').check();

    await dialog.getByRole('button', { name: 'Create Assessment' }).click();
    await expect(dialog).not.toBeVisible();

    // 4. Verify assessment card appears on workspace
    const assessmentCard = page.locator('.learn-assessment-card').filter({ hasText: 'CS304 Midterm Exam' });
    await expect(assessmentCard).toBeVisible();
    await expect(assessmentCard.getByText('Exam', { exact: true })).toBeVisible();
    await expect(assessmentCard.getByText('25% weight')).toBeVisible();
    await expect(assessmentCard.getByText('2026-11-25')).toBeVisible();
    await expect(assessmentCard.getByText('10:00')).toBeVisible();
    await expect(assessmentCard.getByText(/Virtual Memory & Paging/)).toBeVisible();

    // 5. Open Assessment Detail Drawer
    await assessmentCard.getByRole('button', { name: 'Open details for CS304 Midterm Exam' }).click();
    const drawer = page.locator('.assessment-detail-drawer');
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('heading', { name: 'CS304 Midterm Exam' })).toBeVisible();

    // 6. Add Preparation Task
    await drawer.getByPlaceholder('Add preparation task…').fill('Review page table translation');
    await drawer.getByRole('button', { name: 'Add' }).click();

    // Verify task item in list
    const taskItem = drawer.locator('.drawer-task-item').filter({ hasText: 'Review page table translation' });
    await expect(taskItem).toBeVisible();

    // Toggle task completed
    await taskItem.getByRole('checkbox').check();
    await expect(taskItem).toHaveClass(/is-done/);

    // 7. Edit Assessment from Drawer and record grade
    await drawer.getByRole('button', { name: 'Edit Assessment' }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit Academic Assessment' });
    await expect(editDialog).toBeVisible();

    await editDialog.getByLabel('Status').selectOption('graded');
    await editDialog.getByLabel('Score Earned').fill('92');
    await editDialog.getByLabel('Max Score').fill('100');
    await editDialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(editDialog).not.toBeVisible();

    // Verify grade in card
    await expect(assessmentCard.getByText('Grade: 92 / 100')).toBeVisible();
    await expect(assessmentCard.getByText('Graded')).toBeVisible();
  });

  test('Workstream C: creates study blocks across all three scheduling modes', async ({ page }) => {
    await setupAcademicEnvironment(page);

    // Switch to Study Plan tab
    const studyPlanTab = page.getByRole('tab', { name: /Study Plan/ });
    await studyPlanTab.click();
    await expect(studyPlanTab).toHaveAttribute('aria-selected', 'true');

    // --- Mode 1: Flexible Date (date_only) ---
    await page.getByRole('button', { name: 'Schedule Study Block' }).first().click();
    let dialog = page.getByRole('dialog', { name: 'Schedule Study Commitment' });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel(/Block Title/).fill('Read Paging Documentation');
    await dialog.locator('input[value="date_only"]').check();
    await dialog.getByLabel(/Scheduled Date/).fill('2026-11-20');
    await dialog.getByLabel(/Planned Duration/).fill('45');
    await dialog.getByRole('button', { name: 'Schedule Commitment' }).click();
    await expect(dialog).not.toBeVisible();

    const dateOnlyCard = page.locator('.learn-study-block-card').filter({ hasText: 'Read Paging Documentation' });
    await expect(dateOnlyCard).toBeVisible();
    await expect(dateOnlyCard.getByText('Flexible Date')).toBeVisible();
    await expect(dateOnlyCard.getByText('45m planned')).toBeVisible();

    // --- Mode 2: All Day commitment ---
    await page.getByRole('button', { name: 'Schedule Study Block' }).first().click();
    dialog = page.getByRole('dialog', { name: 'Schedule Study Commitment' });
    await dialog.getByLabel(/Block Title/).fill('OS Hackathon Preparation');
    await dialog.locator('input[value="all_day"]').check();
    await dialog.getByLabel(/Scheduled Date/).fill('2026-11-22');
    await dialog.getByRole('button', { name: 'Schedule Commitment' }).click();
    await expect(dialog).not.toBeVisible();

    const allDayCard = page.locator('.learn-study-block-card').filter({ hasText: 'OS Hackathon Preparation' });
    await expect(allDayCard).toBeVisible();
    await expect(allDayCard.getByText('All Day')).toBeVisible();
    await expect(allDayCard.getByText('480m planned')).toBeVisible();

    // --- Mode 3: Timed interval with auto-computed duration ---
    await page.getByRole('button', { name: 'Schedule Study Block' }).first().click();
    dialog = page.getByRole('dialog', { name: 'Schedule Study Commitment' });
    await dialog.getByLabel(/Block Title/).fill('Virtual Memory Deep Dive');
    await dialog.locator('input[value="timed"]').check();
    await dialog.getByLabel(/Scheduled Date/).fill('2026-11-24');
    await dialog.getByLabel('Start Time', { exact: true }).fill('14:00');
    await dialog.getByLabel('End Time', { exact: true }).fill('15:30');
    await expect(dialog.getByText('90 minutes')).toBeVisible();

    await dialog.getByRole('button', { name: 'Schedule Commitment' }).click();
    await expect(dialog).not.toBeVisible();

    const timedCard = page.locator('.learn-study-block-card').filter({ hasText: 'Virtual Memory Deep Dive' });
    await expect(timedCard).toBeVisible();
    await expect(timedCard.getByText('Timed')).toBeVisible();
    await expect(timedCard.getByText('14:00–15:30')).toBeVisible();
    await expect(timedCard.getByText('90m planned')).toBeVisible();

    // Start Focus action button
    const focusBtn = timedCard.getByRole('button', { name: /Start Focus/ });
    await expect(focusBtn).toBeVisible();
    await focusBtn.click();
    await expect(page).toHaveURL(/\/focus/);
  });

  test('Workstream D: Calendar quick-add and modal management', async ({ page, isMobile }) => {
    await setupAcademicEnvironment(page);

    // Navigate to Calendar
    await page.goto('/plan/calendar?date=2026-11-26&view=month');
    await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible();

    // 1. Quick Add Study Block (Toolbar on desktop, Selected Day Details on mobile)
    if (isMobile) {
      await page.getByRole('button', { name: 'Schedule study block for 2026-11-26' }).click();
    } else {
      await page.getByRole('button', { name: 'Add study block' }).click();
    }
    const blockDialog = page.getByRole('dialog', { name: 'Schedule Study Commitment' });
    await expect(blockDialog).toBeVisible();

    await blockDialog.getByLabel(/Block Title/).fill('Kernel Lock Synchronization');
    await blockDialog.getByRole('button', { name: 'Schedule Commitment' }).click();
    await expect(blockDialog).not.toBeVisible();

    // Verify it appears in Selected Day Details
    const selectedDaySection = page.locator('.calendar-selected-day');
    await expect(selectedDaySection.getByText('Kernel Lock Synchronization')).toBeVisible();

    // 2. Quick Add Assessment from Selected Day Details
    await selectedDaySection.getByRole('button', { name: /Add assessment/ }).click();
    const assessDialog = page.getByRole('dialog', { name: 'New Academic Assessment' });
    await expect(assessDialog).toBeVisible();

    await assessDialog.getByLabel(/Assessment Title/).fill('Quiz 2: Concurrency');
    await assessDialog.getByRole('button', { name: 'Create Assessment' }).click();
    await expect(assessDialog).not.toBeVisible();

    await expect(selectedDaySection.getByText('Quiz 2: Concurrency')).toBeVisible();

    // 3. Inspect Assessment in Event Modal
    await selectedDaySection.getByText('Quiz 2: Concurrency').click();
    const eventModal = page.getByRole('dialog', { name: 'Quiz 2: Concurrency' });
    await expect(eventModal).toBeVisible();
    await expect(eventModal.getByRole('button', { name: 'Edit Assessment' })).toBeVisible();
    await expect(eventModal.getByRole('button', { name: 'View in Subject' })).toBeVisible();
    await expect(eventModal.getByRole('button', { name: 'Delete' })).toBeVisible();
    await eventModal.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(eventModal).not.toBeVisible();
  });

  test('Workstream E: Topic drawer Schedule Study integration', async ({ page }) => {
    await setupAcademicEnvironment(page);

    // Open Topic Detail Drawer from Syllabus
    await page.getByRole('button', { name: 'Open topic: Virtual Memory & Paging' }).click();
    const topicDrawer = page.locator('.learn-drawer-container');
    await expect(topicDrawer).toBeVisible();

    // Click "Schedule Study" button in topic drawer
    const scheduleBtn = topicDrawer.getByRole('button', { name: 'Schedule Study' });
    await expect(scheduleBtn).toBeVisible();
    await scheduleBtn.click();

    // Verify Study Block dialog opens prefilled with topic
    const studyDialog = page.getByRole('dialog', { name: 'Schedule Study Commitment' });
    await expect(studyDialog).toBeVisible();
    await expect(studyDialog.getByLabel(/Block Title/)).toHaveValue('Study: Virtual Memory & Paging');

    await studyDialog.getByRole('button', { name: 'Schedule Commitment' }).click();
    await expect(studyDialog).not.toBeVisible();

    // Verify the scheduled study block appears in the topic drawer under Planned Study Blocks
    await expect(topicDrawer.getByText('Study: Virtual Memory & Paging')).toBeVisible();
  });

  test('Workstream F: mobile viewport layout integrity at 375px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await setupAcademicEnvironment(page);

    // Verify tabs bar is accessible on mobile
    const tabsBar = page.locator('.learn-tabs-bar');
    await expect(tabsBar).toBeVisible();

    // Switch to Assessments tab
    await page.getByRole('tab', { name: /Assessments/ }).click();
    await expect(page.getByRole('button', { name: 'New Assessment' }).first()).toBeVisible();

    // Switch to Study Plan tab
    await page.getByRole('tab', { name: /Study Plan/ }).click();
    await expect(page.getByRole('button', { name: 'Schedule Study Block' }).first()).toBeVisible();
  });

  test('Workstream G: Slice 3.4 — Revision Radar 3-tier presentation, Exam Horizon & 1-click scheduling flow', async ({ page }) => {
    await setupAcademicEnvironment(page);

    // Open Topic Detail Drawer and rate confidence to 2 (needs_revision)
    await page.getByRole('button', { name: 'Open topic: Virtual Memory & Paging' }).click();
    const topicDrawer = page.locator('.learn-drawer-container');
    await expect(topicDrawer).toBeVisible();

    await topicDrawer.getByRole('button', { name: 'Set confidence to 2 of 5' }).click();
    await topicDrawer.getByRole('button', { name: 'Close drawer' }).click();
    await expect(topicDrawer).not.toBeVisible();

    // Navigate back to Learn Overview
    await page.getByRole('button', { name: 'Back to Learn overview' }).click();
    await expect(page).toHaveURL('/learn');

    // Topic is now confidence: 2 -> classified under Tier 2 (needs_revision)
    const radar = page.getByRole('region', { name: 'Revision radar' });
    await expect(radar).toBeVisible();
    await expect(radar.getByText('Virtual Memory & Paging')).toBeVisible();
    await expect(radar.getByText('CS304')).toBeVisible();
    await expect(radar.locator('.tier-needs_revision')).toBeVisible();

    // Click "Schedule" button on the Revision Radar card
    const scheduleBtn = radar.getByRole('button', { name: 'Schedule study session for Virtual Memory & Paging' });
    await expect(scheduleBtn).toBeVisible();
    await scheduleBtn.click();

    // Verify StudyBlockDialog opens prefilled with subject, topic, and type
    const dialog = page.getByRole('dialog', { name: 'Schedule Study Commitment' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel(/Block Title/)).toHaveValue('Revise: Virtual Memory & Paging');

    // Save commitment
    await dialog.getByRole('button', { name: 'Schedule Commitment' }).click();
    await expect(dialog).not.toBeVisible();
  });

  test('Workstream H: Slice 3.4 — Calendar daily workload summary & truthful duration accounting', async ({ page }) => {
    await setupAcademicEnvironment(page);

    // Open Topic Detail Drawer and schedule a timed study block
    await page.getByRole('button', { name: 'Open topic: Virtual Memory & Paging' }).click();
    const topicDrawer = page.locator('.learn-drawer-container');
    await expect(topicDrawer).toBeVisible();

    await topicDrawer.getByRole('button', { name: 'Schedule Study' }).click();
    const studyDialog = page.getByRole('dialog', { name: 'Schedule Study Commitment' });
    await expect(studyDialog).toBeVisible();

    // Select timed mode
    await studyDialog.locator('input[value="timed"]').check();
    await studyDialog.locator('input[type="time"]').first().fill('10:00');
    await studyDialog.locator('input[type="time"]').last().fill('11:30');
    await studyDialog.getByRole('button', { name: 'Schedule Commitment' }).click();
    await expect(studyDialog).not.toBeVisible();

    // Navigate to Calendar
    await page.goto('/plan/calendar');
    const dayDetails = page.locator('.calendar-selected-day');
    await expect(dayDetails).toBeVisible();

    // Verify factual workload summary strip is displayed
    const workloadSummary = page.locator('.calendar-workload-summary');
    await expect(workloadSummary).toBeVisible();
    await expect(workloadSummary).toContainText('1h 30m');
    await expect(workloadSummary).toContainText('planned study across 1 session');

    // Verify truthful duration accounting in the study block item badge
    const studyBadge = dayDetails.locator('.calendar-day-item-badge.study').first();
    await expect(studyBadge).toBeVisible();
    await expect(studyBadge).toContainText('10:00–11:30');
    await expect(studyBadge).toContainText('90m planned');
  });

  test('Workstream I: Slice 3.4 — Dashboard DailyPlan study block projection with 1-click focus launch', async ({ page }) => {
    await setupAcademicEnvironment(page);

    // Open Topic Detail Drawer and schedule a study block for Today
    await page.getByRole('button', { name: 'Open topic: Virtual Memory & Paging' }).click();
    const topicDrawer = page.locator('.learn-drawer-container');
    await expect(topicDrawer).toBeVisible();

    await topicDrawer.getByRole('button', { name: 'Schedule Study' }).click();
    const studyDialog = page.getByRole('dialog', { name: 'Schedule Study Commitment' });
    await expect(studyDialog).toBeVisible();
    await studyDialog.getByRole('button', { name: 'Schedule Commitment' }).click();
    await expect(studyDialog).not.toBeVisible();

    // Navigate to Home Dashboard
    await page.goto('/');

    // Verify DailyPlan projects today's study block with BookOpen icon, purple badge, and NO checkbox
    const dailyPlan = page.locator('.alp-daily-plan');
    await expect(dailyPlan).toBeVisible();

    const studyRow = dailyPlan.locator('.alp-daily-row.alp-study-row').first();
    await expect(studyRow).toBeVisible();
    await expect(studyRow.getByText('Study: Virtual Memory & Paging')).toBeVisible();
    await expect(studyRow.locator('.alp-entry-kind.study')).toHaveText('Study');

    // Check-control must NOT exist in the study row
    await expect(studyRow.locator('.check-control')).toHaveCount(0);

    // 1-Click Focus launch button
    const focusBtn = studyRow.getByRole('button', { name: 'Start Focus for Study: Virtual Memory & Paging' });
    await expect(focusBtn).toBeVisible();
    await focusBtn.click();

    // Verify navigation to Focus screen
    await expect(page).toHaveURL('/focus');
  });
});
