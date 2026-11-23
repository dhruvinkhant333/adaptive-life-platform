import { expect, test } from '@playwright/test';

test.describe('Personal Content Domain & Widgets (Stage 2C)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
  });

  test('Quick Note: add, multiline editing, pinning, persistence across reload, and detach', async ({ page }) => {
    // 1. Open customization and add Quick Note
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const library = page.locator('.widget-library');
    await expect(library).toBeVisible();

    const addNoteBtn = library.getByRole('button', { name: /Quick Note/ });
    await expect(addNoteBtn).toBeVisible();
    await addNoteBtn.click();

    // 2. Locate the quick note on the canvas
    const quickNote = page.locator('.alp-quick-note');
    await expect(quickNote).toBeVisible();

    // 3. Edit title and multiline content
    const titleInput = quickNote.getByLabel('Quick note title');
    await titleInput.fill('Engineering Notes');
    await titleInput.blur();

    const contentArea = quickNote.getByLabel('Quick note content');
    const multilineText = 'Task 1: Architecture\n  - Subtask A: IndexedDB v8\nTask 2: Testing';
    await contentArea.fill(multilineText);
    await contentArea.blur();

    // Verify character counter
    await expect(quickNote.locator('.alp-note-footer')).toContainText(`${multilineText.length} / 20,000`);

    // 4. Pin note
    const pinBtn = quickNote.getByLabel('Pin note');
    await pinBtn.click();
    await expect(quickNote.getByLabel('Unpin note')).toBeVisible();

    // 5. Close editing and reload page to verify persistence
    await page.getByRole('button', { name: 'Done editing' }).click();
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

    // Re-verify after reload
    const reloadedNote = page.locator('.alp-quick-note');
    await expect(reloadedNote).toBeVisible();
    await expect(reloadedNote.getByLabel('Quick note title')).toHaveValue('Engineering Notes');
    await expect(reloadedNote.getByLabel('Quick note content')).toHaveValue(multilineText);
    await expect(reloadedNote.getByLabel('Unpin note')).toBeVisible();

    // 6. Detach note from dashboard
    await reloadedNote.getByLabel('Remove note from dashboard').click();
    await expect(page.locator('.alp-quick-note')).toHaveCount(0);

    // 7. Verify detached note is safely preserved in Notes Library
    await page.getByRole('button', { name: 'Notes' }).click();
    const libraryModal = page.getByRole('dialog', { name: /Notes & Checklists Library/ });
    await expect(libraryModal).toBeVisible();
    await expect(libraryModal.getByText('Engineering Notes')).toBeVisible();
    await expect(libraryModal.getByText('• Library')).toBeVisible();
    await libraryModal.getByRole('button', { name: 'Close dialog' }).click();
  });

  test('Sticky Note: add, color theme picker, content editing, and reload persistence', async ({ page }) => {
    // 1. Open customization and add Sticky Note
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const addStickyBtn = page.locator('.widget-library').getByRole('button', { name: /Sticky Note/ });
    await expect(addStickyBtn).toBeVisible();
    await addStickyBtn.click();

    const stickyNote = page.locator('.alp-sticky-note-card');
    await expect(stickyNote).toBeVisible();

    // 2. Default color is yellow
    await expect(stickyNote).toHaveAttribute('data-sticky-color', 'yellow');

    // 3. Switch to Purple color
    const purpleRadio = stickyNote.getByLabel('Purple color');
    await purpleRadio.click();
    await expect(stickyNote).toHaveAttribute('data-sticky-color', 'purple');

    // 4. Add title and content
    const titleInput = stickyNote.getByLabel('Sticky note title');
    await titleInput.fill('Creative Idea');
    await titleInput.blur();

    const contentArea = stickyNote.getByLabel('Sticky note content');
    await contentArea.fill('Minimalist workspace with warm accents.');
    await contentArea.blur();

    // 5. Done editing and reload
    await page.getByRole('button', { name: 'Done editing' }).click();
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

    // 6. Verify purple color and content survive reload
    const reloadedSticky = page.locator('.alp-sticky-note-card');
    await expect(reloadedSticky).toBeVisible();
    await expect(reloadedSticky).toHaveAttribute('data-sticky-color', 'purple');
    await expect(reloadedSticky.getByLabel('Sticky note title')).toHaveValue('Creative Idea');
    await expect(reloadedSticky.getByLabel('Sticky note content')).toHaveValue('Minimalist workspace with warm accents.');
  });

  test('Checklist: item add, completion toggle, item text edit, delete item, and progress badge', async ({ page }) => {
    // 1. Open customization and add Checklist
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const addChecklistBtn = page.locator('.widget-library').getByRole('button', { name: /Checklist/ });
    await expect(addChecklistBtn).toBeVisible();
    await addChecklistBtn.click();

    const checklist = page.locator('.alp-checklist-widget');
    await expect(checklist).toBeVisible();

    // 2. Set title
    const titleInput = checklist.getByLabel('Checklist title');
    await titleInput.fill('Release Sprint');
    await titleInput.blur();

    // 3. Add items
    const addItemInput = checklist.getByLabel('Add checklist item');
    await addItemInput.fill('Run unit tests');
    await addItemInput.press('Enter');

    await addItemInput.fill('Check Playwright E2E');
    await addItemInput.press('Enter');

    await addItemInput.fill('Review git diff');
    await addItemInput.press('Enter');

    // 4. Verify 3 items are present and badge shows 0/3
    await expect(checklist.locator('.alp-checklist-row')).toHaveCount(3);
    await expect(checklist.locator('.alp-checklist-badge')).toContainText('0/3');

    // 5. Complete 'Check Playwright E2E'
    const itemCheck = checklist.getByLabel('Mark "Check Playwright E2E" as complete');
    await itemCheck.click();

    // Badge updates to 1/3
    await expect(checklist.locator('.alp-checklist-badge')).toContainText('1/3');
    await expect(checklist.getByLabel('Mark "Check Playwright E2E" as incomplete')).toBeVisible();

    // 6. Edit item text for 'Run unit tests'
    const item1Text = checklist.getByLabel('Edit "Run unit tests"');
    await item1Text.fill('Run 257 unit tests');
    await item1Text.blur();

    // 7. Delete 'Review git diff'
    const deleteBtn = checklist.getByLabel('Delete "Review git diff"');
    await deleteBtn.click();
    await expect(checklist.locator('.alp-checklist-row')).toHaveCount(2);
    await expect(checklist.locator('.alp-checklist-badge')).toContainText('1/2');

    // 8. Reload and verify persistence
    await page.getByRole('button', { name: 'Done editing' }).click();
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

    const reloadedChecklist = page.locator('.alp-checklist-widget');
    await expect(reloadedChecklist).toBeVisible();
    await expect(reloadedChecklist.getByLabel('Checklist title')).toHaveValue('Release Sprint');
    await expect(reloadedChecklist.locator('.alp-checklist-row')).toHaveCount(2);
    await expect(reloadedChecklist.locator('.alp-checklist-badge')).toContainText('1/2');
    await expect(reloadedChecklist.getByLabel('Edit "Run 257 unit tests"')).toHaveValue('Run 257 unit tests');
  });

  test('Multi-instance: multiple sticky notes co-exist with independent configurations', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const addStickyBtn = page.locator('.widget-library').getByRole('button', { name: /Sticky Note/ });

    // Add first sticky note (Yellow)
    await addStickyBtn.click();
    const firstSticky = page.locator('.alp-sticky-note-card').first();
    await firstSticky.getByLabel('Sticky note title').fill('First Sticky');
    await firstSticky.getByLabel('Sticky note title').blur();
    await firstSticky.getByLabel('Sticky note content').fill('Note 1 content');
    await firstSticky.getByLabel('Sticky note content').blur();

    // Add second sticky note (switch to Blue)
    await addStickyBtn.click();
    await expect(page.locator('.alp-sticky-note-card')).toHaveCount(2);

    const secondSticky = page.locator('.alp-sticky-note-card').nth(1);
    await secondSticky.getByLabel('Blue color').click();
    await secondSticky.getByLabel('Sticky note title').fill('Second Sticky');
    await secondSticky.getByLabel('Sticky note title').blur();
    await secondSticky.getByLabel('Sticky note content').fill('Note 2 content');
    await secondSticky.getByLabel('Sticky note content').blur();

    // Close and reload
    await page.getByRole('button', { name: 'Done editing' }).click();
    await page.waitForTimeout(600);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

    // Both remain present and independent
    await expect(page.locator('.alp-sticky-note-card')).toHaveCount(2);
    await expect(page.locator('.alp-sticky-note-card[data-sticky-color="yellow"]')).toHaveCount(1);
    await expect(page.locator('.alp-sticky-note-card[data-sticky-color="blue"]')).toHaveCount(1);

    await expect(page.locator('.alp-sticky-note-card[data-sticky-color="yellow"]').getByLabel('Sticky note title')).toHaveValue('First Sticky');
    await expect(page.locator('.alp-sticky-note-card[data-sticky-color="blue"]').getByLabel('Sticky note title')).toHaveValue('Second Sticky');
  });

  test('Notes Library: browsing, reattaching detached notes, and permanent deletion', async ({ page }) => {
    // 1. Open Notes Library from header toolbar
    await page.getByRole('button', { name: 'Notes' }).click();
    const modal = page.getByRole('dialog', { name: /Notes & Checklists Library/ });
    await expect(modal).toBeVisible();

    // 2. Create note directly from within library
    await modal.getByRole('button', { name: 'New Sticky Note' }).click();
    // Modal closes and note is added to dashboard
    await expect(modal).not.toBeVisible();

    const createdSticky = page.locator('.alp-sticky-note-card');
    await expect(createdSticky).toBeVisible();
    await createdSticky.getByLabel('Sticky note title').fill('Created from Library');
    await createdSticky.getByLabel('Sticky note title').blur();

    // 3. Detach note from canvas
    await createdSticky.getByLabel('Remove note from dashboard').click();
    await expect(page.locator('.alp-sticky-note-card')).toHaveCount(0);

    // 4. Open Notes Library and search for detached note
    await page.getByRole('button', { name: 'Notes' }).click();
    await expect(modal).toBeVisible();

    const searchInput = modal.getByLabel('Search notes library');
    await searchInput.fill('Created from Library');
    await expect(modal.getByText('Created from Library')).toBeVisible();
    await expect(modal.getByText('• Library')).toBeVisible();

    // 5. Reattach note to dashboard
    const addBackBtn = modal.getByRole('button', { name: 'Add to Canvas' });
    await addBackBtn.click();
    await expect(modal).not.toBeVisible();

    // Note is back on dashboard
    await expect(page.locator('.alp-sticky-note-card')).toBeVisible();
    await expect(page.locator('.alp-sticky-note-card').getByLabel('Sticky note title')).toHaveValue('Created from Library');

    // 6. Delete note permanently from widget via More options menu
    await page.locator('.alp-sticky-note-card').getByLabel('More options').click();
    await page.locator('.alp-sticky-note-card').getByLabel('Delete note permanently').click();
    await expect(page.getByText('Delete this note permanently?')).toBeVisible();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();

    // Note is completely removed from dashboard
    await expect(page.locator('.alp-sticky-note-card')).toHaveCount(0);

    // And verify it no longer exists in Notes Library
    await page.getByRole('button', { name: 'Notes' }).click();
    await expect(modal).toBeVisible();
    await expect(modal.getByText('Created from Library')).toHaveCount(0);
  });
});
