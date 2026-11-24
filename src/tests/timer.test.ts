import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import { confirmFocus, createSession, elapsedMs, pause, remainingMs, resume, settle } from '../utils/timer';

const MIN = 60_000;
describe('focus timer', () => {
  it('computes remaining time from timestamps across pause and resume', () => {
    let s = createSession(25 * MIN, 1_000_000);
    s = pause(s, 1_000_000 + 5 * MIN);
    expect(elapsedMs(s, 1_000_000 + 50 * MIN)).toBe(5 * MIN); // frozen while paused
    s = resume(s, 1_000_000 + 15 * MIN);
    expect(remainingMs(s, 1_000_000 + 20 * MIN)).toBe(25 * MIN - 10 * MIN);
  });
  it('recovers a running session after reload and completes it when time has passed', async () => {
    const name = `timer-${Math.random()}`;
    const db = new AppDB(name);
    await createRepositories(db).focus.save(createSession(25 * MIN, 5_000));
    db.close();
    const repos = createRepositories(new AppDB(name));
    const active = await repos.focus.getActive();
    expect(active?.status).toBe('running');
    expect(remainingMs(active!, 5_000 + 10 * MIN)).toBe(15 * MIN);
    const done = settle(active!, 5_000 + 40 * MIN);
    expect(done.status).toBe('completed');
    expect(done.completedAt).toBe(5_000 + 25 * MIN);
    expect(done.confirmedFocus).toBeNull(); // elapsed time never claims real concentration
    await repos.focus.save(done);
    expect(await repos.focus.getActive()).toBeUndefined();
    expect(await repos.focus.listCompleted()).toHaveLength(1);
  });
  it('stores a self-reported focus reflection without changing recorded session time', () => {
    const completed = settle(createSession(25 * MIN, 10_000, 'task-1'), 10_000 + 25 * MIN);
    expect(completed.status).toBe('completed');
    expect(completed.confirmedFocus).toBeNull();

    const reviewed = confirmFocus(completed, true);
    expect(reviewed.confirmedFocus).toBe(true);
    expect(reviewed.durationMs).toBe(completed.durationMs);
    expect(reviewed.startedAt).toBe(completed.startedAt);
    expect(reviewed.completedAt).toBe(completed.completedAt);
    expect(remainingMs(reviewed, 10_000 + 30 * MIN)).toBe(0);
  });
  it('persists a self-reported reflection across repository reload', async () => {
    const name = `timer-review-${Math.random()}`;
    const db = new AppDB(name);
    const repos = createRepositories(db);
    const completed = settle(createSession(25 * MIN, 1_000, 'task-review'), 1_000 + 25 * MIN);
    await repos.focus.save(completed);
    await repos.focus.save(confirmFocus(completed, false));
    db.close();

    const restored = await createRepositories(new AppDB(name)).focus.listCompleted();
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({
      id: completed.id,
      linkedTaskId: 'task-review',
      confirmedFocus: false,
      durationMs: completed.durationMs,
      startedAt: completed.startedAt,
      completedAt: completed.completedAt,
    });
  });
  it('recovers a paused session without losing its frozen time', async () => {
    const name = `timer-${Math.random()}`;
    const db = new AppDB(name);
    await createRepositories(db).focus.save(pause(createSession(25 * MIN, 0), 8 * MIN));
    db.close();
    const active = await createRepositories(new AppDB(name)).focus.getActive();
    expect(remainingMs(active!, 999 * MIN)).toBe(17 * MIN);
  });
});
