import { describe, expect, it, vi, type Mock } from 'vitest';
import type { WidgetConfig } from '../data/schemas';
import {
  areLayoutsEqual,
  cloneHistoryState,
  createLayoutOperationQueue,
  commitLayoutTransactional,
  createInitialHistoryState,
  loadCustomLayoutTransactional,
  peekRedoState,
  peekUndoState,
  recordHistorySnapshot,
  redoHistoryState,
  redoLayoutTransactional,
  resetHistoryState,
  restoreDefaultsTransactional,
  undoHistoryState,
  undoLayoutTransactional,
  type LayoutHistoryState,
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

  const sampleLayoutC: WidgetConfig[] = [
    { id: 'welcome', type: 'welcome', size: 'lg', grid: { x: 0, y: 0, w: 7, h: 4 }, options: {} },
    { id: 'dailyPlan', type: 'dailyPlan', size: 'lg', grid: { x: 7, y: 0, w: 5, h: 8 }, options: {} },
    { id: 'focus', type: 'focus', size: 'md', grid: { x: 0, y: 4, w: 5, h: 4 }, options: {} },
  ];

  describe('serialized layout operations', () => {
    it('runs overlapping edits in order and lets each edit read the latest committed layout', async () => {
      const enqueue = createLayoutOperationQueue();
      let current = [...sampleLayoutA];
      let releaseFirst!: () => void;
      let markFirstStarted!: () => void;
      const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
      const firstStarted = new Promise<void>((resolve) => { markFirstStarted = resolve; });
      let secondStarted = false;

      const first = enqueue(async () => {
        markFirstStarted();
        const next = [...current, sampleLayoutB[2]];
        await firstGate;
        current = next;
      });
      await firstStarted;

      const second = enqueue(async () => {
        secondStarted = true;
        current = [...current, sampleLayoutC[2]];
      });

      expect(secondStarted).toBe(false);
      expect(current.map((widget) => widget.id)).toEqual(['welcome', 'dailyPlan']);

      releaseFirst();
      await Promise.all([first, second]);

      expect(current.map((widget) => widget.id)).toEqual(['welcome', 'dailyPlan', 'weekly', 'focus']);
    });

    it('continues processing queued operations after an earlier operation rejects', async () => {
      const enqueue = createLayoutOperationQueue();
      const first = enqueue(async () => { throw new Error('storage failed'); });
      let secondRan = false;
      const second = enqueue(async () => { secondRan = true; return 'recovered'; });

      await expect(first).rejects.toThrow('storage failed');
      await expect(second).resolves.toBe('recovered');
      expect(secondRan).toBe(true);
    });
  });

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

  describe('Peeking & Isolation (peekUndoState, peekRedoState, cloneHistoryState)', () => {
    it('peeks at undo layout without modifying history state', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      expect(peekUndoState(initial)).toBeNull();

      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      const peeked = peekUndoState(step1);
      expect(peeked).not.toBeNull();
      expect(peeked).toHaveLength(sampleLayoutA.length);
      expect(step1.past).toHaveLength(1); // Unchanged
      expect(step1.present).toHaveLength(sampleLayoutB.length); // Unchanged
    });

    it('peeks at redo layout without modifying history state', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      expect(peekRedoState(initial)).toBeNull();

      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      const { nextState: undone } = undoHistoryState(step1);

      const peeked = peekRedoState(undone);
      expect(peeked).not.toBeNull();
      expect(peeked).toHaveLength(sampleLayoutB.length);
      expect(undone.future).toHaveLength(1); // Unchanged
      expect(undone.present).toHaveLength(sampleLayoutA.length); // Unchanged
    });

    it('creates structurally isolated clones with cloneHistoryState', () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      const clone = cloneHistoryState(step1);

      expect(clone).not.toBe(step1);
      expect(clone.past).toHaveLength(step1.past.length);
      expect(clone.present).toHaveLength(step1.present.length);
      expect(areLayoutsEqual(clone.present, step1.present)).toBe(true);

      // Mutate clone present
      clone.present[0].id = 'mutated';
      expect(step1.present[0].id).toBe('welcome'); // Original remains unmutated
    });
  });

  describe('Transactional Layout Persistence & Rollback', () => {
    it('rolls back completely when data.setWidgets() rejects a normal layout change', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const failingPersist = vi.fn().mockRejectedValue(new Error('IndexedDB quota exceeded'));

      const result = await commitLayoutTransactional(initial, sampleLayoutB, failingPersist, true);

      expect(result.success).toBe(false);
      expect(result.error).toBeInstanceOf(Error);
      expect((result.error as Error).message).toBe('IndexedDB quota exceeded');
      // History state must remain exactly identical to initial
      expect(result.nextState.past).toHaveLength(0);
      expect(result.nextState.future).toHaveLength(0);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutA)).toBe(true);
    });

    it('advances history when data.setWidgets() succeeds for a normal layout change', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const successPersist = vi.fn().mockResolvedValue(undefined);

      const result = await commitLayoutTransactional(initial, sampleLayoutB, successPersist, true);

      expect(result.success).toBe(true);
      expect(successPersist).toHaveBeenCalledTimes(1);
      expect(result.nextState.past).toHaveLength(1);
      expect(result.nextState.future).toHaveLength(0);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutB)).toBe(true);
    });

    it('rolls back completely when persistence fails during Undo', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB); // past: [A], present: B
      const failingPersist = vi.fn().mockRejectedValue(new Error('Disk write error'));

      const result = await undoLayoutTransactional(step1, failingPersist);

      expect(result.success).toBe(false);
      expect(result.error).toBeInstanceOf(Error);
      // History state must remain untouched at step1
      expect(result.nextState.past).toHaveLength(1);
      expect(areLayoutsEqual(result.nextState.past[0], sampleLayoutA)).toBe(true);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutB)).toBe(true);
      expect(result.nextState.future).toHaveLength(0);
    });

    it('advances history when persistence succeeds during Undo', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB); // past: [A], present: B
      const successPersist = vi.fn().mockResolvedValue(undefined);

      const result = await undoLayoutTransactional(step1, successPersist);

      expect(result.success).toBe(true);
      expect(successPersist).toHaveBeenCalledTimes(1);
      // Undone: past empty, present is A, future has B
      expect(result.nextState.past).toHaveLength(0);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutA)).toBe(true);
      expect(result.nextState.future).toHaveLength(1);
      expect(areLayoutsEqual(result.nextState.future[0], sampleLayoutB)).toBe(true);
    });

    it('returns false on undo without persisting when past is empty', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const persist = vi.fn();

      const result = await undoLayoutTransactional(initial, persist);

      expect(result.success).toBe(false);
      expect(persist).not.toHaveBeenCalled();
      expect(result.nextState).toBe(initial);
    });

    it('rolls back completely when persistence fails during Redo', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      const { nextState: undone } = undoHistoryState(step1); // past: [], present: A, future: [B]

      const failingPersist = vi.fn().mockRejectedValue(new Error('Transaction aborted'));

      const result = await redoLayoutTransactional(undone, failingPersist);

      expect(result.success).toBe(false);
      expect(result.error).toBeInstanceOf(Error);
      // History state must remain untouched at undone state
      expect(result.nextState.past).toHaveLength(0);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutA)).toBe(true);
      expect(result.nextState.future).toHaveLength(1);
      expect(areLayoutsEqual(result.nextState.future[0], sampleLayoutB)).toBe(true);
    });

    it('advances history when persistence succeeds during Redo', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      const { nextState: undone } = undoHistoryState(step1); // past: [], present: A, future: [B]

      const successPersist = vi.fn().mockResolvedValue(undefined);

      const result = await redoLayoutTransactional(undone, successPersist);

      expect(result.success).toBe(true);
      expect(successPersist).toHaveBeenCalledTimes(1);
      // Redone: past has A, present is B, future empty
      expect(result.nextState.past).toHaveLength(1);
      expect(areLayoutsEqual(result.nextState.past[0], sampleLayoutA)).toBe(true);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutB)).toBe(true);
      expect(result.nextState.future).toHaveLength(0);
    });

    it('returns false on redo without persisting when future is empty', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const persist = vi.fn();

      const result = await redoLayoutTransactional(initial, persist);

      expect(result.success).toBe(false);
      expect(persist).not.toHaveBeenCalled();
      expect(result.nextState).toBe(initial);
    });

    it('rolls back completely when Restore Defaults fails', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      const failingRestore = vi.fn().mockRejectedValue(new Error('Reset failed'));

      const result = await restoreDefaultsTransactional(step1, sampleLayoutA, failingRestore);

      expect(result.success).toBe(false);
      expect(result.error).toBeInstanceOf(Error);
      // History state remains step1
      expect(result.nextState.past).toHaveLength(1);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutB)).toBe(true);
      expect(result.nextState.future).toHaveLength(0);
    });

    it('records defaults snapshot when Restore Defaults succeeds', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const step1 = recordHistorySnapshot(initial, sampleLayoutB);
      const successRestore = vi.fn().mockResolvedValue(undefined);

      const result = await restoreDefaultsTransactional(step1, sampleLayoutA, successRestore);

      expect(result.success).toBe(true);
      expect(successRestore).toHaveBeenCalledTimes(1);
      // Restored defaults recorded: past has B, present is A, future is empty
      expect(result.nextState.past).toHaveLength(2);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutA)).toBe(true);
      expect(result.nextState.future).toHaveLength(0);
    });

    it('rolls back completely when Load Personal Layout fails', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const failingLoad = vi.fn().mockRejectedValue(new Error('Layout not found'));

      const result = await loadCustomLayoutTransactional(initial, sampleLayoutC, failingLoad);

      expect(result.success).toBe(false);
      expect(result.error).toBeInstanceOf(Error);
      // History remains initial
      expect(result.nextState.past).toHaveLength(0);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutA)).toBe(true);
    });

    it('records custom layout when Load Personal Layout succeeds', async () => {
      const initial = createInitialHistoryState(sampleLayoutA, 30);
      const successLoad = vi.fn().mockResolvedValue(undefined);

      const result = await loadCustomLayoutTransactional(initial, sampleLayoutC, successLoad);

      expect(result.success).toBe(true);
      expect(successLoad).toHaveBeenCalledTimes(1);
      expect(result.nextState.past).toHaveLength(1);
      expect(areLayoutsEqual(result.nextState.present, sampleLayoutC)).toBe(true);
    });

    it('ensures a subsequent successful action operates on the correct baseline after a failure', async () => {
      // 1. Initial state A
      let state = createInitialHistoryState(sampleLayoutA, 30);

      // 2. Action 1 (B) fails
      const failingPersist = vi.fn().mockRejectedValue(new Error('Fail 1'));
      const failRes = await commitLayoutTransactional(state, sampleLayoutB, failingPersist, true);
      expect(failRes.success).toBe(false);
      state = failRes.nextState;

      // Baseline is STILL A
      expect(areLayoutsEqual(state.present, sampleLayoutA)).toBe(true);
      expect(state.past).toHaveLength(0);

      // 3. Action 2 (C) succeeds
      const successPersist = vi.fn().mockResolvedValue(undefined);
      const successRes = await commitLayoutTransactional(state, sampleLayoutC, successPersist, true);
      expect(successRes.success).toBe(true);
      state = successRes.nextState;

      // History has baseline A in past, C in present. Phantom layout B was never recorded!
      expect(state.past).toHaveLength(1);
      expect(areLayoutsEqual(state.past[0], sampleLayoutA)).toBe(true);
      expect(areLayoutsEqual(state.present, sampleLayoutC)).toBe(true);
      expect(state.present.some((w) => w.id === 'weekly')).toBe(false); // B's widget not in history
    });

    it('preserves history consistency across multiple interleaved failures and successes', async () => {
      let state = createInitialHistoryState(sampleLayoutA, 30);

      // Step 1: Add B (succeeds) -> past: [A], present: B
      state = (await commitLayoutTransactional(state, sampleLayoutB, vi.fn().mockResolvedValue(undefined), true)).nextState;
      expect(state.past).toHaveLength(1);

      // Step 2: Add C (fails) -> state stays at B
      const failAddC = await commitLayoutTransactional(state, sampleLayoutC, vi.fn().mockRejectedValue(new Error('fail')), true);
      expect(failAddC.success).toBe(false);
      state = failAddC.nextState;
      expect(areLayoutsEqual(state.present, sampleLayoutB)).toBe(true);

      // Step 3: Undo (fails) -> state stays at B
      const failUndo = await undoLayoutTransactional(state, vi.fn().mockRejectedValue(new Error('fail undo')));
      expect(failUndo.success).toBe(false);
      state = failUndo.nextState;
      expect(areLayoutsEqual(state.present, sampleLayoutB)).toBe(true);
      expect(state.past).toHaveLength(1);

      // Step 4: Undo (succeeds) -> state moves to A, future: [B]
      const successUndo = await undoLayoutTransactional(state, vi.fn().mockResolvedValue(undefined));
      expect(successUndo.success).toBe(true);
      state = successUndo.nextState;
      expect(areLayoutsEqual(state.present, sampleLayoutA)).toBe(true);
      expect(state.future).toHaveLength(1);

      // Step 5: Redo (fails) -> state stays at A, future: [B]
      const failRedo = await redoLayoutTransactional(state, vi.fn().mockRejectedValue(new Error('fail redo')));
      expect(failRedo.success).toBe(false);
      state = failRedo.nextState;
      expect(areLayoutsEqual(state.present, sampleLayoutA)).toBe(true);
      expect(state.future).toHaveLength(1);

      // Step 6: Redo (succeeds) -> state moves back to B, future: []
      const successRedo = await redoLayoutTransactional(state, vi.fn().mockResolvedValue(undefined));
      expect(successRedo.success).toBe(true);
      state = successRedo.nextState;
      expect(areLayoutsEqual(state.present, sampleLayoutB)).toBe(true);
      expect(state.future).toHaveLength(0);
      expect(state.past).toHaveLength(1);
    });
  });

  describe('AdaptiveDashboard Transactional Controller & Notification Isolation', () => {
    interface ControllerHarness {
      historyState: LayoutHistoryState;
      persistedLayout: WidgetConfig[];
      showError: Mock<(message: string) => void>;
      notify: Mock<(message: string) => void>;
      isCommitting: boolean;
      commitLayout: (nextWidgets: WidgetConfig[], recordHistory?: boolean) => Promise<boolean>;
      handleUndo: () => Promise<void>;
      handleRedo: () => Promise<void>;
      handleRestoreDefaults: (defaults: WidgetConfig[], restoreFn: () => Promise<void>) => Promise<void>;
      loadCustom: (targetWidgets: WidgetConfig[], loadFn: () => Promise<void>) => Promise<void>;
    }

    function createControllerHarness(
      initialWidgets: WidgetConfig[],
      persistMock: (canonical: WidgetConfig[]) => Promise<void>,
    ): ControllerHarness {
      const harness: ControllerHarness = {
        historyState: createInitialHistoryState(initialWidgets, 30),
        persistedLayout: JSON.parse(JSON.stringify(initialWidgets)),
        showError: vi.fn(),
        notify: vi.fn(),
        isCommitting: false,
        commitLayout: async (nextWidgets, recordHistory = true) => {
          try {
            const res = await commitLayoutTransactional(
              harness.historyState,
              nextWidgets,
              async (canonical) => {
                await persistMock(canonical);
                harness.persistedLayout = canonical;
              },
              recordHistory,
            );
            if (!res.success && res.error) {
              harness.showError(res.error instanceof Error ? res.error.message : 'Dashboard layout could not be saved.');
            }
            harness.historyState = res.nextState;
            return res.success;
          } catch (error) {
            harness.showError(error instanceof Error ? error.message : 'Dashboard layout could not be saved.');
            return false;
          }
        },
        handleUndo: async () => {
          if (harness.isCommitting) return;
          harness.isCommitting = true;
          try {
            const res = await undoLayoutTransactional(
              harness.historyState,
              async (canonical) => {
                await persistMock(canonical);
                harness.persistedLayout = canonical;
              },
            );
            harness.historyState = res.nextState;
            if (res.success) {
              harness.notify('Layout change undone.');
            } else if (res.error) {
              harness.showError(res.error instanceof Error ? res.error.message : 'Dashboard layout could not be saved.');
            }
          } finally {
            harness.isCommitting = false;
          }
        },
        handleRedo: async () => {
          if (harness.isCommitting) return;
          harness.isCommitting = true;
          try {
            const res = await redoLayoutTransactional(
              harness.historyState,
              async (canonical) => {
                await persistMock(canonical);
                harness.persistedLayout = canonical;
              },
            );
            harness.historyState = res.nextState;
            if (res.success) {
              harness.notify('Layout change redone.');
            } else if (res.error) {
              harness.showError(res.error instanceof Error ? res.error.message : 'Dashboard layout could not be saved.');
            }
          } finally {
            harness.isCommitting = false;
          }
        },
        handleRestoreDefaults: async (defaults, restoreFn) => {
          if (harness.isCommitting) return;
          harness.isCommitting = true;
          try {
            const res = await restoreDefaultsTransactional(
              harness.historyState,
              defaults,
              async () => {
                await restoreFn();
                harness.persistedLayout = defaults;
              },
            );
            harness.historyState = res.nextState;
            if (res.success) {
              harness.notify('Default dashboard layout restored.');
            } else if (res.error) {
              harness.showError(res.error instanceof Error ? res.error.message : 'Defaults could not be restored.');
            }
          } finally {
            harness.isCommitting = false;
          }
        },
        loadCustom: async (targetWidgets, loadFn) => {
          if (harness.isCommitting) return;
          harness.isCommitting = true;
          try {
            const res = await loadCustomLayoutTransactional(
              harness.historyState,
              targetWidgets,
              async () => {
                await loadFn();
                harness.persistedLayout = targetWidgets;
              },
            );
            harness.historyState = res.nextState;
            if (res.success) {
              harness.notify('Personal layout loaded for this preset.');
            } else if (res.error) {
              harness.showError(res.error instanceof Error ? res.error.message : 'Layout could not be loaded.');
            }
          } finally {
            harness.isCommitting = false;
          }
        },
      };
      return harness;
    }

    it('does not display success notification when normal commit persistence rejects', async () => {
      const persistMock = vi.fn().mockRejectedValue(new Error('IndexedDB put error'));
      const harness = createControllerHarness(sampleLayoutA, persistMock);

      const ok = await harness.commitLayout(sampleLayoutB, true);

      expect(ok).toBe(false);
      expect(harness.showError).toHaveBeenCalledWith('IndexedDB put error');
      expect(harness.notify).not.toHaveBeenCalled();
      expect(areLayoutsEqual(harness.persistedLayout, sampleLayoutA)).toBe(true);
      expect(areLayoutsEqual(harness.historyState.present, sampleLayoutA)).toBe(true);
    });

    it('does not display success notification when Undo persistence rejects', async () => {
      let failWrites = false;
      const persistMock = vi.fn().mockImplementation(async () => {
        if (failWrites) throw new Error('Undo write failed');
      });
      const harness = createControllerHarness(sampleLayoutA, persistMock);

      // Normal edit succeeds
      await harness.commitLayout(sampleLayoutB, true);
      expect(areLayoutsEqual(harness.historyState.present, sampleLayoutB)).toBe(true);

      // Fail next write
      failWrites = true;
      await harness.handleUndo();

      expect(harness.showError).toHaveBeenCalledWith('Undo write failed');
      expect(harness.notify).not.toHaveBeenCalledWith('Layout change undone.');
      // History and persistence unchanged
      expect(areLayoutsEqual(harness.historyState.present, sampleLayoutB)).toBe(true);
      expect(areLayoutsEqual(harness.persistedLayout, sampleLayoutB)).toBe(true);
      expect(harness.historyState.past).toHaveLength(1);
    });

    it('does not display success notification when Redo persistence rejects', async () => {
      let failWrites = false;
      const persistMock = vi.fn().mockImplementation(async () => {
        if (failWrites) throw new Error('Redo write failed');
      });
      const harness = createControllerHarness(sampleLayoutA, persistMock);

      // 1. Commit B
      await harness.commitLayout(sampleLayoutB, true);
      // 2. Undo back to A
      await harness.handleUndo();
      expect(harness.notify).toHaveBeenCalledWith('Layout change undone.');
      harness.notify.mockClear();

      // 3. Redo with failing write
      failWrites = true;
      await harness.handleRedo();

      expect(harness.showError).toHaveBeenCalledWith('Redo write failed');
      expect(harness.notify).not.toHaveBeenCalledWith('Layout change redone.');
      expect(areLayoutsEqual(harness.historyState.present, sampleLayoutA)).toBe(true);
      expect(areLayoutsEqual(harness.persistedLayout, sampleLayoutA)).toBe(true);
      expect(harness.historyState.future).toHaveLength(1);
    });

    it('does not display success notification when Restore Defaults rejects', async () => {
      const persistMock = vi.fn();
      const harness = createControllerHarness(sampleLayoutB, persistMock);

      const failingRestore = vi.fn().mockRejectedValue(new Error('Reset DB error'));
      await harness.handleRestoreDefaults(sampleLayoutA, failingRestore);

      expect(harness.showError).toHaveBeenCalledWith('Reset DB error');
      expect(harness.notify).not.toHaveBeenCalled();
      expect(areLayoutsEqual(harness.historyState.present, sampleLayoutB)).toBe(true);
      expect(areLayoutsEqual(harness.persistedLayout, sampleLayoutB)).toBe(true);
    });

    it('does not display success notification when Load Personal Layout rejects', async () => {
      const persistMock = vi.fn();
      const harness = createControllerHarness(sampleLayoutA, persistMock);

      const failingLoad = vi.fn().mockRejectedValue(new Error('Corrupt layout file'));
      await harness.loadCustom(sampleLayoutC, failingLoad);

      expect(harness.showError).toHaveBeenCalledWith('Corrupt layout file');
      expect(harness.notify).not.toHaveBeenCalled();
      expect(areLayoutsEqual(harness.historyState.present, sampleLayoutA)).toBe(true);
      expect(areLayoutsEqual(harness.persistedLayout, sampleLayoutA)).toBe(true);
    });

    it('displays success notifications only after successful persistence', async () => {
      const persistMock = vi.fn().mockResolvedValue(undefined);
      const harness = createControllerHarness(sampleLayoutA, persistMock);

      // 1. Commit layout
      await harness.commitLayout(sampleLayoutB, true);

      // 2. Undo
      await harness.handleUndo();
      expect(harness.notify).toHaveBeenCalledWith('Layout change undone.');
      expect(harness.showError).not.toHaveBeenCalled();
      harness.notify.mockClear();

      // 3. Redo
      await harness.handleRedo();
      expect(harness.notify).toHaveBeenCalledWith('Layout change redone.');
      expect(harness.showError).not.toHaveBeenCalled();
      harness.notify.mockClear();

      // 4. Restore defaults
      const restoreMock = vi.fn().mockResolvedValue(undefined);
      await harness.handleRestoreDefaults(sampleLayoutA, restoreMock);
      expect(harness.notify).toHaveBeenCalledWith('Default dashboard layout restored.');
      expect(harness.showError).not.toHaveBeenCalled();
      harness.notify.mockClear();

      // 5. Load personal layout
      const loadMock = vi.fn().mockResolvedValue(undefined);
      await harness.loadCustom(sampleLayoutC, loadMock);
      expect(harness.notify).toHaveBeenCalledWith('Personal layout loaded for this preset.');
      expect(harness.showError).not.toHaveBeenCalled();
    });

    it('prevents concurrent re-entrant undo clicks during in-flight persistence', async () => {
      let resolvePersist!: () => void;
      const delayedPersist = new Promise<void>((resolve) => {
        resolvePersist = resolve;
      });
      const persistMock = vi.fn().mockImplementation(() => delayedPersist);

      const harness = createControllerHarness(sampleLayoutA, persistMock);
      harness.historyState = recordHistorySnapshot(harness.historyState, sampleLayoutB); // past: [A], present: B

      // First click: in-flight
      const undo1 = harness.handleUndo();
      expect(harness.isCommitting).toBe(true);

      // Second rapid click while undo1 is in flight
      const undo2 = harness.handleUndo();
      expect(persistMock).toHaveBeenCalledTimes(1); // Second click ignored by guard!

      resolvePersist();
      await Promise.all([undo1, undo2]);

      expect(harness.notify).toHaveBeenCalledTimes(1);
      expect(areLayoutsEqual(harness.historyState.present, sampleLayoutA)).toBe(true);
    });
  });
});
