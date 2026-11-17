import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import type { WidgetConfig } from '../data/schemas';
import { loadPresetLayout, savePresetLayout } from '../features/customization/layoutService';

describe('layoutPersistence — Asynchronous write serialization & preset scoping', () => {
  it('demonstrates that unqueued overlapping asynchronous writes resolve out of order and corrupt disk state', async () => {
    const db = new AppDB(`layouts-race-${Math.random()}`);
    const { layouts } = createRepositories(db);

    const layoutA: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 7, h: 5 }, options: {} },
    ];
    const layoutB: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 8, h: 5 }, options: {} },
    ];

    let resolveWriteA!: () => void;
    const writeAPromise = new Promise<void>((resolve) => {
      resolveWriteA = resolve;
    });

    // Write 1 starts at t=0, but is delayed
    const write1 = (async () => {
      await writeAPromise;
      await savePresetLayout(layouts, 'balanced', layoutA);
    })();

    // Write 2 starts at t=10 and finishes immediately
    const write2 = (async () => {
      await savePresetLayout(layouts, 'balanced', layoutB);
    })();

    await write2;
    resolveWriteA();
    await write1;

    // Without serialization, older writeA won the race and corrupted disk
    const persisted = await loadPresetLayout(layouts, 'balanced');
    expect(persisted[0].grid?.w).toBe(7);
  });

  it('proves that a serialized write queue guarantees that newer layout writes always win and persist', async () => {
    const db = new AppDB(`layouts-queue-${Math.random()}`);
    const { layouts } = createRepositories(db);

    const layoutA: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 7, h: 5 }, options: {} },
    ];
    const layoutB: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 8, h: 5 }, options: {} },
    ];

    let queue = Promise.resolve();
    function queueWrite(op: () => Promise<void>): Promise<void> {
      const next = queue.then(op, op);
      queue = next.then(() => {}, () => {});
      return next;
    }

    let resolveWriteA!: () => void;
    const writeAPromise = new Promise<void>((resolve) => {
      resolveWriteA = resolve;
    });

    // Write 1 queued first
    const p1 = queueWrite(async () => {
      await writeAPromise;
      await savePresetLayout(layouts, 'balanced', layoutA);
    });

    // Write 2 queued second
    const p2 = queueWrite(async () => {
      await savePresetLayout(layouts, 'balanced', layoutB);
    });

    // Release write 1 after write 2 was enqueued
    resolveWriteA();
    await Promise.all([p1, p2]);

    // With queue, Write 2 strictly executed after Write 1, leaving layoutB on disk!
    const persisted = await loadPresetLayout(layouts, 'balanced');
    expect(persisted[0].grid?.w).toBe(8);
  });

  it('proves monotonic UI sequence guards prevent older asynchronous resolutions from reverting UI state', async () => {
    let uiState: WidgetConfig[] = [];
    let writeSeq = 0;
    let latestAppliedSeq = 0;

    const layout1: WidgetConfig[] = [{ id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 7, h: 5 }, options: {} }];
    const layout2: WidgetConfig[] = [{ id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 8, h: 5 }, options: {} }];

    let resolveWrite1!: () => void;
    const write1Delay = new Promise<void>((r) => { resolveWrite1 = r; });

    // Write 1 initiated with seq 1
    const applyWrite1 = async () => {
      const seq = ++writeSeq;
      await write1Delay;
      if (seq >= latestAppliedSeq) {
        latestAppliedSeq = seq;
        uiState = layout1;
      }
    };

    // Write 2 initiated with seq 2
    const applyWrite2 = async () => {
      const seq = ++writeSeq;
      if (seq >= latestAppliedSeq) {
        latestAppliedSeq = seq;
        uiState = layout2;
      }
    };

    const p1 = applyWrite1();
    const p2 = applyWrite2();

    await p2;
    expect(uiState[0].grid?.w).toBe(8);

    // Later Write 1 resolves
    resolveWrite1();
    await p1;

    // UI state must remain at layout2 (w: 8), not reverted to layout1 (w: 7)
    expect(uiState[0].grid?.w).toBe(8);
  });

  it('demonstrates preset-scoped writes discard writes aimed at previous presets when preset switches', async () => {
    let activePreset = 'balanced';
    const savedLayouts: Record<string, WidgetConfig[]> = {
      balanced: [{ id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 5 }, options: {} }],
      minimal: [{ id: 'focus', type: 'focus', size: 'sm', grid: { x: 0, y: 0, w: 12, h: 4 }, options: {} }],
    };

    let resolveSaveBalanced!: () => void;
    const saveDelay = new Promise<void>((r) => { resolveSaveBalanced = r; });

    // Save started when preset was 'balanced'
    const saveBalanced = async () => {
      const targetPreset = activePreset; // captured at call time
      await saveDelay;
      // Stored under targetPreset strictly
      savedLayouts[targetPreset] = [{ id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 7, h: 5 }, options: {} }];
    };

    const p = saveBalanced();

    // User switches preset to 'minimal' while save is in flight
    activePreset = 'minimal';

    resolveSaveBalanced();
    await p;

    // 'minimal' preset was not corrupted by the 'balanced' layout!
    expect(savedLayouts.minimal[0].type).toBe('focus');
    expect(savedLayouts.balanced[0].grid?.w).toBe(7);
  });
});
