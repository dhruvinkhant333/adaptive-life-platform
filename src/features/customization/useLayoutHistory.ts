import { useCallback, useEffect, useRef, useState } from 'react';
import type { WidgetConfig } from '../../data/schemas';
import { deriveCanonicalLayout } from '../../utils/layoutEngine';

export const DEFAULT_MAX_HISTORY = 30;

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

export interface UseLayoutHistoryOptions {
  maxHistory?: number;
}

export interface UseLayoutHistoryResult {
  canUndo: boolean;
  canRedo: boolean;
  undo: () => WidgetConfig[] | null;
  redo: () => WidgetConfig[] | null;
  recordSnapshot: (widgets: WidgetConfig[]) => void;
  resetHistory: (widgets: WidgetConfig[]) => void;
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

  return {
    canUndo: historyState.past.length > 0,
    canRedo: historyState.future.length > 0,
    undo,
    redo,
    recordSnapshot,
    resetHistory,
    historyLength: historyState.past.length + 1 + historyState.future.length,
    currentIndex: historyState.past.length,
    present: historyState.present,
  };
}
