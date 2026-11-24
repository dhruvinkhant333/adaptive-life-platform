import { expect, test } from '@playwright/test';

const responsiveWidths = [320, 375, 768, 1280];

test.describe('Dashboard optional widgets foundation (Slice 1.3 Phase A)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
  });

  test('optional widgets remain visible during normal viewing and after clicking Done editing', async ({ page }) => {
    // 1. By default in balanced preset, Weekly progress is present and visible during normal viewing
    const weeklyWidget = page.locator('#widget-weekly');
    await expect(weeklyWidget).toBeVisible();
    await expect(weeklyWidget.getByRole('heading', { name: 'Weekly progress' })).toBeVisible();

    // Editor details is closed during normal viewing
    const editorDetails = page.locator('.alp-additional-widgets');
    await expect(editorDetails).not.toHaveAttribute('open', '');

    // Controls on the card are NOT shown during normal viewing
    await expect(page.getByRole('button', { name: 'Move Weekly progress up' })).toHaveCount(0);

    // 2. Open customization
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    await expect(page.getByRole('button', { name: 'Done editing' })).toBeVisible();
    await expect(editorDetails).toHaveAttribute('open', '');

    // Now controls are visible
    await expect(page.getByRole('button', { name: 'Remove Weekly progress' })).toBeVisible();

    // 3. Add Project overview and Habit consistency from library
    const library = page.locator('.widget-library');
    await expect(library).toBeVisible();

    const addProjectBtn = library.getByRole('button', { name: /Project overview/ });
    await expect(addProjectBtn).toBeVisible();
    await addProjectBtn.click();

    const addHabitBtn = library.getByRole('button', { name: /Habit consistency/ });
    await expect(addHabitBtn).toBeVisible();
    await addHabitBtn.click();

    // Both widgets are now in the extra grid
    const projectWidget = page.locator('#widget-projectOverview');
    const habitWidget = page.locator('#widget-habitConsistency');
    await expect(projectWidget).toBeVisible();
    await expect(projectWidget.getByRole('heading', { name: 'Project overview' })).toBeVisible();
    await expect(habitWidget).toBeVisible();
    await expect(habitWidget.getByRole('heading', { name: 'Habit consistency' })).toBeVisible();

    // 4. Click Done editing
    await page.getByRole('button', { name: 'Done editing' }).click();
    await expect(page.getByRole('button', { name: 'Edit dashboard' })).toBeVisible();
    await expect(editorDetails).not.toHaveAttribute('open', '');

    // CRITICAL: Optional widgets remain visible during normal viewing
    await expect(weeklyWidget).toBeVisible();
    await expect(projectWidget).toBeVisible();
    await expect(habitWidget).toBeVisible();

    // Edit controls are hidden
    await expect(page.getByRole('button', { name: 'Remove Project overview' })).toHaveCount(0);
  });

  test('widget add, remove, resize, and reorder work correctly', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();
    const projectWidget = page.locator('#widget-projectOverview');
    await expect(projectWidget).toBeVisible();

    // Project overview is no longer in library
    await expect(library.getByRole('button', { name: /Project overview/ })).toHaveCount(0);

    // Resize Project overview to lg
    const sizeSelect = page.getByLabel('Size of Project overview');
    await expect(sizeSelect).toHaveValue('md');
    await sizeSelect.selectOption('lg');
    await expect(projectWidget).toHaveClass(/span-lg/);

    // Resize to sm
    await sizeSelect.selectOption('sm');
    await expect(projectWidget).toHaveClass(/span-sm/);

    // Add Habit consistency
    await library.getByRole('button', { name: /Habit consistency/ }).click();
    const habitWidget = page.locator('#widget-habitConsistency');
    await expect(habitWidget).toBeVisible();

    // Reorder: Habit consistency is currently after Project overview.
    // Click move up on Habit consistency
    const moveHabitUp = page.getByRole('button', { name: 'Move Habit consistency up' });
    await expect(moveHabitUp).toBeEnabled();
    await moveHabitUp.click();

    // Verify Habit consistency moved before Project overview in DOM order
    const extraWidgets = page.locator('.alp-extra-widget-grid .widget-card');
    // Layout writes are serialized through the repository queue. Wait for the
    // persisted state to flow back into the DOM before asserting visual order.
    await expect.poll(async () => {
      const ids = await extraWidgets.evaluateAll((els) => els.map((el) => el.id));
      const habitIdx = ids.indexOf('widget-habitConsistency');
      const projectIdx = ids.indexOf('widget-projectOverview');
      return habitIdx >= 0 && projectIdx >= 0 && habitIdx < projectIdx;
    }).toBe(true);

    // Remove Project overview
    await page.getByRole('button', { name: 'Remove Project overview' }).click();
    await expect(page.locator('#widget-projectOverview')).toHaveCount(0);

    // Project overview reappears in the library
    await expect(library.getByRole('button', { name: /Project overview/ })).toBeVisible();
  });

  test('customized layout survives page reload', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    // Add Project overview and resize to lg
    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();
    await page.getByLabel('Size of Project overview').selectOption('lg');

    // Add Habit consistency
    await library.getByRole('button', { name: /Habit consistency/ }).click();

    // Close editor
    await page.getByRole('button', { name: 'Done editing' }).click();

    // Reload page
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

    // Verify widgets survived reload and remain visible
    await expect(page.locator('#widget-weekly')).toBeVisible();
    const projectWidget = page.locator('#widget-projectOverview');
    await expect(projectWidget).toBeVisible();
    await expect(projectWidget).toHaveClass(/span-lg/);
    await expect(page.locator('#widget-habitConsistency')).toBeVisible();
  });

  test('preset layouts remain isolated when customized', async ({ page }) => {
    // Customize balanced preset by adding Project overview
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    await page.locator('.widget-library').getByRole('button', { name: /Project overview/ }).click();
    await page.getByRole('button', { name: 'Done editing' }).click();

    await expect(page.locator('#widget-projectOverview')).toBeVisible();

    // Switch to minimal preset
    await page.getByLabel('Experience preset').selectOption('minimal');
    await expect(page.getByLabel('Experience preset')).toHaveValue('minimal');

    // Minimal preset default has only core widgets (no Project overview, no Weekly)
    await expect(page.locator('#widget-projectOverview')).toHaveCount(0);
    await expect(page.locator('#widget-weekly')).toHaveCount(0);
    await expect(page.locator('.alp-extra-widgets')).toHaveCount(0);

    // Switch back to balanced preset
    await page.getByLabel('Experience preset').selectOption('balanced');
    await expect(page.getByLabel('Experience preset')).toHaveValue('balanced');

    // Customized balanced layout is restored
    await expect(page.locator('#widget-weekly')).toBeVisible();
    await expect(page.locator('#widget-projectOverview')).toBeVisible();
  });

  for (const width of responsiveWidths) {
    test(`no horizontal overflow at ${width}px with widgets present`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });

      // Add project overview and habit consistency
      await page.getByRole('button', { name: 'Edit dashboard' }).click();
      const library = page.locator('.widget-library');
      if (await library.getByRole('button', { name: /Project overview/ }).count()) {
        await library.getByRole('button', { name: /Project overview/ }).click();
      }
      if (await library.getByRole('button', { name: /Habit consistency/ }).count()) {
        await library.getByRole('button', { name: /Habit consistency/ }).click();
      }
      await page.getByRole('button', { name: 'Done editing' }).click();

      // Check visible widgets
      await expect(page.locator('#widget-weekly')).toBeVisible();

      // Verify no horizontal overflow
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth).toBeLessThanOrEqual(width);
    });
  }
});
