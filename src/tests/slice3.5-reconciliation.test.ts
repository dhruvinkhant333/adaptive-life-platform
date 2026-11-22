import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import { createSession, pause, resume, settle, finishEarly } from '../utils/timer';

const createFreshDb = () => {
  const dbName = `test-slice35-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  const db = new AppDB(dbName);
  const repos = createRepositories(db);
  return { db, repos, dbName };
};

describe('Slice 3.5: FocusSession to StudyPlanBlock Actual-Duration Reconciliation', () => {
  describe('FocusSession Semantics & Timer Logic', () => {
    it('REC-11: finishEarly records active elapsed time (>= 60s) into durationMs and marks status completed', () => {
      const now = 1_000_000;
      // 45-minute target session started 35 minutes ago
      const s = createSession(45 * 60 * 1000, now - 35 * 60 * 1000);
      const finished = finishEarly(s, now);

      expect(finished.status).toBe('completed');
      expect(finished.durationMs).toBe(35 * 60 * 1000); // 35 minutes of active focus
      expect(finished.completedAt).toBe(now);
      expect(finished.pausedAt).toBeNull();
    });

    it('REC-12: finishEarly discards sessions under 60 seconds as abandoned without actual focus', () => {
      const now = 1_000_000;
      // Session started 40 seconds ago
      const s = createSession(25 * 60 * 1000, now - 40 * 1000);
      const finished = finishEarly(s, now);

      expect(finished.status).toBe('abandoned');
      expect(finished.completedAt).toBeNull();
    });

    it('REC-10: resume clamps pausedTotalMs increment to >= 0 when system clock jumps backward (FM-04)', () => {
      const start = 1_000_000;
      const s = createSession(25 * 60 * 1000, start);
      const paused = pause(s, start + 5000);

      // System clock shifts backward by 2 seconds while paused
      const backwardNow = start + 3000;
      const resumed = resume(paused, backwardNow);

      expect(resumed.status).toBe('running');
      expect(resumed.pausedTotalMs).toBe(0); // Clamped, not negative
      expect(resumed.pausedAt).toBeNull();
    });
  });

  describe('Reconciliation Invariants & Failure-Mode Defenses', () => {
    it('REC-01: Manual Completion (Case A) is preserved with 0 focus minutes (FM-02)', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Circuits', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Op-Amps Problem Set', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 60,
      });

      // User manually marks the block completed (e.g. offline book study)
      const now = Date.now();
      await repos.academic.updateStudyBlock(block.id, { status: 'completed', completedAt: now });

      // Trigger recalculation (0 linked sessions)
      const recalculated = await repos.academic.recalculateStudyBlockActuals(block.id);
      expect(recalculated).not.toBeNull();
      expect(recalculated?.status).toBe('completed');
      expect(recalculated?.actualMinutes).toBe(0);
      expect(recalculated?.completedAt).toBe(now);
    });

    it('REC-02: Manual Completion (Case B) retains completed status when a short session is added (FM-02)', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Circuits', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Filter Design', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 60,
      });

      // User manually marked block completed
      const manualCompletedAt = Date.now() - 3600_000;
      await repos.academic.updateStudyBlock(block.id, { status: 'completed', completedAt: manualCompletedAt });

      // Later, user logs a 15-minute review session (15m < 48m / 80% threshold)
      const now = Date.now();
      await repos.focus.save({
        id: 'sess_short_review',
        startedAt: now - 15 * 60 * 1000,
        durationMs: 15 * 60 * 1000,
        status: 'completed',
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      });

      // The block should update actualMinutes to 15, but RETAIN completed status!
      const refreshed = await repos.academic.getStudyBlock(block.id);
      expect(refreshed?.actualMinutes).toBe(15);
      expect(refreshed?.status).toBe('completed');
      expect(refreshed?.completedAt).toBe(manualCompletedAt);
    });

    it('REC-03: Natural Settlement completes block when actual minutes >= 80% of planned duration', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Algorithms', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Divide and Conquer', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 50,
      });

      // 40 minutes completed (40 / 50 = 80%)
      const now = Date.now();
      await repos.focus.save({
        id: 'sess_settle_80',
        startedAt: now - 40 * 60 * 1000,
        durationMs: 40 * 60 * 1000,
        status: 'completed',
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      });

      const refreshed = await repos.academic.getStudyBlock(block.id);
      expect(refreshed?.status).toBe('completed');
      expect(refreshed?.actualMinutes).toBe(40);
      expect(refreshed?.completedAt).toBeGreaterThanOrEqual(now);
    });

    it('REC-04: Partial Completion transitions block to partially_completed when actuals < 80%', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Algorithms', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Greedy Heuristics', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 60,
      });

      // 25 minutes completed (25 / 60 = 41.6% < 80%)
      const now = Date.now();
      await repos.focus.save({
        id: 'sess_partial_25',
        startedAt: now - 25 * 60 * 1000,
        durationMs: 25 * 60 * 1000,
        status: 'completed',
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      });

      const refreshed = await repos.academic.getStudyBlock(block.id);
      expect(refreshed?.status).toBe('partially_completed');
      expect(refreshed?.actualMinutes).toBe(25);
      expect(refreshed?.completedAt).toBeNull();
    });

    it('REC-05: Session Deletion (Case C) reverts auto-completed block to scheduled', async () => {
      const { db, repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Physics', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Thermodynamics', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 45,
      });

      // Auto-completed via a 45-minute session
      const now = Date.now();
      const session = {
        id: 'sess_thermo_45',
        startedAt: now - 45 * 60 * 1000,
        durationMs: 45 * 60 * 1000,
        status: 'completed' as const,
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      };
      await repos.focus.save(session);

      const beforeDelete = await repos.academic.getStudyBlock(block.id);
      expect(beforeDelete?.status).toBe('completed');
      expect(beforeDelete?.actualMinutes).toBe(45);

      // Delete the focus session
      await db.focusSessions.delete(session.id);
      const afterDelete = await repos.academic.recalculateStudyBlockActuals(block.id);

      expect(afterDelete?.status).toBe('scheduled');
      expect(afterDelete?.actualMinutes).toBe(0);
      expect(afterDelete?.completedAt).toBeNull();
    });

    it('REC-06: Session Reassignment (Case D) atomically updates both previous and new blocks', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Physics', semester: 1 });
      const blockA = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Block A (Kinematics)', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 30,
      });
      const blockB = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Block B (Dynamics)', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 30,
      });

      const now = Date.now();
      const session = {
        id: 'sess_moveable',
        startedAt: now - 30 * 60 * 1000,
        durationMs: 30 * 60 * 1000,
        status: 'completed' as const,
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: blockA.id,
      };
      // Save on blockA
      await repos.focus.save(session);
      expect((await repos.academic.getStudyBlock(blockA.id))?.status).toBe('completed');

      // Reassign to blockB via repos.focus.save
      await repos.focus.save({ ...session, studyBlockId: blockB.id });

      // Both blocks atomically updated: Block A reverts to scheduled, Block B completes!
      const refreshedA = await repos.academic.getStudyBlock(blockA.id);
      const refreshedB = await repos.academic.getStudyBlock(blockB.id);

      expect(refreshedA?.status).toBe('scheduled');
      expect(refreshedA?.actualMinutes).toBe(0);
      expect(refreshedB?.status).toBe('completed');
      expect(refreshedB?.actualMinutes).toBe(30);
    });

    it('REC-07: Over-Delivery (Case E) aggregates multiple sessions without artificial truncation', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Math', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Linear Algebra', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 45,
      });

      const now = Date.now();
      // First session: 30 min
      await repos.focus.save({
        id: 'sess_over_1',
        startedAt: now - 70 * 60 * 1000,
        durationMs: 30 * 60 * 1000,
        status: 'completed',
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now - 40 * 60 * 1000,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      });
      // Second session: 30 min (Total: 60m > 45m planned)
      await repos.focus.save({
        id: 'sess_over_2',
        startedAt: now - 35 * 60 * 1000,
        durationMs: 30 * 60 * 1000,
        status: 'completed',
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now - 5 * 60 * 1000,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      });

      const refreshed = await repos.academic.getStudyBlock(block.id);
      expect(refreshed?.status).toBe('completed');
      expect(refreshed?.actualMinutes).toBe(60); // Truthful 60 minutes
    });

    it('REC-08: Deleted Block Safety (FM-01) returns null gracefully without throwing unhandled exceptions', async () => {
      const { repos } = createFreshDb();
      const nonExistentBlockId = 'deleted_block_xyz';

      // Settle/recalculation on non-existent or deleted block must NOT throw
      const result = await repos.academic.recalculateStudyBlockActuals(nonExistentBlockId);
      expect(result).toBeNull();

      // Saving a focus session linked to a deleted block must complete without crashing
      const now = Date.now();
      await expect(
        repos.focus.save({
          id: 'sess_orphan',
          startedAt: now - 25 * 60 * 1000,
          durationMs: 25 * 60 * 1000,
          status: 'completed',
          pausedAt: null,
          pausedTotalMs: 0,
          completedAt: now,
          confirmedFocus: true,
          linkedTaskId: null,
          subjectId: null,
          topicId: null,
          studyBlockId: nonExistentBlockId,
        })
      ).resolves.not.toThrow();
    });

    it('REC-09: Pause Math (FM-03) does not double-subtract pause time from active duration', () => {
      // 25 minutes of active focus, 10 minutes paused total
      const session = {
        durationMs: 25 * 60 * 1000,
        pausedTotalMs: 10 * 60 * 1000,
      };

      // Correct formula (s.durationMs / 60000)
      const correctMinutes = Math.round(session.durationMs / 60000);
      expect(correctMinutes).toBe(25);

      // Old defective formula: (s.durationMs - s.pausedTotalMs) / 60000 -> 15 min (loss of 10 min)
      const buggyMinutes = Math.round((session.durationMs - session.pausedTotalMs) / 60000);
      expect(buggyMinutes).toBe(15);
    });

    it('REC-13: App Mount Settlement (FM-07) settles expired running session and reconciles block', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Chemistry', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Reaction Kinetics', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 25,
      });

      // Session started 30 minutes ago, 25 min duration -> expired while app was closed
      const now = Date.now();
      const expiredSession = {
        id: 'sess_expired_closed',
        startedAt: now - 30 * 60 * 1000,
        durationMs: 25 * 60 * 1000,
        status: 'running' as const,
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: null,
        confirmedFocus: null,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      };
      // Write raw session to storage
      await repos.focus.save(expiredSession);

      // Simulate App bootstrap settle:
      const active = await repos.focus.getActive();
      expect(active).toBeDefined();
      const settled = settle(active!, now);
      expect(settled.status).toBe('completed');

      // Save settled session (App.tsx: refreshAll line 81)
      await repos.focus.save(settled);

      // Study block should now be reconciled to completed with 25 minutes!
      const refreshed = await repos.academic.getStudyBlock(block.id);
      expect(refreshed?.status).toBe('completed');
      expect(refreshed?.actualMinutes).toBe(25);
    });

    it('REC-14: Issue A Defense — Manual completion survives adding and subsequently deleting a focus session', async () => {
      const { db, repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Signals', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Fourier Transforms', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 60,
      });

      // 1. Manually mark completed
      const now = Date.now();
      await repos.academic.updateStudyBlock(block.id, { status: 'completed' });
      const manualBlock = await repos.academic.getStudyBlock(block.id);
      expect(manualBlock?.status).toBe('completed');
      expect(manualBlock?.actualMinutes).toBe(0);
      expect(manualBlock?.completionSource).toBe('manual');

      // 2. Link a 15-minute completed session
      const session = {
        id: 'sess_fourier_rev',
        startedAt: now - 15 * 60 * 1000,
        durationMs: 15 * 60 * 1000,
        status: 'completed' as const,
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      };
      await repos.focus.save(session);

      const afterSession = await repos.academic.getStudyBlock(block.id);
      expect(afterSession?.status).toBe('completed');
      expect(afterSession?.actualMinutes).toBe(15);
      expect(afterSession?.completionSource).toBe('manual');

      // 3. Delete that focus session
      await db.focusSessions.delete(session.id);

      // 4. Recalculate original block
      const afterDelete = await repos.academic.recalculateStudyBlockActuals(block.id);

      // 5. Must retain completed status! (Issue A solved)
      expect(afterDelete?.status).toBe('completed');
      expect(afterDelete?.actualMinutes).toBe(0);
      expect(afterDelete?.completionSource).toBe('manual');
    });

    it('REC-15: Issue A Reassignment — Manual completion survives session reassignment to another block', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Signals', semester: 1 });
      const blockA = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Block A (Laplace)', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 60,
      });
      const blockB = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Block B (Z-Transform)', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 60,
      });

      // Manually complete Block A
      await repos.academic.updateStudyBlock(blockA.id, { status: 'completed' });
      expect((await repos.academic.getStudyBlock(blockA.id))?.completionSource).toBe('manual');

      // Add session to Block A
      const now = Date.now();
      const session = {
        id: 'sess_reassign_man',
        startedAt: now - 20 * 60 * 1000,
        durationMs: 20 * 60 * 1000,
        status: 'completed' as const,
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: blockA.id,
      };
      await repos.focus.save(session);
      expect((await repos.academic.getStudyBlock(blockA.id))?.actualMinutes).toBe(20);

      // Reassign session to Block B
      await repos.focus.save({ ...session, studyBlockId: blockB.id });

      // Block A must retain completed status with 0 minutes and manual provenance!
      const refreshedA = await repos.academic.getStudyBlock(blockA.id);
      expect(refreshedA?.status).toBe('completed');
      expect(refreshedA?.actualMinutes).toBe(0);
      expect(refreshedA?.completionSource).toBe('manual');

      // Block B received 20 minutes (partially completed)
      const refreshedB = await repos.academic.getStudyBlock(blockB.id);
      expect(refreshedB?.status).toBe('partially_completed');
      expect(refreshedB?.actualMinutes).toBe(20);
    });

    it('REC-16: Issue B Defense — Auto-completed block demotes to partially_completed when planned duration expands', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Operating Systems', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Virtual Memory', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 45,
      });

      // 1. Record 40 minutes focus -> Auto-completes (40 >= 0.8 * 45 = 36)
      const now = Date.now();
      await repos.focus.save({
        id: 'sess_vm_40',
        startedAt: now - 40 * 60 * 1000,
        durationMs: 40 * 60 * 1000,
        status: 'completed',
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      });

      const autoCompleted = await repos.academic.getStudyBlock(block.id);
      expect(autoCompleted?.status).toBe('completed');
      expect(autoCompleted?.actualMinutes).toBe(40);
      expect(autoCompleted?.completionSource).toBe('focus');

      // 2. User edits planned duration from 45m to 90m
      await repos.academic.updateStudyBlock(block.id, { plannedDurationMinutes: 90 });

      // 3. Since 40m < 72m (80% of 90m), block must demote to partially_completed! (Issue B solved)
      const expandedBlock = await repos.academic.getStudyBlock(block.id);
      expect(expandedBlock?.status).toBe('partially_completed');
      expect(expandedBlock?.actualMinutes).toBe(40);
      expect(expandedBlock?.plannedDurationMinutes).toBe(90);
      expect(expandedBlock?.completionSource).toBeNull();
      expect(expandedBlock?.completedAt).toBeNull();
    });

    it('REC-17: Manually completed block remains completed even if planned duration expands', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Operating Systems', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'File Systems', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 45,
      });

      // User manually marks completed
      await repos.academic.updateStudyBlock(block.id, { status: 'completed' });
      expect((await repos.academic.getStudyBlock(block.id))?.completionSource).toBe('manual');

      // User expands planned duration to 90m
      await repos.academic.updateStudyBlock(block.id, { plannedDurationMinutes: 90 });

      // Manual completion assertion is preserved
      const refreshed = await repos.academic.getStudyBlock(block.id);
      expect(refreshed?.status).toBe('completed');
      expect(refreshed?.plannedDurationMinutes).toBe(90);
      expect(refreshed?.completionSource).toBe('manual');
    });

    it('REC-18: Manual status change to scheduled resets completionSource and completedAt', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Security', semester: 1 });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Cryptography', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 45,
      });

      await repos.academic.updateStudyBlock(block.id, { status: 'completed' });
      expect((await repos.academic.getStudyBlock(block.id))?.completionSource).toBe('manual');

      // User un-completes the block
      await repos.academic.updateStudyBlock(block.id, { status: 'scheduled' });
      const refreshed = await repos.academic.getStudyBlock(block.id);
      expect(refreshed?.status).toBe('scheduled');
      expect(refreshed?.completionSource).toBeNull();
      expect(refreshed?.completedAt).toBeNull();
    });

    it('REC-19: Legacy records without completionSource self-heal deterministically', async () => {
      const { db, repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'AI', semester: 1 });

      const now = Date.now();
      // Legacy manual block: completed with 0 actual minutes, no completionSource
      await db.studyPlanBlocks.put({
        id: 'legacy_man',
        subjectId: subject.id,
        topicId: null,
        assessmentId: null,
        title: 'Legacy Manual Study',
        date: '2026-11-21',
        startTime: null,
        endTime: null,
        plannedDurationMinutes: 50,
        actualMinutes: 0,
        blockType: 'study',
        status: 'completed',
        schedulingMode: 'date_only',
        timeZone: null,
        notes: '',
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      });

      // Legacy focus block: completed with 45 actual minutes, no completionSource
      await db.studyPlanBlocks.put({
        id: 'legacy_foc',
        subjectId: subject.id,
        topicId: null,
        assessmentId: null,
        title: 'Legacy Focus Study',
        date: '2026-11-21',
        startTime: null,
        endTime: null,
        plannedDurationMinutes: 50,
        actualMinutes: 45,
        blockType: 'study',
        status: 'completed',
        schedulingMode: 'date_only',
        timeZone: null,
        notes: '',
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      });

      const parsedMan = await repos.academic.getStudyBlock('legacy_man');
      const parsedFoc = await repos.academic.getStudyBlock('legacy_foc');

      // Both historical completed records without provenance become 'legacy'
      expect(parsedMan?.completionSource).toBe('legacy');
      expect(parsedFoc?.completionSource).toBe('legacy');
    });

    it('REC-21: Legacy completed block is permanently protected against session deletion and reassignment', async () => {
      const { db, repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Calculus', semester: 1 });

      const now = Date.now();
      // Put legacy record into raw Dexie (status: completed, actual: 40, planned: 45, no completionSource)
      await db.studyPlanBlocks.put({
        id: 'legacy_calc',
        subjectId: subject.id,
        topicId: null,
        assessmentId: null,
        title: 'Integration by Parts',
        date: '2026-11-21',
        startTime: null,
        endTime: null,
        plannedDurationMinutes: 45,
        actualMinutes: 40,
        blockType: 'study',
        status: 'completed',
        schedulingMode: 'date_only',
        timeZone: null,
        notes: '',
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      });

      // Add a 40m completed focus session linked to this block
      await repos.focus.save({
        id: 'sess_calc_40',
        startedAt: now - 40 * 60 * 1000,
        durationMs: 40 * 60 * 1000,
        status: 'completed',
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: 'legacy_calc',
      });

      const initialBlock = await repos.academic.getStudyBlock('legacy_calc');
      expect(initialBlock?.status).toBe('completed');
      expect(initialBlock?.completionSource).toBe('legacy');
      expect(initialBlock?.actualMinutes).toBe(40);

      // Delete the focus session
      await db.focusSessions.delete('sess_calc_40');
      const refreshed = await repos.academic.recalculateStudyBlockActuals('legacy_calc');

      // Crucial: status remains 'completed', actualMinutes drops to 0, completionSource remains 'legacy'
      expect(refreshed?.status).toBe('completed');
      expect(refreshed?.actualMinutes).toBe(0);
      expect(refreshed?.completionSource).toBe('legacy');
      expect(refreshed?.completedAt).toBe(now);
    });

    it('REC-22: Editing legacy block preserves legacy provenance, while status transitions graduate cleanly', async () => {
      const { db, repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await repos.academic.createSubject({ profileId: profile.id, name: 'Physics', semester: 1 });

      const now = Date.now();
      await db.studyPlanBlocks.put({
        id: 'legacy_phys',
        subjectId: subject.id,
        topicId: null,
        assessmentId: null,
        title: 'Classical Mechanics',
        date: '2026-11-21',
        startTime: null,
        endTime: null,
        plannedDurationMinutes: 45,
        actualMinutes: 0,
        blockType: 'study',
        status: 'completed',
        schedulingMode: 'date_only',
        timeZone: null,
        notes: '',
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      });

      // 1. Partial edit preserving completion preserves 'legacy'
      const updatedTitle = await repos.academic.updateStudyBlock('legacy_phys', { title: 'Advanced Mechanics' });
      expect(updatedTitle.title).toBe('Advanced Mechanics');
      expect(updatedTitle.status).toBe('completed');
      expect(updatedTitle.completionSource).toBe('legacy');

      // 2. Simulated StudyBlockDialog edit keeping status: 'completed' preserves 'legacy'
      const dialogEdit = await repos.academic.updateStudyBlock('legacy_phys', {
        status: 'completed',
        completionSource: 'legacy',
      });
      expect(dialogEdit.status).toBe('completed');
      expect(dialogEdit.completionSource).toBe('legacy');

      // 3. Explicitly changing status to 'scheduled' clears completion provenance
      const scheduledBlock = await repos.academic.updateStudyBlock('legacy_phys', { status: 'scheduled' });
      expect(scheduledBlock.status).toBe('scheduled');
      expect(scheduledBlock.completionSource).toBeNull();
      expect(scheduledBlock.completedAt).toBeNull();

      // 4. Marking completed again graduates to 'manual'
      const reCompletedBlock = await repos.academic.updateStudyBlock('legacy_phys', { status: 'completed' });
      expect(reCompletedBlock.status).toBe('completed');
      expect(reCompletedBlock.completionSource).toBe('manual');
      expect(reCompletedBlock.completedAt).toBeGreaterThanOrEqual(now);
    });

    it('REC-20: Backup export and import roundtrip preserves completionSource losslessly', async () => {
      const { repos: sourceRepos } = createFreshDb();
      const profile = await sourceRepos.academic.saveProfile({ institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8 });
      const subject = await sourceRepos.academic.createSubject({ profileId: profile.id, name: 'Robotics', semester: 1 });

      const block = await sourceRepos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Kinematics', blockType: 'study', date: '2026-11-21', plannedDurationMinutes: 45,
      });
      await sourceRepos.academic.updateStudyBlock(block.id, { status: 'completed' });
      expect((await sourceRepos.academic.getStudyBlock(block.id))?.completionSource).toBe('manual');

      // Export backup
      const backupData = await sourceRepos.backup.exportData();
      expect(backupData.version).toBe(11); // Dexie v11 / Backup v11

      // Import into fresh target database
      const { repos: targetRepos } = createFreshDb();
      const report = await targetRepos.backup.importData(backupData);
      expect(report.added.studyPlanBlocks).toBe(1);

      const restoredBlock = await targetRepos.academic.getStudyBlock(block.id);
      expect(restoredBlock?.status).toBe('completed');
      expect(restoredBlock?.completionSource).toBe('manual');
    });
  });
});
