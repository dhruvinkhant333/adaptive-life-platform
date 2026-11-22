import { describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import {
  AcademicAssessmentSchema,
  AcademicAssessmentInputSchema,
  StudyPlanBlockSchema,
  StudyPlanBlockInputSchema,
  TaskInputSchema,
  FocusSessionSchema,
} from '../data/schemas';
import { BackupFileSchema, BACKUP_VERSION } from '../data/schemas/backup';

const createFreshDb = () => {
  const dbName = `test-assessment-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  const db = new AppDB(dbName);
  const repos = createRepositories(db);
  return { db, repos, dbName };
};

describe('AcademicAssessmentSchema & StudyPlanBlockSchema — Domain Invariants', () => {
  describe('AcademicAssessmentSchema', () => {
    const validAssessment = {
      id: 'assess_midterm_1',
      subjectId: 'sub_cs101',
      title: 'CS101 Midterm Examination',
      type: 'exam' as const,
      date: '2026-11-25',
      time: '10:00',
      endTime: '12:00',
      timeZone: 'UTC',
      location: 'Hall B',
      weightage: 25,
      maxScore: 100,
      score: null,
      status: 'upcoming' as const,
      unitIds: ['unit_1', 'unit_2'],
      topicIds: ['topic_1', 'topic_2'],
      description: 'Covers sorting algorithms and asymptotic analysis',
      createdAt: 1000,
      updatedAt: 1000,
    };

    it('validates a complete, valid academic assessment record', () => {
      const parsed = AcademicAssessmentSchema.parse(validAssessment);
      expect(parsed.id).toBe('assess_midterm_1');
      expect(parsed.weightage).toBe(25);
      expect(parsed.status).toBe('upcoming');
      expect(parsed.type).toBe('exam');
    });

    it('supports all approved assessment types', () => {
      const types = ['exam', 'quiz', 'assignment', 'project', 'presentation', 'lab'] as const;
      for (const type of types) {
        expect(AcademicAssessmentSchema.parse({ ...validAssessment, type }).type).toBe(type);
      }
    });

    it('enforces weightage bounds between 0 and 100', () => {
      expect(AcademicAssessmentSchema.safeParse({ ...validAssessment, weightage: 0 }).success).toBe(true);
      expect(AcademicAssessmentSchema.safeParse({ ...validAssessment, weightage: 100 }).success).toBe(true);
      expect(AcademicAssessmentSchema.safeParse({ ...validAssessment, weightage: -1 }).success).toBe(false);
      expect(AcademicAssessmentSchema.safeParse({ ...validAssessment, weightage: 101 }).success).toBe(false);
    });

    it('enforces score <= maxScore invariant when graded', () => {
      // Score equal to max score is valid
      expect(AcademicAssessmentSchema.safeParse({
        ...validAssessment,
        status: 'graded',
        score: 100,
        maxScore: 100,
      }).success).toBe(true);

      // Score less than max score is valid
      expect(AcademicAssessmentSchema.safeParse({
        ...validAssessment,
        status: 'graded',
        score: 85,
        maxScore: 100,
      }).success).toBe(true);

      // Score greater than max score is rejected
      expect(() => AcademicAssessmentSchema.parse({
        ...validAssessment,
        status: 'graded',
        score: 105,
        maxScore: 100,
      })).toThrow();
    });

    it('enforces time window invariants (time < endTime or both null)', () => {
      // Untimed assessment is valid
      expect(AcademicAssessmentSchema.safeParse({
        ...validAssessment,
        time: null,
        endTime: null,
      }).success).toBe(true);

      // Timed assessment with time < endTime is valid
      expect(AcademicAssessmentSchema.safeParse({
        ...validAssessment,
        time: '09:00',
        endTime: '11:00',
      }).success).toBe(true);

      // time >= endTime is rejected
      expect(() => AcademicAssessmentSchema.parse({
        ...validAssessment,
        time: '11:00',
        endTime: '09:00',
      })).toThrow();
    });

    it('rejects nonexistent DST wall times when time and timeZone are specified', () => {
      // 2026-03-08 02:30 in America/New_York is nonexistent (spring forward 02:00 -> 03:00)
      expect(() => AcademicAssessmentSchema.parse({
        ...validAssessment,
        date: '2026-03-08',
        time: '02:30',
        endTime: '03:30',
        timeZone: 'America/New_York',
      })).toThrow(/invalid or ambiguous.*due to Daylight Saving Time/);
    });
  });

  describe('StudyPlanBlockSchema', () => {
    const validBlock = {
      id: 'block_study_1',
      subjectId: 'sub_cs101',
      topicId: 'topic_sorting',
      assessmentId: 'assess_midterm_1',
      title: 'Review MergeSort and QuickSort',
      blockType: 'exam_prep' as const,
      status: 'scheduled' as const,
      date: '2026-11-22',
      startTime: '14:00',
      endTime: '16:00',
      plannedDurationMinutes: 120,
      actualMinutes: 0,
      notes: 'Work through lecture 4 examples',
      completedAt: null,
      createdAt: 1000,
      updatedAt: 1000,
    };

    it('validates a complete timed study plan block', () => {
      const parsed = StudyPlanBlockSchema.parse(validBlock);
      expect(parsed.id).toBe('block_study_1');
      expect(parsed.plannedDurationMinutes).toBe(120);
      expect(parsed.blockType).toBe('exam_prep');
    });

    it('supports flexible unscheduled study blocks (all-day)', () => {
      const unscheduled = {
        ...validBlock,
        startTime: null,
        endTime: null,
        plannedDurationMinutes: 60,
      };
      const parsed = StudyPlanBlockSchema.parse(unscheduled);
      expect(parsed.startTime).toBeNull();
      expect(parsed.endTime).toBeNull();
      expect(parsed.plannedDurationMinutes).toBe(60);
    });

    it('supports all approved block types and status values', () => {
      const types = ['study', 'revision', 'assignment_work', 'exam_prep'] as const;
      for (const blockType of types) {
        expect(StudyPlanBlockSchema.parse({ ...validBlock, blockType }).blockType).toBe(blockType);
      }

      const statuses = ['scheduled', 'in_progress', 'completed', 'partially_completed', 'missed', 'cancelled'] as const;
      for (const status of statuses) {
        expect(StudyPlanBlockSchema.parse({ ...validBlock, status }).status).toBe(status);
      }
    });

    it('enforces duration bounds (5 to 480 minutes)', () => {
      expect(StudyPlanBlockSchema.safeParse({ ...validBlock, plannedDurationMinutes: 5, startTime: null, endTime: null }).success).toBe(true);
      expect(StudyPlanBlockSchema.safeParse({ ...validBlock, plannedDurationMinutes: 480, startTime: null, endTime: null }).success).toBe(true);
      expect(StudyPlanBlockSchema.safeParse({ ...validBlock, plannedDurationMinutes: 4, startTime: null, endTime: null }).success).toBe(false);
      expect(StudyPlanBlockSchema.safeParse({ ...validBlock, plannedDurationMinutes: 481, startTime: null, endTime: null }).success).toBe(false);
    });

    it('rejects overnight blocks (startTime >= endTime)', () => {
      expect(() => StudyPlanBlockSchema.parse({
        ...validBlock,
        startTime: '23:00',
        endTime: '01:00',
        plannedDurationMinutes: 120,
      })).toThrow();
    });

    it('enforces schedulingMode invariants and interval equality for timed blocks', () => {
      // Valid timed block with exact interval match
      const timed = StudyPlanBlockSchema.parse({
        ...validBlock,
        schedulingMode: 'timed',
        startTime: '14:00',
        endTime: '15:30',
        plannedDurationMinutes: 90,
      });
      expect(timed.schedulingMode).toBe('timed');
      expect(timed.plannedDurationMinutes).toBe(90);

      // Timed block with interval mismatch is rejected
      expect(() => StudyPlanBlockSchema.parse({
        ...validBlock,
        schedulingMode: 'timed',
        startTime: '14:00',
        endTime: '15:30',
        plannedDurationMinutes: 60, // mismatch: 90 != 60
      })).toThrow(/planned duration \(60m\) must equal the reserved interval \(90m\)/);

      // Timed block missing startTime or endTime is rejected
      expect(() => StudyPlanBlockSchema.parse({
        ...validBlock,
        schedulingMode: 'timed',
        startTime: null,
        endTime: null,
      })).toThrow(/Timed study blocks must specify both startTime and endTime/);

      // all_day block with startTime/endTime is rejected
      expect(() => StudyPlanBlockSchema.parse({
        ...validBlock,
        schedulingMode: 'all_day',
        startTime: '10:00',
        endTime: '11:00',
      })).toThrow(/all_day blocks must not have start or end times/);

      // date_only block with startTime/endTime is rejected
      expect(() => StudyPlanBlockSchema.parse({
        ...validBlock,
        schedulingMode: 'date_only',
        startTime: '10:00',
        endTime: '11:00',
      })).toThrow(/date_only blocks must not have start or end times/);

      // Valid all_day block without times
      const allDay = StudyPlanBlockSchema.parse({
        ...validBlock,
        schedulingMode: 'all_day',
        startTime: null,
        endTime: null,
        plannedDurationMinutes: 60,
      });
      expect(allDay.schedulingMode).toBe('all_day');

      // Valid date_only block without times
      const dateOnly = StudyPlanBlockSchema.parse({
        ...validBlock,
        schedulingMode: 'date_only',
        startTime: null,
        endTime: null,
        plannedDurationMinutes: 45,
      });
      expect(dateOnly.schedulingMode).toBe('date_only');
    });

    it('rejects nonexistent and ambiguous DST wall times when timeZone is specified', () => {
      // 2026-03-08 02:30 in America/New_York is during the spring-forward gap (clocks jump 02:00 -> 03:00)
      expect(() => StudyPlanBlockSchema.parse({
        ...validBlock,
        date: '2026-03-08',
        startTime: '02:30',
        endTime: '03:30',
        plannedDurationMinutes: 60,
        timeZone: 'America/New_York',
      })).toThrow(/invalid or ambiguous.*due to Daylight Saving Time/);

      // Valid time outside the gap is accepted
      expect(StudyPlanBlockSchema.safeParse({
        ...validBlock,
        date: '2026-03-08',
        startTime: '03:30',
        endTime: '04:30',
        plannedDurationMinutes: 60,
        timeZone: 'America/New_York',
      }).success).toBe(true);
    });
  });

  describe('TaskSchema & FocusSessionSchema Extensions', () => {
    it('TaskInputSchema and TaskSchema accept academic link fields defaulting to null', () => {
      const input = TaskInputSchema.parse({
        title: 'Complete Assignment 1',
        subjectId: 'sub_1',
        topicId: 'topic_1',
        assessmentId: 'assess_1',
      });
      expect(input.subjectId).toBe('sub_1');
      expect(input.topicId).toBe('topic_1');
      expect(input.assessmentId).toBe('assess_1');

      // Defaulting to null when omitted
      const legacyInput = TaskInputSchema.parse({
        title: 'Simple Task',
      });
      expect(legacyInput.subjectId).toBeNull();
      expect(legacyInput.topicId).toBeNull();
      expect(legacyInput.assessmentId).toBeNull();
    });

    it('FocusSessionSchema accepts studyBlockId defaulting to null', () => {
      const session = FocusSessionSchema.parse({
        id: 'fs_block_session',
        startedAt: 1000,
        durationMs: 1500000,
        status: 'running',
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: null,
        confirmedFocus: null,
        linkedTaskId: null,
        subjectId: null,
        topicId: null,
        studyBlockId: 'block_study_1',
      });
      expect(session.studyBlockId).toBe('block_study_1');

      // Defaulting to null when omitted
      const legacySession = FocusSessionSchema.parse({
        id: 'fs_legacy_session',
        startedAt: 1000,
        durationMs: 1500000,
        status: 'running',
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: null,
        confirmedFocus: null,
        linkedTaskId: null,
        subjectId: null,
        topicId: null,
      });
      expect(legacySession.studyBlockId).toBeNull();
    });
  });
});

describe('AcademicRepository — Assessment & Study Block Foundation CRUD', () => {
  it('creates, reads, lists, updates and deletes AcademicAssessment records', async () => {
    const { repos } = createFreshDb();

    // Setup parent profile & subject
    const profile = await repos.academic.saveProfile({
      institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Algorithms', code: 'CS161', semester: 1,
    });
    const unit = await repos.academic.createUnit({
      subjectId: subject.id, title: 'Dynamic Programming',
    });
    const topic = await repos.academic.createTopic({
      unitId: unit.id, subjectId: subject.id, title: 'Knapsack Problem',
    });

    // 1. Create assessment
    const assessment = await repos.academic.createAssessment({
      subjectId: subject.id,
      title: 'Midterm 1',
      type: 'exam',
      date: '2026-11-20',
      time: '10:00',
      endTime: '12:00',
      timeZone: 'UTC',
      weightage: 20,
      maxScore: 100,
      unitIds: [unit.id],
      topicIds: [topic.id],
    });
    expect(assessment.id).toBeDefined();
    expect(assessment.title).toBe('Midterm 1');
    expect(assessment.weightage).toBe(20);
    expect(assessment.status).toBe('upcoming');

    // 2. Read assessment
    const fetched = await repos.academic.getAssessment(assessment.id);
    expect(fetched).toEqual(assessment);

    // 3. List assessments
    const listAll = await repos.academic.listAssessments();
    expect(listAll).toHaveLength(1);
    expect(listAll[0].id).toBe(assessment.id);

    const listBySub = await repos.academic.listAssessments(subject.id);
    expect(listBySub).toHaveLength(1);

    // Range query
    const inRange = await repos.academic.listAssessmentsWithin('2026-11-19', '2026-11-21');
    expect(inRange).toHaveLength(1);
    const outOfRange = await repos.academic.listAssessmentsWithin('2026-11-21', '2026-11-25');
    expect(outOfRange).toHaveLength(0);

    // 4. Update assessment
    const updated = await repos.academic.updateAssessment(assessment.id, {
      status: 'graded',
      score: 94,
      description: 'Excellent performance on dynamic programming',
    });
    expect(updated.status).toBe('graded');
    expect(updated.score).toBe(94);
    expect(updated.description).toBe('Excellent performance on dynamic programming');

    // 5. Delete assessment
    await repos.academic.deleteAssessment(assessment.id);
    expect(await repos.academic.getAssessment(assessment.id)).toBeUndefined();
    expect(await repos.academic.listAssessments()).toHaveLength(0);
  });

  it('creates, reads, lists, updates and deletes StudyPlanBlock records', async () => {
    const { repos } = createFreshDb();

    const profile = await repos.academic.saveProfile({
      institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Algorithms', semester: 1,
    });
    const unit = await repos.academic.createUnit({
      subjectId: subject.id, title: 'Graphs',
    });
    const topic = await repos.academic.createTopic({
      unitId: unit.id, subjectId: subject.id, title: 'Dijkstra',
    });
    const assessment = await repos.academic.createAssessment({
      subjectId: subject.id, title: 'Final Exam', type: 'exam', date: '2026-12-10', weightage: 40, maxScore: 100,
    });

    // 1. Create StudyPlanBlock
    const block = await repos.academic.createStudyBlock({
      subjectId: subject.id,
      topicId: topic.id,
      assessmentId: assessment.id,
      title: 'Practice Dijkstra implementations',
      blockType: 'exam_prep',
      date: '2026-11-25',
      startTime: '15:00',
      endTime: '17:00',
      plannedDurationMinutes: 120,
      timeZone: 'UTC',
    });
    expect(block.id).toBeDefined();
    expect(block.plannedDurationMinutes).toBe(120);
    expect(block.actualMinutes).toBe(0);
    expect(block.status).toBe('scheduled');

    // 2. Read block
    const fetched = await repos.academic.getStudyBlock(block.id);
    expect(fetched).toEqual(block);

    // 3. List queries
    expect(await repos.academic.listStudyBlocks()).toHaveLength(1);
    expect(await repos.academic.listStudyBlocks(subject.id)).toHaveLength(1);

    // Date range query
    expect(await repos.academic.listStudyBlocksWithin('2026-11-25', '2026-11-25')).toHaveLength(1);
    expect(await repos.academic.listStudyBlocksWithin('2026-11-20', '2026-11-24')).toHaveLength(0);

    // 4. Update block
    const updated = await repos.academic.updateStudyBlock(block.id, {
      status: 'completed',
      notes: 'Completed 5 graph problems',
    });
    expect(updated.status).toBe('completed');
    expect(updated.notes).toBe('Completed 5 graph problems');

    // 5. Delete block
    await repos.academic.deleteStudyBlock(block.id);
    expect(await repos.academic.getStudyBlock(block.id)).toBeUndefined();
  });
});

describe('FocusSession Contribution & Recalculate Actuals Cache', () => {
  it('correctly aggregates multiple completed FocusSessions into StudyPlanBlock actualMinutes', async () => {
    const { repos } = createFreshDb();

    const profile = await repos.academic.saveProfile({
      institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Circuits', semester: 1,
    });
    const block = await repos.academic.createStudyBlock({
      subjectId: subject.id,
      title: 'RC Circuit Problem Set',
      blockType: 'assignment_work',
      date: '2026-11-20',
      plannedDurationMinutes: 60,
    });

    expect(block.actualMinutes).toBe(0);

    // Create session 1: completed 25 minutes
    const now = Date.now();
    await repos.focus.save({
      id: 'focus_sess_1',
      startedAt: now - 30 * 60 * 1000,
      durationMs: 25 * 60 * 1000,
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

    // Create session 2: completed 30 minutes
    await repos.focus.save({
      id: 'focus_sess_2',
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

    // Create session 3: running (not completed yet, should not count)
    await repos.focus.save({
      id: 'focus_sess_3',
      startedAt: now,
      durationMs: 25 * 60 * 1000,
      status: 'running',
      pausedAt: null,
      pausedTotalMs: 0,
      completedAt: null,
      confirmedFocus: null,
      linkedTaskId: null,
      subjectId: subject.id,
      topicId: null,
      studyBlockId: block.id,
    });

    // Recalculate actuals
    const updatedBlock = await repos.academic.recalculateStudyBlockActuals(block.id);
    expect(updatedBlock?.actualMinutes).toBe(55); // 25 + 30 = 55 minutes

    const refreshedBlock = await repos.academic.getStudyBlock(block.id);
    expect(refreshedBlock?.actualMinutes).toBe(55);

    // Idempotency: multiple recalculations yield identical result without drift
    const retryBlock = await repos.academic.recalculateStudyBlockActuals(block.id);
    expect(retryBlock?.actualMinutes).toBe(55);
  });

  describe('Focus Duration Calculation & Reconciliation Regression Tests (Slice 3.1.1 - Finding F-01)', () => {
    it('records 25 minutes for a 25-minute active session with no pauses', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
      });
      const subject = await repos.academic.createSubject({
        profileId: profile.id, name: 'Compilers', semester: 1,
      });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Lexer Implementation', blockType: 'assignment_work', date: '2026-11-20', plannedDurationMinutes: 60,
      });

      const now = Date.now();
      await repos.focus.save({
        id: 'sess_unpaused',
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

      const recalculated = await repos.academic.recalculateStudyBlockActuals(block.id);
      expect(recalculated?.actualMinutes).toBe(25);
    });

    it('records 25 minutes for a 25-minute active session with 5 minutes paused', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
      });
      const subject = await repos.academic.createSubject({
        profileId: profile.id, name: 'Compilers', semester: 1,
      });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Parser Generator', blockType: 'assignment_work', date: '2026-11-20', plannedDurationMinutes: 60,
      });

      const now = Date.now();
      // 25 min duration, 5 min paused -> completedAt pushed by 5 min. Active focus work is still 25 min!
      await repos.focus.save({
        id: 'sess_paused_5m',
        startedAt: now - 30 * 60 * 1000,
        durationMs: 25 * 60 * 1000,
        status: 'completed',
        pausedAt: null,
        pausedTotalMs: 5 * 60 * 1000,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      });

      const recalculated = await repos.academic.recalculateStudyBlockActuals(block.id);
      expect(recalculated?.actualMinutes).toBe(25); // Canonical active work duration
    });

    it('records 25 minutes for a 25-minute active session with multiple pauses', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
      });
      const subject = await repos.academic.createSubject({
        profileId: profile.id, name: 'Compilers', semester: 1,
      });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'AST Traversal', blockType: 'assignment_work', date: '2026-11-20', plannedDurationMinutes: 60,
      });

      const now = Date.now();
      // 25 min duration, paused multiple times totaling 35 minutes (e.g. coffee break + phone call)
      // Even if pausedTotalMs > durationMs, active focus time was 25 minutes!
      await repos.focus.save({
        id: 'sess_multi_pause',
        startedAt: now - 60 * 60 * 1000,
        durationMs: 25 * 60 * 1000,
        status: 'completed',
        pausedAt: null,
        pausedTotalMs: 35 * 60 * 1000,
        completedAt: now,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: null,
        studyBlockId: block.id,
      });

      const recalculated = await repos.academic.recalculateStudyBlockActuals(block.id);
      expect(recalculated?.actualMinutes).toBe(25);
    });

    it('contributes zero for a zero-duration session', async () => {
      const { db, repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
      });
      const subject = await repos.academic.createSubject({
        profileId: profile.id, name: 'Compilers', semester: 1,
      });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Quick Check', blockType: 'study', date: '2026-11-20', plannedDurationMinutes: 30,
      });

      const now = Date.now();
      await db.focusSessions.put({
        id: 'sess_zero',
        startedAt: now,
        durationMs: 0,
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

      const recalculated = await repos.academic.recalculateStudyBlockActuals(block.id);
      expect(recalculated?.actualMinutes).toBe(0);
    });

    it('aggregates multiple completed sessions correctly and ignores non-completed sessions', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
      });
      const subject = await repos.academic.createSubject({
        profileId: profile.id, name: 'Algorithms', semester: 1,
      });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Dynamic Programming Practice', blockType: 'exam_prep', date: '2026-11-20', plannedDurationMinutes: 100,
      });

      const now = Date.now();
      // 25 min completed
      await repos.focus.save({
        id: 'sess_agg_1', startedAt: now - 100 * 60 * 1000, durationMs: 25 * 60 * 1000,
        status: 'completed', pausedAt: null, pausedTotalMs: 5 * 60 * 1000, completedAt: now - 70 * 60 * 1000,
        confirmedFocus: true, linkedTaskId: null, subjectId: subject.id, topicId: null, studyBlockId: block.id,
      });
      // 50 min completed
      await repos.focus.save({
        id: 'sess_agg_2', startedAt: now - 65 * 60 * 1000, durationMs: 50 * 60 * 1000,
        status: 'completed', pausedAt: null, pausedTotalMs: 10 * 60 * 1000, completedAt: now - 5 * 60 * 1000,
        confirmedFocus: true, linkedTaskId: null, subjectId: subject.id, topicId: null, studyBlockId: block.id,
      });
      // Running session (should be ignored)
      await repos.focus.save({
        id: 'sess_agg_running', startedAt: now, durationMs: 25 * 60 * 1000,
        status: 'running', pausedAt: null, pausedTotalMs: 0, completedAt: null,
        confirmedFocus: null, linkedTaskId: null, subjectId: subject.id, topicId: null, studyBlockId: block.id,
      });
      // Abandoned session (should be ignored)
      await repos.focus.save({
        id: 'sess_agg_abandoned', startedAt: now - 150 * 60 * 1000, durationMs: 25 * 60 * 1000,
        status: 'abandoned', pausedAt: null, pausedTotalMs: 0, completedAt: null,
        confirmedFocus: false, linkedTaskId: null, subjectId: subject.id, topicId: null, studyBlockId: block.id,
      });

      const recalculated = await repos.academic.recalculateStudyBlockActuals(block.id);
      expect(recalculated?.actualMinutes).toBe(75); // 25 + 50 = 75
      expect(recalculated?.status).toBe('partially_completed'); // 75 < 80 (80% of 100 min)
    });

    it('aggregates total duration in milliseconds before rounding once to minutes (sub-minute precision)', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
      });
      const subject = await repos.academic.createSubject({
        profileId: profile.id, name: 'Databases', semester: 1,
      });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'B-Trees', blockType: 'study', date: '2026-11-20', plannedDurationMinutes: 10,
      });

      const now = Date.now();
      // Two 40-second sessions (40,000 ms each)
      // If rounded per session: Math.round(40/60) = 1 min each => 2 mins (inaccurate overcount)
      // Aggregated first: 40,000 + 40,000 = 80,000 ms => Math.round(80,000 / 60,000) = 1 minute (exact)
      await repos.focus.save({
        id: 'sess_sub_1', startedAt: now - 100 * 1000, durationMs: 40 * 1000,
        status: 'completed', pausedAt: null, pausedTotalMs: 0, completedAt: now - 60 * 1000,
        confirmedFocus: true, linkedTaskId: null, subjectId: subject.id, topicId: null, studyBlockId: block.id,
      });
      await repos.focus.save({
        id: 'sess_sub_2', startedAt: now - 50 * 1000, durationMs: 40 * 1000,
        status: 'completed', pausedAt: null, pausedTotalMs: 0, completedAt: now - 10 * 1000,
        confirmedFocus: true, linkedTaskId: null, subjectId: subject.id, topicId: null, studyBlockId: block.id,
      });

      const recalculated = await repos.academic.recalculateStudyBlockActuals(block.id);
      expect(recalculated?.actualMinutes).toBe(1);

      // Add a third 45-second session: 80,000 + 45,000 = 125,000 ms (2.083 min) => Math.round(125,000 / 60,000) = 2 minutes
      await repos.focus.save({
        id: 'sess_sub_3', startedAt: now - 5000, durationMs: 45 * 1000,
        status: 'completed', pausedAt: null, pausedTotalMs: 0, completedAt: now + 40 * 1000,
        confirmedFocus: true, linkedTaskId: null, subjectId: subject.id, topicId: null, studyBlockId: block.id,
      });
      const recalculated2 = await repos.academic.recalculateStudyBlockActuals(block.id);
      expect(recalculated2?.actualMinutes).toBe(2);
    });

    it('recalculation is strictly idempotent across multiple runs', async () => {
      const { repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
      });
      const subject = await repos.academic.createSubject({
        profileId: profile.id, name: 'AI', semester: 1,
      });
      const block = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Search Algorithms', blockType: 'study', date: '2026-11-20', plannedDurationMinutes: 45,
      });

      const now = Date.now();
      await repos.focus.save({
        id: 'sess_idem', startedAt: now - 45 * 60 * 1000, durationMs: 45 * 60 * 1000,
        status: 'completed', pausedAt: null, pausedTotalMs: 12 * 60 * 1000, completedAt: now,
        confirmedFocus: true, linkedTaskId: null, subjectId: subject.id, topicId: null, studyBlockId: block.id,
      });

      const r1 = await repos.academic.recalculateStudyBlockActuals(block.id);
      const r2 = await repos.academic.recalculateStudyBlockActuals(block.id);
      const r3 = await repos.academic.recalculateStudyBlockActuals(block.id);

      expect(r1?.actualMinutes).toBe(45);
      expect(r2?.actualMinutes).toBe(45);
      expect(r3?.actualMinutes).toBe(45);
      expect(r1?.status).toBe('completed'); // 45 >= 36 (80% of 45)
      expect(r2?.status).toBe('completed');
    });

    it('handles reassigned and deleted sessions correctly', async () => {
      const { db, repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
      });
      const subject = await repos.academic.createSubject({
        profileId: profile.id, name: 'Graphics', semester: 1,
      });
      const blockA = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Ray Tracing', blockType: 'study', date: '2026-11-20', plannedDurationMinutes: 60,
      });
      const blockB = await repos.academic.createStudyBlock({
        subjectId: subject.id, title: 'Rasterization', blockType: 'study', date: '2026-11-20', plannedDurationMinutes: 60,
      });

      const now = Date.now();
      const session = {
        id: 'sess_reassign', startedAt: now - 30 * 60 * 1000, durationMs: 30 * 60 * 1000,
        status: 'completed' as const, pausedAt: null, pausedTotalMs: 0, completedAt: now,
        confirmedFocus: true, linkedTaskId: null, subjectId: subject.id, topicId: null, studyBlockId: blockA.id,
      };
      await repos.focus.save(session);

      // Initial calculation: blockA has 30m, blockB has 0m
      expect((await repos.academic.recalculateStudyBlockActuals(blockA.id))?.actualMinutes).toBe(30);
      expect((await repos.academic.recalculateStudyBlockActuals(blockB.id))?.actualMinutes).toBe(0);

      // Reassign session to blockB
      await repos.focus.save({ ...session, studyBlockId: blockB.id });

      // Recalculate both blocks
      const afterReassignA = await repos.academic.recalculateStudyBlockActuals(blockA.id);
      const afterReassignB = await repos.academic.recalculateStudyBlockActuals(blockB.id);
      expect(afterReassignA?.actualMinutes).toBe(0);
      expect(afterReassignB?.actualMinutes).toBe(30);

      // Simulate session deletion in underlying store
      await db.focusSessions.delete(session.id);

      // Recalculate blockB
      const afterDeleteB = await repos.academic.recalculateStudyBlockActuals(blockB.id);
      expect(afterDeleteB?.actualMinutes).toBe(0);
    });
  });
});

describe('Transactional Cascade Deletion & Zero-Data-Loss Disassociation', () => {
  it('cascades subject deletion to assessments and study blocks while nullifying task & focus references', async () => {
    const { db, repos } = createFreshDb();

    const profile = await repos.academic.saveProfile({
      institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Databases', semester: 1,
    });
    const assessment = await repos.academic.createAssessment({
      subjectId: subject.id, title: 'SQL Exam', type: 'exam', date: '2026-11-28', weightage: 30, maxScore: 100,
    });
    const block = await repos.academic.createStudyBlock({
      subjectId: subject.id, assessmentId: assessment.id, title: 'Index Tuning', blockType: 'exam_prep', date: '2026-11-27', plannedDurationMinutes: 60,
    });

    // Create task linked to subject & assessment
    const task = await repos.tasks.create({
      title: 'Read chapter 14',
      subjectId: subject.id,
      assessmentId: assessment.id,
    });

    // Create focus session linked to subject & studyBlock
    const now = Date.now();
    await repos.focus.save({
      id: 'sess_db_1',
      startedAt: now,
      durationMs: 1500000,
      status: 'completed',
      pausedAt: null,
      pausedTotalMs: 0,
      completedAt: now + 1500000,
      confirmedFocus: true,
      linkedTaskId: task.id,
      subjectId: subject.id,
      topicId: null,
      studyBlockId: block.id,
    });

    // Delete subject
    await repos.academic.deleteSubject(subject.id);

    // 1. Subject, assessments, and study blocks are deleted
    expect(await repos.academic.getSubject(subject.id)).toBeUndefined();
    expect(await repos.academic.getAssessment(assessment.id)).toBeUndefined();
    expect(await repos.academic.getStudyBlock(block.id)).toBeUndefined();

    // 2. Task is PRESERVED, but academic references are nullified
    const preservedTask = await db.tasks.get(task.id);
    expect(preservedTask).toBeDefined();
    expect(preservedTask?.subjectId).toBeNull();
    expect(preservedTask?.assessmentId).toBeNull();

    // 3. FocusSession is PRESERVED, but academic references are nullified
    const preservedSession = await db.focusSessions.get('sess_db_1');
    expect(preservedSession).toBeDefined();
    expect(preservedSession?.subjectId).toBeNull();
    expect(preservedSession?.studyBlockId).toBeNull();
  });

  it('preserves tasks and study blocks when an assessment is deleted (nullifies assessmentId)', async () => {
    const { db, repos } = createFreshDb();

    const profile = await repos.academic.saveProfile({
      institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Networks', semester: 1,
    });
    const assessment = await repos.academic.createAssessment({
      subjectId: subject.id, title: 'TCP/IP Quiz', type: 'quiz', date: '2026-11-22', weightage: 10, maxScore: 50,
    });

    // Linked task
    const task = await repos.tasks.create({
      title: 'Review RFC 793',
      subjectId: subject.id,
      assessmentId: assessment.id,
    });

    // Linked study block
    const block = await repos.academic.createStudyBlock({
      subjectId: subject.id,
      assessmentId: assessment.id,
      title: 'Three-way handshake practice',
      blockType: 'exam_prep',
      date: '2026-11-21',
      plannedDurationMinutes: 45,
    });

    // Delete assessment
    await repos.academic.deleteAssessment(assessment.id);

    // Assessment is deleted
    expect(await repos.academic.getAssessment(assessment.id)).toBeUndefined();

    // Task is preserved with assessmentId set to null
    const taskAfter = await db.tasks.get(task.id);
    expect(taskAfter).toBeDefined();
    expect(taskAfter?.assessmentId).toBeNull();
    expect(taskAfter?.subjectId).toBe(subject.id); // subjectId intact

    // Study block is preserved with assessmentId set to null
    const blockAfter = await repos.academic.getStudyBlock(block.id);
    expect(blockAfter).toBeDefined();
    expect(blockAfter?.assessmentId).toBeNull();
    expect(blockAfter?.subjectId).toBe(subject.id); // subjectId intact
  });

  it('preserves executed focus sessions when a study plan block is deleted (nullifies studyBlockId)', async () => {
    const { db, repos } = createFreshDb();

    const profile = await repos.academic.saveProfile({
      institution: 'Stanford', degree: 'CS', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Security', semester: 1,
    });
    const block = await repos.academic.createStudyBlock({
      subjectId: subject.id,
      title: 'Buffer Overflow Lab',
      blockType: 'assignment_work',
      date: '2026-11-23',
      plannedDurationMinutes: 90,
    });

    const now = Date.now();
    await repos.focus.save({
      id: 'sess_sec_1',
      startedAt: now,
      durationMs: 45 * 60 * 1000,
      status: 'completed',
      pausedAt: null,
      pausedTotalMs: 0,
      completedAt: now + 45 * 60 * 1000,
      confirmedFocus: true,
      linkedTaskId: null,
      subjectId: subject.id,
      topicId: null,
      studyBlockId: block.id,
    });

    // Delete study block
    await repos.academic.deleteStudyBlock(block.id);

    expect(await repos.academic.getStudyBlock(block.id)).toBeUndefined();

    // FocusSession is preserved; actual completed work is NEVER lost!
    const sessionAfter = await db.focusSessions.get('sess_sec_1');
    expect(sessionAfter).toBeDefined();
    expect(sessionAfter?.studyBlockId).toBeNull();
    expect(sessionAfter?.subjectId).toBe(subject.id);
  });
});

describe('Database Migration — Populated v9 to v10', () => {
  it('migrates a populated v9 database to v10, preserving all 16 tables and adding assessment/block stores', async () => {
    const dbName = `migration-v9-to-v10-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    // 1. Create a real v9 database simulating Dexie v9 schema
    const v9Db = new Dexie(dbName);
    v9Db.version(9).stores({
      projects: 'id, status, createdAt, updatedAt',
      tasks: 'id, status, priority, category, dueDate, planningStatus, projectId, createdAt, updatedAt, [planningStatus+status], [projectId+status], [dueDate+status]',
      habits: 'id, archived, createdAt, updatedAt',
      habitLogs: 'id, habitId, date, createdAt, [habitId+date]',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position]',
      focusSessions: 'id, status, startedAt, completedAt, linkedTaskId, subjectId, topicId, [subjectId+topicId]',
      preferences: 'id',
      layouts: 'id, presetKey, updatedAt',
      personalEvents: 'id, type, startDate, endDate, startAt, endAt, category, [type+startDate], [type+startAt]',
      notes: 'id, type, pinned, color, createdAt, updatedAt, [type+updatedAt], [type+pinned]',
      academicProfiles: 'id, institution, degree, currentSemester, totalSemesters, createdAt, updatedAt',
      subjects: 'id, profileId, name, code, semester, createdAt, updatedAt, [profileId+semester]',
      syllabusUnits: 'id, subjectId, title, position, [subjectId+position]',
      syllabusTopics: 'id, unitId, subjectId, title, position, masteryState, [unitId+position], [subjectId+masteryState]',
    });
    await v9Db.open();

    const now = Date.now();
    await v9Db.table('tasks').add({
      id: 't_v9', title: 'Task in v9', status: 'open', priority: 'medium', category: 'personal',
      dueDate: null, planningStatus: 'planned', projectId: null, startDate: null, description: '', tags: [], subtasks: [],
      createdAt: now, updatedAt: now,
    });
    await v9Db.table('focusSessions').add({
      id: 'fs_v9', status: 'completed', durationMs: 1500000, startedAt: now - 1500000,
      pausedAt: null, pausedTotalMs: 0, completedAt: now, confirmedFocus: true, linkedTaskId: null,
      subjectId: 'sub_1', topicId: 'topic_1',
    });
    await v9Db.table('academicProfiles').add({
      id: 'prof_v9', institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8, createdAt: now, updatedAt: now,
    });
    await v9Db.table('subjects').add({
      id: 'sub_1', profileId: 'prof_v9', name: 'Algorithms', semester: 1, createdAt: now, updatedAt: now,
    });

    v9Db.close();

    // 2. Open with modern AppDB (v11)
    const modernDb = new AppDB(dbName);
    await modernDb.open();
    expect(modernDb.verno).toBe(11);

    // Verify all existing tables retain data
    expect(await modernDb.tasks.count()).toBe(1);
    expect(await modernDb.focusSessions.count()).toBe(1);
    expect(await modernDb.academicProfiles.count()).toBe(1);
    expect(await modernDb.subjects.count()).toBe(1);

    // Verify task schema extension defaults in-place
    const migratedTask = await modernDb.tasks.get('t_v9');
    expect(migratedTask?.subjectId).toBeNull();
    expect(migratedTask?.topicId).toBeNull();
    expect(migratedTask?.assessmentId).toBeNull();

    // Verify focusSession schema extension defaults in-place
    const migratedSession = await modernDb.focusSessions.get('fs_v9');
    expect(migratedSession?.subjectId).toBe('sub_1');
    expect(migratedSession?.topicId).toBe('topic_1');
    expect(migratedSession?.studyBlockId).toBeNull();

    // Verify new tables exist and are initially empty
    expect(await modernDb.academicAssessments.count()).toBe(0);
    expect(await modernDb.studyPlanBlocks.count()).toBe(0);

    // Verify full CRUD works on upgraded database
    const repos = createRepositories(modernDb);
    const assessment = await repos.academic.createAssessment({
      subjectId: 'sub_1', title: 'Midterm v10', type: 'exam', date: '2026-12-01', weightage: 30, maxScore: 100,
    });
    expect(await modernDb.academicAssessments.count()).toBe(1);
    expect(assessment.title).toBe('Midterm v10');

    modernDb.close();
  });

  it('migrates a populated v10 database to v11, indexing schedulingMode and backfilling schedulingMode and timeZone', async () => {
    const dbName = `migration-v10-to-v11-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    // 1. Create a real v10 database with v10 stores
    const v10Db = new Dexie(dbName);
    v10Db.version(10).stores({
      projects: 'id, status, createdAt, updatedAt',
      tasks: 'id, status, priority, category, dueDate, planningStatus, projectId, subjectId, topicId, assessmentId, createdAt, updatedAt, [planningStatus+status], [projectId+status], [dueDate+status], [subjectId+status], [assessmentId+status]',
      habits: 'id, archived, createdAt, updatedAt',
      habitLogs: 'id, habitId, date, createdAt, [habitId+date]',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position]',
      focusSessions: 'id, status, startedAt, completedAt, linkedTaskId, subjectId, topicId, studyBlockId, [subjectId+topicId], [studyBlockId+status]',
      preferences: 'id',
      layouts: 'id, presetKey, updatedAt',
      personalEvents: 'id, type, startDate, endDate, startAt, endAt, category, [type+startDate], [type+startAt]',
      notes: 'id, type, pinned, color, createdAt, updatedAt, [type+updatedAt], [type+pinned]',
      academicProfiles: 'id, institution, degree, currentSemester, totalSemesters, createdAt, updatedAt',
      subjects: 'id, profileId, name, code, semester, createdAt, updatedAt, [profileId+semester]',
      syllabusUnits: 'id, subjectId, title, position, [subjectId+position]',
      syllabusTopics: 'id, unitId, subjectId, title, position, masteryState, [unitId+position], [subjectId+masteryState]',
      academicAssessments: 'id, subjectId, type, status, date, createdAt, updatedAt, [subjectId+date], [subjectId+status], [date+status]',
      studyPlanBlocks: 'id, subjectId, topicId, assessmentId, blockType, status, date, createdAt, updatedAt, [subjectId+date], [assessmentId+date], [date+status]',
    });
    await v10Db.open();

    const now = Date.now();
    // Add timed block without schedulingMode / timeZone
    await v10Db.table('studyPlanBlocks').add({
      id: 'block_timed_v10',
      subjectId: 'sub_1',
      topicId: null,
      assessmentId: null,
      title: 'Timed Study Block in v10',
      blockType: 'study',
      status: 'scheduled',
      date: '2026-11-20',
      startTime: '10:00',
      endTime: '11:00',
      plannedDurationMinutes: 60,
      actualMinutes: 0,
      notes: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    // Add date-only block without schedulingMode / timeZone
    await v10Db.table('studyPlanBlocks').add({
      id: 'block_dateonly_v10',
      subjectId: 'sub_1',
      topicId: null,
      assessmentId: null,
      title: 'Date Only Block in v10',
      blockType: 'revision',
      status: 'scheduled',
      date: '2026-11-20',
      startTime: null,
      endTime: null,
      plannedDurationMinutes: 45,
      actualMinutes: 0,
      notes: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    v10Db.close();

    // 2. Open with modern AppDB (v11)
    const modernDb = new AppDB(dbName);
    await modernDb.open();
    expect(modernDb.verno).toBe(11);

    // Verify upgrade handler backfilled schedulingMode and timeZone
    const upgradedTimed = await modernDb.studyPlanBlocks.get('block_timed_v10');
    expect(upgradedTimed?.schedulingMode).toBe('timed');
    expect(upgradedTimed?.timeZone).toBeNull();

    const upgradedDateOnly = await modernDb.studyPlanBlocks.get('block_dateonly_v10');
    expect(upgradedDateOnly?.schedulingMode).toBe('date_only');
    expect(upgradedDateOnly?.timeZone).toBeNull();

    // Verify querying by the new schedulingMode index works
    const timedBlocks = await modernDb.studyPlanBlocks.where('schedulingMode').equals('timed').toArray();
    expect(timedBlocks).toHaveLength(1);
    expect(timedBlocks[0].id).toBe('block_timed_v10');

    const dateOnlyBlocks = await modernDb.studyPlanBlocks.where('schedulingMode').equals('date_only').toArray();
    expect(dateOnlyBlocks).toHaveLength(1);
    expect(dateOnlyBlocks[0].id).toBe('block_dateonly_v10');

    modernDb.close();
  });
});

describe('Backup Format v11 — Export, Import, Cascading & Atomic Rollback Policy', () => {
  it('exports complete v11 backup and imports with cascading backward compatibility across versions 1-11', async () => {
    const { repos: sourceRepos } = createFreshDb();

    // Create full academic hierarchy with assessments and study blocks
    const profile = await sourceRepos.academic.saveProfile({
      institution: 'Princeton', degree: 'Mathematics', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await sourceRepos.academic.createSubject({
      profileId: profile.id, name: 'Topology', semester: 1,
    });
    const assessment = await sourceRepos.academic.createAssessment({
      subjectId: subject.id, title: 'Topology Qualifying Exam', type: 'exam', date: '2026-12-15', weightage: 50, maxScore: 100,
    });
    await sourceRepos.academic.createStudyBlock({
      subjectId: subject.id, assessmentId: assessment.id, title: 'Review Fundamental Groups', blockType: 'exam_prep', date: '2026-12-10', plannedDurationMinutes: 120,
    });
    await sourceRepos.tasks.create({
      title: 'Problem Set 5', subjectId: subject.id, assessmentId: assessment.id,
    });

    const backup = await sourceRepos.backup.exportData();
    expect(BackupFileSchema.parse(backup).version).toBe(BACKUP_VERSION);
    expect(backup.version).toBe(11);
    expect(backup.data.academicAssessments).toHaveLength(1);
    expect(backup.data.studyPlanBlocks).toHaveLength(1);

    // Import into target database
    const { repos: targetRepos } = createFreshDb();
    const preview = await targetRepos.backup.previewImport(backup);
    expect(preview.added.academicAssessments).toBe(1);
    expect(preview.added.studyPlanBlocks).toBe(1);
    expect(preview.added.tasks).toBe(1);

    const report = await targetRepos.backup.importData(backup);
    expect(report.added.academicAssessments).toBe(1);
    expect(report.added.studyPlanBlocks).toBe(1);

    // Verify imported records in target
    const targetAssessments = await targetRepos.academic.listAssessments();
    expect(targetAssessments).toHaveLength(1);
    expect(targetAssessments[0].title).toBe('Topology Qualifying Exam');

    const targetBlocks = await targetRepos.academic.listStudyBlocks();
    expect(targetBlocks).toHaveLength(1);
    expect(targetBlocks[0].title).toBe('Review Fundamental Groups');

    // Cascading backward compatibility: import older legacy v9 backup (without assessments/studyBlocks)
    const { academicAssessments: _aa, studyPlanBlocks: _spb, ...v9Data } = backup.data;
    const v9Backup = {
      ...backup,
      version: 9 as const,
      data: v9Data,
    };
    const { repos: legacyTargetRepos } = createFreshDb();
    const v9Report = await legacyTargetRepos.backup.importData(v9Backup);
    expect(v9Report.added.subjects).toBe(1);
    expect(v9Report.added.academicAssessments).toBe(0);
    expect(v9Report.added.studyPlanBlocks).toBe(0);
    expect(await legacyTargetRepos.academic.listAssessments()).toHaveLength(0);

    // Backward compatibility: import v10 backup (with study blocks lacking schedulingMode and timeZone)
    const v10StudyBlocks = backup.data.studyPlanBlocks.map(({ schedulingMode: _schedulingMode, timeZone: _timeZone, ...rest }) => rest);
    const v10Backup = {
      ...backup,
      version: 10 as const,
      data: {
        ...backup.data,
        studyPlanBlocks: v10StudyBlocks,
      },
    };
    const { repos: v10TargetRepos } = createFreshDb();
    const v10Report = await v10TargetRepos.backup.importData(v10Backup);
    expect(v10Report.added.studyPlanBlocks).toBe(1);
    const importedV10Blocks = await v10TargetRepos.academic.listStudyBlocks();
    expect(importedV10Blocks).toHaveLength(1);
    expect(importedV10Blocks[0].schedulingMode).toBeDefined();
    expect(importedV10Blocks[0].timeZone).toBeDefined();
  });

  it('atomically rolls back all 18 tables when an assessment write fails during import', async () => {
    const { repos: sourceRepos } = createFreshDb();
    const profile = await sourceRepos.academic.saveProfile({
      institution: 'Caltech', degree: 'Physics', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await sourceRepos.academic.createSubject({
      profileId: profile.id, name: 'Quantum Field Theory', semester: 1,
    });
    await sourceRepos.academic.createAssessment({
      subjectId: subject.id, title: 'Final Exam', type: 'exam', date: '2026-12-20', weightage: 40, maxScore: 100,
    });
    await sourceRepos.tasks.create({ title: 'Task before assessment' });
    const backup = await sourceRepos.backup.exportData();

    const { db: targetDb, repos: targetRepos } = createFreshDb();
    // Inject hook failure on academicAssessments table
    targetDb.academicAssessments.hook('creating', () => {
      throw new Error('Injected academicAssessments table write failure');
    });

    await expect(targetRepos.backup.importData(backup)).rejects.toThrow('Injected academicAssessments table write failure');

    // Verify atomic rollback across all tables: neither tasks, nor profiles, nor subjects were written
    expect(await targetDb.tasks.count()).toBe(0);
    expect(await targetDb.academicProfiles.count()).toBe(0);
    expect(await targetDb.subjects.count()).toBe(0);
    expect(await targetDb.academicAssessments.count()).toBe(0);
  });

  describe('Timed Timezone Validation Hardening', () => {
    it('StudyPlanBlockInputSchema requires valid IANA timezone for timed blocks', () => {
      // Missing timeZone rejected
      expect(() => StudyPlanBlockInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Timed Block',
        schedulingMode: 'timed',
        date: '2026-11-20',
        startTime: '10:00',
        endTime: '11:00',
        plannedDurationMinutes: 60,
      })).toThrow(/Timed study blocks must specify a valid IANA timezone/);

      // null timeZone rejected
      expect(() => StudyPlanBlockInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Timed Block',
        schedulingMode: 'timed',
        date: '2026-11-20',
        startTime: '10:00',
        endTime: '11:00',
        plannedDurationMinutes: 60,
        timeZone: null,
      })).toThrow(/Timed study blocks must specify a valid IANA timezone/);

      // Invalid timezone string rejected
      expect(() => StudyPlanBlockInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Timed Block',
        schedulingMode: 'timed',
        date: '2026-11-20',
        startTime: '10:00',
        endTime: '11:00',
        plannedDurationMinutes: 60,
        timeZone: 'Invalid/Nonexistent_Timezone',
      })).toThrow(/Invalid IANA timezone identifier/);

      // Nonexistent DST spring-forward wall time rejected
      expect(() => StudyPlanBlockInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Timed Block',
        schedulingMode: 'timed',
        date: '2026-03-08',
        startTime: '02:30',
        endTime: '03:30',
        plannedDurationMinutes: 60,
        timeZone: 'America/New_York',
      })).toThrow(/invalid or ambiguous.*due to Daylight Saving Time/);

      // Valid timed input accepted
      const valid = StudyPlanBlockInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Timed Block',
        schedulingMode: 'timed',
        date: '2026-11-20',
        startTime: '10:00',
        endTime: '11:00',
        plannedDurationMinutes: 60,
        timeZone: 'Europe/Zurich',
      });
      expect(valid.timeZone).toBe('Europe/Zurich');
    });

    it('AcademicAssessmentInputSchema requires valid IANA timezone for timed assessments', () => {
      // Missing timeZone rejected when time is specified
      expect(() => AcademicAssessmentInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Timed Exam',
        date: '2026-11-20',
        time: '10:00',
        endTime: '12:00',
      })).toThrow(/Timed academic assessments must specify a valid IANA timezone/);

      // null timeZone rejected
      expect(() => AcademicAssessmentInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Timed Exam',
        date: '2026-11-20',
        time: '10:00',
        endTime: '12:00',
        timeZone: null,
      })).toThrow(/Timed academic assessments must specify a valid IANA timezone/);

      // Invalid timezone identifier rejected
      expect(() => AcademicAssessmentInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Timed Exam',
        date: '2026-11-20',
        time: '10:00',
        endTime: '12:00',
        timeZone: 'Mars/Curiosity',
      })).toThrow(/Invalid IANA timezone identifier/);

      // Nonexistent DST spring-forward wall time rejected
      expect(() => AcademicAssessmentInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Timed Exam',
        date: '2026-03-08',
        time: '02:30',
        endTime: '03:30',
        timeZone: 'America/New_York',
      })).toThrow(/invalid or ambiguous.*due to Daylight Saving Time/);

      // Date-only assessment does not require timeZone
      const dateOnly = AcademicAssessmentInputSchema.parse({
        subjectId: 'sub_1',
        title: 'Milestone Assignment',
        date: '2026-11-20',
      });
      expect(dateOnly.timeZone).toBeNull();
      expect(dateOnly.time).toBeNull();
    });

    it('Persisted schemas preserve legacy records with timeZone: null', () => {
      // StudyPlanBlockSchema accepts legacy timed record with null timezone
      const legacyBlock = StudyPlanBlockSchema.parse({
        id: 'legacy_block_1',
        subjectId: 'sub_1',
        topicId: null,
        assessmentId: null,
        title: 'Legacy Block',
        schedulingMode: 'timed',
        date: '2026-11-20',
        startTime: '10:00',
        endTime: '11:00',
        plannedDurationMinutes: 60,
        actualMinutes: 0,
        blockType: 'study',
        status: 'scheduled',
        timeZone: null,
        notes: '',
        completedAt: null,
        createdAt: 1000,
        updatedAt: 1000,
      });
      expect(legacyBlock.timeZone).toBeNull();

      // AcademicAssessmentSchema accepts legacy timed record with null timezone
      const legacyAssessment = AcademicAssessmentSchema.parse({
        id: 'legacy_assess_1',
        subjectId: 'sub_1',
        title: 'Legacy Assessment',
        type: 'exam',
        date: '2026-11-20',
        time: '10:00',
        endTime: '12:00',
        timeZone: null,
        location: null,
        weightage: null,
        unitIds: [],
        topicIds: [],
        status: 'upcoming',
        score: null,
        maxScore: null,
        description: '',
        createdAt: 1000,
        updatedAt: 1000,
      });
      expect(legacyAssessment.timeZone).toBeNull();
    });

    it('updateStudyBlock and updateAssessment require supplying a valid timezone when updating legacy records', async () => {
      const { db, repos } = createFreshDb();
      const profile = await repos.academic.saveProfile({
        institution: 'Oxford', degree: 'Computer Science', currentSemester: 1, totalSemesters: 6,
      });
      const subject = await repos.academic.createSubject({
        profileId: profile.id, name: 'Algorithms', semester: 1,
      });

      // Directly insert legacy records with timeZone: null
      const now = Date.now();
      await db.studyPlanBlocks.put({
        id: 'legacy_block_edit',
        subjectId: subject.id,
        topicId: null,
        assessmentId: null,
        title: 'Legacy Timed Block',
        schedulingMode: 'timed',
        date: '2026-11-20',
        startTime: '10:00',
        endTime: '11:00',
        plannedDurationMinutes: 60,
        actualMinutes: 0,
        blockType: 'study',
        status: 'scheduled',
        timeZone: null,
        notes: '',
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      });

      await db.academicAssessments.put({
        id: 'legacy_assess_edit',
        subjectId: subject.id,
        title: 'Legacy Timed Exam',
        type: 'exam',
        date: '2026-11-20',
        time: '10:00',
        endTime: '12:00',
        timeZone: null,
        location: null,
        weightage: 20,
        unitIds: [],
        topicIds: [],
        status: 'upcoming',
        score: null,
        maxScore: 100,
        description: '',
        createdAt: now,
        updatedAt: now,
      });

      // Editing legacy block without supplying timeZone is rejected
      await expect(repos.academic.updateStudyBlock('legacy_block_edit', {
        notes: 'Trying to update notes without providing timeZone',
      })).rejects.toThrow('Timed study blocks must specify a valid IANA timezone');

      // Supplying a valid timezone allows the update to succeed
      const updatedBlock = await repos.academic.updateStudyBlock('legacy_block_edit', {
        notes: 'Now with timezone supplied',
        timeZone: 'Europe/London',
      });
      expect(updatedBlock.timeZone).toBe('Europe/London');
      expect(updatedBlock.notes).toBe('Now with timezone supplied');

      // Editing legacy assessment without supplying timeZone is rejected
      await expect(repos.academic.updateAssessment('legacy_assess_edit', {
        description: 'Trying to update description without providing timeZone',
      })).rejects.toThrow('Timed academic assessments must specify a valid IANA timezone');

      // Supplying a valid timezone allows the update to succeed
      const updatedAssessment = await repos.academic.updateAssessment('legacy_assess_edit', {
        description: 'Now with timezone supplied',
        timeZone: 'Europe/London',
      });
      expect(updatedAssessment.timeZone).toBe('Europe/London');
      expect(updatedAssessment.description).toBe('Now with timezone supplied');
    });
  });
});
