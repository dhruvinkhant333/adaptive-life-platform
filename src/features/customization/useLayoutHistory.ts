import { useCallback, useEffect, useRef, useState } from 'react';
import type { WidgetConfig } from '../../data/schemas';
import { deriveCanonicalLayout } from '../../utils/layoutEngine';

export const DEFAULT_MAX_HISTORY = 30;

/**
 * Serializes asynchronous layout operations while allowing the queue to recover
 * after a rejected operation. Each queued callback reads the latest committed state.
 */
export function createLayoutOperationQueue() {
  let pending: Promise<void> = Promise.resolve();

  return function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = pending.then(operation, operation);
    pending = result.then(() => undefined, () => undefined);
    return result;
  };
}

/**
 * Compares two widget layouts for deep structural equality across count, order,
 * IDs, widget types, sizes, grid positions, and options.
 */
export function areLayoutsEqual(
  a: WidgetConfig[] | null | undefined,
  b: WidgetConfig[] | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;

  for (let i = 0; i < a.length; i++) {
    const wa = a[i];
    const wb = b[i];
    if (wa.id !== wb.id || wa.type !== wb.type || wa.size !== wb.size) {
      return false;
    }

    const ga = wa.grid;
    const gb = wb.grid;
    if (Boolean(ga) !== Boolean(gb)) return false;
    if (ga && gb) {
      if (ga.x !== gb.x || ga.y !== gb.y || ga.w !== gb.w || ga.h !== gb.h) {
        return false;
      }
    }

    const optA = wa.options ?? {};
    const optB = wb.options ?? {};
    const keysA = Object.keys(optA);
    const keysB = Object.keys(optB);
    if (keysA.length !== keysB.length) return false;
    for (const key of keysA) {
      if (optA[key] !== optB[key]) return false;
    }
  }

  return true;
}

export interface LayoutHistoryState {
  past: WidgetConfig[][];
  present: WidgetConfig[];
  future: WidgetConfig[][];
  maxHistory: number;
}

/**
 * Creates a deep, structurally isolated clone of history state.
 */
export function cloneHistoryState(state: LayoutHistoryState): LayoutHistoryState {
  return {
    past: state.past.map((layout) => deriveCanonicalLayout(layout)),
    present: deriveCanonicalLayout(state.present),
    future: state.future.map((layout) => deriveCanonicalLayout(layout)),
    maxHistory: state.maxHistory,
  };
}

export function createInitialHistoryState(
  initialWidgets: WidgetConfig[],
  maxHistory = DEFAULT_MAX_HISTORY,
): LayoutHistoryState {
  return {
    past: [],
    present: deriveCanonicalLayout(initialWidgets),
    future: [],
    maxHistory: Math.max(1, maxHistory),
  };
}

export function recordHistorySnapshot(
  state: LayoutHistoryState,
  nextWidgets: WidgetConfig[],
): LayoutHistoryState {
  const canonical = deriveCanonicalLayout(nextWidgets);
  if (areLayoutsEqual(state.present, canonical)) {
    return state; // No-op layout change: ignore
  }

  const nextPast = [...state.past, state.present];
  // Bound history to maxHistory total entries (past + present)
  const maxPast = state.maxHistory - 1;
  const boundedPast = nextPast.length > maxPast ? nextPast.slice(nextPast.length - maxPast) : nextPast;

  return {
    ...state,
    past: boundedPast,
    present: canonical,
    future: [], // New user action clears redo future
  };
}

/**
 * Peeks at the layout that would be restored on undo without mutating history state.
 */
export function peekUndoState(state: LayoutHistoryState): WidgetConfig[] | null {
  if (state.past.length === 0) return null;
  return state.past[state.past.length - 1];
}

/**
 * Peeks at the layout that would be restored on redo without mutating history state.
 */
export function peekRedoState(state: LayoutHistoryState): WidgetConfig[] | null {
  if (state.future.length === 0) return null;
  return state.future[0];
}

export function undoHistoryState(
  state: LayoutHistoryState,
): { nextState: LayoutHistoryState; previousLayout: WidgetConfig[] | null } {
  if (state.past.length === 0) {
    return { nextState: state, previousLayout: null };
  }

  const previousLayout = state.past[state.past.length - 1];
  const nextPast = state.past.slice(0, state.past.length - 1);
  const nextFuture = [state.present, ...state.future];

  return {
    nextState: {
      ...state,
      past: nextPast,
      present: previousLayout,
      future: nextFuture,
    },
    previousLayout,
  };
}

export function redoHistoryState(
  state: LayoutHistoryState,
): { nextState: LayoutHistoryState; nextLayout: WidgetConfig[] | null } {
  if (state.future.length === 0) {
    return { nextState: state, nextLayout: null };
  }

  const nextLayout = state.future[0];
  const nextFuture = state.future.slice(1);
  const nextPast = [...state.past, state.present];

  return {
    nextState: {
      ...state,
      past: nextPast,
      present: nextLayout,
      future: nextFuture,
    },
    nextLayout,
  };
}

export function resetHistoryState(
  state: LayoutHistoryState,
  widgets: WidgetConfig[],
): LayoutHistoryState {
  return {
    ...state,
    past: [],
    present: deriveCanonicalLayout(widgets),
    future: [],
  };
}

export interface LayoutTransactionResult<T = void> {
  success: boolean;
  nextState: LayoutHistoryState;
  data?: T;
  error?: unknown;
}

/**
 * Atomically commits a layout change: attempts persistence first.
 * If persistence succeeds, advances history.
 * If persistence rejects, rolls back and leaves history completely unchanged.
 */
export async function commitLayoutTransactional(
  currentState: LayoutHistoryState,
  nextWidgets: WidgetConfig[],
  persistFn: (canonical: WidgetConfig[]) => Promise<void>,
  recordHistory = true,
): Promise<LayoutTransactionResult<WidgetConfig[]>> {
  const canonical = deriveCanonicalLayout(nextWidgets);
  if (areLayoutsEqual(currentState.present, canonical)) {
    return { success: true, nextState: currentState, data: canonical };
  }

  const savepoint = cloneHistoryState(currentState);
  try {
    await persistFn(canonical);
    const nextState = recordHistory ? recordHistorySnapshot(currentState, canonical) : currentState;
    return { success: true, nextState, data: canonical };
  } catch (error) {
    return { success: false, nextState: savepoint, error };
  }
}

/**
 * Atomically executes undo: looks up previous layout, attempts persistence first.
 * If persistence succeeds, advances history.
 * If persistence rejects, rolls back and preserves exact previous history.
 */
export async function undoLayoutTransactional(
  currentState: LayoutHistoryState,
  persistFn: (canonical: WidgetConfig[]) => Promise<void>,
): Promise<LayoutTransactionResult<WidgetConfig[]>> {
  const targetLayout = peekUndoState(currentState);
  if (!targetLayout) {
    return { success: false, nextState: currentState };
  }

  const savepoint = cloneHistoryState(currentState);
  try {
    await persistFn(targetLayout);
    const { nextState } = undoHistoryState(currentState);
    return { success: true, nextState, data: targetLayout };
  } catch (error) {
    return { success: false, nextState: savepoint, error };
  }
}

/**
 * Atomically executes redo: looks up next layout, attempts persistence first.
 * If persistence succeeds, advances history.
 * If persistence rejects, rolls back and preserves exact previous history.
 */
export async function redoLayoutTransactional(
  currentState: LayoutHistoryState,
  persistFn: (canonical: WidgetConfig[]) => Promise<void>,
): Promise<LayoutTransactionResult<WidgetConfig[]>> {
  const targetLayout = peekRedoState(currentState);
  if (!targetLayout) {
    return { success: false, nextState: currentState };
  }

  const savepoint = cloneHistoryState(currentState);
  try {
    await persistFn(targetLayout);
    const { nextState } = redoHistoryState(currentState);
    return { success: true, nextState, data: targetLayout };
  } catch (error) {
    return { success: false, nextState: savepoint, error };
  }
}

/**
 * Atomically restores preset default layout: calls restoreFn first.
 * If restoreFn succeeds, records defaults into history.
 * If restoreFn rejects, preserves exact previous history.
 */
export async function restoreDefaultsTransactional(
  currentState: LayoutHistoryState,
  defaults: WidgetConfig[],
  restoreFn: () => Promise<void>,
): Promise<LayoutTransactionResult<WidgetConfig[]>> {
  const savepoint = cloneHistoryState(currentState);
  try {
    await restoreFn();
    const nextState = recordHistorySnapshot(currentState, defaults);
    return { success: true, nextState, data: defaults };
  } catch (error) {
    return { success: false, nextState: savepoint, error };
  }
}

/**
 * Atomically loads personal layout: calls loadFn first.
 * If loadFn succeeds, records target layout into history.
 * If loadFn rejects, preserves exact previous history.
 */
export async function loadCustomLayoutTransactional(
  currentState: LayoutHistoryState,
  targetWidgets: WidgetConfig[],
  loadFn: () => Promise<void>,
): Promise<LayoutTransactionResult<WidgetConfig[]>> {
  const savepoint = cloneHistoryState(currentState);
  try {
    await loadFn();
    const nextState = recordHistorySnapshot(currentState, targetWidgets);
    return { success: true, nextState, data: targetWidgets };
  } catch (error) {
    return { success: false, nextState: savepoint, error };
  }
}

export interface UseLayoutHistoryOptions {
  maxHistory?: number;
}

export interface UseLayoutHistoryResult {
  canUndo: boolean;
  canRedo: boolean;
  peekUndo: () => WidgetConfig[] | null;
  peekRedo: () => WidgetConfig[] | null;
  undo: () => WidgetConfig[] | null;
  redo: () => WidgetConfig[] | null;
  recordSnapshot: (widgets: WidgetConfig[]) => void;
  resetHistory: (widgets: WidgetConfig[]) => void;
  captureSnapshot: () => LayoutHistoryState;
  restoreSnapshot: (state: LayoutHistoryState) => void;
  commitLayoutTransactional: (
    nextWidgets: WidgetConfig[],
    persistFn: (canonical: WidgetConfig[]) => Promise<void>,
    recordHistory?: boolean,
  ) => Promise<LayoutTransactionResult<WidgetConfig[]>>;
  updateLayoutTransactional: (
    update: (current: WidgetConfig[]) => WidgetConfig[],
    persistFn: (canonical: WidgetConfig[]) => Promise<void>,
  ) => Promise<LayoutTransactionResult<WidgetConfig[]>>;
  undoTransactional: (
    persistFn: (canonical: WidgetConfig[]) => Promise<void>,
  ) => Promise<LayoutTransactionResult<WidgetConfig[]>>;
  redoTransactional: (
    persistFn: (canonical: WidgetConfig[]) => Promise<void>,
  ) => Promise<LayoutTransactionResult<WidgetConfig[]>>;
  restoreDefaultsTransactional: (
    defaults: WidgetConfig[],
    restoreFn: () => Promise<void>,
  ) => Promise<LayoutTransactionResult<WidgetConfig[]>>;
  loadPersonalLayoutTransactional: (
    targetWidgets: WidgetConfig[],
    loadFn: () => Promise<void>,
  ) => Promise<LayoutTransactionResult<WidgetConfig[]>>;
  historyLength: number;
  currentIndex: number;
  present: WidgetConfig[];
}

export function useLayoutHistory(
  initialWidgets: WidgetConfig[],
  options?: UseLayoutHistoryOptions,
): UseLayoutHistoryResult {
  const maxHistory = options?.maxHistory ?? DEFAULT_MAX_HISTORY;
  const stateRef = useRef<LayoutHistoryState>(createInitialHistoryState(initialWidgets, maxHistory));
  const [historyState, setHistoryState] = useState<LayoutHistoryState>(() => stateRef.current);
  const enqueueOperation = useRef(createLayoutOperationQueue()).current;

  // Synchronize initial baseline if widgets load asynchronously and user has not performed any edits yet
  useEffect(() => {
    if (stateRef.current.past.length === 0 && stateRef.current.future.length === 0) {
      const canonical = deriveCanonicalLayout(initialWidgets);
      if (!areLayoutsEqual(stateRef.current.present, canonical)) {
        const nextState = resetHistoryState(stateRef.current, initialWidgets);
        stateRef.current = nextState;
        setHistoryState(nextState);
      }
    }
  }, [initialWidgets]);

  const peekUndo = useCallback((): WidgetConfig[] | null => {
    return peekUndoState(stateRef.current);
  }, []);

  const peekRedo = useCallback((): WidgetConfig[] | null => {
    return peekRedoState(stateRef.current);
  }, []);

  const recordSnapshot = useCallback((widgets: WidgetConfig[]) => {
    const nextState = recordHistorySnapshot(stateRef.current, widgets);
    if (nextState !== stateRef.current) {
      stateRef.current = nextState;
      setHistoryState(nextState);
    }
  }, []);

  const undo = useCallback((): WidgetConfig[] | null => {
    const { nextState, previousLayout } = undoHistoryState(stateRef.current);
    if (previousLayout) {
      stateRef.current = nextState;
      setHistoryState(nextState);
    }
    return previousLayout;
  }, []);

  const redo = useCallback((): WidgetConfig[] | null => {
    const { nextState, nextLayout } = redoHistoryState(stateRef.current);
    if (nextLayout) {
      stateRef.current = nextState;
      setHistoryState(nextState);
    }
    return nextLayout;
  }, []);

  const resetHistory = useCallback((widgets: WidgetConfig[]) => {
    const nextState = resetHistoryState(stateRef.current, widgets);
    stateRef.current = nextState;
    setHistoryState(nextState);
  }, []);

  const captureSnapshot = useCallback((): LayoutHistoryState => {
    return cloneHistoryState(stateRef.current);
  }, []);

  const restoreSnapshot = useCallback((targetState: LayoutHistoryState) => {
    const cloned = cloneHistoryState(targetState);
    stateRef.current = cloned;
    setHistoryState(cloned);
  }, []);

  const commitLayoutTransactionalHook = useCallback(
    (
      nextWidgets: WidgetConfig[],
      persistFn: (canonical: WidgetConfig[]) => Promise<void>,
      recordHistory = true,
    ): Promise<LayoutTransactionResult<WidgetConfig[]>> =>
      enqueueOperation(async () => {
        const res = await commitLayoutTransactional(stateRef.current, nextWidgets, persistFn, recordHistory);
        if (res.nextState !== stateRef.current) {
          stateRef.current = res.nextState;
          setHistoryState(res.nextState);
        }
        return res;
      }),
    [enqueueOperation],
  );

  const updateLayoutTransactionalHook = useCallback(
    (
      update: (current: WidgetConfig[]) => WidgetConfig[],
      persistFn: (canonical: WidgetConfig[]) => Promise<void>,
    ): Promise<LayoutTransactionResult<WidgetConfig[]>> =>
      enqueueOperation(async () => {
        // Evaluate the update only when its turn reaches the queue, so rapid
        // actions build on the latest committed layout rather than stale props.
        const nextWidgets = update(deriveCanonicalLayout(stateRef.current.present));
        const res = await commitLayoutTransactional(stateRef.current, nextWidgets, persistFn, true);
        if (res.nextState !== stateRef.current) {
          stateRef.current = res.nextState;
          setHistoryState(res.nextState);
        }
        return res;
      }),
    [enqueueOperation],
  );

  const undoTransactionalHook = useCallback(
    (persistFn: (canonical: WidgetConfig[]) => Promise<void>): Promise<LayoutTransactionResult<WidgetConfig[]>> =>
      enqueueOperation(async () => {
        const res = await undoLayoutTransactional(stateRef.current, persistFn);
        if (res.nextState !== stateRef.current) {
          stateRef.current = res.nextState;
          setHistoryState(res.nextState);
        }
        return res;
      }),
    [enqueueOperation],
  );

  const redoTransactionalHook = useCallback(
    (persistFn: (canonical: WidgetConfig[]) => Promise<void>): Promise<LayoutTransactionResult<WidgetConfig[]>> =>
      enqueueOperation(async () => {
        const res = await redoLayoutTransactional(stateRef.current, persistFn);
        if (res.nextState !== stateRef.current) {
          stateRef.current = res.nextState;
          setHistoryState(res.nextState);
        }
        return res;
      }),
    [enqueueOperation],
  );

  const restoreDefaultsTransactionalHook = useCallback(
    (
      defaults: WidgetConfig[],
      restoreFn: () => Promise<void>,
    ): Promise<LayoutTransactionResult<WidgetConfig[]>> =>
      enqueueOperation(async () => {
        const res = await restoreDefaultsTransactional(stateRef.current, defaults, restoreFn);
        if (res.nextState !== stateRef.current) {
          stateRef.current = res.nextState;
          setHistoryState(res.nextState);
        }
        return res;
      }),
    [enqueueOperation],
  );

  const loadPersonalLayoutTransactionalHook = useCallback(
    (
      targetWidgets: WidgetConfig[],
      loadFn: () => Promise<void>,
    ): Promise<LayoutTransactionResult<WidgetConfig[]>> =>
      enqueueOperation(async () => {
        const res = await loadCustomLayoutTransactional(stateRef.current, targetWidgets, loadFn);
        if (res.nextState !== stateRef.current) {
          stateRef.current = res.nextState;
          setHistoryState(res.nextState);
        }
        return res;
      }),
    [enqueueOperation],
  );

  return {
    canUndo: historyState.past.length > 0,
    canRedo: historyState.future.length > 0,
    peekUndo,
    peekRedo,
    undo,
    redo,
    recordSnapshot,
    resetHistory,
    captureSnapshot,
    restoreSnapshot,
    commitLayoutTransactional: commitLayoutTransactionalHook,
    updateLayoutTransactional: updateLayoutTransactionalHook,
    undoTransactional: undoTransactionalHook,
    redoTransactional: redoTransactionalHook,
    restoreDefaultsTransactional: restoreDefaultsTransactionalHook,
    loadPersonalLayoutTransactional: loadPersonalLayoutTransactionalHook,
    historyLength: historyState.past.length + 1 + historyState.future.length,
    currentIndex: historyState.past.length,
    present: historyState.present,
  };
}
