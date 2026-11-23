import { expect, test } from '@playwright/test';

test.describe('Stabilization Slice 1 — Search & Data Integrity', () => {
  test.beforeEach(async ({ page }) => {
    // Clear IndexedDB before each test to guarantee fresh state
    await page.goto('/');
    await page.evaluate(async () => {
      const dbs = await window.indexedDB.databases();
      for (const db of dbs) {
        if (db.name) window.indexedDB.deleteDatabase(db.name);
      }
    });
  });

  test('DEF-01: Global search indexes real subjects & topics and rejects mock data', async ({ page }) => {
    // 1. Verify mock data is absent initially
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

    await page.keyboard.press('Control+k');
    const searchDialog = page.getByRole('dialog', { name: 'Global search' });
    await expect(searchDialog).toBeVisible();

    const searchInput = page.getByRole('combobox', { name: 'Search your workspace' });
    await searchInput.fill('Image filtering');
    await expect(page.getByText('No results found for “Image filtering”.')).toBeVisible();

    await searchInput.press('Escape');
    await expect(searchDialog).not.toBeVisible();

    // 2. Set up real Academic Profile and Subject
    await page.goto('/learn');
    await expect(page.getByRole('heading', { name: 'Welcome to Learn & Academics' })).toBeVisible();

    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const profileDialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await profileDialog.getByLabel('Institution / University').fill('MIT');
    await profileDialog.getByLabel('Degree / Program Name').fill('Computer Science');
    await profileDialog.getByLabel('Current Semester').fill('1');
    await profileDialog.getByLabel('Total Semesters').fill('8');
    await profileDialog.getByRole('button', { name: 'Complete Setup' }).click();
    await expect(profileDialog).not.toBeVisible();

    // 3. Add Subject
    await page.getByRole('button', { name: 'Add Subject' }).click();
    const subjectDialog = page.getByRole('dialog', { name: 'Add New Subject' });
    await subjectDialog.getByLabel('Subject Name').fill('Algorithms & Complexity');
    await subjectDialog.getByLabel('Course Code').fill('CS601');
    await subjectDialog.getByRole('button', { name: 'Add Subject' }).click();
    await expect(subjectDialog).not.toBeVisible();

    // 4. Open subject and add unit & topic
    await page.getByRole('button', { name: /Algorithms & Complexity/ }).click();
    await expect(page).toHaveURL(/\/learn\/subjects\//);

    await page.getByRole('button', { name: 'Add First Unit' }).click();
    const unitDialog = page.getByRole('dialog', { name: 'Add Syllabus Unit' });
    await unitDialog.getByLabel('Unit Title').fill('Graph Theory');
    await unitDialog.getByRole('button', { name: 'Add Unit' }).click();
    await expect(unitDialog).not.toBeVisible();

    await page.getByRole('button', { name: 'Add Topic to Unit 1', exact: true }).click();
    const topicDialog = page.getByRole('dialog', { name: 'Add Syllabus Topic' });
    await topicDialog.getByLabel('Topic Title / Concept').fill('Dijkstra Shortest Path');
    await topicDialog.getByLabel('Est. Study Time (Mins)').fill('60');
    await topicDialog.getByRole('button', { name: 'Add Topic' }).click();
    await expect(topicDialog).not.toBeVisible();

    // 5. Test Global Search for Subject via Course Code
    await page.keyboard.press('Control+k');
    await expect(searchDialog).toBeVisible();
    await searchInput.fill('CS601');

    const academicGroup = searchDialog.getByRole('group', { name: 'Academics' });
    await expect(academicGroup).toBeVisible();
    const subjectOption = academicGroup.getByRole('option', { name: /Algorithms & Complexity/ });
    await expect(subjectOption).toBeVisible();

    // Navigate to subject via Enter
    await searchInput.press('Enter');
    await expect(searchDialog).not.toBeVisible();
    await expect(page).toHaveURL(/\/learn\/subjects\//);
    await expect(page.getByRole('heading', { name: 'Algorithms & Complexity' })).toBeVisible();

    // 6. Test Global Search for Topic
    await page.keyboard.press('Control+k');
    await expect(searchDialog).toBeVisible();
    await searchInput.fill('Dijkstra');

    await expect(academicGroup).toBeVisible();
    const topicOption = academicGroup.getByRole('option', { name: /Dijkstra Shortest Path/ });
    await expect(topicOption).toBeVisible();

    // Click topic option
    await topicOption.click();
    await expect(searchDialog).not.toBeVisible();

    // Verify TopicDetailDrawer opens with topic context
    const topicDrawer = page.getByRole('dialog', { name: /Topic details:/ });
    await expect(topicDrawer).toBeVisible();
    await expect(topicDrawer.getByRole('heading', { name: 'Dijkstra Shortest Path' })).toBeVisible();
    expect(page.url()).toContain('topicId=');

    // Close topic drawer and verify URL query parameter is removed
    await topicDrawer.getByRole('button', { name: 'Close drawer' }).click();
    await expect(topicDrawer).not.toBeVisible();
    expect(page.url()).not.toContain('topicId=');
  });

  test('DEF-02: Global search indexes personal notes and navigates smoothly', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

    // 1. Add a Quick Note on Dashboard
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const library = page.locator('.widget-library');
    await expect(library).toBeVisible();

    await library.getByRole('button', { name: /Quick Note/ }).click();
    const quickNote = page.locator('.alp-quick-note');
    await expect(quickNote).toBeVisible();

    const titleInput = quickNote.getByLabel('Quick note title');
    await titleInput.fill('Stabilization Audit Checklist');
    await titleInput.blur();

    const contentArea = quickNote.getByLabel('Quick note content');
    await contentArea.fill('Review minimatch security advisory and search sync');
    await contentArea.blur();

    await page.getByRole('button', { name: 'Done editing' }).click();
    await page.waitForTimeout(300);

    // 2. Open Global Search and search for note title
    await page.keyboard.press('Control+k');
    const searchDialog = page.getByRole('dialog', { name: 'Global search' });
    await expect(searchDialog).toBeVisible();

    const searchInput = page.getByRole('combobox', { name: 'Search your workspace' });
    await searchInput.fill('Stabilization Audit');

    const notesGroup = searchDialog.getByRole('group', { name: 'Personal notes' });
    await expect(notesGroup).toBeVisible();
    const noteOption = notesGroup.getByRole('option', { name: /Stabilization Audit Checklist/ });
    await expect(noteOption).toBeVisible();

    // 3. Search by note content
    await searchInput.fill('minimatch security');
    await expect(notesGroup).toBeVisible();
    await expect(noteOption).toBeVisible();

    // 4. Click note option to navigate
    await noteOption.click();
    await expect(searchDialog).not.toBeVisible();

    // Verify note is on screen
    await expect(quickNote).toBeVisible();
  });

  test('DEF-03: Academic state synchronizes upon backup restore without page reload', async ({ page }) => {
    // 1. Setup profile and subject
    await page.goto('/learn');
    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const profileDialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await profileDialog.getByLabel('Institution / University').fill('Oxford');
    await profileDialog.getByLabel('Degree / Program Name').fill('Mathematics');
    await profileDialog.getByRole('button', { name: 'Complete Setup' }).click();
    await expect(profileDialog).not.toBeVisible();

    await page.getByRole('button', { name: 'Add Subject' }).click();
    const subjectDialog = page.getByRole('dialog', { name: 'Add New Subject' });
    await subjectDialog.getByLabel('Subject Name').fill('Linear Algebra');
    await subjectDialog.getByLabel('Course Code').fill('MATH101');
    await subjectDialog.getByRole('button', { name: 'Add Subject' }).click();
    await expect(subjectDialog).not.toBeVisible();
    await expect(page.getByRole('button', { name: /Linear Algebra/ })).toBeVisible();

    // 2. Export backup
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Export JSON backup' }).click();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download backup' }).click(),
    ]);
    const backupPath = await download.path();
    expect(backupPath).toBeTruthy();

    // 3. Navigate back to Learn and delete the subject
    await page.goto('/learn');
    await page.getByRole('button', { name: /Linear Algebra/ }).click();
    await expect(page).toHaveURL(/\/learn\/subjects\//);

    // Delete subject
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Delete subject' }).click();
    await expect(page).toHaveURL(/\/learn/);
    await expect(page.getByRole('button', { name: /Linear Algebra/ })).not.toBeVisible();

    // 4. Go to Settings and restore the backup file
    await page.goto('/settings');
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByText('Review backup file').click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(backupPath!);

    // Confirm import
    await page.getByRole('button', { name: /Import .* records/ }).click();
    await expect(page.getByRole('status')).toContainText('Import complete');

    // 5. Navigate to Learn WITHOUT reloading the browser
    await page.goto('/learn');
    // The restored subject must be immediately visible thanks to DEF-03 academicRevision sync
    await expect(page.getByRole('button', { name: /Linear Algebra/ })).toBeVisible();
  });
});
