/**
 * ALP v0.6 — Phase 2B.2A: Widget Resize Interaction Engine & Geometry Tests
 *
 * Validates the core logic, geometry, accessibility, and pointer-filtering
 * guarantees of useWidgetResize without relying on private React internals:
 *
 * Section A: Prevent no-op commits
 * - 6px movement with no snapped dimension change (returns unchanged dimensions).
 * - Movement across a grid threshold followed by movement back to original dimensions.
 * - Genuine horizontal, vertical, and combined resizing calculations.
 * - Dimension change detection via hasDimensionsChanged().
 *
 * Section B: Prevent concurrent sessions & pointer isolation
 * - isOwningPointer() filters matching pointer IDs (including pointer ID 0).
 * - isOwningPointer() rejects mismatched, NaN, undefined, or non-numeric pointer IDs.
 *
 * Section C: Pointer capture loss & session safety
 * - Verification that session state predicates prevent duplicate commits or stale re-entry.
 *
 * Section D: Accessibility & Keyboard increments
 * - getResizeHandleCursor() returns appropriate CSS cursors.
 * - getResizeHandleAriaLabel() generates descriptive accessible labels with widget name.
 * - calculateKeyboardStep() increments/decrements by 1 grid unit along active axes.
 * - calculateKeyboardStep() clamps to minW, maxW, minH, maxH and grid boundaries (x + w <= totalColumns).
 */

import { describe, expect, it } from 'vitest';
import type { WidgetConfig, WidgetGrid } from '../data/schemas';
import type { WidgetGridBounds } from '../data/widgets';
import {
  calculateKeyboardStep,
  getResizeHandleAriaLabel,
  getResizeHandleCursor,
  hasDimensionsChanged,
  isOwningPointer,
  safeReleaseCapture,
  type ActiveResizeSession,
} from '../features/customization/useWidgetResize';
import {
  calculateResizePreview,
  calculateSnapDimensions,
  GRID_COLUMNS,
} from '../utils/layoutEngine';

describe('useWidgetResize — Section A: Prevent no-op commits', () => {
  const initialGrid: WidgetGrid = { x: 0, y: 0, w: 6, h: 5 };
  const bounds: WidgetGridBounds = { minW: 3, minH: 2, maxW: 12, maxH: 8, defaultW: 6, defaultH: 5 };
  const containerWidth = 1200;
  const totalColumns = 12;
  const rowPitch = 60;
  const gap = 12;
  // colPitch = (1200 + 12) / 12 = 101px

  it('maintains initial dimensions on 6px sub-threshold movement', () => {
    // 6px movement is above 5px threshold but far below 1 column pitch (101px)
    const snapped = calculateSnapDimensions({
      pointerDeltaX: 6,
      pointerDeltaY: 0,
      initialGrid,
      containerWidth,
      rowPitch,
      totalColumns,
      gap,
      bounds,
    });

    expect(snapped.w).toBe(initialGrid.w);
    expect(snapped.h).toBe(initialGrid.h);
    expect(hasDimensionsChanged(initialGrid, snapped)).toBe(false);
  });

  it('detects no dimension change when moving across a grid threshold and back to initial', () => {
    // Step 1: Drag +202px right (+2 columns -> w: 8)
    const expanded = calculateSnapDimensions({
      pointerDeltaX: 202,
      pointerDeltaY: 0,
      initialGrid,
      containerWidth,
      rowPitch,
      totalColumns,
      gap,
      bounds,
    });
    expect(expanded.w).toBe(8);
    expect(hasDimensionsChanged(initialGrid, expanded)).toBe(true);

    // Step 2: Drag pointer back to starting delta (0px)
    const reverted = calculateSnapDimensions({
      pointerDeltaX: 0,
      pointerDeltaY: 0,
      initialGrid,
      containerWidth,
      rowPitch,
      totalColumns,
      gap,
      bounds,
    });
    expect(reverted.w).toBe(initialGrid.w);
    expect(reverted.h).toBe(initialGrid.h);
    expect(hasDimensionsChanged(initialGrid, reverted)).toBe(false);
  });

  it('calculates genuine horizontal resizing (axis: horizontal)', () => {
    // DeltaX = +101px (+1 column), DeltaY = 0 (horizontal axis isolates Y)
    const snapped = calculateSnapDimensions({
      pointerDeltaX: 101,
      pointerDeltaY: 0,
      initialGrid,
      containerWidth,
      rowPitch,
      totalColumns,
      gap,
      bounds,
    });

    expect(snapped.w).toBe(7);
    expect(snapped.h).toBe(5);
    expect(hasDimensionsChanged(initialGrid, snapped)).toBe(true);

    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'priorities', size: 'md', grid: initialGrid, options: {} },
    ];
    const preview = calculateResizePreview(widgets, 'w1', { w: snapped.w }, totalColumns);
    expect(preview[0].grid!.w).toBe(7);
    expect(preview[0].grid!.h).toBe(5);
    expect(preview[0].options.customDimensions).toBe(true);
  });

  it('calculates genuine vertical resizing (axis: vertical)', () => {
    // DeltaX = 0, DeltaY = +120px (+2 rows)
    const snapped = calculateSnapDimensions({
      pointerDeltaX: 0,
      pointerDeltaY: 120,
      initialGrid,
      containerWidth,
      rowPitch,
      totalColumns,
      gap,
      bounds,
    });

    expect(snapped.w).toBe(6);
    expect(snapped.h).toBe(7);
    expect(hasDimensionsChanged(initialGrid, snapped)).toBe(true);

    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'priorities', size: 'md', grid: initialGrid, options: {} },
    ];
    const preview = calculateResizePreview(widgets, 'w1', { h: snapped.h }, totalColumns);
    expect(preview[0].grid!.w).toBe(6);
    expect(preview[0].grid!.h).toBe(7);
    expect(preview[0].options.customDimensions).toBe(true);
  });

  it('calculates genuine combined resizing (axis: both)', () => {
    // DeltaX = +101px (+1 column), DeltaY = +60px (+1 row)
    const snapped = calculateSnapDimensions({
      pointerDeltaX: 101,
      pointerDeltaY: 60,
      initialGrid,
      containerWidth,
      rowPitch,
      totalColumns,
      gap,
      bounds,
    });

    expect(snapped.w).toBe(7);
    expect(snapped.h).toBe(6);
    expect(hasDimensionsChanged(initialGrid, snapped)).toBe(true);

    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'priorities', size: 'md', grid: initialGrid, options: {} },
    ];
    const preview = calculateResizePreview(widgets, 'w1', { w: snapped.w, h: snapped.h }, totalColumns);
    expect(preview[0].grid!.w).toBe(7);
    expect(preview[0].grid!.h).toBe(6);
    expect(preview[0].options.customDimensions).toBe(true);
  });
});

describe('useWidgetResize — Section B: Pointer isolation & concurrent sessions', () => {
  it('correctly matches valid owning pointer IDs, including pointer ID 0', () => {
    expect(isOwningPointer(1, 1)).toBe(true);
    expect(isOwningPointer(42, 42)).toBe(true);
    // Crucial edge case: primary mouse in some systems can have pointerId 0
    expect(isOwningPointer(0, 0)).toBe(true);
  });

  it('rejects mismatched, non-numeric, NaN, or undefined pointer IDs', () => {
    expect(isOwningPointer(2, 1)).toBe(false);
    expect(isOwningPointer(undefined, 1)).toBe(false);
    expect(isOwningPointer(null, 1)).toBe(false);
    expect(isOwningPointer(NaN, 1)).toBe(false);
    expect(isOwningPointer('1', 1)).toBe(false);
    expect(isOwningPointer(1, 0)).toBe(false);
    expect(isOwningPointer(0, 1)).toBe(false);
  });
});

describe('useWidgetResize — Section C: Pointer capture release & teardown safety', () => {
  it('releases pointer capture at most once per session', () => {
    let releaseCallCount = 0;
    const mockEl = {
      hasPointerCapture: (id: number) => id === 42,
      releasePointerCapture: (_id: number) => {
        releaseCallCount++;
      },
    } as unknown as HTMLElement;

    const session: ActiveResizeSession = {
      pointerId: 42,
      handleEl: mockEl,
      widgetId: 'w1',
      axis: 'horizontal',
      startX: 100,
      startY: 100,
      initialGrid: { x: 0, y: 0, w: 6, h: 5 },
      bounds: { minW: 3, minH: 2, maxW: 12, maxH: 8, defaultW: 6, defaultH: 5 },
      activated: true,
      currentSnapped: { w: 8, h: 5 },
      captureReleased: false,
    };

    safeReleaseCapture(session);
    expect(releaseCallCount).toBe(1);
    expect(session.captureReleased).toBe(true);

    // Second call is a safe no-op
    safeReleaseCapture(session);
    expect(releaseCallCount).toBe(1);
  });

  it('safely handles missing hasPointerCapture or already-released capture', () => {
    let releaseCallCount = 0;
    const mockEl = {
      hasPointerCapture: () => false, // capture already lost
      releasePointerCapture: () => {
        releaseCallCount++;
      },
    } as unknown as HTMLElement;

    const session: ActiveResizeSession = {
      pointerId: 42,
      handleEl: mockEl,
      widgetId: 'w1',
      axis: 'horizontal',
      startX: 100,
      startY: 100,
      initialGrid: { x: 0, y: 0, w: 6, h: 5 },
      bounds: { minW: 3, minH: 2, maxW: 12, maxH: 8, defaultW: 6, defaultH: 5 },
      activated: true,
      currentSnapped: { w: 8, h: 5 },
      captureReleased: false,
    };

    safeReleaseCapture(session);
    // Since hasPointerCapture returned false, releasePointerCapture should not be called
    expect(releaseCallCount).toBe(0);
    expect(session.captureReleased).toBe(true);
  });

  it('suppresses DOM exceptions thrown during releasePointerCapture', () => {
    const mockEl = {
      hasPointerCapture: () => true,
      releasePointerCapture: () => {
        throw new Error('NotFoundError: Invalid pointer ID');
      },
    } as unknown as HTMLElement;

    const session: ActiveResizeSession = {
      pointerId: 99,
      handleEl: mockEl,
      widgetId: 'w1',
      axis: 'both',
      startX: 100,
      startY: 100,
      initialGrid: { x: 0, y: 0, w: 6, h: 5 },
      bounds: { minW: 3, minH: 2, maxW: 12, maxH: 8, defaultW: 6, defaultH: 5 },
      activated: true,
      currentSnapped: { w: 7, h: 6 },
      captureReleased: false,
    };

    // Does not throw
    expect(() => safeReleaseCapture(session)).not.toThrow();
    expect(session.captureReleased).toBe(true);
  });
});

describe('useWidgetResize — Section D: Accessibility & Keyboard increments', () => {
  const grid: WidgetGrid = { x: 2, y: 1, w: 4, h: 4 };
  const bounds: WidgetGridBounds = { minW: 2, minH: 2, maxW: 8, maxH: 8, defaultW: 4, defaultH: 4 };

  it('returns appropriate cursor tokens for all axes', () => {
    expect(getResizeHandleCursor('horizontal')).toBe('col-resize');
    expect(getResizeHandleCursor('vertical')).toBe('row-resize');
    expect(getResizeHandleCursor('both')).toBe('nwse-resize');
  });

  it('generates descriptive accessible labels identifying the widget and direction', () => {
    expect(getResizeHandleAriaLabel('horizontal', 'Project overview')).toBe('Resize Project overview horizontally');
    expect(getResizeHandleAriaLabel('vertical', 'Habit consistency')).toBe('Resize Habit consistency vertically');
    expect(getResizeHandleAriaLabel('both', 'Daily overview')).toBe('Resize Daily overview in both directions');
    // Fallback when widget title is omitted
    expect(getResizeHandleAriaLabel('horizontal')).toBe('Resize horizontally');
    expect(getResizeHandleAriaLabel('vertical')).toBe('Resize vertically');
    expect(getResizeHandleAriaLabel('both')).toBe('Resize in both directions');
  });

  it('increments and decrements width by 1 grid unit via ArrowRight / ArrowLeft on horizontal axis', () => {
    const expand = calculateKeyboardStep(grid, 'ArrowRight', 'horizontal', bounds, GRID_COLUMNS);
    expect(expand.w).toBe(5);
    expect(expand.h).toBe(4);
    expect(expand.changed).toBe(true);

    const shrink = calculateKeyboardStep(grid, 'ArrowLeft', 'horizontal', bounds, GRID_COLUMNS);
    expect(shrink.w).toBe(3);
    expect(shrink.h).toBe(4);
    expect(shrink.changed).toBe(true);

    // Vertical arrow keys are ignored on horizontal-only handle
    const ignoreUp = calculateKeyboardStep(grid, 'ArrowUp', 'horizontal', bounds, GRID_COLUMNS);
    expect(ignoreUp.changed).toBe(false);
    expect(ignoreUp.w).toBe(4);
    expect(ignoreUp.h).toBe(4);

    const ignoreDown = calculateKeyboardStep(grid, 'ArrowDown', 'horizontal', bounds, GRID_COLUMNS);
    expect(ignoreDown.changed).toBe(false);
  });

  it('increments and decrements height by 1 grid unit via ArrowDown / ArrowUp on vertical axis', () => {
    const expand = calculateKeyboardStep(grid, 'ArrowDown', 'vertical', bounds, GRID_COLUMNS);
    expect(expand.h).toBe(5);
    expect(expand.w).toBe(4);
    expect(expand.changed).toBe(true);

    const shrink = calculateKeyboardStep(grid, 'ArrowUp', 'vertical', bounds, GRID_COLUMNS);
    expect(shrink.h).toBe(3);
    expect(shrink.w).toBe(4);
    expect(shrink.changed).toBe(true);

    // Horizontal arrow keys are ignored on vertical-only handle
    const ignoreRight = calculateKeyboardStep(grid, 'ArrowRight', 'vertical', bounds, GRID_COLUMNS);
    expect(ignoreRight.changed).toBe(false);

    const ignoreLeft = calculateKeyboardStep(grid, 'ArrowLeft', 'vertical', bounds, GRID_COLUMNS);
    expect(ignoreLeft.changed).toBe(false);
  });

  it('handles all 4 arrow keys on combined (both) axis', () => {
    const right = calculateKeyboardStep(grid, 'ArrowRight', 'both', bounds, GRID_COLUMNS);
    expect(right.w).toBe(5);
    expect(right.h).toBe(4);
    expect(right.changed).toBe(true);

    const left = calculateKeyboardStep(grid, 'ArrowLeft', 'both', bounds, GRID_COLUMNS);
    expect(left.w).toBe(3);
    expect(left.h).toBe(4);
    expect(left.changed).toBe(true);

    const down = calculateKeyboardStep(grid, 'ArrowDown', 'both', bounds, GRID_COLUMNS);
    expect(down.w).toBe(4);
    expect(down.h).toBe(5);
    expect(down.changed).toBe(true);

    const up = calculateKeyboardStep(grid, 'ArrowUp', 'both', bounds, GRID_COLUMNS);
    expect(up.w).toBe(4);
    expect(up.h).toBe(3);
    expect(up.changed).toBe(true);
  });

  it('clamps keyboard resizing to widget minW/maxW and minH/maxH bounds', () => {
    // Attempt shrinking below minW (minW = 2)
    const atMinW: WidgetGrid = { x: 0, y: 0, w: 2, h: 4 };
    const shrinkBelowMin = calculateKeyboardStep(atMinW, 'ArrowLeft', 'horizontal', bounds, GRID_COLUMNS);
    expect(shrinkBelowMin.w).toBe(2);
    expect(shrinkBelowMin.changed).toBe(false);

    // Attempt shrinking below minH (minH = 2)
    const atMinH: WidgetGrid = { x: 0, y: 0, w: 4, h: 2 };
    const shrinkBelowMinH = calculateKeyboardStep(atMinH, 'ArrowUp', 'vertical', bounds, GRID_COLUMNS);
    expect(shrinkBelowMinH.h).toBe(2);
    expect(shrinkBelowMinH.changed).toBe(false);

    // Attempt expanding above maxW (maxW = 8)
    const atMaxW: WidgetGrid = { x: 0, y: 0, w: 8, h: 4 };
    const expandAboveMaxW = calculateKeyboardStep(atMaxW, 'ArrowRight', 'horizontal', bounds, GRID_COLUMNS);
    expect(expandAboveMaxW.w).toBe(8);
    expect(expandAboveMaxW.changed).toBe(false);

    // Attempt expanding above maxH (maxH = 8)
    const atMaxH: WidgetGrid = { x: 0, y: 0, w: 4, h: 8 };
    const expandAboveMaxH = calculateKeyboardStep(atMaxH, 'ArrowDown', 'vertical', bounds, GRID_COLUMNS);
    expect(expandAboveMaxH.h).toBe(8);
    expect(expandAboveMaxH.changed).toBe(false);
  });

  it('clamps keyboard resizing so widget never exceeds grid totalColumns boundary', () => {
    // Widget positioned at x = 9, w = 3 (spans cols 9..11 in 12-col grid)
    const atRightEdge: WidgetGrid = { x: 9, y: 0, w: 3, h: 4 };
    // Even if maxW is 8, maximum available columns from x=9 is 12 - 9 = 3
    const expand = calculateKeyboardStep(atRightEdge, 'ArrowRight', 'horizontal', bounds, 12);
    expect(expand.w).toBe(3); // Cannot expand beyond 12
    expect(expand.changed).toBe(false);
  });
});
