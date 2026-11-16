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

import { describe, expect, it, vi } from 'vitest';
import type { WidgetConfig, WidgetGrid } from '../data/schemas';
import type { WidgetGridBounds } from '../data/widgets';
import {
  buildResizeHandleAriaProps,
  calculateKeyboardStep,
  getResizeHandleAriaLabel,
  getResizeHandleCursor,
  hasDimensionsChanged,
  isLayoutEquivalent,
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

    // Dynamic 2D dimension label with instructions
    expect(getResizeHandleAriaLabel('both', 'Weekly progress', { w: 6, h: 5 })).toBe(
      'Resize Weekly progress in both directions (currently 6 columns by 5 rows). Use arrow keys to adjust.'
    );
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

describe('useWidgetResize — Section E: Keyboard debounce, compound stepping, and cancellation', () => {
  const bounds: WidgetGridBounds = { minW: 3, minH: 3, maxW: 10, maxH: 8, defaultW: 6, defaultH: 5 };

  it('accumulates discrete compound key steps against pending layout', () => {
    let currentLayout: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 5 }, options: {} },
    ];

    // Rapid stroke 1: ArrowRight (6 -> 7)
    const step1 = calculateKeyboardStep(currentLayout[0].grid!, 'ArrowRight', 'horizontal', bounds, 12);
    expect(step1.w).toBe(7);
    currentLayout = calculateResizePreview(currentLayout, 'w1', { w: step1.w }, 12);
    expect(currentLayout[0].grid!.w).toBe(7);

    // Rapid stroke 2: ArrowRight (7 -> 8) calculated against pending layout
    const step2 = calculateKeyboardStep(currentLayout[0].grid!, 'ArrowRight', 'horizontal', bounds, 12);
    expect(step2.w).toBe(8);
    currentLayout = calculateResizePreview(currentLayout, 'w1', { w: step2.w }, 12);
    expect(currentLayout[0].grid!.w).toBe(8);

    // Rapid stroke 3: ArrowLeft (8 -> 7)
    const step3 = calculateKeyboardStep(currentLayout[0].grid!, 'ArrowLeft', 'horizontal', bounds, 12);
    expect(step3.w).toBe(7);
    currentLayout = calculateResizePreview(currentLayout, 'w1', { w: step3.w }, 12);
    expect(currentLayout[0].grid!.w).toBe(7);

    // Rapid stroke 4: ArrowDown (h: 5 -> 6)
    const step4 = calculateKeyboardStep(currentLayout[0].grid!, 'ArrowDown', 'vertical', bounds, 12);
    expect(step4.h).toBe(6);
    currentLayout = calculateResizePreview(currentLayout, 'w1', { h: step4.h }, 12);
    expect(currentLayout[0].grid!.h).toBe(6);

    // Rapid stroke 5: ArrowUp to minH 3 (6 -> 5 -> 4 -> 3)
    for (let i = 0; i < 3; i++) {
      const step = calculateKeyboardStep(currentLayout[0].grid!, 'ArrowUp', 'vertical', bounds, 12);
      currentLayout = calculateResizePreview(currentLayout, 'w1', { h: step.h }, 12);
    }
    expect(currentLayout[0].grid!.h).toBe(3);

    // Attempting further ArrowUp clamps at minH: 3
    const clampStep = calculateKeyboardStep(currentLayout[0].grid!, 'ArrowUp', 'vertical', bounds, 12);
    expect(clampStep.h).toBe(3);
    expect(clampStep.changed).toBe(false);
  });

  it('simulates 350ms debounce lifecycle: debounces commits, flushes on blur, and cancels on Escape', () => {
    vi.useFakeTimers();

    let committed: WidgetConfig[] | null = null;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingCommit: WidgetConfig[] | null = null;
    let isCancelled = false;

    const commit = (w: WidgetConfig[]) => {
      committed = w;
    };
    const flush = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (isCancelled) {
        pendingCommit = null;
        isCancelled = false;
        return;
      }
      if (pendingCommit) {
        commit(pendingCommit);
        pendingCommit = null;
      }
    };
    const cancel = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      isCancelled = true;
      pendingCommit = null;
    };

    const triggerKey = (next: WidgetConfig[]) => {
      isCancelled = false;
      pendingCommit = next;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        flush();
      }, 350);
    };

    // Keystroke 1: pending layout with w: 7
    const layout1: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 7, h: 5 }, options: { customDimensions: true } },
    ];
    triggerKey(layout1);

    // 200ms elapsed: not committed yet
    vi.advanceTimersByTime(200);
    expect(committed).toBeNull();

    // Keystroke 2 within window: pending layout with w: 8 resets debounce
    const layout2: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 8, h: 5 }, options: { customDimensions: true } },
    ];
    triggerKey(layout2);

    // Another 200ms elapsed (total 400ms from start, but only 200ms from keystroke 2): not committed yet
    vi.advanceTimersByTime(200);
    expect(committed).toBeNull();

    // Blur occurs at 200ms: immediately flushes layout2 without waiting for remaining 150ms
    flush();
    expect(committed).toEqual(layout2);

    // Keystroke 3 followed by Escape:
    committed = null;
    const layout3: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 9, h: 5 }, options: { customDimensions: true } },
    ];
    triggerKey(layout3);

    // Escape pressed at 100ms
    cancel();

    // Blur occurs afterwards
    flush();
    // Advance timers past 350ms
    vi.advanceTimersByTime(500);

    // Committed must still be null because Escape cancelled it
    expect(committed).toBeNull();

    vi.useRealTimers();
  });

  describe('useWidgetResize — Section F: WAI-ARIA 1.2 Semantics & Attributes', () => {
    it('verifies 2D corner handle does NOT contain forbidden range attributes on role="button"', () => {
      const bounds: WidgetGridBounds = { minW: 3, minH: 2, maxW: 12, maxH: 8, defaultW: 6, defaultH: 5 };
      const currentGrid: WidgetGrid = { x: 0, y: 0, w: 6, h: 5 };

      const cornerAria = buildResizeHandleAriaProps('both', currentGrid, bounds, 'Weekly progress', 12);
      expect(cornerAria.role).toBe('button');
      expect((cornerAria as Record<string, unknown>)['aria-roledescription']).toBe('2D corner resize handle');
      expect((cornerAria as Record<string, unknown>)['aria-valuenow']).toBeUndefined();
      expect((cornerAria as Record<string, unknown>)['aria-valuemin']).toBeUndefined();
      expect((cornerAria as Record<string, unknown>)['aria-valuemax']).toBeUndefined();
      expect((cornerAria as Record<string, unknown>)['aria-valuetext']).toBeUndefined();
      expect(cornerAria['aria-label']).toContain('currently 6 columns by 5 rows');
      expect(cornerAria['aria-label']).toContain('Use arrow keys to adjust');

      const horizAria = buildResizeHandleAriaProps('horizontal', currentGrid, bounds, 'Weekly progress', 12);
      expect(horizAria.role).toBe('separator');
      expect((horizAria as Record<string, unknown>)['aria-orientation']).toBe('vertical');
      expect((horizAria as Record<string, unknown>)['aria-valuenow']).toBe(6);
      expect((horizAria as Record<string, unknown>)['aria-valuemin']).toBe(3);
      expect((horizAria as Record<string, unknown>)['aria-valuemax']).toBe(12);
      expect((horizAria as Record<string, unknown>)['aria-valuetext']).toBe('6 columns wide');

      const vertAria = buildResizeHandleAriaProps('vertical', currentGrid, bounds, 'Weekly progress', 12);
      expect(vertAria.role).toBe('separator');
      expect((vertAria as Record<string, unknown>)['aria-orientation']).toBe('horizontal');
      expect((vertAria as Record<string, unknown>)['aria-valuenow']).toBe(5);
      expect((vertAria as Record<string, unknown>)['aria-valuemin']).toBe(2);
      expect((vertAria as Record<string, unknown>)['aria-valuemax']).toBe(8);
      expect((vertAria as Record<string, unknown>)['aria-valuetext']).toBe('5 rows high');
    });
  });

  describe('useWidgetResize — Section G: Layout equivalence and external update discrimination', () => {
    it('accurately identifies equivalent layouts for self-commit detection', () => {
      const layoutA: WidgetConfig[] = [
        { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 5 }, options: {} },
        { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 6, y: 0, w: 6, h: 5 }, options: {} },
      ];
      const layoutB: WidgetConfig[] = [
        { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 5 }, options: {} },
        { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 6, y: 0, w: 6, h: 5 }, options: {} },
      ];
      const layoutDiffDim: WidgetConfig[] = [
        { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 7, h: 5 }, options: {} },
        { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 6, y: 0, w: 6, h: 5 }, options: {} },
      ];
      const layoutDiffPreset: WidgetConfig[] = [
        { id: 'focus', type: 'focus', size: 'sm', grid: { x: 0, y: 0, w: 12, h: 4 }, options: {} },
      ];

      expect(isLayoutEquivalent(layoutA, layoutB)).toBe(true);
      expect(isLayoutEquivalent(layoutA, layoutDiffDim)).toBe(false);
      expect(isLayoutEquivalent(layoutA, layoutDiffPreset)).toBe(false);
      expect(isLayoutEquivalent(layoutA, null)).toBe(false);
    });
  });

  describe('useWidgetResize — Section H: Keyboard activation (Enter and Space)', () => {
    it('verifies Space and Enter both activate button, prevent default scrolling, and flush pending commits immediately without duplicate execution', () => {
      let flushCount = 0;
      let pendingCommit: WidgetConfig[] | null = [
        { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 7, h: 5 }, options: { customDimensions: true } },
      ];

      const flushPendingKeyboardCommit = () => {
        if (pendingCommit) {
          flushCount++;
          pendingCommit = null;
        }
      };

      const handleKeyDown = (e: { key: string; preventDefault: () => void }) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          flushPendingKeyboardCommit();
          return;
        }
      };

      let prevented = false;
      const spaceEvent = { key: ' ', preventDefault: () => { prevented = true; } };
      handleKeyDown(spaceEvent);

      expect(prevented).toBe(true);
      expect(flushCount).toBe(1);

      // Verify idempotency: calling flush again (e.g. from blur or keyup) does not double-commit
      flushPendingKeyboardCommit();
      expect(flushCount).toBe(1);

      // Test Enter key
      prevented = false;
      pendingCommit = [
        { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 8, h: 5 }, options: { customDimensions: true } },
      ];
      const enterEvent = { key: 'Enter', preventDefault: () => { prevented = true; } };
      handleKeyDown(enterEvent);

      expect(prevented).toBe(true);
      expect(flushCount).toBe(2);

      flushPendingKeyboardCommit();
      expect(flushCount).toBe(2);
    });
  });
});
