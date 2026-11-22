import type { FocusSession } from '../data/schemas';
import { newId } from './id';

export const createSession = (
  durationMs: number,
  now: number,
  linkedTaskId: string | null = null,
  subjectId: string | null = null,
  topicId: string | null = null,
  studyBlockId: string | null = null,
): FocusSession => ({
  id: newId(), startedAt: now, durationMs, status: 'running', pausedAt: null, pausedTotalMs: 0, completedAt: null,
  confirmedFocus: null, linkedTaskId, subjectId, topicId, studyBlockId,
});

/** Elapsed timer time, derived only from timestamps. It says nothing about actual concentration. */
export function elapsedMs(s: FocusSession, now: number): number {
  const end = s.status === 'paused' && s.pausedAt !== null ? s.pausedAt : s.status === 'completed' && s.completedAt !== null ? s.completedAt : now;
  return Math.min(s.durationMs, Math.max(0, end - s.startedAt - s.pausedTotalMs));
}
export const remainingMs = (s: FocusSession, now: number): number => s.durationMs - elapsedMs(s, now);

export function pause(s: FocusSession, now: number): FocusSession {
  return s.status === 'running' ? { ...s, status: 'paused', pausedAt: now } : s;
}
export function resume(s: FocusSession, now: number): FocusSession {
  return s.status === 'paused' && s.pausedAt !== null ? { ...s, status: 'running', pausedAt: null, pausedTotalMs: s.pausedTotalMs + Math.max(0, now - s.pausedAt) } : s;
}
/** Finish an in-progress session early, capturing active elapsed time (>= 60s as completed, < 60s as abandoned). */
export function finishEarly(s: FocusSession, now: number): FocusSession {
  if (s.status !== 'running' && s.status !== 'paused') return s;
  const elapsed = elapsedMs(s, now);
  if (elapsed < 60_000) {
    return { ...s, status: 'abandoned', pausedAt: null, completedAt: null };
  }
  return {
    ...s,
    durationMs: elapsed,
    status: 'completed',
    pausedAt: null,
    completedAt: now,
  };
}
/** Call after reload or on each tick: marks a running session completed once its time has passed. */
export function settle(s: FocusSession, now: number): FocusSession {
  if (s.status !== 'running' || remainingMs(s, now) > 0) return s;
  return { ...s, status: 'completed', completedAt: s.startedAt + s.pausedTotalMs + s.durationMs };
}
export const confirmFocus = (s: FocusSession, focused: boolean): FocusSession => ({ ...s, confirmedFocus: focused });
