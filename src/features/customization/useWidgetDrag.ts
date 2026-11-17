import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import type { WidgetConfig, WidgetGrid } from '../../data/schemas';
import {
  calculateDragPreview,
  calculateSnapCoordinates,
  GRID_COLUMNS,
} from '../../utils/layoutEngine';

export interface UseWidgetDragOptions {
  widgets: WidgetConfig[];
  onCommit: (widgets: WidgetConfig[]) => void;
  enabled?: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
  totalColumns?: number;
  rowPitch?: number;
  gap?: number;
}

export interface UseWidgetDragResult {
  isDragging: boolean;
  draggedId: string | null;
  dragOffset: { x: number; y: number };
  targetGrid: WidgetGrid | null;
  previewWidgets: WidgetConfig[];
  dragHandleProps: (widgetId: string) => {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
    style: CSSProperties;
    'aria-grabbed': boolean;
  };
  cardProps: (widget: WidgetConfig) => {
    style: CSSProperties;
    className: string;
  };
  cancelDrag: () => void;
}

interface ActiveDragSession {
  pointerId: number;
  handleEl: HTMLElement;
  widgetId: string;
  startX: number;
  startY: number;
  initialRect: { left: number; top: number; width: number; height: number };
  initialGrid: WidgetGrid;
  activated: boolean;
  currentSnapped: { x: number; y: number };
}

export function useWidgetDrag({
  widgets,
  onCommit,
  enabled = true,
  containerRef,
  totalColumns = GRID_COLUMNS,
  rowPitch = 60,
  gap = 12,
}: UseWidgetDragOptions): UseWidgetDragResult {
  const [isDragging, setIsDragging] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [targetGrid, setTargetGrid] = useState<WidgetGrid | null>(null);
  const [previewWidgetsState, setPreviewWidgetsState] = useState<WidgetConfig[] | null>(null);

  const sessionRef = useRef<ActiveDragSession | null>(null);
  const previewRef = useRef<WidgetConfig[] | null>(null);
  const widgetsRef = useRef(widgets);
  widgetsRef.current = widgets;
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  const cancelDrag = useCallback(() => {
    const session = sessionRef.current;
    if (session) {
      try {
        session.handleEl.releasePointerCapture(session.pointerId);
      } catch {
        // Ignored if capture already released
      }
    }
    sessionRef.current = null;
    previewRef.current = null;
    setIsDragging(false);
    setDraggedId(null);
    setTargetGrid(null);
    setDragOffset({ x: 0, y: 0 });
    setPreviewWidgetsState(null);
  }, []);

  // Cancel any active drag if editing is disabled
  useEffect(() => {
    if (!enabled && sessionRef.current) {
      cancelDrag();
    }
  }, [enabled, cancelDrag]);

  // Escape key and window blur cancellation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sessionRef.current) {
        cancelDrag();
      }
    };
    const onWindowBlur = () => {
      if (sessionRef.current) {
        cancelDrag();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [cancelDrag]);

  // Window listeners for pointer move, release, and cancellation
  useEffect(() => {
    const onWindowPointerMove = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      const deltaX = e.clientX - session.startX;
      const deltaY = e.clientY - session.startY;
      let forceUpdate = false;

      // 5px movement threshold to distinguish intentional drag from a click
      if (!session.activated) {
        if (Math.hypot(deltaX, deltaY) < 5) return;
        session.activated = true;
        setIsDragging(true);
        setDraggedId(session.widgetId);
        forceUpdate = true;
      }

      setDragOffset({ x: deltaX, y: deltaY });

      const containerRect = containerRef.current?.getBoundingClientRect();
      const containerWidth = containerRect ? containerRect.width : 1200;

      const snapped = calculateSnapCoordinates({
        pointerDeltaX: deltaX,
        pointerDeltaY: deltaY,
        initialGrid: session.initialGrid,
        containerWidth,
        rowPitch,
        totalColumns,
        gap,
      });

      if (forceUpdate || snapped.x !== session.currentSnapped.x || snapped.y !== session.currentSnapped.y) {
        session.currentSnapped = snapped;
        const preview = calculateDragPreview(widgetsRef.current, session.widgetId, snapped, totalColumns);
        previewRef.current = preview;
        setPreviewWidgetsState(preview);
        setTargetGrid({
          ...session.initialGrid,
          x: snapped.x,
          y: snapped.y,
        });
      }
    };

    const onWindowPointerUp = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      const finalPreview = previewRef.current;
      const wasActivated = session.activated;

      try {
        session.handleEl.releasePointerCapture(session.pointerId);
      } catch {
        // Ignored
      }
      sessionRef.current = null;
      previewRef.current = null;
      setIsDragging(false);
      setDraggedId(null);
      setTargetGrid(null);
      setDragOffset({ x: 0, y: 0 });
      setPreviewWidgetsState(null);

      if (wasActivated && finalPreview) {
        onCommitRef.current(finalPreview);
      }
    };

    const onWindowPointerCancel = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (!session) return;
      if (e.pointerId && session.pointerId && e.pointerId !== session.pointerId) return;
      cancelDrag();
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);

    return () => {
      cancelDrag();
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
    };
  }, [cancelDrag, containerRef, gap, rowPitch, totalColumns]);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>, widgetId: string) => {
      // Dragging disabled when not in edit mode or on narrow mobile/tablet viewport
      if (!enabled || (typeof window !== 'undefined' && window.innerWidth <= 900)) return;
      // Only primary mouse button or pen/touch button 0
      if (e.button !== 0) return;

      const target = e.target as HTMLElement;
      // Prevent accidental drag when clicking interactive elements
      if (target.closest('button:not(.widget-drag-handle), a, input, select, textarea, [data-no-drag]')) {
        return;
      }

      const widget = widgetsRef.current.find((w) => w.id === widgetId);
      if (!widget || !widget.grid) return;

      const handleEl = e.currentTarget;
      const cardEl = handleEl.closest('.widget-card') as HTMLElement | null;
      const cardRect = cardEl?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0, height: 0 };

      try {
        handleEl.setPointerCapture(e.pointerId);
      } catch {
        // Browser fallback handled by window listeners
      }

      sessionRef.current = {
        pointerId: e.pointerId,
        handleEl,
        widgetId,
        startX: e.clientX,
        startY: e.clientY,
        initialRect: {
          left: cardRect.left,
          top: cardRect.top,
          width: cardRect.width,
          height: cardRect.height,
        },
        initialGrid: { ...widget.grid },
        activated: false,
        currentSnapped: { x: widget.grid.x, y: widget.grid.y },
      };
    },
    [enabled],
  );

  const dragHandleProps = useCallback(
    (widgetId: string) => ({
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => handlePointerDown(e, widgetId),
      style: { touchAction: 'none' as const },
      'aria-grabbed': isDragging && draggedId === widgetId,
    }),
    [draggedId, handlePointerDown, isDragging],
  );

  const cardProps = useCallback(
    (widget: WidgetConfig) => {
      const isThisDragging = isDragging && draggedId === widget.id && Boolean(sessionRef.current?.initialRect);

      if (isThisDragging && sessionRef.current) {
        const { left, top, width, height } = sessionRef.current.initialRect;
        return {
          style: {
            position: 'fixed' as const,
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
            zIndex: 1000,
            pointerEvents: 'none' as const,
            boxShadow: '0 16px 36px rgba(0, 0, 0, 0.45)',
          },
          className: `widget-card span-${widget.size} is-dragging`,
        };
      }

      return {
        style: {
          '--col-start': (widget.grid?.x ?? 0) + 1,
          '--col-span': widget.grid?.w ?? 6,
          '--row-start': (widget.grid?.y ?? 0) + 1,
          '--row-span': widget.grid?.h ?? 5,
        } as CSSProperties,
        className: `widget-card span-${widget.size}`,
      };
    },
    [dragOffset, draggedId, isDragging],
  );

  return {
    isDragging,
    draggedId,
    dragOffset,
    targetGrid,
    previewWidgets: previewWidgetsState ?? widgets,
    dragHandleProps,
    cardProps,
    cancelDrag,
  };
}
