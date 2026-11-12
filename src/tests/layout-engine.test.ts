import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import type { Layout, WidgetConfig, WidgetGrid } from '../data/schemas';
import { LayoutSchema, WidgetConfigSchema } from '../data/schemas';
import { BackupFileSchema, BackupImportFileSchema } from '../data/schemas/backup';
import { defaultWidgets } from '../data/presets';
import { WIDGET_META } from '../data/widgets';
import { loadPresetLayout, savePresetLayout } from '../features/customization/layoutService';
import {
  calculateDragPreview,
  calculateSnapCoordinates,
  clampPosition,
  compactLayout,
  deriveCanonicalLayout,
  deriveDisplayLayout,
  deriveResponsiveLayout,
  expandOrphanWidgets,
  findFirstAvailablePosition,
  getWidgetBounds,
  GRID_COLUMNS,
  normalizeLayoutWidgets,
  resizeWidgetGrid,
  resolveCollisions,
  widgetsOverlap,
} from '../utils/layoutEngine';

/** Deterministic pseudo-random number generator (Mulberry32) for reproducible property tests. */
function createPrng(seed: number = 0x414c50) {
  let s = seed >>> 0;
  return function nextFloat(): number {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Layout Engine — Data Model & Constraints', () => {
  it('validates integer coordinates and 12-column boundary in WidgetConfigSchema', () => {
    const valid: WidgetConfig = {
      id: 'w1',
      type: 'weekly',
      size: 'md',
      grid: { x: 0, y: 0, w: 6, h: 4 },
      options: {},
    };
    expect(WidgetConfigSchema.safeParse(valid).success).toBe(true);

    expect(WidgetConfigSchema.safeParse({ ...valid, grid: { x: -1, y: 0, w: 6, h: 4 } }).success).toBe(false);
    expect(WidgetConfigSchema.safeParse({ ...valid, grid: { x: 0, y: -1, w: 6, h: 4 } }).success).toBe(false);
    expect(WidgetConfigSchema.safeParse({ ...valid, grid: { x: 0, y: 0, w: 0, h: 4 } }).success).toBe(false);
    expect(WidgetConfigSchema.safeParse({ ...valid, grid: { x: 1.5, y: 0, w: 6, h: 4 } }).success).toBe(false);
    expect(WidgetConfigSchema.safeParse({ ...valid, grid: { x: 8, y: 0, w: 6, h: 4 } }).success).toBe(false);
    expect(WidgetConfigSchema.safeParse({ id: 'w2', type: 'weekly', size: 'md', options: {} }).success).toBe(true);
  });

  it('provides widget-specific minimum and maximum dimensions in metadata and getWidgetBounds', () => {
    for (const meta of Object.values(WIDGET_META)) {
      expect(meta.minW).toBeGreaterThanOrEqual(1);
      expect(meta.maxW).toBeLessThanOrEqual(12);
      expect(meta.minW).toBeLessThanOrEqual(meta.maxW);
      expect(meta.minH).toBeGreaterThanOrEqual(1);
      expect(meta.minH).toBeLessThanOrEqual(meta.maxH);
      expect(meta.defaultW).toBeGreaterThanOrEqual(meta.minW);
      expect(meta.defaultW).toBeLessThanOrEqual(meta.maxW);
      expect(meta.defaultH).toBeGreaterThanOrEqual(meta.minH);
      expect(meta.defaultH).toBeLessThanOrEqual(meta.maxH);
    }

    const weeklyBounds = getWidgetBounds({ id: 'w1', type: 'weekly', size: 'md', options: {} });
    expect(weeklyBounds.minW).toBe(WIDGET_META.weekly.minW);
    expect(weeklyBounds.maxW).toBe(WIDGET_META.weekly.maxW);
  });

  it('clamps coordinates and respects bounds in clampPosition for standard desktop', () => {
    const clampedNeg = clampPosition({ x: -5, y: -10, w: 6, h: 4 });
    expect(clampedNeg.x).toBe(0);
    expect(clampedNeg.y).toBe(0);

    const clampedWide = clampPosition({ x: 0, y: 0, w: 20, h: 4 });
    expect(clampedWide.w).toBe(12);

    const clampedOverflowX = clampPosition({ x: 10, y: 0, w: 6, h: 4 });
    expect(clampedOverflowX.w).toBe(6);
    expect(clampedOverflowX.x).toBe(6);

    const bounds = { minW: 4, maxW: 8, minH: 3, maxH: 6 };
    const bounded = clampPosition({ x: 0, y: 0, w: 2, h: 10 }, bounds);
    expect(bounded.w).toBe(4);
    expect(bounded.h).toBe(6);

    const floatClamped = clampPosition({ x: 2.7, y: 1.2, w: 4.8, h: 3.1 });
    expect(floatClamped.x).toBe(3);
    expect(floatClamped.y).toBe(1);
    expect(floatClamped.w).toBe(5);
    expect(floatClamped.h).toBe(3);
  });
});

// BUG-1 SPECIFIC REGRESSION TESTS
describe('BUG-1 Regression — Grid Boundary Clamping Across Column Counts', () => {
  const columnCounts = [1, 2, 4, 6, 12];

  it('guarantees x + w <= totalColumns for all column counts (1, 2, 4, 6, 12)', () => {
    for (const cols of columnCounts) {
      for (const meta of Object.values(WIDGET_META)) {
        const clamped = clampPosition({ x: 10, y: 5, w: 12, h: 6 }, meta, cols);
        expect(clamped.x).toBeGreaterThanOrEqual(0);
        expect(clamped.y).toBeGreaterThanOrEqual(0);
        expect(clamped.w).toBeGreaterThanOrEqual(1);
        expect(clamped.w).toBeLessThanOrEqual(cols);
        expect(clamped.x + clamped.w).toBeLessThanOrEqual(cols);
      }
    }
  });

  it('handles widget minimum width greater than available columns safely', () => {
    for (const cols of [1, 2, 4]) {
      const clamped = clampPosition({ w: 6, x: 0, y: 0 }, WIDGET_META.welcome, cols);
      expect(clamped.w).toBeLessThanOrEqual(cols);
      expect(clamped.x).toBe(0);
      expect(clamped.x + clamped.w).toBeLessThanOrEqual(cols);
    }
  });

  it('uses row-height bounds for height constraints independent of column counts', () => {
    const bounds = { minW: 4, maxW: 12, minH: 3, maxH: 8 };
    const clampedMobile = clampPosition({ w: 1, h: 2 }, bounds, 1);
    expect(clampedMobile.h).toBe(3);

    const clampedMobileTall = clampPosition({ w: 1, h: 20 }, bounds, 1);
    expect(clampedMobileTall.h).toBe(8);
  });

  it('handles invalid and extreme coordinates gracefully', () => {
    const extreme = clampPosition({ x: -999999, y: -999999, w: 999999, h: 999999 });
    expect(extreme.x).toBe(0);
    expect(extreme.y).toBe(0);
    expect(extreme.w).toBe(12);
    expect(extreme.x + extreme.w).toBe(12);
  });
});

// BUG-2 SPECIFIC REGRESSION TESTS
describe('BUG-2 Regression — Pinned Collision Handling in Compaction', () => {
  it('prevents a pinned widget from overlapping a preceding widget', () => {
    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 0, y: 2, w: 6, h: 4 }, options: {} },
    ];

    const compacted = compactLayout(widgets, { pinnedId: 'w2' });

    expect(compacted.find((w) => w.id === 'w1')!.grid).toEqual({ x: 0, y: 0, w: 6, h: 4 });
    const w2 = compacted.find((w) => w.id === 'w2')!;
    expect(w2.grid!.y).toBe(4);
    expect(widgetsOverlap(compacted[0].grid!, compacted[1].grid!)).toBe(false);
  });

  it('handles pinned widget colliding with multiple widgets', () => {
    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 0, y: 4, w: 6, h: 4 }, options: {} },
      { id: 'w3', type: 'habitConsistency', size: 'md', grid: { x: 0, y: 1, w: 6, h: 4 }, options: {} },
    ];

    const compacted = compactLayout(widgets, { pinnedId: 'w3' });

    for (let i = 0; i < compacted.length; i++) {
      for (let j = i + 1; j < compacted.length; j++) {
        expect(widgetsOverlap(compacted[i].grid!, compacted[j].grid!)).toBe(false);
      }
    }
  });

  it('preserves non-colliding pinned widgets at their intended coordinates', () => {
    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 0, y: 8, w: 6, h: 4 }, options: {} },
      { id: 'w3', type: 'habitConsistency', size: 'md', grid: { x: 0, y: 16, w: 6, h: 4 }, options: {} },
    ];

    const compacted = compactLayout(widgets, { pinnedId: 'w2' });

    expect(compacted.find((w) => w.id === 'w1')!.grid!.y).toBe(0);
    expect(compacted.find((w) => w.id === 'w2')!.grid!.y).toBe(8);
    expect(compacted.find((w) => w.id === 'w3')!.grid!.y).toBe(12);
  });
});

// ISSUE-3 SPECIFIC REGRESSION TESTS
describe('ISSUE-3 Regression — Orphan-Widget Expansion Lifecycle', () => {
  it('A: occupies full row in automatic presentation mode when one medium widget is present', () => {
    const singleWidget: WidgetConfig[] = [{ id: 'w1', type: 'weekly', size: 'md', options: {} }];
    const presentation = normalizeLayoutWidgets(singleWidget, { expandOrphans: true });
    expect(presentation[0].grid!.w).toBe(12);

    const directExpanded = expandOrphanWidgets(presentation);
    expect(directExpanded[0].grid!.w).toBe(12);
  });

  it('B: reflows back to standard medium width (w: 6) when a second widget is added', () => {
    const singleWidget: WidgetConfig[] = [{ id: 'w1', type: 'weekly', size: 'md', options: {} }];
    const presentation1 = normalizeLayoutWidgets(singleWidget, { expandOrphans: true });
    expect(presentation1[0].grid!.w).toBe(12);

    const twoWidgets: WidgetConfig[] = [
      presentation1[0],
      { id: 'w2', type: 'projectOverview', size: 'md', options: {} },
    ];
    const presentation2 = normalizeLayoutWidgets(twoWidgets, { expandOrphans: true });

    const w1 = presentation2.find((w) => w.id === 'w1')!;
    const w2 = presentation2.find((w) => w.id === 'w2')!;
    expect(w1.grid!.w).toBe(6);
    expect(w2.grid!.w).toBe(6);
    expect(w1.grid!.y).toBe(0);
    expect(w2.grid!.y).toBe(0);
    expect(w1.grid!.x).toBe(0);
    expect(w2.grid!.x).toBe(6);
    expect(widgetsOverlap(w1.grid!, w2.grid!)).toBe(false);
  });

  it('C: preserves explicit custom dimensions and does not auto-resize them', () => {
    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 8, h: 5 }, options: { customDimensions: true } },
    ];
    const presentation = normalizeLayoutWidgets(widgets, { expandOrphans: true });
    expect(presentation[0].grid!.w).toBe(8);
    expect(presentation[0].grid!.h).toBe(5);
  });

  it('D: reflows back to full width when a widget is removed', () => {
    const twoWidgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', options: {} },
    ];
    const shared = normalizeLayoutWidgets(twoWidgets, { expandOrphans: true });
    expect(shared[0].grid!.w).toBe(6);
    expect(shared[1].grid!.w).toBe(6);

    const remaining = [shared[0]];
    const reExpanded = normalizeLayoutWidgets(remaining, { expandOrphans: true });
    expect(reExpanded[0].grid!.w).toBe(12);
  });

  it('E: repeated normalization produces stable, idempotent results', () => {
    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', options: {} },
      { id: 'w3', type: 'habitConsistency', size: 'md', options: {} },
    ];
    const pass1 = normalizeLayoutWidgets(widgets, { expandOrphans: true });
    const pass2 = normalizeLayoutWidgets(pass1, { expandOrphans: true });
    const pass3 = normalizeLayoutWidgets(pass2, { expandOrphans: true });

    expect(JSON.stringify(pass1)).toBe(JSON.stringify(pass2));
    expect(JSON.stringify(pass2)).toBe(JSON.stringify(pass3));
  });
});

// ISSUE-4 SPECIFIC REGRESSION TESTS
describe('ISSUE-4 Regression — Tablet Responsive Constraints (6 Columns)', () => {
  it('allows two half-width widgets to share a 6-column tablet row', () => {
    const desktopWidgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 6, y: 0, w: 6, h: 4 }, options: {} },
    ];

    const tablet = deriveResponsiveLayout(desktopWidgets, 6);

    const w1 = tablet.find((w) => w.id === 'w1')!;
    const w2 = tablet.find((w) => w.id === 'w2')!;

    expect(w1.grid!.w).toBe(3);
    expect(w2.grid!.w).toBe(3);
    expect(w1.grid!.y).toBe(0);
    expect(w2.grid!.y).toBe(0);
    expect(w1.grid!.x).toBe(0);
    expect(w2.grid!.x).toBe(3);
    expect(w1.grid!.x + w1.grid!.w).toBeLessThanOrEqual(6);
    expect(w2.grid!.x + w2.grid!.w).toBeLessThanOrEqual(6);
    expect(widgetsOverlap(w1.grid!, w2.grid!)).toBe(false);
  });

  it('guarantees no tablet grid overflow across all preset layouts', () => {
    const presets = ['minimal', 'balanced', 'academic', 'analyst', 'rpg'] as const;
    for (const preset of presets) {
      const canonical = defaultWidgets(preset);
      const tablet = deriveResponsiveLayout(canonical, 6);

      for (const w of tablet) {
        expect(w.grid!.x).toBeGreaterThanOrEqual(0);
        expect(w.grid!.w).toBeGreaterThanOrEqual(1);
        expect(w.grid!.x + w.grid!.w).toBeLessThanOrEqual(6);
      }

      for (let i = 0; i < tablet.length; i++) {
        for (let j = i + 1; j < tablet.length; j++) {
          expect(widgetsOverlap(tablet[i].grid!, tablet[j].grid!)).toBe(false);
        }
      }
    }
  });

  it('retains single-column layout on mobile (1 col) and preserves desktop dimensions', () => {
    const desktopWidgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 6, y: 0, w: 6, h: 4 }, options: {} },
    ];

    const mobile = deriveResponsiveLayout(desktopWidgets, 1);
    expect(mobile[0].grid).toEqual({ x: 0, y: 0, w: 1, h: 4 });
    expect(mobile[1].grid).toEqual({ x: 0, y: 1, w: 1, h: 4 });

    expect(desktopWidgets[0].grid!.w).toBe(6);
    expect(desktopWidgets[1].grid!.w).toBe(6);
  });
});

// CORE LAYOUT ENGINE OPERATIONS (Collisions, Placement, Resizing)
describe('Layout Engine — Core Operations', () => {
  it('detects collisions and finds available space', () => {
    const a = { x: 0, y: 0, w: 6, h: 4 };
    const b = { x: 3, y: 2, w: 6, h: 4 };
    expect(widgetsOverlap(a, b)).toBe(true);

    const occupied: WidgetGrid[] = [
      { x: 0, y: 0, w: 6, h: 4 },
      { x: 6, y: 0, w: 6, h: 4 },
    ];
    const pos = findFirstAvailablePosition(4, 4, occupied);
    expect(pos).toEqual({ x: 0, y: 4 });
  });

  it('resolves collisions cascading downwards with resolveCollisions', () => {
    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
    ];
    const resolved = resolveCollisions(widgets, 'w2');
    expect(resolved.find((w) => w.id === 'w2')!.grid!.y).toBe(0);
    expect(resolved.find((w) => w.id === 'w1')!.grid!.y).toBe(4);
  });

  it('resizes widgets respecting constraints in resizeWidgetGrid', () => {
    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'focus', size: 'sm', grid: { x: 0, y: 0, w: 4, h: 4 }, options: {} },
    ];
    const resized = resizeWidgetGrid(widgets, 'w1', { w: 10, h: 6 });
    expect(resized[0].grid!.w).toBeLessThanOrEqual(WIDGET_META.focus.maxW);
    expect(resized[0].options.customDimensions).toBe(true);
  });
});

// TASK 5: STRENGTHENED GEOMETRY PROPERTY TESTS (100 REPRODUCIBLE RUNS)
describe('Strengthened Geometry Property Tests (100 PRNG Runs, Seed: 0x414c50)', () => {
  it('strictly validates all invariants across 100 pseudo-random generated layouts', () => {
    const prng = createPrng(0x414c50);
    const types = Object.keys(WIDGET_META) as (keyof typeof WIDGET_META)[];
    const sizes: WidgetConfig['size'][] = ['sm', 'md', 'lg'];

    for (let run = 1; run <= 100; run++) {
      const count = 1 + Math.floor(prng() * 10);
      const widgets: WidgetConfig[] = [];
      const seenIds = new Set<string>();

      for (let i = 0; i < count; i++) {
        const id = `widget_${run}_${i}`;
        seenIds.add(id);
        const type = types[Math.floor(prng() * types.length)];
        const size = sizes[Math.floor(prng() * sizes.length)];
        const hasGrid = prng() > 0.4;

        widgets.push({
          id,
          type,
          size,
          ...(hasGrid
            ? {
                grid: {
                  x: Math.floor(prng() * 12),
                  y: Math.floor(prng() * 30),
                  w: 1 + Math.floor(prng() * 12),
                  h: 1 + Math.floor(prng() * 8),
                },
              }
            : {}),
          options: {},
        });
      }

      const normalized = normalizeLayoutWidgets(widgets);

      // 1. Every original widget ID appears exactly once
      expect(normalized.length).toBe(count);
      const normalizedIds = new Set(normalized.map((w) => w.id));
      expect(normalizedIds.size).toBe(count);
      expect(normalizedIds).toEqual(seenIds);

      // 2. All coordinates are valid positive integers
      for (const w of normalized) {
        expect(Number.isInteger(w.grid!.x)).toBe(true);
        expect(Number.isInteger(w.grid!.y)).toBe(true);
        expect(Number.isInteger(w.grid!.w)).toBe(true);
        expect(Number.isInteger(w.grid!.h)).toBe(true);
        expect(w.grid!.x).toBeGreaterThanOrEqual(0);
        expect(w.grid!.y).toBeGreaterThanOrEqual(0);
        expect(w.grid!.w).toBeGreaterThanOrEqual(1);
        expect(w.grid!.h).toBeGreaterThanOrEqual(1);
        // 3. No widget exceeds target column boundary
        expect(w.grid!.x + w.grid!.w).toBeLessThanOrEqual(GRID_COLUMNS);
      }

      // 4. No widgets overlap
      for (let i = 0; i < normalized.length; i++) {
        for (let j = i + 1; j < normalized.length; j++) {
          const overlap = widgetsOverlap(normalized[i].grid!, normalized[j].grid!);
          expect(overlap).toBe(false);
        }
      }

      // 5. Deterministic and idempotent
      const pass2 = normalizeLayoutWidgets(normalized);
      expect(JSON.stringify(pass2)).toBe(JSON.stringify(normalized));
    }
  });
});

// TASK 6: COMPLETE BACKUP EXPORT & IMPORT VERIFICATION
describe('Backup Round-Trip Verification (Dexie v7 & Backup v7 Compatibility)', () => {
  it('round-trips backup export and import with legacy, modern, and mixed custom layouts', () => {
    const fullBackupPayload = {
      format: 'adaptive-life-platform-backup' as const,
      version: 7 as const,
      exportedAt: '2026-11-10T12:00:00.000Z',
      data: {
        tasks: [],
        projects: [],
        habits: [],
        habitLogs: [],
        habitSchedules: [],
        routines: [],
        routineItems: [],
        focusSessions: [],
        preferences: [
          {
            id: 'prefs',
            theme: 'dark' as const,
            accent: '#2dd4bf',
            density: 'comfortable' as const,
            fontScale: 1,
            reducedMotion: false,
            hiddenModules: [],
            preset: 'balanced' as const,
            showCompletedTasks: false,
            showCompletedByContext: {},
            todayFocus: null,
          },
        ],
        layouts: [
          // 1. Legacy preset layout (no grid coordinates)
          {
            id: 'preset:minimal',
            name: 'Minimal',
            presetKey: 'minimal' as const,
            widgets: [
              { id: 'welcome', type: 'welcome' as const, size: 'lg' as const, options: {} },
              { id: 'habits', type: 'habits' as const, size: 'sm' as const, options: {} },
            ],
            updatedAt: 1700000000000,
          },
          // 2. Modern preset layout (with grid coordinates)
          {
            id: 'preset:balanced',
            name: 'Balanced',
            presetKey: 'balanced' as const,
            widgets: [
              { id: 'welcome', type: 'welcome' as const, size: 'lg' as const, grid: { x: 0, y: 0, w: 12, h: 5 }, options: {} },
              { id: 'weekly', type: 'weekly' as const, size: 'md' as const, grid: { x: 0, y: 5, w: 6, h: 4 }, options: {} },
              { id: 'projectOverview', type: 'projectOverview' as const, size: 'md' as const, grid: { x: 6, y: 5, w: 6, h: 5 }, options: {} },
            ],
            updatedAt: 1700000001000,
          },
          // 3. Saved personal layout with custom dimensions
          {
            id: 'custom:desk-setup-1',
            name: 'Focus Workspace',
            presetKey: null,
            widgets: [
              {
                id: 'focus',
                type: 'focus' as const,
                size: 'sm' as const,
                grid: { x: 0, y: 0, w: 4, h: 5 },
                options: { customDimensions: true },
              },
              {
                id: 'weekly',
                type: 'weekly' as const,
                size: 'lg' as const,
                grid: { x: 4, y: 0, w: 8, h: 5 },
                options: { customDimensions: true },
              },
            ],
            updatedAt: 1700000002000,
          },
        ],
        personalEvents: [],
      },
    };

    // 1. Export serialization & schema validation
    const exportedJson = JSON.stringify(fullBackupPayload);
    const parsedExport = BackupFileSchema.parse(JSON.parse(exportedJson));
    expect(parsedExport.version).toBe(7);
    expect(parsedExport.data.layouts.length).toBe(3);

    // 2. Import validation
    const parsedImport = BackupImportFileSchema.parse(JSON.parse(exportedJson));
    expect(parsedImport.version).toBe(7);

    // 3. Verify LayoutSchema roundtrip
    for (const layout of parsedImport.data.layouts) {
      const parsedLayout: Layout = LayoutSchema.parse(layout);
      expect(parsedLayout.id).toBe(layout.id);
    }

    // 4. Verify each layout preserved its exact data and structure
    const [legacyLayout, modernLayout, customLayout] = parsedImport.data.layouts;
    expect(legacyLayout.widgets[0].grid).toBeUndefined();
    expect(modernLayout.widgets[0].grid).toEqual({ x: 0, y: 0, w: 12, h: 5 });
    expect(customLayout.widgets[0].options.customDimensions).toBe(true);
    expect(customLayout.widgets[1].grid).toEqual({ x: 4, y: 0, w: 8, h: 5 });
  });

  it('exercises real Dexie repository backup export, preview, import, and re-export consistency', async () => {
    // Isolated real Dexie databases
    const sourceDb = new AppDB(`real-backup-source-${Math.random()}`);
    const source = createRepositories(sourceDb);

    // Verify Dexie database version is 7
    expect(sourceDb.verno).toBe(7);

    // 1. Save legacy layout without grid coordinates
    await source.layouts.save({
      id: 'preset:minimal',
      name: 'Minimal',
      presetKey: 'minimal',
      widgets: [
        { id: 'welcome', type: 'welcome', size: 'lg', options: {} },
        { id: 'habits', type: 'habits', size: 'sm', options: {} },
      ],
      updatedAt: 1700000000000,
    });

    // 2. Save modern layout with grid coordinates
    await source.layouts.save({
      id: 'preset:balanced',
      name: 'Balanced',
      presetKey: 'balanced',
      widgets: [
        { id: 'welcome', type: 'welcome', size: 'lg', grid: { x: 0, y: 0, w: 12, h: 5 }, options: {} },
        { id: 'weekly', type: 'weekly', size: 'md', grid: { x: 0, y: 5, w: 6, h: 4 }, options: {} },
        { id: 'projectOverview', type: 'projectOverview', size: 'md', grid: { x: 6, y: 5, w: 6, h: 5 }, options: {} },
      ],
      updatedAt: 1700000001000,
    });

    // 3. Save custom layout with custom dimensions
    await source.layouts.save({
      id: 'custom:workspace-1',
      name: 'Focus Workspace',
      presetKey: null,
      widgets: [
        { id: 'focus', type: 'focus', size: 'sm', grid: { x: 0, y: 0, w: 4, h: 5 }, options: { customDimensions: true } },
        { id: 'weekly', type: 'weekly', size: 'lg', grid: { x: 4, y: 0, w: 8, h: 5 }, options: { customDimensions: true } },
      ],
      updatedAt: 1700000002000,
    });

    // 4. Real backup export
    const backup = await source.backup.exportData();
    expect(backup.version).toBe(7);
    expect(backup.data.layouts.length).toBe(3);

    // 5. Real target database import preview
    const targetDb = new AppDB(`real-backup-target-${Math.random()}`);
    const target = createRepositories(targetDb);
    expect(targetDb.verno).toBe(7);

    const preview = await target.backup.previewImport(backup);
    expect(preview.added.layouts).toBe(3);

    // 6. Real target database import
    const report = await target.backup.importData(backup);
    expect(report.added.layouts).toBe(3);

    // 7. Verify all restored records in target IndexedDB
    const restoredMinimal = await target.layouts.get('preset:minimal');
    expect(restoredMinimal).toBeDefined();
    expect(restoredMinimal!.widgets[0].grid).toBeUndefined();

    const restoredBalanced = await target.layouts.get('preset:balanced');
    expect(restoredBalanced).toBeDefined();
    expect(restoredBalanced!.widgets[0].grid).toEqual({ x: 0, y: 0, w: 12, h: 5 });

    const restoredCustom = await target.layouts.get('custom:workspace-1');
    expect(restoredCustom).toBeDefined();
    expect(restoredCustom!.widgets[0].options.customDimensions).toBe(true);
    expect(restoredCustom!.widgets[1].grid).toEqual({ x: 4, y: 0, w: 8, h: 5 });

    // 8. Re-export and verify consistency
    const reExported = await target.backup.exportData();
    expect(reExported.version).toBe(7);
    expect(reExported.data.layouts.length).toBe(3);
    expect(reExported.data.layouts.map((l) => l.id)).toEqual(backup.data.layouts.map((l) => l.id));
  });
});

describe('Automatic Expansion and Persistence Lifecycle Verification', () => {
  it('proves canonical vs display lifecycle across add, remove, and persistence', async () => {
    const { layouts } = createRepositories(new AppDB(`lifecycle-test-${Math.random()}`));

    // 1. A canonical medium widget has width 6
    const mediumWidget: WidgetConfig = { id: 'w1', type: 'weekly', size: 'md', options: {} };
    const canonicalSingle = deriveCanonicalLayout([mediumWidget]);
    expect(canonicalSingle[0].grid!.w).toBe(6);

    // 2. Its display projection expands it to width 12 when alone
    const displaySingle = deriveDisplayLayout(canonicalSingle, 12);
    expect(displaySingle[0].grid!.w).toBe(12);

    // 3. Adding another medium widget produces two width-6 widgets sharing row 0
    const secondWidget: WidgetConfig = { id: 'w2', type: 'projectOverview', size: 'md', options: {} };
    const canonicalTwo = deriveCanonicalLayout([...canonicalSingle, secondWidget]);
    expect(canonicalTwo[0].grid!.w).toBe(6);
    expect(canonicalTwo[1].grid!.w).toBe(6);
    const displayTwo = deriveDisplayLayout(canonicalTwo, 12);
    expect(displayTwo[0].grid!.w).toBe(6);
    expect(displayTwo[1].grid!.w).toBe(6);
    expect(displayTwo[0].grid!.y).toBe(0);
    expect(displayTwo[1].grid!.y).toBe(0);

    // 4. Saving and reloading preserves canonical dimensions (display expansion cannot reach IndexedDB)
    // Even if displaySingle (w: 12) is passed to savePresetLayout:
    await savePresetLayout(layouts, 'balanced', displaySingle);
    const reloaded = await loadPresetLayout(layouts, 'balanced');
    // Reloaded canonical widget in IndexedDB is strictly w: 6!
    expect(reloaded[0].grid!.w).toBe(6);

    // 5. Manually resized widgets retain their custom dimensions
    const customResized = resizeWidgetGrid(canonicalSingle, 'w1', { w: 8, h: 5 });
    expect(customResized[0].grid!.w).toBe(8);
    expect(customResized[0].options.customDimensions).toBe(true);
    await savePresetLayout(layouts, 'balanced', customResized);
    const reloadedCustom = await loadPresetLayout(layouts, 'balanced');
    expect(reloadedCustom[0].grid!.w).toBe(8);
    expect(reloadedCustom[0].options.customDimensions).toBe(true);

    // 6. Removing another widget does not silently overwrite custom dimensions
    const customWithOther = [...customResized, secondWidget];
    const normalizedCustom = deriveCanonicalLayout(customWithOther);
    expect(normalizedCustom[0].grid!.w).toBe(8); // w1 retains 8
    const withoutSecond = normalizedCustom.filter((w) => w.id !== 'w2');
    const displayAfterRemoval = deriveDisplayLayout(withoutSecond, 12);
    expect(displayAfterRemoval[0].grid!.w).toBe(8); // w1 still retains 8!
  });
});

describe('Phase 2A — Snapping Grid and Drag Preview Engine', () => {
  const containerWidth = 1200; // colPitch = (1200 + 12) / 12 = 101px; rowPitch = 60px

  describe('calculateSnapCoordinates', () => {
    const initialGrid: WidgetGrid = { x: 0, y: 0, w: 6, h: 4 };

    it('returns exact initial coordinates when pointer delta is zero', () => {
      const snapped = calculateSnapCoordinates({
        pointerDeltaX: 0,
        pointerDeltaY: 0,
        initialGrid,
        containerWidth,
      });
      expect(snapped).toEqual({ x: 0, y: 0 });
    });

    it('snaps right by one column when pointer delta reaches one column pitch', () => {
      const snapped = calculateSnapCoordinates({
        pointerDeltaX: 101,
        pointerDeltaY: 0,
        initialGrid,
        containerWidth,
      });
      expect(snapped).toEqual({ x: 1, y: 0 });
    });

    it('snaps down by one row when pointer delta reaches one row pitch', () => {
      const snapped = calculateSnapCoordinates({
        pointerDeltaX: 0,
        pointerDeltaY: 60,
        initialGrid,
        containerWidth,
      });
      expect(snapped).toEqual({ x: 0, y: 1 });
    });

    it('clamps horizontal position so x + w does not exceed totalColumns', () => {
      // initialGrid.w = 6, max allowed x is 12 - 6 = 6
      const snapped = calculateSnapCoordinates({
        pointerDeltaX: 2000,
        pointerDeltaY: 0,
        initialGrid,
        containerWidth,
      });
      expect(snapped.x).toBe(6);
      expect(snapped.x + initialGrid.w).toBe(12);
    });

    it('clamps negative deltas to 0 for both x and y', () => {
      const middleGrid: WidgetGrid = { x: 2, y: 3, w: 4, h: 4 };
      const snapped = calculateSnapCoordinates({
        pointerDeltaX: -500,
        pointerDeltaY: -500,
        initialGrid: middleGrid,
        containerWidth,
      });
      expect(snapped).toEqual({ x: 0, y: 0 });
    });
  });

  describe('calculateDragPreview', () => {
    const initialWidgets: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', grid: { x: 6, y: 0, w: 6, h: 5 }, options: {} },
    ];

    it('places dragged widget at target coordinates and does not overlap second widget', () => {
      // Drag w1 to (6, 0) where w2 currently sits
      const preview = calculateDragPreview(initialWidgets, 'w1', { x: 6, y: 0 });
      const w1 = preview.find((w) => w.id === 'w1')!;
      const w2 = preview.find((w) => w.id === 'w2')!;

      // w1 is pinned at the target
      expect(w1.grid).toMatchObject({ x: 6, y: 0, w: 6 });
      // w2 is pushed down below w1
      expect(w2.grid!.y).toBeGreaterThanOrEqual(w1.grid!.y + w1.grid!.h);
      expect(widgetsOverlap(w1.grid!, w2.grid!)).toBe(false);
    });

    it('preserves array order, widget IDs, types, and options', () => {
      const preview = calculateDragPreview(initialWidgets, 'w1', { x: 2, y: 1 });
      expect(preview.map((w) => w.id)).toEqual(['w1', 'w2']);
      expect(preview.map((w) => w.type)).toEqual(['weekly', 'projectOverview']);
      expect(preview.find((w) => w.id === 'w1')?.options.customPosition).toBe(true);
    });

    it('guarantees no overlaps across three widgets during complex drag', () => {
      const threeWidgets: WidgetConfig[] = [
        { id: 'a', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
        { id: 'b', type: 'projectOverview', size: 'md', grid: { x: 6, y: 0, w: 6, h: 4 }, options: {} },
        { id: 'c', type: 'habitConsistency', size: 'md', grid: { x: 0, y: 4, w: 6, h: 4 }, options: {} },
      ];

      // Drag 'c' up to (0, 0)
      const preview = calculateDragPreview(threeWidgets, 'c', { x: 0, y: 0 });
      const c = preview.find((w) => w.id === 'c')!;
      expect(c.grid!.x).toBe(0);
      expect(c.grid!.y).toBe(0);

      // Verify no overlaps in preview
      for (let i = 0; i < preview.length; i++) {
        for (let j = i + 1; j < preview.length; j++) {
          expect(widgetsOverlap(preview[i].grid!, preview[j].grid!)).toBe(false);
        }
      }
    });

    it('returns original list if draggedId does not exist', () => {
      const preview = calculateDragPreview(initialWidgets, 'unknown-id', { x: 3, y: 3 });
      expect(preview).toEqual(initialWidgets);
    });
  });
});
