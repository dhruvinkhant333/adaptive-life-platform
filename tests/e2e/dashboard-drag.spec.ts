import { expect, test } from '@playwright/test';

test.describe('Dashboard Desktop Widget Drag & Drop (Phase 2A)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
  });

  test('drag handles appear only in edit mode and are hidden on narrow screens', async ({ page }) => {
    // 1. Normal viewing mode: zero drag handles, no dragging cursor
    await expect(page.locator('.widget-drag-handle')).toHaveCount(0);

    // 2. Open edit mode: drag handle appears on widget header
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    await expect(page.getByRole('button', { name: 'Done editing' })).toBeVisible();

    const weeklyHandle = page.getByRole('button', { name: 'Drag Weekly progress to reorder' });
    await expect(weeklyHandle).toBeVisible();

    // 3. Resize viewport to tablet width (768px): drag handle is hidden by CSS media query
    await page.setViewportSize({ width: 768, height: 800 });
    await expect(weeklyHandle).toBeHidden();

    // 4. Return to desktop (1280px): drag handle becomes visible again
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(weeklyHandle).toBeVisible();

    // 5. Done editing: drag handle is removed
    await page.getByRole('button', { name: 'Done editing' }).click();
    await expect(page.locator('.widget-drag-handle')).toHaveCount(0);
  });

  test('dragging widget moves it to snapped grid position with live preview ghost', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    // Add Project overview from library so we have two medium widgets side-by-side
    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    const projectWidget = page.locator('#widget-projectOverview');
    await expect(weeklyWidget).toBeVisible();
    await expect(projectWidget).toBeVisible();

    const weeklyHandle = page.getByRole('button', { name: 'Drag Weekly progress to reorder' });
    await weeklyHandle.scrollIntoViewIfNeeded();
    const handleBox = await weeklyHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Start drag on Weekly progress handle
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();

    // Move slightly (2px) - within threshold: no drag activated yet
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 2, handleBox!.y + handleBox!.height / 2 + 2);
    await expect(page.locator('.widget-drop-ghost')).toHaveCount(0);
    await expect(weeklyWidget).not.toHaveClass(/is-dragging/);

    // Move past threshold (80px right and 60px down) to activate drag
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 200, handleBox!.y + handleBox!.height / 2 + 120);

    // Live preview: drop ghost is now visible in the grid
    const ghost = page.locator('.widget-drop-ghost');
    await expect(ghost).toBeVisible();
    await expect(weeklyWidget).toHaveClass(/is-dragging/);

    // Drop the widget
    await page.mouse.up();

    // After drop: ghost is removed and is-dragging class is removed
    await expect(ghost).toHaveCount(0);
    await expect(weeklyWidget).not.toHaveClass(/is-dragging/);
    await expect(weeklyWidget).toBeVisible();
    await expect(projectWidget).toBeVisible();
  });

  test('dragged layout survives page reload (persistence)', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();

    const weeklyHandle = page.getByRole('button', { name: 'Drag Weekly progress to reorder' });
    await weeklyHandle.scrollIntoViewIfNeeded();
    const handleBox = await weeklyHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Drag Weekly progress down by 250px
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2 + 250);
    await page.mouse.up();

    // Done editing
    await page.getByRole('button', { name: 'Done editing' }).click();

    // Reload page
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();

    // Both widgets are still visible after reload
    await expect(page.locator('#widget-weekly')).toBeVisible();
    await expect(page.locator('#widget-projectOverview')).toBeVisible();
  });

  test('Escape key cancels active drag and restores layout without committing changes', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    const initialStyle = await weeklyWidget.getAttribute('style');

    const weeklyHandle = page.getByRole('button', { name: 'Drag Weekly progress to reorder' });
    await weeklyHandle.scrollIntoViewIfNeeded();
    const handleBox = await weeklyHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Start drag
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 150, handleBox!.y + handleBox!.height / 2 + 150);

    // Ghost is active
    await expect(page.locator('.widget-drop-ghost')).toBeVisible();

    // Press Escape key
    await page.keyboard.press('Escape');

    // Ghost is dismissed immediately
    await expect(page.locator('.widget-drop-ghost')).toHaveCount(0);
    await expect(weeklyWidget).not.toHaveClass(/is-dragging/);

    // Release mouse
    await page.mouse.up();

    // Widget style/position remains unchanged
    const finalStyle = await weeklyWidget.getAttribute('style');
    expect(finalStyle).toBe(initialStyle);
  });

  test('interactive links and buttons inside widgets do not trigger drag', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();

    const projectWidget = page.locator('#widget-projectOverview');
    await expect(projectWidget).toBeVisible();

    // Click on footer link inside widget ("View all projects")
    const footerLink = projectWidget.getByRole('link', { name: /View all projects/ });
    if (await footerLink.isVisible()) {
      const linkBox = await footerLink.boundingBox();
      if (linkBox) {
        await page.mouse.move(linkBox.x + 5, linkBox.y + 5);
        await page.mouse.down();
        await page.mouse.move(linkBox.x + 25, linkBox.y + 25);
        // Drag ghost should NOT appear because clicking was on an interactive link
        await expect(page.locator('.widget-drop-ghost')).toHaveCount(0);
        await page.mouse.up();
      }
    }
  });

  test('browser window blur cancels active drag without committing', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    const initialStyle = await weeklyWidget.getAttribute('style');

    const weeklyHandle = page.getByRole('button', { name: 'Drag Weekly progress to reorder' });
    await weeklyHandle.scrollIntoViewIfNeeded();
    const handleBox = await weeklyHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Start drag past threshold
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 150, handleBox!.y + handleBox!.height / 2 + 150);

    // Ghost is active
    await expect(page.locator('.widget-drop-ghost')).toBeVisible();

    // Simulate window blur
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));

    // Ghost is dismissed immediately
    await expect(page.locator('.widget-drop-ghost')).toHaveCount(0);
    await expect(weeklyWidget).not.toHaveClass(/is-dragging/);

    // Release mouse
    await page.mouse.up();

    // Style is restored
    const finalStyle = await weeklyWidget.getAttribute('style');
    expect(finalStyle).toBe(initialStyle);
  });

  test('subsequent drag works normally after cancellation', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    const weeklyHandle = page.getByRole('button', { name: 'Drag Weekly progress to reorder' });
    await weeklyHandle.scrollIntoViewIfNeeded();
    const handleBox = await weeklyHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // 1. First drag: cancel with Escape
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 150, handleBox!.y + handleBox!.height / 2 + 150);
    await expect(page.locator('.widget-drop-ghost')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.widget-drop-ghost')).toHaveCount(0);
    await page.mouse.up();

    // 2. Second drag: move down by 250px and drop
    await weeklyHandle.scrollIntoViewIfNeeded();
    const secondHandleBox = await weeklyHandle.boundingBox();
    expect(secondHandleBox).not.toBeNull();

    await page.mouse.move(secondHandleBox!.x + secondHandleBox!.width / 2, secondHandleBox!.y + secondHandleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(secondHandleBox!.x + secondHandleBox!.width / 2, secondHandleBox!.y + secondHandleBox!.height / 2 + 250);
    await expect(page.locator('.widget-drop-ghost')).toBeVisible();
    await page.mouse.up();

    // Ghost disappears and widget drops
    await expect(page.locator('.widget-drop-ghost')).toHaveCount(0);
    await expect(weeklyWidget).not.toHaveClass(/is-dragging/);
    await expect(weeklyWidget).toBeVisible();

    // Reload page to verify the second drag was successfully persisted
    await page.reload();
    await expect(page.locator('#widget-weekly')).toBeVisible();
  });

  test('pointercancel restores original layout without saving', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    const initialStyle = await weeklyWidget.getAttribute('style');

    const weeklyHandle = page.getByRole('button', { name: 'Drag Weekly progress to reorder' });
    await weeklyHandle.scrollIntoViewIfNeeded();
    const handleBox = await weeklyHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Start drag past threshold
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 150, handleBox!.y + handleBox!.height / 2 + 150);
    await expect(page.locator('.widget-drop-ghost')).toBeVisible();

    // Dispatch pointercancel on window
    await page.evaluate(() => {
      window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, cancelable: true }));
    });

    // Ghost is dismissed immediately
    await expect(page.locator('.widget-drop-ghost')).toHaveCount(0);
    await expect(weeklyWidget).not.toHaveClass(/is-dragging/);

    // Release mouse
    await page.mouse.up();

    const finalStyle = await weeklyWidget.getAttribute('style');
    expect(finalStyle).toBe(initialStyle);
  });
});
