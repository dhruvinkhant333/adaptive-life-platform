import type { WidgetConfig, WidgetGrid, WidgetType } from '../../data/schemas';
import { WIDGET_META } from '../../data/widgets';
import {
  clampPosition,
  compactLayout,
  getWidgetBounds,
  GRID_COLUMNS,
  normalizeLayoutWidgets,
  resolveCollisions,
  SIZE_GRID_DIMENSIONS,
} from '../../utils/layoutEngine';

export interface AddWidgetOptions {
  grid?: WidgetGrid;
  options?: Record<string, string | number | boolean>;
  id?: string;
}

export const addWidget = (
  ws: WidgetConfig[],
  type: WidgetType,
  gridOrOptions?: WidgetGrid | AddWidgetOptions,
  maybeOptions?: Record<string, string | number | boolean>,
): WidgetConfig[] => {
  const meta = WIDGET_META[type];
  const allowMultiple = meta?.allowMultiple ?? false;

  let grid: WidgetGrid | undefined;
  let options: Record<string, string | number | boolean> = {};
  let customId: string | undefined;

  if (gridOrOptions) {
    if ('x' in gridOrOptions && 'y' in gridOrOptions) {
      grid = gridOrOptions as WidgetGrid;
      options = maybeOptions || {};
    } else {
      const opts = gridOrOptions as AddWidgetOptions;
      grid = opts.grid;
      options = opts.options || {};
      customId = opts.id;
    }
  }

  if (!allowMultiple) {
    if (ws.some((x) => x.type === type)) return ws;
  } else {
    if (options.noteId && ws.some((x) => x.options?.noteId === options.noteId)) {
      return ws;
    }
  }

  const id = customId || (allowMultiple ? `w_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` : type);
  const size = meta?.defaultSize ?? 'md';

  return [
    ...ws,
    {
      id,
      type,
      size,
      ...(grid ? { grid } : {}),
      options,
    },
  ];
};

export const removeWidget = (ws: WidgetConfig[], id: string): WidgetConfig[] => ws.filter((x) => x.id !== id);

export function moveWidget(ws: WidgetConfig[], id: string, delta: -1 | 1): WidgetConfig[] {
  const i = ws.findIndex((x) => x.id === id), j = i + delta;
  if (i < 0 || j < 0 || j >= ws.length) return ws;

  // If any widget is missing grid coordinates, normalize positions first to synchronize array and visual order
  const base = ws.some((w) => !w.grid) ? normalizeLayoutWidgets(ws) : ws;

  const next = [...base];
  const itemI = { ...next[i] };
  const itemJ = { ...next[j] };

  if (itemI.grid && itemJ.grid) {
    const posI = { x: itemI.grid.x, y: itemI.grid.y };
    const posJ = { x: itemJ.grid.x, y: itemJ.grid.y };

    const boundsI = getWidgetBounds(itemI);
    const boundsJ = getWidgetBounds(itemJ);

    itemI.grid = clampPosition({ ...itemI.grid, x: posJ.x, y: posJ.y }, boundsI, GRID_COLUMNS);
    itemJ.grid = clampPosition({ ...itemJ.grid, x: posI.x, y: posI.y }, boundsJ, GRID_COLUMNS);
  }

  next[i] = itemJ;
  next[j] = itemI;

  const resolved = resolveCollisions(next, itemI.id, GRID_COLUMNS);
  return compactLayout(resolved, { totalColumns: GRID_COLUMNS, preserveWhitespace: true });
}

export function resizeWidget(ws: WidgetConfig[], id: string, size: WidgetConfig['size']): WidgetConfig[] {
  const std = SIZE_GRID_DIMENSIONS[size];
  const updated = ws.map((x) => {
    if (x.id !== id) return x;

    const nextOptions = { ...x.options };
    delete nextOptions.customDimensions;

    const bounds = getWidgetBounds(x);
    const clampedGrid = x.grid
      ? clampPosition(
          {
            ...x.grid,
            w: std.w,
            h: std.h,
          },
          bounds,
          GRID_COLUMNS,
        )
      : undefined;

    return {
      ...x,
      size,
      grid: clampedGrid,
      options: nextOptions,
    };
  });

  const target = updated.find((w) => w.id === id);
  if (target?.grid) {
    const resolved = resolveCollisions(updated, id, GRID_COLUMNS);
    return compactLayout(resolved, { pinnedId: id, totalColumns: GRID_COLUMNS, preserveWhitespace: true });
  }

  return updated;
}

export const setWidgetOption = (ws: WidgetConfig[], id: string, key: string, value: string | number | boolean): WidgetConfig[] =>
  ws.map((x) => (x.id === id ? { ...x, options: { ...x.options, [key]: value } } : x));

export const availableWidgets = (ws: WidgetConfig[]): WidgetType[] => {
  return (Object.keys(WIDGET_META) as WidgetType[]).filter(
    (t) => {
      const meta = WIDGET_META[t];
      if (!meta?.isFunctional) return false;
      if (meta.allowMultiple) return false;
      return !ws.some((x) => x.type === t);
    },
  );
};
