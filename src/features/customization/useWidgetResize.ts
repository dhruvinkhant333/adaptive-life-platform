/**
 * Adaptive Life Platform (ALP)
 * Widget Resize Interaction Hook (Phase 2B.2A)
 *
 * Responsibilities:
 * - Horizontal resizing from the right edge ('horizontal').
 * - Vertical resizing from the bottom edge ('vertical').
 * - Combined resizing from the bottom-right corner ('both').
 * - Grid-snapped dimensions using calculateSnapDimensions().
 * - Widget-specific boundary constraints via getWidgetBounds(widget).
 * - Live non-colliding layout preview via calculateResizePreview().
 * - Single session ownership, rejecting concurrent pointerdown sessions.
 * - Robust pointer ID filtering (strictly handling zero and undefined).
 * - Safe single capture release and lostpointercapture handling.
 * - Multi-condition cancellation: Escape key, pointercancel, window blur, disabled state, unmount.
 * - Prevents no-op commits: verifies actual dimension change before calling onCommit.
 * - Zero persistence / commit calls during pointer movement.
 * - Full accessibility contract with keyboard-focusable controls and arrow-key grid increments.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { WidgetConfig, WidgetGrid } from '../../data/schemas';
import { WIDGET_META, type WidgetGridBounds } from '../../data/widgets';
import {
  calculateResizePreview,
  calculateSnapDimensions,
  clampPosition,
  getWidgetBounds,
  GRID_COLUMNS,
  sizeToDefaultGrid,
} from '../../utils/layoutEngine';

export type ResizeAxis = 'horizontal' | 'vertical' | 'both';

export interface UseWidgetResizeOptions {
  /** Array of current widget configurations. */
  widgets: WidgetConfig[];
  /** Callback fired exactly once on successful pointer release when dimensions actually changed. */
  onCommit: (widgets: WidgetConfig[]) => void;
  /** Whether dashboard customization / resizing is enabled. Resizing is disabled when false. */
  enabled?: boolean;
  /** Ref to the dashboard grid container element used to calculate pixel container width. */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Total grid columns (defaults to GRID_COLUMNS = 12). */
  totalColumns?: number;
  /** Row height pitch in pixels (defaults to 60px). */
  rowPitch?: number;
  /** Gap between grid cells in pixels (defaults to 12px). */
  gap?: number;
}

export interface ResizeHandleProps {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void;
  onBlur: (event: React.FocusEvent<HTMLElement>) => void;
  style: CSSProperties;
  'aria-label': string;
  role: string;
  tabIndex: number;
  'aria-disabled'?: boolean;
  'aria-orientation'?: 'horizontal' | 'vertical';
  'aria-valuenow'?: number;
  'aria-valuemin'?: number;
  'aria-valuemax'?: number;
  'aria-valuetext'?: string;
  'aria-roledescription'?: string;
  'data-resize-axis': ResizeAxis;
  'data-widget-id': string;
}

export interface UseWidgetResizeResult {
  /** Whether an active resize drag interaction is in progress (surpassed 5px threshold). */
  isResizing: boolean;
  /** The widget ID currently being resized, or null when idle. */
  resizingId: string | null;
  /** Whether an active preview layout (pointer drag or keyboard) is currently being displayed. */
  hasPreview: boolean;
  /** The live preview layout during active resizing, or the original widgets array when idle. */
  previewWidgets: WidgetConfig[];
  /** Returns accessible event handlers and attributes for a widget's resize handle element. */
  resizeHandleProps: (widgetId: string, axis: ResizeAxis) => ResizeHandleProps;
  /** Programmatically aborts any active resize session without committing. */
  cancelResize: () => void;
}

export interface ActiveResizeSession {
  pointerId: number;
  handleEl: HTMLElement;
  widgetId: string;
  axis: ResizeAxis;
  startX: number;
  startY: number;
  containerWidth?: number;
  initialGrid: WidgetGrid;
  bounds: WidgetGridBounds;
  activated: boolean;
  currentSnapped: { w: number; h: number };
  captureReleased: boolean;
}

export interface KeyboardResizeResult {
  w: number;
  h: number;
  changed: boolean;
}

/**
 * Safely checks if an event's pointer ID matches the owning session pointer ID.
 * Strictly verifies finite number equality, correctly handling pointer ID 0.
 */
export function isOwningPointer(
  eventPointerId: unknown,
  sessionPointerId: number,
): boolean {
  return (
    typeof eventPointerId === 'number' &&
    Number.isFinite(eventPointerId) &&
    eventPointerId === sessionPointerId
  );
}

/**
 * Checks whether snapped dimensions differ from the initial dimensions.
 */
export function hasDimensionsChanged(
  initialGrid: { w: number; h: number },
  snapped: { w: number; h: number },
): boolean {
  return snapped.w !== initialGrid.w || snapped.h !== initialGrid.h;
}

/**
 * Computes discrete 1-grid-unit keyboard step changes clamped to widget bounds and grid boundaries.
 */
export function calculateKeyboardStep(
  currentGrid: WidgetGrid,
  key: string,
  axis: ResizeAxis,
  bounds: WidgetGridBounds,
  totalColumns: number = GRID_COLUMNS,
): KeyboardResizeResult {
  const safeTotalCols = totalColumns > 0 ? totalColumns : GRID_COLUMNS;
  const scaleRatio = safeTotalCols < GRID_COLUMNS ? safeTotalCols / GRID_COLUMNS : 1;
  const minW = Math.max(1, Math.min(safeTotalCols, Math.round(bounds.minW * scaleRatio)));
  const maxW = Math.max(minW, Math.min(safeTotalCols, Math.round(bounds.maxW * scaleRatio)));
  const minH = Math.max(1, Math.round(bounds.minH));
  const maxH = Math.max(minH, Math.round(bounds.maxH));

  const safeInitialX = Math.max(0, Math.min(safeTotalCols - minW, Math.round(currentGrid.x)));
  const maxAvailableCols = Math.max(minW, safeTotalCols - safeInitialX);
  const effectiveMaxW = Math.min(maxW, maxAvailableCols);

  let targetW = currentGrid.w;
  let targetH = currentGrid.h;

  if (axis === 'horizontal' || axis === 'both') {
    if (key === 'ArrowRight') {
      targetW = Math.min(effectiveMaxW, currentGrid.w + 1);
    } else if (key === 'ArrowLeft') {
      targetW = Math.max(minW, currentGrid.w - 1);
    }
  }

  if (axis === 'vertical' || axis === 'both') {
    if (key === 'ArrowDown') {
      targetH = Math.min(maxH, currentGrid.h + 1);
    } else if (key === 'ArrowUp') {
      targetH = Math.max(minH, currentGrid.h - 1);
    }
  }

  const changed = targetW !== currentGrid.w || targetH !== currentGrid.h;
  return { w: targetW, h: targetH, changed };
}

/**
 * Returns the standard CSS cursor for a given resize axis.
 */
export function getResizeHandleCursor(axis: ResizeAxis): string {
  switch (axis) {
    case 'horizontal':
      return 'col-resize';
    case 'vertical':
      return 'row-resize';
    case 'both':
      return 'nwse-resize';
  }
}

/**
 * Checks whether two layout widget arrays are equivalent in count, order, and grid coordinates.
 */
export function isLayoutEquivalent(
  a: WidgetConfig[] | null,
  b: WidgetConfig[] | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const wa = a[i];
    const wb = b[i];
    if (wa.id !== wb.id) return false;
    const ga = wa.grid;
    const gb = wb.grid;
    if (!ga && !gb) continue;
    if (!ga || !gb) return false;
    if (ga.x !== gb.x || ga.y !== gb.y || ga.w !== gb.w || ga.h !== gb.h) return false;
  }
  return true;
}

/**
 * Returns an accessible descriptive label identifying the widget and resize direction.
 */
export function getResizeHandleAriaLabel(
  axis: ResizeAxis,
  widgetTitle?: string,
  currentGrid?: { w: number; h: number },
): string {
  const name = widgetTitle ? ` ${widgetTitle}` : '';
  switch (axis) {
    case 'horizontal':
      return `Resize${name} horizontally`;
    case 'vertical':
      return `Resize${name} vertically`;
    case 'both':
      if (currentGrid) {
        return `Resize${name} in both directions (currently ${currentGrid.w} columns by ${currentGrid.h} rows). Use arrow keys to adjust.`;
      }
      return `Resize${name} in both directions`;
  }
}

/**
 * Generates standards-compliant WAI-ARIA 1.2 attributes for 1D and 2D resize handles.
 */
export function buildResizeHandleAriaProps(
  axis: ResizeAxis,
  currentGrid: WidgetGrid,
  bounds: WidgetGridBounds,
  widgetTitle?: string,
  totalColumns: number = GRID_COLUMNS,
) {
  const effectiveMaxW = Math.max(bounds.minW, Math.min(bounds.maxW, totalColumns - currentGrid.x));
  const isSeparator = axis === 'horizontal' || axis === 'vertical';
  const role = isSeparator ? 'separator' : 'button';

  return {
    role,
    'aria-label': getResizeHandleAriaLabel(axis, widgetTitle, currentGrid),
    ...(axis === 'horizontal'
      ? {
          'aria-orientation': 'vertical' as const,
          'aria-valuenow': currentGrid.w,
          'aria-valuemin': bounds.minW,
          'aria-valuemax': effectiveMaxW,
          'aria-valuetext': `${currentGrid.w} columns wide`,
        }
      : axis === 'vertical'
        ? {
            'aria-orientation': 'horizontal' as const,
            'aria-valuenow': currentGrid.h,
            'aria-valuemin': bounds.minH,
            'aria-valuemax': bounds.maxH,
            'aria-valuetext': `${currentGrid.h} rows high`,
          }
        : {
            'aria-roledescription': '2D corner resize handle',
            // WAI-ARIA 1.2: role="button" must not have aria-valuenow, valuemin, valuemax, valuetext
          }),
  };
}

/**
 * Releases pointer capture exactly once per session where supported.
 */
export function safeReleaseCapture(session: ActiveResizeSession) {
  if (session.captureReleased) return;
  session.captureReleased = true;
  try {
    if (typeof session.handleEl.hasPointerCapture === 'function') {
      if (session.handleEl.hasPointerCapture(session.pointerId)) {
        session.handleEl.releasePointerCapture(session.pointerId);
      }
    } else {
      session.handleEl.releasePointerCapture(session.pointerId);
    }
  } catch {
    // Unsupported or already released
  }
}

/**
 * Reusable React hook managing interactive widget resizing on the dashboard grid.
 *
 * Lifecycle:
 * 1. Pointer Down: Initiated on a handle element via resizeHandleProps. Refuses concurrent
 *    sessions if one is already active. Captures pointer, records initial coordinates, bounds,
 *    and axis, and stops event propagation to prevent activating card-level dragging.
 * 2. Pointer Move: Monitored at window level for the owning pointer only. Enforces a 5px
 *    threshold along the active axis. Calculates snapped dimensions via calculateSnapDimensions().
 *    If snapped dimensions differ from initial, displays live non-colliding layout preview. If
 *    snapped dimensions return to initial, clears the preview. Never invokes onCommit during move.
 * 3. Pointer Release: Releasing the owning pointer releases capture and commits the final
 *    layout via onCommit(finalPreview) strictly if the movement was activated AND dimensions
 *    actually changed from initial. Zero no-op commits.
 * 4. Cancellation: Triggered by Escape key, pointercancel, lostpointercapture, window blur,
 *    disabling the hook, or unmounting. Safely aborts without invoking onCommit.
 * 5. Keyboard Navigation: Handles Arrow keys on focused handles with discrete 1-grid-step changes.
 */
export function useWidgetResize({
  widgets,
  onCommit,
  enabled = true,
  containerRef,
  totalColumns = GRID_COLUMNS,
  rowPitch = 60,
  gap = 12,
}: UseWidgetResizeOptions): UseWidgetResizeResult {
  const [isResizing, setIsResizing] = useState(false);
  const [resizingId, setResizingId] = useState<string | null>(null);
  const [previewWidgetsState, setPreviewWidgetsState] = useState<WidgetConfig[] | null>(null);

  const sessionRef = useRef<ActiveResizeSession | null>(null);
  const previewRef = useRef<WidgetConfig[] | null>(null);
  const widgetsRef = useRef(widgets);
  widgetsRef.current = widgets;
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  // Keyboard debounce state & refs
  const keyboardDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCommitWidgetsRef = useRef<WidgetConfig[] | null>(null);
  const lastCommittedWidgetsRef = useRef<WidgetConfig[] | null>(null);
  const isKeyboardCancelledRef = useRef(false);
  const isMountedRef = useRef(true);
  const prevWidgetsRef = useRef(widgets);

  // Dedicated component mount lifecycle tracker
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Distinguish self-commit echoes from externally superseding layout replacements
  useEffect(() => {
    // If incoming widgets is equivalent to previous canonical widgets, no external change occurred
    if (isLayoutEquivalent(widgets, prevWidgetsRef.current)) {
      return;
    }

    const isSelfCommit =
      lastCommittedWidgetsRef.current !== null &&
      isLayoutEquivalent(widgets, lastCommittedWidgetsRef.current);

    prevWidgetsRef.current = widgets;

    if (isSelfCommit) {
      // Echo of our own commit: clear snapshot, preserve any newer in-flight keystrokes
      lastCommittedWidgetsRef.current = null;
    } else {
      // External layout replacement (preset switch, default reset, etc.):
      // Abort any pending uncommitted debounce immediately so it cannot leak
      if (keyboardDebounceTimerRef.current) {
        clearTimeout(keyboardDebounceTimerRef.current);
        keyboardDebounceTimerRef.current = null;
      }
      isKeyboardCancelledRef.current = false;
      pendingCommitWidgetsRef.current = null;
      lastCommittedWidgetsRef.current = null;
      if (isMountedRef.current) {
        setPreviewWidgetsState(null);
      }
    }
  }, [widgets]);

  const flushPendingKeyboardCommit = useCallback(() => {
    if (keyboardDebounceTimerRef.current) {
      clearTimeout(keyboardDebounceTimerRef.current);
      keyboardDebounceTimerRef.current = null;
    }
    if (isKeyboardCancelledRef.current) {
      pendingCommitWidgetsRef.current = null;
      lastCommittedWidgetsRef.current = null;
      isKeyboardCancelledRef.current = false;
      if (isMountedRef.current) {
        setPreviewWidgetsState(null);
      }
      return;
    }
    if (pendingCommitWidgetsRef.current) {
      const toCommit = pendingCommitWidgetsRef.current;
      pendingCommitWidgetsRef.current = null;
      lastCommittedWidgetsRef.current = toCommit;
      if (isMountedRef.current) {
        setPreviewWidgetsState(null);
      }
      onCommitRef.current(toCommit);
    }
  }, []);

  const cancelResize = useCallback(() => {
    if (keyboardDebounceTimerRef.current) {
      clearTimeout(keyboardDebounceTimerRef.current);
      keyboardDebounceTimerRef.current = null;
    }
    isKeyboardCancelledRef.current = true;
    pendingCommitWidgetsRef.current = null;
    lastCommittedWidgetsRef.current = null;

    const session = sessionRef.current;
    if (session) {
      // 1. Session ref is cleared FIRST to prevent re-entrant cancellation during release
      sessionRef.current = null;
      previewRef.current = null;

      // 2. Safely release pointer capture at most once
      safeReleaseCapture(session);

      // 3. Reset interaction state (cancellation never commits)
      if (isMountedRef.current) {
        setIsResizing(false);
        setResizingId(null);
      }
    }

    if (isMountedRef.current) {
      setPreviewWidgetsState(null);
    }
  }, []);

  // Cancel any active resize session if editing becomes disabled
  useEffect(() => {
    if (!enabled) {
      if (sessionRef.current) cancelResize();
      flushPendingKeyboardCommit();
    }
  }, [enabled, cancelResize, flushPendingKeyboardCommit]);

  // Keyboard Escape and window blur cancellation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (sessionRef.current) {
          cancelResize();
        }
        if (pendingCommitWidgetsRef.current || keyboardDebounceTimerRef.current) {
          if (keyboardDebounceTimerRef.current) {
            clearTimeout(keyboardDebounceTimerRef.current);
            keyboardDebounceTimerRef.current = null;
          }
          isKeyboardCancelledRef.current = true;
          pendingCommitWidgetsRef.current = null;
          setPreviewWidgetsState(null);
        }
      }
    };
    const onWindowBlur = () => {
      if (sessionRef.current) {
        cancelResize();
      }
      flushPendingKeyboardCommit();
    };
    const onWindowResize = () => {
      if (typeof window !== 'undefined' && window.innerWidth <= 900) {
        if (sessionRef.current) cancelResize();
        flushPendingKeyboardCommit();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('blur', onWindowBlur);
      window.addEventListener('resize', onWindowResize);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('blur', onWindowBlur);
        window.removeEventListener('resize', onWindowResize);
      }
    };
  }, [cancelResize, flushPendingKeyboardCommit]);

  // Window listeners for pointer move, release, cancellation, and capture loss
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onWindowPointerMove = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || !isOwningPointer(e.pointerId, session.pointerId)) return;

      const deltaX = e.clientX - session.startX;
      const deltaY = e.clientY - session.startY;

      // Filter pointer deltas by the active axis
      const effectiveDeltaX = session.axis === 'vertical' ? 0 : deltaX;
      const effectiveDeltaY = session.axis === 'horizontal' ? 0 : deltaY;

      // 5px movement threshold along the active axis to distinguish intentional resize from a click
      if (!session.activated) {
        const moveDist = Math.hypot(effectiveDeltaX, effectiveDeltaY);
        if (moveDist < 5) return;
        session.activated = true;
        setIsResizing(true);
        setResizingId(session.widgetId);
      }

      const snapped = calculateSnapDimensions({
        pointerDeltaX: effectiveDeltaX,
        pointerDeltaY: effectiveDeltaY,
        initialGrid: session.initialGrid,
        containerWidth: session.containerWidth ?? 1200,
        rowPitch,
        totalColumns,
        gap,
        bounds: session.bounds,
      });

      const changedFromCurrent =
        snapped.w !== session.currentSnapped.w || snapped.h !== session.currentSnapped.h;

      if (changedFromCurrent) {
        session.currentSnapped = snapped;
        const changedFromInitial = hasDimensionsChanged(session.initialGrid, snapped);

        if (changedFromInitial) {
          const targetDims: { w?: number; h?: number } =
            session.axis === 'horizontal'
              ? { w: snapped.w }
              : session.axis === 'vertical'
                ? { h: snapped.h }
                : { w: snapped.w, h: snapped.h };

          const preview = calculateResizePreview(widgetsRef.current, session.widgetId, targetDims, totalColumns);
          previewRef.current = preview;
          setPreviewWidgetsState(preview);
        } else {
          // Reverted back to initial grid dimensions: remove preview
          previewRef.current = null;
          setPreviewWidgetsState(null);
        }
      }
    };

    const onWindowPointerUp = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || !isOwningPointer(e.pointerId, session.pointerId)) return;

      // 1. Save active session & interaction snapshot in local variables
      const finalPreview = previewRef.current;
      const wasActivated = session.activated;
      const dimensionsChanged = hasDimensionsChanged(session.initialGrid, session.currentSnapped);

      // 2. Clear session reference FIRST so re-entrant events (e.g. lostpointercapture during release)
      // cannot re-trigger cancellation or duplicate commits
      sessionRef.current = null;

      // 3. Clear preview ref
      previewRef.current = null;

      // 4. Release pointer capture safely and at most once
      safeReleaseCapture(session);

      // 5. Reset interaction state
      setIsResizing(false);
      setResizingId(null);
      setPreviewWidgetsState(null);

      // 6. Strictly commit only if movement threshold was activated,
      // dimensions actually changed from initial, and a valid preview exists.
      // This prevents no-op commits and prevents marking customDimensions on unchanged widgets.
      if (wasActivated && dimensionsChanged && finalPreview) {
        onCommitRef.current(finalPreview);
      }
    };

    const onWindowPointerCancel = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || !isOwningPointer(e.pointerId, session.pointerId)) return;
      cancelResize();
    };

    const onLostPointerCapture = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || !isOwningPointer(e.pointerId, session.pointerId)) return;
      // Capture was revoked unexpectedly (e.g. system gesture, tab change).
      // Safely abort session without committing.
      cancelResize();
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);
    window.addEventListener('lostpointercapture', onLostPointerCapture, true);

    return () => {
      if (keyboardDebounceTimerRef.current) {
        clearTimeout(keyboardDebounceTimerRef.current);
        keyboardDebounceTimerRef.current = null;
      }
      if (pendingCommitWidgetsRef.current && !isKeyboardCancelledRef.current) {
        const toCommit = pendingCommitWidgetsRef.current;
        pendingCommitWidgetsRef.current = null;
        onCommitRef.current(toCommit);
      }
      cancelResize();
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
      window.removeEventListener('lostpointercapture', onLostPointerCapture, true);
    };
  }, [cancelResize, gap, rowPitch, totalColumns]);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>, widgetId: string, axis: ResizeAxis) => {
      // Refuse concurrent sessions if a session is already active
      if (sessionRef.current !== null) return;
      // Resizing disabled when not in edit mode or on narrow mobile/tablet viewport
      if (!enabled || (typeof window !== 'undefined' && window.innerWidth <= 900)) return;
      // Only primary mouse button or pen/touch button 0
      if (e.button !== 0) return;

      // Stop propagation to prevent triggering parent card drag handles
      e.stopPropagation();

      const widget = widgetsRef.current.find((w) => w.id === widgetId);
      if (!widget) return;

      const bounds = getWidgetBounds(widget);
      const initialGrid = widget.grid
        ? clampPosition(widget.grid, bounds, totalColumns)
        : sizeToDefaultGrid(widget, totalColumns);

      const handleEl = e.currentTarget;
      try {
        handleEl.setPointerCapture(e.pointerId);
      } catch {
        // Browser fallback handled by window listeners
      }

      const containerRect = containerRef.current?.getBoundingClientRect();
      const containerWidth = containerRect && containerRect.width > 0 ? containerRect.width : 1200;

      sessionRef.current = {
        pointerId: e.pointerId,
        handleEl,
        widgetId,
        axis,
        startX: e.clientX,
        startY: e.clientY,
        containerWidth,
        initialGrid,
        bounds,
        activated: false,
        currentSnapped: { w: initialGrid.w, h: initialGrid.h },
        captureReleased: false,
      };
    },
    [containerRef, enabled, totalColumns],
  );

  const handleKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>, widgetId: string, axis: ResizeAxis) => {
      if (!enabled || (typeof window !== 'undefined' && window.innerWidth <= 900)) return;
      // Do not accept keyboard resize while a pointer drag is active
      if (sessionRef.current !== null) return;

      // Space and Enter activate the button and immediately flush pending keyboard commit
      // e.preventDefault() prevents default page scrolling on Space and native button/form actions
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flushPendingKeyboardCommit();
        return;
      }

      if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        return;
      }

      isKeyboardCancelledRef.current = false;

      // Accumulate steps: calculate against pending layout if one exists from rapid keystrokes, otherwise current widgets
      const baseWidgets =
        pendingCommitWidgetsRef.current ??
        lastCommittedWidgetsRef.current ??
        widgetsRef.current;
      const widget = baseWidgets.find((w) => w.id === widgetId);
      if (!widget) return;

      const bounds = getWidgetBounds(widget);
      const initialGrid = widget.grid
        ? clampPosition(widget.grid, bounds, totalColumns)
        : sizeToDefaultGrid(widget, totalColumns);

      const step = calculateKeyboardStep(initialGrid, e.key, axis, bounds, totalColumns);
      if (step.changed) {
        e.preventDefault();
        const targetDims: { w?: number; h?: number } =
          axis === 'horizontal'
            ? { w: step.w }
            : axis === 'vertical'
              ? { h: step.h }
              : { w: step.w, h: step.h };

        const nextWidgets = calculateResizePreview(baseWidgets, widgetId, targetDims, totalColumns);
        pendingCommitWidgetsRef.current = nextWidgets;
        setPreviewWidgetsState(nextWidgets);

        if (keyboardDebounceTimerRef.current) {
          clearTimeout(keyboardDebounceTimerRef.current);
        }
        keyboardDebounceTimerRef.current = setTimeout(() => {
          flushPendingKeyboardCommit();
        }, 350);
      } else {
        e.preventDefault();
      }
    },
    [enabled, flushPendingKeyboardCommit, totalColumns],
  );

  const resizeHandleProps = useCallback(
    (widgetId: string, axis: ResizeAxis): ResizeHandleProps => {
      const currentWidgets =
        pendingCommitWidgetsRef.current ??
        previewRef.current ??
        lastCommittedWidgetsRef.current ??
        widgetsRef.current;
      const widget = currentWidgets.find((w) => w.id === widgetId);
      const widgetTitle = widget ? (WIDGET_META[widget.type]?.title ?? widget.id) : undefined;
      const bounds = widget ? getWidgetBounds(widget) : { minW: 1, maxW: 12, minH: 1, maxH: 24, defaultW: 6, defaultH: 5 };
      const currentGrid = widget?.grid ?? (widget ? sizeToDefaultGrid(widget, totalColumns) : { w: 6, h: 5, x: 0, y: 0 });
      const ariaProps = buildResizeHandleAriaProps(axis, currentGrid, bounds, widgetTitle, totalColumns);

      return {
        onPointerDown: (e: ReactPointerEvent<HTMLElement>) => handlePointerDown(e, widgetId, axis),
        onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => handleKeyDown(e, widgetId, axis),
        onBlur: () => flushPendingKeyboardCommit(),
        style: {
          touchAction: 'none',
          cursor: getResizeHandleCursor(axis),
          userSelect: 'none',
        },
        tabIndex: enabled ? 0 : -1,
        'aria-disabled': enabled ? undefined : true,
        'data-resize-axis': axis,
        'data-widget-id': widgetId,
        ...ariaProps,
      };
    },
    [enabled, flushPendingKeyboardCommit, handleKeyDown, handlePointerDown, totalColumns],
  );

  return {
    isResizing,
    resizingId,
    hasPreview: previewWidgetsState !== null,
    previewWidgets: previewWidgetsState ?? widgets,
    resizeHandleProps,
    cancelResize,
  };
}
