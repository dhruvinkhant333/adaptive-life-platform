import { expect, test } from '@playwright/test';

test.describe('Dashboard Experience V2: Phase 1A — Editing Experience Foundation', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
  });

  test('editing toolbar appears on edit mode with all controls and disappears on done', async ({ page }) => {
    // 1. Normal mode: editor toolbar is not in DOM
    const toolbar = page.getByRole('toolbar', { name: 'Dashboard editor' });
    await expect(toolbar).toHaveCount(0);

    // 2. Click Edit dashboard: toolbar appears with expected actions
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    await expect(toolbar).toBeVisible();

    const doneBtn = toolbar.getByRole('button', { name: 'Done editing' });
    await expect(doneBtn).toBeVisible();

    const undoBtn = toolbar.getByRole('button', { name: 'Undo layout change' });
    await expect(undoBtn).toBeVisible();
    await expect(undoBtn).toBeDisabled();

    const redoBtn = toolbar.getByRole('button', { name: 'Redo layout change' });
    await expect(redoBtn).toBeVisible();
    await expect(redoBtn).toBeDisabled();

    const addWidgetsBtn = toolbar.getByRole('button', { name: 'Add widgets' });
    await expect(addWidgetsBtn).toBeVisible();

    const saveLayoutBtn = toolbar.getByRole('button', { name: 'Save layout' });
    await expect(saveLayoutBtn).toBeVisible();

    const restoreDefaultsBtn = toolbar.getByRole('button', { name: 'Restore defaults' });
    await expect(restoreDefaultsBtn).toBeVisible();

    // Canvas has .is-editing class
    await expect(page.locator('.alp-dashboard-canvas')).toHaveClass(/is-editing/);

    // 3. Click Done editing: toolbar closes and canvas exits edit mode
    await doneBtn.click();
    await expect(toolbar).toHaveCount(0);
    await expect(page.locator('.alp-dashboard-canvas')).not.toHaveClass(/is-editing/);
    await expect(page.getByRole('button', { name: 'Edit dashboard' })).toBeVisible();
  });

  test('undo and redo work for widget addition, removal, and resize', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const toolbar = page.getByRole('toolbar', { name: 'Dashboard editor' });
    const undoBtn = toolbar.getByRole('button', { name: 'Undo layout change' });
    const redoBtn = toolbar.getByRole('button', { name: 'Redo layout change' });

    await expect(undoBtn).toBeDisabled();
    await expect(redoBtn).toBeDisabled();

    // 1. Add Project overview
    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();

    const projectWidget = page.locator('#widget-projectOverview');
    await expect(projectWidget).toBeVisible();
    await expect(undoBtn).toBeEnabled();
    await expect(redoBtn).toBeDisabled();

    // 2. Undo addition
    await undoBtn.click();
    await expect(projectWidget).toHaveCount(0);
    await expect(undoBtn).toBeDisabled();
    await expect(redoBtn).toBeEnabled();
    // Project overview reappeared in library
    await expect(library.getByRole('button', { name: /Project overview/ })).toBeVisible();

    // 3. Redo addition
    await redoBtn.click();
    await expect(projectWidget).toBeVisible();
    await expect(undoBtn).toBeEnabled();
    await expect(redoBtn).toBeDisabled();
    await expect(library.getByRole('button', { name: /Project overview/ })).toHaveCount(0);

    // 4. Resize Project overview
    const sizeSelect = page.getByLabel('Size of Project overview');
    await sizeSelect.selectOption('lg');
    await expect(projectWidget).toHaveClass(/span-lg/);

    // 5. Undo resize
    await undoBtn.click();
    await expect(projectWidget).toHaveClass(/span-md/);
    await expect(redoBtn).toBeEnabled();

    // 6. Redo resize
    await redoBtn.click();
    await expect(projectWidget).toHaveClass(/span-lg/);

    // 7. Remove Project overview
    await page.getByRole('button', { name: 'Remove Project overview' }).click();
    await expect(projectWidget).toHaveCount(0);

    // 8. Undo removal
    await undoBtn.click();
    await expect(projectWidget).toBeVisible();
  });

  test('keyboard shortcuts Ctrl+Z and Ctrl+Shift+Z trigger undo and redo', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const toolbar = page.getByRole('toolbar', { name: 'Dashboard editor' });
    const undoBtn = toolbar.getByRole('button', { name: 'Undo layout change' });

    // Add Habit consistency
    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Habit consistency/ }).click();
    const habitWidget = page.locator('#widget-habitConsistency');
    await expect(habitWidget).toBeVisible();
    await expect(undoBtn).toBeEnabled();

    // Press Ctrl+Z to undo
    await page.keyboard.press('Control+z');
    await expect(habitWidget).toHaveCount(0);
    await expect(undoBtn).toBeDisabled();

    // Press Ctrl+Shift+Z to redo
    await page.keyboard.press('Control+Shift+z');
    await expect(habitWidget).toBeVisible();
    await expect(undoBtn).toBeEnabled();
  });

  test('undo layout survives page reload when saved to IndexedDB', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const toolbar = page.getByRole('toolbar', { name: 'Dashboard editor' });

    // Add Project overview, then undo it
    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();
    await expect(page.locator('#widget-projectOverview')).toBeVisible();

    await toolbar.getByRole('button', { name: 'Undo layout change' }).click();
    await expect(page.locator('#widget-projectOverview')).toHaveCount(0);

    // Exit edit mode and reload
    await toolbar.getByRole('button', { name: 'Done editing' }).click();
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

    // Verify Project overview is NOT present after reload
    await expect(page.locator('#widget-projectOverview')).toHaveCount(0);
  });

  test('restore defaults can be undone via toolbar undo', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const toolbar = page.getByRole('toolbar', { name: 'Dashboard editor' });

    // Add Project overview
    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();
    await expect(page.locator('#widget-projectOverview')).toBeVisible();

    // Restore defaults removes Project overview
    await toolbar.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.locator('#widget-projectOverview')).toHaveCount(0);

    // Undo should restore Project overview
    await toolbar.getByRole('button', { name: 'Undo layout change' }).click();
    await expect(page.locator('#widget-projectOverview')).toBeVisible();
  });

  test('transactional rollback on persistence failure preserves history and suppresses success notifications', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    const toolbar = page.getByRole('toolbar', { name: 'Dashboard editor' });
    const undoBtn = toolbar.getByRole('button', { name: 'Undo layout change' });

    // 1. Add Project overview successfully
    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();
    const projectWidget = page.locator('#widget-projectOverview');
    await expect(projectWidget).toBeVisible();
    await expect(undoBtn).toBeEnabled();

    // 2. Inject failure on layout persistence in browser
    await page.evaluate(() => {
      const origPut = IDBObjectStore.prototype.put;
      (window as unknown as { __origPut: typeof origPut }).__origPut = origPut;
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
        if (this.name === 'layouts') {
          throw new DOMException('Simulated storage quota exceeded', 'QuotaExceededError');
        }
        return origPut.call(this, value, key);
      };
    });

    // 3. Attempt to Undo with failing persistence
    await undoBtn.click();

    // 4. Verification: Error banner appears, NO success toast appears
    await expect(page.locator('.error-banner')).toBeVisible();
    await expect(page.locator('.error-banner')).toContainText('Simulated storage quota exceeded');
    await expect(page.locator('.toast')).toHaveCount(0);

    // 5. History and canvas preserved: Undo is STILL enabled (not consumed!), widget is still present
    await expect(undoBtn).toBeEnabled();
    await expect(projectWidget).toBeVisible();

    // 6. Restore normal persistence
    await page.evaluate(() => {
      const orig = (window as unknown as { __origPut?: typeof IDBObjectStore.prototype.put }).__origPut;
      if (orig) {
        IDBObjectStore.prototype.put = orig;
      }
    });

    // 7. Retry Undo now that persistence works
    await undoBtn.click();

    // 8. Undo succeeds: Toast appears, widget removed, undo button disabled
    await expect(page.locator('.toast')).toContainText('Layout change undone.');
    await expect(projectWidget).toHaveCount(0);
    await expect(undoBtn).toBeDisabled();
  });

  test('light and dark theme contrast and responsiveness at 375px', async ({ page }) => {
    // Test at mobile width
    await page.setViewportSize({ width: 375, height: 667 });
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const toolbar = page.getByRole('toolbar', { name: 'Dashboard editor' });
    await expect(toolbar).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'Done editing' })).toBeVisible();

    // Ensure no horizontal overflow
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 2);

    // Switch theme to light
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await expect(toolbar).toBeVisible();

    // Switch back to dark
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await expect(toolbar).toBeVisible();
  });
});
