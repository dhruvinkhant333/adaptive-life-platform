import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from '../data/schemas';
import {
  areLayoutsEqual,
  createInitialHistoryState,
  recordHistorySnapshot,
  redoHistoryState,
  resetHistoryState,
  undoHistoryState,
} from '../features/customization/useLayoutHistory';

describe('useLayoutHistory — Layout structural equality & history engine', () => {
  const sampleLayoutA: WidgetConfig[] = [
    { id: 'welcome', type: 'welcome', size: 'lg', grid: { x: 0, y: 0, w: 7, h: 4 }, options: {} },
    { id: 'dailyPlan', type: 'dailyPlan', size: 'lg', grid: { x: 7, y: 0, w: 5, h: 8 }, options: {} },
  ];

  const sampleLayoutB: WidgetConfig[] = [
    { id: 'welcome', type: 'welcome', size: 'lg', grid: { x: 0, y: 0, w: 7, h: 4 }, options: {} },
    { id: 'dailyPlan', type: 'dailyPlan', size: 'lg', grid: { x: 7, y: 0, w: 5, h: 8 }, options: {} },
    { id: 'weekly', type: 'weekly', size: 'md', grid: { x: 0, y: 4, w: 6, h: 5 }, options: {} },
  ];

  describe('areLayoutsEqual', () => {
    it('returns true for identical references', () => {
      expect(areLayoutsEqual(sampleLayoutA, sampleLayoutA)).toBe(true);
    });

    it('returns true for structurally identical copies with different references', () => {
      const copy: WidgetConfig[] = JSON.parse(JSON.stringify(sampleLayoutA));
      expect(areLayoutsEqual(sampleLayoutA, copy)).toBe(true);
    });

    it('returns false when one is null or undefined', () => {
      expect(areLayoutsEqual(sampleLayoutA, null)).toBe(false);
      expect(areLayoutsEqual(undefined, sampleLayoutA)).toBe(false);
      expect(areLayoutsEqual(null, null)).toBe(true);
    });

    it('returns false when array lengths differ', () => {
      expect(areLayoutsEqual(sampleLayoutA, sampleLayoutB)).toBe(false);
    });

    it('returns false when widget IDs or types differ', () => {
      const modified: WidgetConfig[] = [
        { id: 'welcome_diff', type: 'welcome', size: 'lg', grid: { x: 0, y: 0, w: 7, h: 4 }, options: {} },
        sampleLayoutA[1],
      ];
      expect(areLayoutsEqual(sampleLayoutA, modified)).toBe(false);
    });

    it('returns false when sizes differ', () => {
      const modified: WidgetConfig[] = [
        { ...sampleLayoutA[0], size: 'md' },
        sampleLayoutA[1],
      ];
      expect(areLayoutsEqual(sampleLayoutA, modified)).toBe(false);
    });

    it('returns false when grid coordinates differ', () => {
      const movedX: WidgetConfig[] = [
        { ...sampleLayoutA[0], grid: { x: 1, y: 0, w: 7, h: 4 } },
        sampleLayoutA[1],
      ];
      expect(areLayoutsEqual(sampleLayoutA, movedX)).toBe(false);

      const resizedH: WidgetConfig[] = [
        { ...sampleLayoutA[0], grid: { x: 0, y: 0, w: 7, h: 5 } },
        sampleLayoutA[1],
      ];
      expect(areLayoutsEqual(sampleLayoutA, resizedH)).toBe(false);
    });

    it('returns false when grid presence differs', () => {
      const noGrid: WidgetConfig[] = [
        { ...sampleLayoutA[0], grid: undefined },
        sampleLayoutA[1],
      ];
      expect(areLayoutsEqual(sampleLayoutA, noGrid)).toBe(false);
    });

    it('detects option differences correctly', () => {
      const withOptions: WidgetConfig[] = [
        { ...sampleLayoutA[0], options: { noteId: 'note-123' } },
        sampleLayoutA[1],
      ];
      expect(areLayoutsEqual(sampleLayoutA, withOptions)).toBe(false);

      const withDiffOptions: WidgetConfig[] = [
        { ...sampleLayoutA[0], options: { noteId: 'note-999' } },
        sampleLayoutA[1],
      ];
      expect(areLayoutsEqual(withOptions, withDiffOptions)).toBe(false);

      const withIdenticalOptions: WidgetConfig[] = [
        { ...sampleLayoutA[0], options: { noteId: 'note-123' } },
        sampleLayoutA[1],
      ];
      expect(areLayoutsEqual(withOptions, withIdenticalOptions)).toBe(true);
    });
  });

  describe('History State Machine (record, undo, redo, bound)', () => {
    it('creates initial state with empty past, empty future, and canonical present', () => {
      const state = createInitialHistoryState(sampleLayoutA, 30);
      expect(state.past).toHaveLength(0);
      expect(state.future).toHaveLength(0);
      expect(state.maxHistory).toBe(30);
      expect(state.present).toHaveLength(sampleLayoutA.length);
    });

    it('ignores no-op snapshots when layout has not changed', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const unchanged = recordHistorySnapshot(initial, sampleLayoutA);
      expect(unchanged).toBe(initial); // Same reference returned
      expect(unchanged.past).toHaveLength(0);
    });

    it('records a new snapshot into past and updates present', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const afterAdd = recordHistorySnapshot(initial, sampleLayoutB);

      expect(afterAdd.past).toHaveLength(1);
      expect(afterAdd.past[0]).toHaveLength(sampleLayoutA.length);
      expect(afterAdd.present).toHaveLength(sampleLayoutB.length);
      expect(afterAdd.future).toHaveLength(0);
    });

    it('supports undoing a recorded step', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB);

      const { nextState: afterUndo, previousLayout } = undoHistoryState(step1);
      expect(previousLayout).not.toBeNull();
      expect(previousLayout).toHaveLength(sampleLayoutA.length);
      expect(afterUndo.past).toHaveLength(0);
      expect(afterUndo.future).toHaveLength(1);
      expect(afterUndo.present).toHaveLength(sampleLayoutA.length);
    });

    it('returns null on undo when past is empty', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const { nextState, previousLayout } = undoHistoryState(initial);
      expect(previousLayout).toBeNull();
      expect(nextState).toBe(initial);
    });

    it('supports redoing an undone step', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      const { nextState: afterUndo } = undoHistoryState(step1);

      const { nextState: afterRedo, nextLayout } = redoHistoryState(afterUndo);
      expect(nextLayout).not.toBeNull();
      expect(nextLayout).toHaveLength(sampleLayoutB.length);
      expect(afterRedo.past).toHaveLength(1);
      expect(afterRedo.future).toHaveLength(0);
      expect(afterRedo.present).toHaveLength(sampleLayoutB.length);
    });

    it('returns null on redo when future is empty', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const { nextState, nextLayout } = redoHistoryState(initial);
      expect(nextLayout).toBeNull();
      expect(nextState).toBe(initial);
    });

    it('discards redo future upon new modification (branching)', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      const { nextState: afterUndo } = undoHistoryState(step1);
      expect(afterUndo.future).toHaveLength(1);

      // Create a brand new layout C
      const sampleLayoutC: WidgetConfig[] = [
        ...sampleLayoutA,
        { id: 'focus', type: 'focus', size: 'md', grid: { x: 0, y: 4, w: 5, h: 4 }, options: {} },
      ];

      const branched = recordHistorySnapshot(afterUndo, sampleLayoutC);
      // Future should now be cleared
      expect(branched.future).toHaveLength(0);
      expect(branched.past).toHaveLength(1);
      expect(branched.past[0]).toHaveLength(sampleLayoutA.length);
      expect(branched.present.some((w) => w.id === 'focus')).toBe(true);
    });

    it('bounds history to maxHistory capacity', () => {
      const maxHistory = 4; // allows present + 3 in past
      let state = createInitialHistoryState(sampleLayoutA, maxHistory);

      for (let i = 1; i <= 6; i++) {
        const layout: WidgetConfig[] = [
          ...sampleLayoutA,
          { id: `widget-${i}`, type: 'weekly', size: 'md', grid: { x: 0, y: i * 4, w: 6, h: 4 }, options: {} },
        ];
        state = recordHistorySnapshot(state, layout);
      }

      // Past should be capped at maxHistory - 1 (3 entries), plus present = 4 total states
      expect(state.past).toHaveLength(3);
      expect(state.past.length + 1).toBe(maxHistory);
      // The oldest past snapshot should be widget-3, not widget-1
      expect(state.past[0].some((w) => w.id === 'widget-3')).toBe(true);
      expect(state.past[1].some((w) => w.id === 'widget-4')).toBe(true);
      expect(state.past[2].some((w) => w.id === 'widget-5')).toBe(true);
      expect(state.present.some((w) => w.id === 'widget-6')).toBe(true);
    });

    it('resets history to a single baseline snapshot', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      expect(step1.past).toHaveLength(1);

      const reset = resetHistoryState(step1, sampleLayoutA);
      expect(reset.past).toHaveLength(0);
      expect(reset.future).toHaveLength(0);
      expect(reset.present).toHaveLength(sampleLayoutA.length);
    });
  });
});
