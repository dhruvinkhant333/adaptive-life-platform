import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'UTC' });

test.describe('Local date rollover stays current in active workspaces', () => {
  test('Learn adds an assessment to the 14-day Exam Horizon after midnight without remounting', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-23T23:59:30.000Z') });
    await page.goto('/learn');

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

    await page.getByRole('button', { name: 'Add Subject' }).click();
    const subjectDialog = page.getByRole('dialog', { name: 'Add New Subject' });
    await subjectDialog.getByLabel('Subject Name').fill('Operating Systems');
    await subjectDialog.getByLabel('Course Code').fill('CS304');
    await subjectDialog.getByLabel('Credits').fill('4');
    await subjectDialog.getByLabel('Semester').fill('3');
    await subjectDialog.getByRole('button', { name: 'Add Subject' }).click();
    await expect(subjectDialog).not.toBeVisible();

    await page.getByRole('button', { name: /Operating Systems/ }).click();
    await expect(page).toHaveURL(new RegExp('learn/subjects/'));

    await page.getByRole('button', { name: 'Add First Unit' }).click();
    const unitDialog = page.getByRole('dialog', { name: 'Add Syllabus Unit' });
    await unitDialog.getByLabel('Unit Title').fill('Memory Management');
    await unitDialog.getByRole('button', { name: 'Add Unit' }).click();
    await expect(unitDialog).not.toBeVisible();

    await page.getByRole('button', { name: 'Add Topic to Unit 1', exact: true }).click();
    const topicDialog = page.getByRole('dialog', { name: 'Add Syllabus Topic' });
    await topicDialog.getByLabel('Topic Title / Concept').fill('Virtual Memory & Paging');
    await topicDialog.getByRole('button', { name: 'Add Topic' }).click();
    await expect(topicDialog).not.toBeVisible();

    await page.getByRole('tab', { name: /Assessments/ }).click();
    await page.getByRole('button', { name: 'New Assessment' }).first().click();

    const assessmentDialog = page.getByRole('dialog', { name: 'New Academic Assessment' });
    await assessmentDialog.getByLabel(/Assessment Title/).fill('CS304 Midterm');
    await assessmentDialog.getByLabel(/Date/).fill('2026-12-08');
    // Link the assessment to the new topic so the planner has a legitimate
    // unstarted-topic recommendation to display before the date rollover.
    await assessmentDialog.getByLabel('Virtual Memory & Paging').check();
    await assessmentDialog.getByRole('button', { name: 'Create Assessment' }).click();
    await expect(assessmentDialog).not.toBeVisible();

    await page.getByRole('button', { name: 'Back to Learn overview' }).click();
    await expect(page).toHaveURL('/learn');
    const radar = page.getByRole('region', { name: 'Revision radar' });
    await expect(radar).toBeVisible();
    await expect(radar.getByText('Virtual Memory & Paging')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Exam horizon' })).toHaveCount(0);

    // Dec 8 is 15 days away on Nov 23, then enters the 14-day horizon on Nov 24.
    await page.clock.fastForward(60_000);

    const horizon = page.getByRole('region', { name: 'Exam horizon' });
    await expect(horizon).toBeVisible();
    await expect(horizon).toContainText('CS304 Midterm');
    await expect(horizon).toContainText('in 14 days');
  });

  test('Today dashboard advances its selected day at midnight when the user is following Today', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-23T23:59:30.000Z') });
    await page.goto('/');

    const dailyPlan = page.locator('.alp-daily-plan');
    await expect(dailyPlan).toContainText('Monday, November 23');

    await page.clock.fastForward(60_000);

    await expect(dailyPlan).toContainText('Tuesday, November 24');
    await expect(dailyPlan.getByRole('heading', { name: "Today's tasks" })).toBeVisible();
  });
});
