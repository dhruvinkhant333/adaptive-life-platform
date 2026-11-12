import type { WidgetConfig, WidgetGrid } from '../data/schemas';
import { WIDGET_META, type WidgetGridBounds } from '../data/widgets';

export const GRID_COLUMNS = 12;
export const TABLET_COLUMNS = 6;
export const MOBILE_COLUMNS = 1;

/** Standard grid dimensions derived from the discrete size enum. */
export const SIZE_GRID_DIMENSIONS: Record<WidgetConfig['size'], { w: number; h: number }> = {
  sm: { w: 4, h: 4 },
  md: { w: 6, h: 5 },
  lg: { w: 12, h: 6 },
};

/** Checks whether two widget grid rectangles intersect. */
export function widgetsOverlap(a: WidgetGrid, b: WidgetGrid): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Returns the widget-specific grid bounds from metadata or fallback defaults. */
export function getWidgetBounds(widget: WidgetConfig): WidgetGridBounds {
  const meta = WIDGET_META[widget.type];
  if (meta) {
    return {
      minW: meta.minW,
      minH: meta.minH,
      maxW: meta.maxW,
      maxH: meta.maxH,
      defaultW: meta.defaultW,
      defaultH: meta.defaultH,
    };
  }
  return { minW: 2, minH: 2, maxW: 12, maxH: 16, defaultW: 6, defaultH: 5 };
}

/** Clamps grid coordinates and dimensions within strict integer grid boundaries. */
export function clampPosition(
  grid: Partial<WidgetGrid>,
  bounds?: Partial<WidgetGridBounds>,
  totalColumns: number = GRID_COLUMNS,
): WidgetGrid {
  // Proportional scale factor for responsive grids narrower than canonical desktop 12-col
  const scaleRatio = totalColumns < GRID_COLUMNS ? totalColumns / GRID_COLUMNS : 1;

  // Effective minW scaled for target grid columns, strictly clamped between 1 and totalColumns
  const rawMinW = bounds?.minW ?? 1;
  const scaledMinW = Math.round(rawMinW * scaleRatio);
  const minW = Math.max(1, Math.min(totalColumns, scaledMinW));

  // Effective maxW clamped between minW and totalColumns
  const rawMaxW = bounds?.maxW ?? totalColumns;
  const scaledMaxW = Math.round(rawMaxW * scaleRatio);
  const maxW = Math.max(minW, Math.min(totalColumns, Math.max(minW, scaledMaxW)));

  const rawW = grid.w ?? bounds?.defaultW ?? 6;
  const w = Math.max(minW, Math.min(maxW, Math.round(rawW)));

  // Height constraints use row-height bounds, independent of column count
  const minH = Math.max(1, bounds?.minH ?? 1);
  const maxH = Math.max(minH, bounds?.maxH ?? 24);
  const rawH = grid.h ?? bounds?.defaultH ?? 4;
  const h = Math.max(minH, Math.min(maxH, Math.round(rawH)));

  const rawX = grid.x ?? 0;
  const maxX = Math.max(0, totalColumns - w);
  const x = Math.max(0, Math.min(maxX, Math.round(rawX)));

  const rawY = grid.y ?? 0;
  const y = Math.max(0, Math.round(rawY));

  return { x, y, w, h };
}

/** Computes default grid dimensions for a widget based on its size enum and widget metadata. */
export function sizeToDefaultGrid(widget: WidgetConfig, totalColumns: number = GRID_COLUMNS): WidgetGrid {
  const bounds = getWidgetBounds(widget);
  const standard = SIZE_GRID_DIMENSIONS[widget.size] ?? { w: 6, h: 5 };
  return clampPosition(
    {
      w: Math.min(totalColumns, standard.w),
      h: standard.h,
      x: 0,
      y: 0,
    },
    bounds,
    totalColumns,
  );
}

/** Finds the first non-overlapping position scanning rows from top-to-bottom, left-to-right. */
export function findFirstAvailablePosition(
  w: number,
  h: number,
  occupied: WidgetGrid[],
  totalColumns: number = GRID_COLUMNS,
  startY: number = 0,
): { x: number; y: number } {
  let y = Math.max(0, startY);
  const maxX = totalColumns - w;

  while (true) {
    for (let x = 0; x <= maxX; x++) {
      const candidate: WidgetGrid = { x, y, w, h };
      const hasCollision = occupied.some((other) => widgetsOverlap(candidate, other));
      if (!hasCollision) {
        return { x, y };
      }
    }
    y++;
  }
}

/**
 * Resolves collisions by pushing colliding widgets downward (gravity cascade).
 * If movedWidgetId is provided, that widget is considered the active anchor.
 * Widget identities, types, options, and array order are strictly preserved.
 */
export function resolveCollisions(
  widgets: WidgetConfig[],
  movedWidgetId?: string,
  totalColumns: number = GRID_COLUMNS,
): WidgetConfig[] {
  if (widgets.length <= 1) return [...widgets];

  const result: WidgetConfig[] = widgets.map((w) => ({
    ...w,
    grid: w.grid ? clampPosition(w.grid, getWidgetBounds(w), totalColumns) : sizeToDefaultGrid(w, totalColumns),
  }));

  // Identify active anchor widget (if any)
  const anchorIndex = movedWidgetId ? result.findIndex((w) => w.id === movedWidgetId) : -1;
  const placed: WidgetConfig[] = [];

  if (anchorIndex >= 0) {
    placed.push(result[anchorIndex]);
  }

  // Determine processing order: anchors first, then by visual reading order (y ascending, then x)
  const remaining = result.filter((w) => w.id !== movedWidgetId);
  remaining.sort((a, b) => (a.grid!.y - b.grid!.y) || (a.grid!.x - b.grid!.x));

  for (const current of remaining) {
    let candidate = current.grid!;
    let collisionOccurred = true;

    while (collisionOccurred) {
      collisionOccurred = false;
      for (const existing of placed) {
        if (widgetsOverlap(candidate, existing.grid!)) {
          // Push candidate below the existing widget
          candidate = {
            ...candidate,
            y: existing.grid!.y + existing.grid!.h,
          };
          collisionOccurred = true;
          break; // re-check against all placed widgets from the new Y
        }
      }
    }

    current.grid = candidate;
    placed.push(current);
  }

  // Restore the original array order
  const resultMap = new Map(result.map((w) => [w.id, w]));
  return widgets.map((orig) => resultMap.get(orig.id)!);
}

/**
 * Applies vertical gravity compaction, pulling widgets upward toward y = 0
 * as far as possible without causing collisions or altering horizontal positions.
 */
export function compactLayout(
  widgets: WidgetConfig[],
  options?: { pinnedId?: string; totalColumns?: number },
): WidgetConfig[] {
  if (widgets.length === 0) return [];

  const totalCols = options?.totalColumns ?? GRID_COLUMNS;
  const working: WidgetConfig[] = widgets.map((w) => ({
    ...w,
    grid: w.grid ? clampPosition(w.grid, getWidgetBounds(w), totalCols) : sizeToDefaultGrid(w, totalCols),
  }));

  // Sort by Y ascending, then X ascending to compact from top to bottom
  const sorted = [...working].sort((a, b) => (a.grid!.y - b.grid!.y) || (a.grid!.x - b.grid!.x));
  const compactedPlaced: WidgetConfig[] = [];

  for (const widget of sorted) {
    const isPinned = options?.pinnedId === widget.id;

    // A widget cannot jump above any obstacle in the columns it spans
    const columnObstacles = compactedPlaced.filter(
      (other) => other.grid!.x < widget.grid!.x + widget.grid!.w && other.grid!.x + other.grid!.w > widget.grid!.x,
    );
    const minTargetY = columnObstacles.length > 0
      ? Math.max(...columnObstacles.map((o) => o.grid!.y + o.grid!.h))
      : 0;

    // When pinned, retain the intended Y coordinate unless it collides with an obstacle above.
    // Collision safety strictly takes priority over preserving an impossible overlapping position.
    let targetY = isPinned ? Math.max(widget.grid!.y, minTargetY) : minTargetY;

    while (targetY < widget.grid!.y) {
      const candidate: WidgetGrid = { ...widget.grid!, y: targetY };
      const hasCollision = compactedPlaced.some((other) => widgetsOverlap(candidate, other.grid!));
      if (!hasCollision) {
        break;
      }
      // Step to the next obstacle's bottom
      const colliding = compactedPlaced.filter((other) => widgetsOverlap(candidate, other.grid!));
      const nextY = Math.max(...colliding.map((o) => o.grid!.y + o.grid!.h));
      targetY = Math.max(targetY + 1, nextY);
    }

    widget.grid = { ...widget.grid!, y: targetY };
    compactedPlaced.push(widget);
  }

  // Re-map back to the original array ordering
  const map = new Map(working.map((w) => [w.id, w]));
  return widgets.map((orig) => map.get(orig.id)!);
}

/**
 * Normalizes and returns the canonical layout for persistence.
 * Canonical layouts preserve standard widget dimensions (e.g. medium widgets stay w: 6).
 * This canonical representation is what should be saved to IndexedDB persistence.
 */
export function deriveCanonicalLayout(widgets: WidgetConfig[]): WidgetConfig[] {
  return normalizeLayoutWidgets(widgets, { expandOrphans: false, totalColumns: GRID_COLUMNS });
}

/**
 * Derives the visual display projection for screen rendering.
 * - On Desktop: Applies automatic orphan expansion (a lone medium widget expands to w: 12 for display).
 * - On Tablet (6 cols): Adapts to 6 columns.
 * - On Mobile (1 col): Adapts to single-column vertical stack.
 * This display projection is strictly in-memory and must not overwrite canonical saved coordinates.
 */
export function deriveDisplayLayout(
  widgets: WidgetConfig[],
  columns: 12 | 6 | 1 = GRID_COLUMNS,
): WidgetConfig[] {
  if (columns === 12) {
    const canonical = deriveCanonicalLayout(widgets);
    return expandOrphanWidgets(canonical);
  }
  return deriveResponsiveLayout(widgets, columns);
}

/**
 * Expands lone medium widgets to fill their 12-column row in automatic layouts.
 * Preserves widgets with explicit custom dimensions or custom options.
 */
export function expandOrphanWidgets(widgets: WidgetConfig[]): WidgetConfig[] {
  return widgets.map((widget) => {
    if (!widget.grid) return widget;
    // Only expand medium widgets at the default left position (x: 0) that have not been customized
    const isMedium = widget.size === 'md' && widget.grid.w === 6 && widget.grid.x === 0;
    const hasCustomFlag = Boolean(widget.options?.customDimensions || widget.options?.customPosition);
    if (!isMedium || hasCustomFlag) {
      return widget;
    }

    // Check if any other widget shares the vertical row span [widget.y, widget.y + widget.h)
    const isAloneInRow = !widgets.some(
      (other) =>
        other.id !== widget.id &&
        other.grid &&
        other.grid.y < widget.grid!.y + widget.grid!.h &&
        other.grid.y + other.grid!.h > widget.grid!.y,
    );

    if (isAloneInRow) {
      return {
        ...widget,
        grid: {
          ...widget.grid,
          x: 0,
          w: 12,
        },
      };
    }
    return widget;
  });
}

/**
 * Normalizes an arbitrary widget list into a fully positioned, non-overlapping,
 * boundary-checked, and vertically compacted grid layout.
 *
 * Handles pure legacy layouts (sm/md/lg only) as well as mixed layouts.
 * Uses occupancy-aware placement to ensure legacy widgets never collide with
 * already positioned widgets.
 */
export function normalizeLayoutWidgets(
  widgets: WidgetConfig[],
  options?: { expandOrphans?: boolean; totalColumns?: number },
): WidgetConfig[] {
  if (widgets.length === 0) return [];

  const totalCols = options?.totalColumns ?? GRID_COLUMNS;
  const expandOrphans = options?.expandOrphans ?? false;

  // Separate positioned vs unpositioned (legacy) widgets
  const occupiedGrids: WidgetGrid[] = [];
  const placedWidgets: Map<string, WidgetConfig> = new Map();

  // 1. First pass: Register and clamp widgets that already have grid coordinates
  for (const widget of widgets) {
    if (widget.grid) {
      const bounds = getWidgetBounds(widget);
      // If a medium widget was automatically expanded to 12 but not manually customized,
      // restore its canonical width (6) so adding another widget allows both to reflow and share rows.
      const isAutoExpanded = widget.size === 'md' && widget.grid.w === 12 && !widget.options?.customDimensions;
      const effectiveGrid = isAutoExpanded
        ? { ...widget.grid, w: Math.min(totalCols, SIZE_GRID_DIMENSIONS.md.w) }
        : widget.grid;
      const clamped = clampPosition(effectiveGrid, bounds, totalCols);
      const positioned = { ...widget, grid: clamped };
      placedWidgets.set(widget.id, positioned);
      occupiedGrids.push(clamped);
    }
  }

  // 2. Resolve any internal overlaps among already positioned widgets
  if (occupiedGrids.length > 1) {
    const positionedList = widgets.filter((w) => placedWidgets.has(w.id)).map((w) => placedWidgets.get(w.id)!);
    const resolved = resolveCollisions(positionedList, undefined, totalCols);
    occupiedGrids.length = 0;
    for (const w of resolved) {
      placedWidgets.set(w.id, w);
      occupiedGrids.push(w.grid!);
    }
  }

  // 3. Second pass: Place unpositioned / legacy widgets using occupancy-aware placement
  for (const widget of widgets) {
    if (!placedWidgets.has(widget.id)) {
      const bounds = getWidgetBounds(widget);
      const defaultGrid = sizeToDefaultGrid(widget, totalCols);
      const position = findFirstAvailablePosition(defaultGrid.w, defaultGrid.h, occupiedGrids, totalCols);
      const placedGrid: WidgetGrid = {
        x: position.x,
        y: position.y,
        w: defaultGrid.w,
        h: defaultGrid.h,
      };
      const placedWidget: WidgetConfig = {
        ...widget,
        grid: clampPosition(placedGrid, bounds, totalCols),
      };
      placedWidgets.set(widget.id, placedWidget);
      occupiedGrids.push(placedWidget.grid!);
    }
  }

  // 4. Assemble the complete placed list in original order
  let assembled = widgets.map((w) => placedWidgets.get(w.id)!);

  // 5. Optional orphan expansion for automatic layouts
  if (expandOrphans) {
    assembled = expandOrphanWidgets(assembled);
  }

  // 6. Final vertical compaction to eliminate empty row gaps
  return compactLayout(assembled, { totalColumns: totalCols });
}

/**
 * Resizes a widget's grid dimensions while respecting widget-specific constraints,
 * updating the size enum accordingly, and resolving collisions.
 */
export function resizeWidgetGrid(
  widgets: WidgetConfig[],
  id: string,
  newDimensions: { w?: number; h?: number },
  totalColumns: number = GRID_COLUMNS,
): WidgetConfig[] {
  const index = widgets.findIndex((w) => w.id === id);
  if (index < 0) return [...widgets];

  const target = widgets[index];
  const bounds = getWidgetBounds(target);
  const currentGrid = target.grid ?? sizeToDefaultGrid(target, totalColumns);

  const rawW = newDimensions.w ?? currentGrid.w;
  const rawH = newDimensions.h ?? currentGrid.h;

  const clamped = clampPosition(
    {
      ...currentGrid,
      w: rawW,
      h: rawH,
    },
    bounds,
    totalColumns,
  );

  // Derive discrete size enum fallback from the resized width
  const nextSize: WidgetConfig['size'] = clamped.w >= 10 ? 'lg' : clamped.w <= 4 ? 'sm' : 'md';

  const updated: WidgetConfig = {
    ...target,
    size: nextSize,
    grid: clamped,
    options: {
      ...target.options,
      customDimensions: true,
    },
  };

  const nextWidgets = [...widgets];
  nextWidgets[index] = updated;

  const resolved = resolveCollisions(nextWidgets, id, totalColumns);
  return compactLayout(resolved, { pinnedId: id, totalColumns });
}

/**
 * Pure function deriving responsive layouts from canonical desktop layout coordinates.
 * - Desktop (12 columns): Canonical layout.
 * - Tablet (6 columns): 6-column proportional adaptation with occupancy compaction.
 * - Mobile (1 column): Single-column vertical stack in desktop reading order.
 */
export function deriveResponsiveLayout(
  widgets: WidgetConfig[],
  columns: 12 | 6 | 1 = GRID_COLUMNS,
): WidgetConfig[] {
  if (widgets.length === 0) return [];

  // Desktop (12 cols)
  if (columns === 12) {
    return normalizeLayoutWidgets(widgets, { totalColumns: 12 });
  }

  // Tablet (6 cols)
  if (columns === 6) {
    const canonical = normalizeLayoutWidgets(widgets, { totalColumns: 12 });
    // Scale desktop coordinates down to 6 columns: full-width (>=10) -> 6, half-width (6) -> 3, small (4) -> 2
    const adapted: WidgetConfig[] = canonical.map((widget) => {
      const g = widget.grid!;
      const tabletW = g.w >= 10 ? 6 : Math.max(2, Math.min(6, Math.round(g.w / 2)));
      const tabletX = Math.max(0, Math.min(6 - tabletW, Math.round(g.x / 2)));
      return {
        ...widget,
        grid: {
          x: tabletX,
          y: g.y,
          w: tabletW,
          h: g.h,
        },
      };
    });
    return normalizeLayoutWidgets(adapted, { totalColumns: 6 });
  }

  // Mobile (1 col)
  const canonical = normalizeLayoutWidgets(widgets, { totalColumns: 12 });
  // Sort in reading order (y * 12 + x)
  const sorted = [...canonical].sort((a, b) => {
    const aPos = (a.grid?.y ?? 0) * 12 + (a.grid?.x ?? 0);
    const bPos = (b.grid?.y ?? 0) * 12 + (b.grid?.x ?? 0);
    return aPos - bPos;
  });

  return sorted.map((widget, index) => ({
    ...widget,
    grid: {
      x: 0,
      y: index,
      w: 1,
      h: widget.grid?.h ?? 1,
    },
  }));
}

export interface SnapCoordinatesInput {
  pointerDeltaX: number;
  pointerDeltaY: number;
  initialGrid: WidgetGrid;
  containerWidth: number;
  rowPitch?: number;
  totalColumns?: number;
  gap?: number;
}

/**
 * Calculates snapped target grid coordinates (x, y) based on pointer delta and container geometry.
 */
export function calculateSnapCoordinates({
  pointerDeltaX,
  pointerDeltaY,
  initialGrid,
  containerWidth,
  rowPitch = 60,
  totalColumns = GRID_COLUMNS,
  gap = 12,
}: SnapCoordinatesInput): { x: number; y: number } {
  const colPitch = containerWidth > 0 ? (containerWidth + gap) / totalColumns : 1;
  const deltaCols = colPitch > 0 ? Math.round(pointerDeltaX / colPitch) : 0;
  const deltaRows = rowPitch > 0 ? Math.round(pointerDeltaY / rowPitch) : 0;

  const maxX = Math.max(0, totalColumns - initialGrid.w);
  const x = Math.max(0, Math.min(maxX, initialGrid.x + deltaCols));
  const y = Math.max(0, initialGrid.y + deltaRows);

  return { x, y };
}

/**
 * Computes a non-overlapping live preview layout during widget dragging.
 * Positions the dragged widget at the target coordinates (clamped to grid bounds),
 * cascades colliding widgets downward, and compacts remaining widgets upward.
 */
export function calculateDragPreview(
  widgets: WidgetConfig[],
  draggedId: string,
  targetGrid: { x: number; y: number },
  totalColumns: number = GRID_COLUMNS,
): WidgetConfig[] {
  const targetIndex = widgets.findIndex((w) => w.id === draggedId);
  if (targetIndex < 0) return [...widgets];

  const current = widgets[targetIndex];
  const bounds = getWidgetBounds(current);
  const currentGrid = current.grid ?? sizeToDefaultGrid(current, totalColumns);

  const proposedGrid: WidgetGrid = clampPosition(
    {
      ...currentGrid,
      x: targetGrid.x,
      y: targetGrid.y,
    },
    bounds,
    totalColumns,
  );

  const candidateWidgets = widgets.map((w) =>
    w.id === draggedId
      ? {
          ...w,
          grid: proposedGrid,
          options: { ...w.options, customPosition: true },
        }
      : w,
  );

  const resolved = resolveCollisions(candidateWidgets, draggedId, totalColumns);
  return compactLayout(resolved, { pinnedId: draggedId, totalColumns });
}
