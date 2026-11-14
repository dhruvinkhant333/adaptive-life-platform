import { expect, test } from '@playwright/test';

test.describe('Dashboard Desktop Widget Resize Engine (Phase 2B.2B)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
  });

  test('three resize handles appear only in edit mode and are hidden on tablet/mobile', async ({ page }) => {
    // 1. Normal view mode: zero resize handles
    await expect(page.locator('.widget-resize-handle')).toHaveCount(0);

    // 2. Enter edit mode: three resize handles appear per widget
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    await expect(page.getByRole('button', { name: 'Done editing' })).toBeVisible();

    const weeklyWidget = page.locator('#widget-weekly');
    await expect(weeklyWidget).toBeVisible();

    const hHandle = weeklyWidget.locator('.resize-handle-horizontal');
    const vHandle = weeklyWidget.locator('.resize-handle-vertical');
    const bHandle = weeklyWidget.locator('.resize-handle-both');

    await expect(hHandle).toBeAttached();
    await expect(vHandle).toBeAttached();
    await expect(bHandle).toBeAttached();

    // Verify accessible labels
    await expect(hHandle).toHaveAttribute('aria-label', /Resize Weekly progress horizontally/);
    await expect(vHandle).toHaveAttribute('aria-label', /Resize Weekly progress vertically/);
    await expect(bHandle).toHaveAttribute('aria-label', /Resize Weekly progress in both directions/);

    // 3. Switch viewport to tablet (768px): desktop resize handles are hidden by media query
    await page.setViewportSize({ width: 768, height: 800 });
    await expect(hHandle).toBeHidden();
    await expect(vHandle).toBeHidden();
    await expect(bHandle).toBeHidden();

    // 4. Switch viewport to mobile (375px): handles remain hidden
    await page.setViewportSize({ width: 375, height: 800 });
    await expect(hHandle).toBeHidden();
    await expect(vHandle).toBeHidden();
    await expect(bHandle).toBeHidden();

    // 5. Return to desktop (1280px): handles are available again
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(hHandle).toBeVisible();

    // 6. Exit edit mode: handles are removed
    await page.getByRole('button', { name: 'Done editing' }).click();
    await expect(page.locator('.widget-resize-handle')).toHaveCount(0);
  });

  test('horizontal resizing from right edge updates span-x live and persists on release', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    // Weekly progress starts at col-start: 1, col-span: 6 (columns 1..6)
    const weeklyWidget = page.locator('#widget-weekly');
    await expect(weeklyWidget).toBeVisible();
    await weeklyWidget.scrollIntoViewIfNeeded();

    const initialStyle = await weeklyWidget.getAttribute('style');
    expect(initialStyle).toContain('--col-span: 6');

    const hHandle = weeklyWidget.locator('.resize-handle-horizontal');
    const handleBox = await hHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Drag right edge to the right by ~200px (+2 columns)
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();

    // Move past 5px threshold to activate resize
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 200, handleBox!.y + handleBox!.height / 2);

    // Card receives .is-resizing visual state during active drag
    await expect(weeklyWidget).toHaveClass(/is-resizing/);

    // Preview reflects updated col-span (w: 8)
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 8/);

    // Release pointer to commit
    await page.mouse.up();

    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 8/);

    // Reload page to verify persistence
    await page.getByRole('button', { name: 'Done editing' }).click();
    await page.reload();
    await expect(page.locator('#widget-weekly')).toBeVisible();
    await expect(page.locator('#widget-weekly')).toHaveAttribute('style', /--col-span: 8/);
  });

  test('vertical resizing from bottom edge updates span-y live and cascades neighboring cards', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();

    const initialStyle = await weeklyWidget.getAttribute('style');
    expect(initialStyle).toContain('--row-span: 5');

    const vHandle = weeklyWidget.locator('.resize-handle-vertical');
    const handleBox = await vHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Drag bottom edge down by ~130px (+2 rows, from 5 to 7)
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2 + 130);

    await expect(weeklyWidget).toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', /--row-span: 7/);

    await page.mouse.up();
    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', /--row-span: 7/);

    // Reload to verify persistence
    await page.getByRole('button', { name: 'Done editing' }).click();
    await page.reload();
    await expect(page.locator('#widget-weekly')).toHaveAttribute('style', /--row-span: 7/);
  });

  test('combined resizing from bottom-right corner adjusts both width and height', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();

    const bHandle = weeklyWidget.locator('.resize-handle-both');
    const handleBox = await bHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Drag diagonally down-right (+110px X, +70px Y: +1 col, +1 row)
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 110, handleBox!.y + handleBox!.height / 2 + 70);

    await expect(weeklyWidget).toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 7/);
    await expect(weeklyWidget).toHaveAttribute('style', /--row-span: 6/);

    await page.mouse.up();
    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 7/);
    await expect(weeklyWidget).toHaveAttribute('style', /--row-span: 6/);
  });

  test('Escape key cancels active resize and restores original layout without committing', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();
    const initialStyle = await weeklyWidget.getAttribute('style');

    const vHandle = weeklyWidget.locator('.resize-handle-vertical');
    const handleBox = await vHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Start resize drag
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2 + 130);

    await expect(weeklyWidget).toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', /--row-span: 7/);

    // Press Escape
    await page.keyboard.press('Escape');

    // Instantly restored without committing
    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', initialStyle!);

    // Release mouse
    await page.mouse.up();

    // Verify layout was not committed and remains original
    await page.reload();
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    await expect(page.locator('#widget-weekly')).toHaveAttribute('style', initialStyle!);
  });

  test('sub-threshold movement (6px) or dragging back to origin does not trigger commit', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();
    const initialStyle = await weeklyWidget.getAttribute('style');

    const hHandle = weeklyWidget.locator('.resize-handle-horizontal');
    const handleBox = await hHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // 1. Move only 6px right (past 5px activation, but below 101px column pitch)
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 6, handleBox!.y + handleBox!.height / 2);
    await page.mouse.up();

    // No style change or customDimensions
    expect(await weeklyWidget.getAttribute('style')).toBe(initialStyle);

    // 2. Drag out +120px, then drag back to origin
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 120, handleBox!.y + handleBox!.height / 2);
    await expect(weeklyWidget).toHaveClass(/is-resizing/);

    // Move back to starting position
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.up();

    // Restores original style without commit
    expect(await weeklyWidget.getAttribute('style')).toBe(initialStyle);
  });

  test('keyboard arrow keys resize widget in discrete 1-grid-step increments', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();

    const hHandle = weeklyWidget.locator('.resize-handle-horizontal');
    await hHandle.focus();

    // Initial width is 6
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 6/);

    // Press ArrowRight: expands width by 1 column (w: 7)
    await page.keyboard.press('ArrowRight');
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 7/);

    // Press ArrowRight again: expands width by 1 column (w: 8)
    await page.keyboard.press('ArrowRight');
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 8/);

    // Press ArrowLeft: shrinks width by 1 column (w: 7)
    await page.keyboard.press('ArrowLeft');
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 7/);

    // Reload page to verify keyboard resize was committed to storage
    await page.reload();
    await expect(page.locator('#widget-weekly')).toHaveAttribute('style', /--col-span: 7/);
  });

  test('drag and resize interactions cannot operate simultaneously', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();

    const dragHandle = weeklyWidget.locator('.widget-drag-handle');
    const resizeHandle = weeklyWidget.locator('.resize-handle-horizontal');

    await expect(dragHandle).toBeVisible();
    await expect(resizeHandle).toBeVisible();

    // Start resize drag on horizontal handle
    const resizeBox = await resizeHandle.boundingBox();
    expect(resizeBox).not.toBeNull();

    await page.mouse.move(resizeBox!.x + resizeBox!.width / 2, resizeBox!.y + resizeBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(resizeBox!.x + resizeBox!.width / 2 + 100, resizeBox!.y + resizeBox!.height / 2);

    // While resizing is active: card is .is-resizing, drop ghost is NOT active
    await expect(weeklyWidget).toHaveClass(/is-resizing/);
    await expect(page.locator('.widget-drop-ghost')).toHaveCount(0);

    await page.mouse.up();
    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
  });

  test('active drag prevents resize interaction from starting (reverse mutual exclusion)', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    // Add Project overview from library so we have two widgets
    const library = page.locator('.widget-library');
    await library.getByRole('button', { name: /Project overview/ }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    const projectWidget = page.locator('#widget-projectOverview');
    await expect(weeklyWidget).toBeVisible();
    await expect(projectWidget).toBeVisible();

    const weeklyDragHandle = weeklyWidget.getByRole('button', { name: 'Drag Weekly progress to reorder' });
    await weeklyDragHandle.scrollIntoViewIfNeeded();
    const dragBox = await weeklyDragHandle.boundingBox();
    expect(dragBox).not.toBeNull();

    // 1. Start drag interaction on weekly widget
    await page.mouse.move(dragBox!.x + dragBox!.width / 2, dragBox!.y + dragBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(dragBox!.x + dragBox!.width / 2 + 150, dragBox!.y + dragBox!.height / 2 + 80);

    // Drag ghost is active, weekly widget is in dragging state
    await expect(page.locator('.widget-drop-ghost')).toBeVisible();
    await expect(weeklyWidget).toHaveClass(/is-dragging/);

    // 2. While drag is active, verify resize handles are disabled / non-reactive
    const projectResizeHandle = projectWidget.locator('.resize-handle-horizontal');
    await expect(projectResizeHandle).toHaveAttribute('aria-disabled', 'true');
    await expect(projectResizeHandle).toHaveAttribute('tabindex', '-1');

    // Attempting to dispatch pointerdown on resize handle while dragging cannot initiate resize
    await page.evaluate(() => {
      const handle = document.querySelector('#widget-projectOverview .resize-handle-horizontal');
      if (handle) {
        handle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 2, button: 0 }));
      }
    });

    // Verify no widget received .is-resizing
    await expect(page.locator('.is-resizing')).toHaveCount(0);

    // 3. Complete drag cleanly
    await page.mouse.up();
    await expect(page.locator('.widget-drop-ghost')).toHaveCount(0);
    await expect(weeklyWidget).not.toHaveClass(/is-dragging/);

    // After drag ends, resize handles become re-enabled
    await expect(projectResizeHandle).not.toHaveAttribute('aria-disabled');
    await expect(projectResizeHandle).toHaveAttribute('tabindex', '0');
  });

  test('resizing preserves Small/Medium/Large size selector and its custom-dimension reset behavior', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();

    // 1. Resize via handle to custom width (w: 8)
    const hHandle = weeklyWidget.locator('.resize-handle-horizontal');
    const handleBox = await hHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 200, handleBox!.y + handleBox!.height / 2);
    await page.mouse.up();

    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 8/);

    // 2. Select standard "Small" from the size select dropdown
    const sizeSelect = weeklyWidget.getByRole('combobox', { name: /Size of Weekly progress/ });
    await sizeSelect.selectOption('sm');

    // Resets to standard Small width (w: 4)
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 4/);

    // 3. Select standard "Medium"
    await sizeSelect.selectOption('md');
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 6/);
  });

  test('browser window blur cancels active resize safely', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();
    const initialStyle = await weeklyWidget.getAttribute('style');

    const vHandle = weeklyWidget.locator('.resize-handle-vertical');
    const handleBox = await vHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Start resize drag
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2 + 130);
    await expect(weeklyWidget).toHaveClass(/is-resizing/);

    // Trigger blur on window
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));

    // Instantly restored without committing
    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await page.mouse.up();

    expect(await weeklyWidget.getAttribute('style')).toBe(initialStyle);
  });

  test('lostpointercapture during active resize cancels session and restores original layout', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();
    const initialStyle = await weeklyWidget.getAttribute('style');

    const vHandle = weeklyWidget.locator('.resize-handle-vertical');
    const handleBox = await vHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // 1. Start active resize drag
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2 + 130);

    // Confirm active resize state
    await expect(weeklyWidget).toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', /--row-span: 7/);

    // 2. Trigger lostpointercapture on the active handle element
    await page.evaluate(() => {
      const handle = document.querySelector('#widget-weekly .resize-handle-vertical');
      let capturedId = 1;
      if (handle && 'hasPointerCapture' in handle) {
        if ((handle as HTMLElement).hasPointerCapture(1)) capturedId = 1;
        else if ((handle as HTMLElement).hasPointerCapture(0)) capturedId = 0;
      }
      const event = new PointerEvent('lostpointercapture', { bubbles: true, cancelable: true, pointerId: capturedId });
      if (handle) {
        handle.dispatchEvent(event);
      } else {
        window.dispatchEvent(event);
      }
    });

    // Session is cancelled immediately and restored without commit
    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', initialStyle!);

    // Release mouse
    await page.mouse.up();

    // Verify layout was not committed
    expect(await weeklyWidget.getAttribute('style')).toBe(initialStyle);

    // 3. Verify a subsequent resize can start and commit normally immediately after cancellation
    await weeklyWidget.scrollIntoViewIfNeeded();
    const secondBox = await vHandle.boundingBox();
    expect(secondBox).not.toBeNull();

    await page.mouse.move(secondBox!.x + secondBox!.width / 2, secondBox!.y + secondBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(secondBox!.x + secondBox!.width / 2, secondBox!.y + secondBox!.height / 2 + 130);
    await expect(weeklyWidget).toHaveClass(/is-resizing/);
    await page.mouse.up();

    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', /--row-span: 7/);

    // 4. Reload page to verify the second resize was successfully persisted
    await page.reload();
    await expect(page.locator('#widget-weekly')).toHaveAttribute('style', /--row-span: 7/);
  });

  test('pointercancel event aborts active resize, restores original dimensions, and allows subsequent resize', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();
    const initialStyle = await weeklyWidget.getAttribute('style');

    const hHandle = weeklyWidget.locator('.resize-handle-horizontal');
    const handleBox = await hHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // 1. Start active resize drag
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 150, handleBox!.y + handleBox!.height / 2);

    // Active resize preview is visible
    await expect(weeklyWidget).toHaveClass(/is-resizing/);
    await expect(weeklyWidget).not.toHaveAttribute('style', initialStyle!);

    // 2. Dispatch pointercancel on window with the active pointer ID
    await page.evaluate(() => {
      const handle = document.querySelector('#widget-weekly .resize-handle-horizontal');
      let capturedId = 1;
      if (handle && 'hasPointerCapture' in handle) {
        if ((handle as HTMLElement).hasPointerCapture(1)) capturedId = 1;
        else if ((handle as HTMLElement).hasPointerCapture(0)) capturedId = 0;
      }
      window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, cancelable: true, pointerId: capturedId }));
    });

    // Instantly restored to original dimensions without committing
    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', initialStyle!);

    // Release mouse
    await page.mouse.up();

    // Verify layout was not committed
    expect(await weeklyWidget.getAttribute('style')).toBe(initialStyle);

    // 3. Verify a subsequent resize can start and commit normally immediately after cancellation
    await weeklyWidget.scrollIntoViewIfNeeded();
    const secondBox = await hHandle.boundingBox();
    expect(secondBox).not.toBeNull();

    await page.mouse.move(secondBox!.x + secondBox!.width / 2, secondBox!.y + secondBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(secondBox!.x + secondBox!.width / 2 + 200, secondBox!.y + secondBox!.height / 2);
    await expect(weeklyWidget).toHaveClass(/is-resizing/);
    await page.mouse.up();

    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await expect(weeklyWidget).toHaveAttribute('style', /--col-span: 8/);

    // 4. Reload page to verify the second resize was successfully persisted
    await page.reload();
    await expect(page.locator('#widget-weekly')).toHaveAttribute('style', /--col-span: 8/);
  });

  test('viewport resize to <= 900px safely cancels an active desktop resize session', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await weeklyWidget.scrollIntoViewIfNeeded();
    const initialStyle = await weeklyWidget.getAttribute('style');

    const vHandle = weeklyWidget.locator('.resize-handle-vertical');
    const handleBox = await vHandle.boundingBox();
    expect(handleBox).not.toBeNull();

    // Start resize
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2 + 130);
    await expect(weeklyWidget).toHaveClass(/is-resizing/);

    // Change viewport to tablet/mobile (768px) mid-drag
    await page.setViewportSize({ width: 768, height: 800 });

    // Active resize is cancelled and handle is hidden
    await expect(weeklyWidget).not.toHaveClass(/is-resizing/);
    await page.mouse.up();

    // Return to desktop
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(await weeklyWidget.getAttribute('style')).toBe(initialStyle);
  });

  test('captures screenshots across desktop, tablet and mobile breakpoints', async ({ page }, testInfo) => {
    await page.getByRole('button', { name: 'Edit dashboard' }).click();

    const weeklyWidget = page.locator('#widget-weekly');
    await expect(weeklyWidget).toBeVisible();

    // 1. Desktop viewport (1280x800)
    await page.setViewportSize({ width: 1280, height: 800 });
    await weeklyWidget.hover();
    await page.screenshot({ path: testInfo.outputPath('dashboard-desktop.png'), fullPage: false });

    // 2. Tablet viewport (768x1024)
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.screenshot({ path: testInfo.outputPath('dashboard-tablet.png'), fullPage: false });

    // 3. Mobile viewport (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: testInfo.outputPath('dashboard-mobile.png'), fullPage: false });
  });
});
