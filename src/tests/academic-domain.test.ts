import { describe, it, expect } from 'vitest';
import Dexie from 'dexie';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import {
  AcademicProfileSchema,
  SubjectSchema,
  SyllabusUnitSchema,
  SyllabusTopicSchema,
  MasteryEvidenceSchema,
  QuizMasteryEvidenceSchema,
  AttestationMasteryEvidenceSchema,
  FocusSessionSchema,
  NoteRecordSchema,
} from '../data/schemas';
import {
  BACKUP_VERSION,
  BackupFileSchema,
  BackupImportFileSchema,
} from '../data/schemas/backup';

function createFreshDb() {
  const dbName = `academic-test-${Math.random()}`;
  const db = new AppDB(dbName);
  const repos = createRepositories(db);
  return { db, repos };
}

describe('Academic Domain — Schemas & Validation Invariants', () => {
  describe('AcademicProfileSchema', () => {
    const validProfile = {
      id: 'prof_1',
      institution: 'University of Technology',
      degree: 'B.S. Computer Science',
      currentSemester: 3,
      totalSemesters: 8,
      gradingScale: 'gpa_10' as const,
      targetGpa: 9.0,
      createdAt: 1000,
      updatedAt: 1000,
    };

    it('validates a correct profile record', () => {
      const parsed = AcademicProfileSchema.parse(validProfile);
      expect(parsed.institution).toBe('University of Technology');
      expect(parsed.gradingScale).toBe('gpa_10');
    });

    it('enforces currentSemester <= totalSemesters invariant', () => {
      expect(() => AcademicProfileSchema.parse({
        ...validProfile,
        currentSemester: 9,
        totalSemesters: 8,
      })).toThrow(/Current semester cannot exceed total semesters/);
    });

    it('enforces timestamp invariant updatedAt >= createdAt', () => {
      expect(() => AcademicProfileSchema.parse({
        ...validProfile,
        createdAt: 2000,
        updatedAt: 1999,
      })).toThrow(/updatedAt cannot be earlier than createdAt/);
    });

    it('strictly validates targetGpa against gradingScale', () => {
      // gpa_4: max 4.0
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'gpa_4',
        targetGpa: 3.9,
      }).success).toBe(true);
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'gpa_4',
        targetGpa: 4.0,
      }).success).toBe(true);
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'gpa_4',
        targetGpa: 4.1,
      }).success).toBe(false);

      // gpa_10: max 10.0
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'gpa_10',
        targetGpa: 9.8,
      }).success).toBe(true);
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'gpa_10',
        targetGpa: 10.1,
      }).success).toBe(false);

      // percentage: max 100
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'percentage',
        targetGpa: 95,
      }).success).toBe(true);
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'percentage',
        targetGpa: 100.5,
      }).success).toBe(false);

      // letter: does not assume universal 4.0 numeric cap; supports type-safe targetGrade
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'letter',
        targetGpa: 3.8,
        targetGrade: 'A',
      }).success).toBe(true);
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'letter',
        targetGpa: null,
        targetGrade: 'A+',
      }).success).toBe(true);
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'letter',
        targetGpa: 4.5, // Non-4.0 scale institutions (e.g. 4.3 or 5.0) are permitted
        targetGrade: '1st',
      }).success).toBe(true);

      // Setting targetGrade on non-letter scale is rejected
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'gpa_10',
        targetGpa: 9.0,
        targetGrade: 'A',
      }).success).toBe(false);

      // Null targetGpa is always allowed
      expect(AcademicProfileSchema.safeParse({
        ...validProfile,
        gradingScale: 'gpa_4',
        targetGpa: null,
      }).success).toBe(true);
    });
  });

  describe('SubjectSchema & SyllabusUnitSchema', () => {
    it('validates subject schema and hex color format', () => {
      const validSubject = {
        id: 'sub_1',
        profileId: 'prof_1',
        name: 'Algorithms & Data Structures',
        code: 'CS201',
        color: '#10B981',
        credits: 4,
        semester: 3,
        status: 'active' as const,
        createdAt: 1000,
        updatedAt: 1000,
      };
      expect(SubjectSchema.parse(validSubject).name).toBe('Algorithms & Data Structures');

      // Invalid hex color
      expect(() => SubjectSchema.parse({
        ...validSubject,
        color: 'green',
      })).toThrow(/valid 6-character hex/);
    });

    it('validates syllabus unit schema and weightage bounds', () => {
      const validUnit = {
        id: 'unit_1',
        subjectId: 'sub_1',
        unitNumber: 1,
        title: 'Divide and Conquer',
        description: 'Binary search, merge sort, quick sort',
        weightage: 25,
        createdAt: 1000,
        updatedAt: 1000,
      };
      expect(SyllabusUnitSchema.parse(validUnit).unitNumber).toBe(1);

      // Invalid unitNumber < 1
      expect(() => SyllabusUnitSchema.parse({
        ...validUnit,
        unitNumber: 0,
      })).toThrow(/Unit number must be at least 1/);

      // Invalid weightage > 100
      expect(() => SyllabusUnitSchema.parse({
        ...validUnit,
        weightage: 105,
      })).toThrow();
    });
  });

  describe('MasteryEvidenceSchema & SyllabusTopicSchema', () => {
    const validQuizEvidence = {
      type: 'quiz_score' as const,
      scorePercent: 85,
      completedAt: 1500,
      summary: 'Passed unit quiz 1',
    };

    const validAttestation = {
      type: 'attestation' as const,
      memoryRecallConfirmed: true as const,
      independentProblemSolvingConfirmed: true as const,
      attestedAt: 1500,
      notes: 'Able to implement quicksort from memory',
    };

    it('validates quiz score evidence with >= 80% threshold', () => {
      const parsedUnion = MasteryEvidenceSchema.parse(validQuizEvidence);
      expect(parsedUnion.type).toBe('quiz_score');
      if (parsedUnion.type === 'quiz_score') {
        expect(parsedUnion.scorePercent).toBe(85);
      }
      expect(QuizMasteryEvidenceSchema.parse(validQuizEvidence).scorePercent).toBe(85);
      expect(() => QuizMasteryEvidenceSchema.parse({
        ...validQuizEvidence,
        scorePercent: 79,
      })).toThrow(/Score must be at least 80%/);
    });

    it('validates attestation evidence requiring active confirmations', () => {
      expect(MasteryEvidenceSchema.parse(validAttestation).type).toBe('attestation');
      expect(AttestationMasteryEvidenceSchema.parse(validAttestation).memoryRecallConfirmed).toBe(true);
      expect(() => AttestationMasteryEvidenceSchema.parse({
        ...validAttestation,
        memoryRecallConfirmed: false as never,
      })).toThrow();
    });

    it('enforces tri-gate invariants on SyllabusTopicSchema', () => {
      const baseTopic = {
        id: 'topic_1',
        unitId: 'unit_1',
        subjectId: 'sub_1',
        title: 'Master Theorem',
        position: 0,
        masteryState: 'not_started' as const,
        confidence: 0,
        difficulty: 'medium' as const,
        estimatedMinutes: 45,
        targetCompletionDate: null,
        completedAt: null,
        masteryEvidence: null,
        createdAt: 1000,
        updatedAt: 1000,
      };

      // Clean unstarted topic
      expect(SyllabusTopicSchema.parse(baseTopic).masteryState).toBe('not_started');

      // Unstarted topic cannot have assessed confidence (1-5)
      expect(() => SyllabusTopicSchema.parse({
        ...baseTopic,
        confidence: 2,
      })).toThrow(/must not be in not_started state/);

      // Mastered topic MUST have completedAt, masteryEvidence, and confidence >= 4
      const masteredTopic = {
        ...baseTopic,
        masteryState: 'mastered' as const,
        confidence: 4,
        completedAt: 2000,
        masteryEvidence: validQuizEvidence,
      };
      expect(SyllabusTopicSchema.parse(masteredTopic).masteryState).toBe('mastered');

      // Mastered without completedAt fails
      expect(() => SyllabusTopicSchema.parse({
        ...masteredTopic,
        completedAt: null,
      })).toThrow(/Mastered topics must have a completedAt timestamp/);

      // Mastered without masteryEvidence fails (Anti-vanity gate!)
      expect(() => SyllabusTopicSchema.parse({
        ...masteredTopic,
        masteryEvidence: null,
      })).toThrow(/Mastered topics must have explicit mastery evidence/);

      // Mastered with confidence < 4 fails
      expect(() => SyllabusTopicSchema.parse({
        ...masteredTopic,
        confidence: 3,
      })).toThrow(/Mastered topics must have confidence of at least 4/);

      // Non-mastered topic must NOT have completedAt
      expect(() => SyllabusTopicSchema.parse({
        ...baseTopic,
        masteryState: 'practicing',
        confidence: 3,
        completedAt: 2000,
      })).toThrow(/Unmastered topics must not have a completedAt timestamp/);

      // Topics in not_started state must NOT have masteryEvidence
      expect(() => SyllabusTopicSchema.parse({
        ...baseTopic,
        masteryState: 'not_started',
        confidence: 0,
        masteryEvidence: validQuizEvidence,
      })).toThrow(/Topics in not_started state cannot have mastery evidence/);

      // Unmastered topic in revision or practicing CAN retain historical evidence (no throw)
      const topicInRevisionWithEvidence = SyllabusTopicSchema.parse({
        ...baseTopic,
        masteryState: 'revision',
        confidence: 3,
        masteryEvidence: validQuizEvidence,
      });
      expect(topicInRevisionWithEvidence.masteryEvidence).toEqual(validQuizEvidence);
    });
  });
});

describe('AcademicRepository — CRUD, Safe Reordering & Ownership Validation', () => {
  it('manages academic profile lifecycle', async () => {
    const { repos } = createFreshDb();
    expect(await repos.academic.getProfile()).toBeUndefined();

    const created = await repos.academic.saveProfile({
      institution: 'MIT',
      degree: 'Computer Science',
      currentSemester: 1,
      totalSemesters: 8,
      gradingScale: 'gpa_4',
      targetGpa: 3.8,
    });
    expect(created.id).toBeDefined();
    expect(created.institution).toBe('MIT');

    const fetched = await repos.academic.getProfile();
    expect(fetched?.id).toBe(created.id);

    const updated = await repos.academic.updateProfile(created.id, {
      currentSemester: 2,
    });
    expect(updated.currentSemester).toBe(2);
  });

  it('validates referential ownership on subject, unit and topic creation', async () => {
    const { repos } = createFreshDb();

    // Subject creation rejects non-existent profile
    await expect(repos.academic.createSubject({
      profileId: 'non_existent_profile',
      name: 'Physics',
      semester: 1,
    })).rejects.toThrow(/Referenced academic profile does not exist/);

    const profile = await repos.academic.saveProfile({
      institution: 'Stanford',
      degree: 'Physics',
      currentSemester: 1,
      totalSemesters: 8,
    });

    const subject = await repos.academic.createSubject({
      profileId: profile.id,
      name: 'Classical Mechanics',
      semester: 1,
    });
    expect(subject.id).toBeDefined();

    // Unit creation rejects non-existent subject
    await expect(repos.academic.createUnit({
      subjectId: 'non_existent_subject',
      title: 'Newtonian Dynamics',
    })).rejects.toThrow(/Referenced subject does not exist/);

    const unit = await repos.academic.createUnit({
      subjectId: subject.id,
      title: 'Kinematics',
    });
    expect(unit.unitNumber).toBe(1);

    // Topic creation rejects non-existent unit
    await expect(repos.academic.createTopic({
      unitId: 'non_existent_unit',
      subjectId: subject.id,
      title: 'Motion in One Dimension',
    })).rejects.toThrow(/Referenced syllabus unit does not exist/);

    // Topic creation rejects subjectId mismatch with unit
    await expect(repos.academic.createTopic({
      unitId: unit.id,
      subjectId: 'mismatched_subject_id',
      title: 'Motion in One Dimension',
    })).rejects.toThrow(/Referential mismatch/);

    const topic = await repos.academic.createTopic({
      unitId: unit.id,
      subjectId: subject.id,
      title: 'Motion in One Dimension',
    });
    expect(topic.position).toBe(0);
    expect(topic.masteryState).toBe('not_started');
    expect(topic.confidence).toBe(0);
  });

  it('reorders syllabus units safely with contiguous 1-indexed numbering', async () => {
    const { repos } = createFreshDb();
    const profile = await repos.academic.saveProfile({
      institution: 'Uni', degree: 'Math', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Calculus', semester: 1,
    });

    const u1 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Limits' });
    const u2 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Derivatives' });
    const u3 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Integrals' });

    expect(u1.unitNumber).toBe(1);
    expect(u2.unitNumber).toBe(2);
    expect(u3.unitNumber).toBe(3);

    // Reorder: [u3, u1, u2]
    const reordered = await repos.academic.reorderUnits(subject.id, [u3.id, u1.id, u2.id]);
    expect(reordered.map((u) => u.title)).toEqual(['Integrals', 'Limits', 'Derivatives']);
    expect(reordered.map((u) => u.unitNumber)).toEqual([1, 2, 3]);

    // Reject invalid unit IDs (missing or foreign)
    await expect(repos.academic.reorderUnits(subject.id, [u1.id, u2.id])).rejects.toThrow(/Invalid unit reorder IDs/);
    await expect(repos.academic.reorderUnits(subject.id, [u1.id, u2.id, 'foreign_id'])).rejects.toThrow(/Unit foreign_id does not belong/);
  });

  it('reorders syllabus topics and moves topics across units', async () => {
    const { repos } = createFreshDb();
    const profile = await repos.academic.saveProfile({
      institution: 'Uni', degree: 'CS', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Networking', semester: 1,
    });
    const u1 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Physical Layer' });
    const u2 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Data Link Layer' });

    const t1 = await repos.academic.createTopic({ unitId: u1.id, subjectId: subject.id, title: 'Bandwidth' });
    const t2 = await repos.academic.createTopic({ unitId: u1.id, subjectId: subject.id, title: 'Fiber Optics' });
    const t3 = await repos.academic.createTopic({ unitId: u2.id, subjectId: subject.id, title: 'Framing' });

    expect(t1.position).toBe(0);
    expect(t2.position).toBe(1);
    expect(t3.position).toBe(0);

    // Reorder within u1: [t2, t1]
    const reordered = await repos.academic.reorderTopics(u1.id, [t2.id, t1.id]);
    expect(reordered.map((t) => t.title)).toEqual(['Fiber Optics', 'Bandwidth']);
    expect(reordered.map((t) => t.position)).toEqual([0, 1]);

    // Move t1 from u1 to u2
    const moved = await repos.academic.moveTopic(t1.id, u2.id, 0);
    expect(moved.unitId).toBe(u2.id);
    expect(moved.position).toBe(0);

    const u1Topics = await repos.academic.listTopics(u1.id);
    const u2Topics = await repos.academic.listTopics(u2.id);
    expect(u1Topics.map((t) => t.title)).toEqual(['Fiber Optics']);
    expect(u1Topics[0].position).toBe(0); // Safely re-indexed
    expect(u2Topics.map((t) => t.title)).toEqual(['Bandwidth', 'Framing']);
    expect(u2Topics.map((t) => t.position)).toEqual([0, 1]);
  });

  it('assembles composite subject hierarchy correctly', async () => {
    const { repos } = createFreshDb();
    const profile = await repos.academic.saveProfile({
      institution: 'Uni', degree: 'CS', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Operating Systems', semester: 1,
    });
    const u1 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Processes' });
    await repos.academic.createTopic({ unitId: u1.id, subjectId: subject.id, title: 'Fork & Exec' });
    await repos.academic.createTopic({ unitId: u1.id, subjectId: subject.id, title: 'Context Switching' });

    const hierarchy = await repos.academic.getSubjectHierarchy(subject.id);
    expect(hierarchy).toBeDefined();
    expect(hierarchy?.subject.name).toBe('Operating Systems');
    expect(hierarchy?.units).toHaveLength(1);
    expect(hierarchy?.units[0].topics).toHaveLength(2);
    expect(hierarchy?.units[0].topics[0].title).toBe('Fork & Exec');
  });
});

describe('AcademicRepository — Pedagogical Mastery & Anti-Vanity Lifecycle', () => {
  it('enforces tri-gate progression from practicing/revision to mastered', async () => {
    const { repos } = createFreshDb();
    const profile = await repos.academic.saveProfile({
      institution: 'Uni', degree: 'CS', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Databases', semester: 1,
    });
    const unit = await repos.academic.createUnit({
      subjectId: subject.id, title: 'Indexing',
    });
    const topic = await repos.academic.createTopic({
      unitId: unit.id, subjectId: subject.id, title: 'B+ Trees',
    });

    const evidence = {
      type: 'quiz_score' as const,
      scorePercent: 90,
      completedAt: Date.now(),
      summary: 'Scored 90% on Tree Indexing Quiz',
    };

    // Gate 1: Illegal transition directly from not_started to mastered blocked
    await expect(repos.academic.setTopicMastery(topic.id, {
      masteryState: 'mastered',
      confidence: 5,
      evidence,
    })).rejects.toThrow(/Illegal mastery transition/);

    // Transition to learning
    const learningTopic = await repos.academic.setTopicMastery(topic.id, {
      masteryState: 'learning',
      confidence: 2,
    });
    expect(learningTopic.masteryState).toBe('learning');
    expect(learningTopic.confidence).toBe(2);

    // Gate 1: Illegal transition from learning to mastered blocked
    await expect(repos.academic.setTopicMastery(topic.id, {
      masteryState: 'mastered',
      confidence: 5,
      evidence,
    })).rejects.toThrow(/Illegal mastery transition/);

    // Transition to practicing
    await repos.academic.setTopicMastery(topic.id, {
      masteryState: 'practicing',
      confidence: 3,
    });

    // Gate 2: Mastery transition with confidence < 4 blocked
    await expect(repos.academic.setTopicMastery(topic.id, {
      masteryState: 'mastered',
      confidence: 3,
      evidence,
    })).rejects.toThrow(/Confidence must be at least 4/);

    // Gate 3: Successful transition to mastered with confidence >= 4 and valid evidence
    const masteredTopic = await repos.academic.setTopicMastery(topic.id, {
      masteryState: 'mastered',
      confidence: 4,
      evidence,
    });
    expect(masteredTopic.masteryState).toBe('mastered');
    expect(masteredTopic.completedAt).toBeDefined();
    expect(masteredTopic.masteryEvidence).toEqual(evidence);

    // Regression: User lowers confidence to 3 -> Topic regresses to revision!
    // Historical evidence is strictly preserved and logged in masteryHistory
    const regressedTopic = await repos.academic.updateTopic(topic.id, {
      confidence: 3,
    });
    expect(regressedTopic.masteryState).toBe('revision');
    expect(regressedTopic.completedAt).toBeNull();
    // Evidence is NOT wiped on regression
    expect(regressedTopic.masteryEvidence).toEqual(evidence);
    expect(regressedTopic.masteryHistory).toHaveLength(2);
    expect(regressedTopic.masteryHistory[0].transition).toBe('achieved');
    expect(regressedTopic.masteryHistory[0].toState).toBe('mastered');
    expect(regressedTopic.masteryHistory[1].transition).toBe('regressed');
    expect(regressedTopic.masteryHistory[1].toState).toBe('revision');
    expect(regressedTopic.masteryHistory[1].confidence).toBe(3);

    // From revision, re-qualify for mastery with attestation
    const attestationEvidence = {
      type: 'attestation' as const,
      memoryRecallConfirmed: true as const,
      independentProblemSolvingConfirmed: true as const,
      attestedAt: Date.now(),
      notes: 'Fluid understanding of B+ tree node splits',
    };
    const reMastered = await repos.academic.setTopicMastery(topic.id, {
      masteryState: 'mastered',
      confidence: 5,
      evidence: attestationEvidence,
    });
    expect(reMastered.masteryState).toBe('mastered');
    expect(reMastered.confidence).toBe(5);
    expect(reMastered.masteryEvidence).toEqual(attestationEvidence);
    // 3 history entries: initial quiz, confidence regression, attestation achievement
    expect(reMastered.masteryHistory).toHaveLength(3);
    expect(reMastered.masteryHistory[0].evidence).toEqual(evidence);
    expect(reMastered.masteryHistory[2].evidence).toEqual(attestationEvidence);

    // Explicit transition to practicing also preserves evidence and logs history
    const practicedTopic = await repos.academic.setTopicMastery(topic.id, {
      masteryState: 'practicing',
      confidence: 3,
    });
    expect(practicedTopic.masteryState).toBe('practicing');
    expect(practicedTopic.completedAt).toBeNull();
    expect(practicedTopic.masteryEvidence).toEqual(attestationEvidence);
    expect(practicedTopic.masteryHistory).toHaveLength(4);
    expect(practicedTopic.masteryHistory[3].transition).toBe('regressed');
    expect(practicedTopic.masteryHistory[3].toState).toBe('practicing');
  });
});

describe('Transactional Cascade Deletion & Zero-Data-Loss Disassociation', () => {
  it('cascades deletion down structural hierarchy while preserving user notes and focus history', async () => {
    const { repos } = createFreshDb();
    const profile = await repos.academic.saveProfile({
      institution: 'Uni', degree: 'Engineering', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Thermodynamics', semester: 1,
    });
    const unit1 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Heat' });
    const unit2 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Entropy' });
    const t1 = await repos.academic.createTopic({ unitId: unit1.id, subjectId: subject.id, title: 'Carnot Cycle' });
    const t2 = await repos.academic.createTopic({ unitId: unit2.id, subjectId: subject.id, title: 'Second Law' });

    // Link user study artifacts
    const note1 = await repos.notes.create({
      type: 'quickNote',
      title: 'Thermodynamics General Formulae',
      content: 'dQ = dU + dW',
      subjectId: subject.id,
      topicId: t1.id,
    });
    const note2 = await repos.notes.create({
      type: 'stickyNote',
      title: 'Second Law Memo',
      content: 'Entropy never decreases in isolated systems',
      color: 'blue',
      subjectId: subject.id,
      topicId: t2.id,
    });

    const now = Date.now();
    await repos.focus.save(FocusSessionSchema.parse({
      id: 'focus_sess_1',
      startedAt: now - 300000,
      durationMs: 1500000,
      status: 'completed',
      pausedAt: null,
      pausedTotalMs: 0,
      completedAt: now,
      confirmedFocus: true,
      linkedTaskId: null,
      subjectId: subject.id,
      topicId: t1.id,
    }));

    // Step 1: Delete single topic t1
    await repos.academic.deleteTopic(t1.id);
    expect(await repos.academic.getTopic(t1.id)).toBeUndefined();
    // Verify note1 preserved but disassociated from topic t1
    const retrievedNote1 = await repos.notes.get(note1.id);
    expect(retrievedNote1).toBeDefined();
    expect(retrievedNote1?.subjectId).toBe(subject.id); // Subject preserved
    expect(retrievedNote1?.topicId).toBeNull(); // Topic disassociated!
    // Verify focus session topic disassociated
    const sessions1 = await repos.focus.listCompleted();
    expect(sessions1[0].subjectId).toBe(subject.id);
    expect(sessions1[0].topicId).toBeNull();

    // Step 2: Delete unit2 (containing t2)
    await repos.academic.deleteUnit(unit2.id);
    expect(await repos.academic.getUnit(unit2.id)).toBeUndefined();
    expect(await repos.academic.getTopic(t2.id)).toBeUndefined();
    // Verify note2 preserved but disassociated from topic t2
    const retrievedNote2 = await repos.notes.get(note2.id);
    expect(retrievedNote2).toBeDefined();
    expect(retrievedNote2?.subjectId).toBe(subject.id); // Subject preserved
    expect(retrievedNote2?.topicId).toBeNull(); // Topic disassociated!

    // Step 3: Delete subject (Structural hierarchy wiped, notes and focus history remain intact!)
    await repos.academic.deleteSubject(subject.id);
    expect(await repos.academic.getSubject(subject.id)).toBeUndefined();
    expect(await repos.academic.listUnits(subject.id)).toHaveLength(0);
    expect(await repos.academic.listTopicsForSubject(subject.id)).toHaveLength(0);

    // Notes MUST NEVER be deleted!
    const finalNote1 = await repos.notes.get(note1.id);
    const finalNote2 = await repos.notes.get(note2.id);
    expect(finalNote1).toBeDefined();
    expect(finalNote1?.subjectId).toBeNull();
    expect(finalNote1?.topicId).toBeNull();
    expect(NoteRecordSchema.parse(finalNote1).title).toBe('Thermodynamics General Formulae');
    expect(finalNote2).toBeDefined();
    expect(finalNote2?.subjectId).toBeNull();
    expect(finalNote2?.topicId).toBeNull();
    expect(NoteRecordSchema.parse(finalNote2).color).toBe('blue');

    // Focus session MUST NEVER be deleted!
    const finalSessions = await repos.focus.listCompleted();
    expect(finalSessions).toHaveLength(1);
    expect(finalSessions[0].subjectId).toBeNull();
    expect(finalSessions[0].topicId).toBeNull();
    expect(finalSessions[0].durationMs).toBe(1500000);
  });

  it('Topic deletion preserves subject associations on study artifacts', async () => {
    const { repos } = createFreshDb();
    const profile = await repos.academic.saveProfile({
      institution: 'Oxford', degree: 'Mathematics', currentSemester: 1, totalSemesters: 6,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Linear Algebra', semester: 1,
    });
    const unit = await repos.academic.createUnit({ subjectId: subject.id, title: 'Matrices' });
    const topic = await repos.academic.createTopic({ unitId: unit.id, subjectId: subject.id, title: 'Eigenvalues' });

    const note = await repos.notes.create({
      type: 'quickNote',
      title: 'Characteristic Polynomial',
      content: 'det(A - lambda*I) = 0',
      subjectId: subject.id,
      topicId: topic.id,
    });

    const now = Date.now();
    await repos.focus.save(FocusSessionSchema.parse({
      id: 'session_topic_del_1',
      startedAt: now - 1800000,
      durationMs: 1500000,
      status: 'completed',
      pausedAt: null,
      pausedTotalMs: 0,
      completedAt: now,
      confirmedFocus: true,
      linkedTaskId: null,
      subjectId: subject.id,
      topicId: topic.id,
    }));

    await repos.academic.deleteTopic(topic.id);
    expect(await repos.academic.getTopic(topic.id)).toBeUndefined();

    // Verify note is preserved and subjectId is intact
    const fetchedNote = await repos.notes.get(note.id);
    expect(fetchedNote).toBeDefined();
    expect(fetchedNote?.subjectId).toBe(subject.id); // Subject association strictly preserved!
    expect(fetchedNote?.topicId).toBeNull(); // Topic disassociated

    // Verify focus session is preserved and subjectId is intact
    const fetchedSessions = await repos.focus.listCompleted();
    const targetSession = fetchedSessions.find((s) => s.id === 'session_topic_del_1');
    expect(targetSession).toBeDefined();
    expect(targetSession?.subjectId).toBe(subject.id); // Subject association strictly preserved!
    expect(targetSession?.topicId).toBeNull(); // Topic disassociated
  });

  it('Unit deletion removes affected topic associations but preserves valid subject associations', async () => {
    const { repos } = createFreshDb();
    const profile = await repos.academic.saveProfile({
      institution: 'Cambridge', degree: 'Natural Sciences', currentSemester: 1, totalSemesters: 6,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Organic Chemistry', semester: 1,
    });
    const unit1 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Alkanes' });
    const unit2 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Aromatics' });
    const topic1 = await repos.academic.createTopic({ unitId: unit1.id, subjectId: subject.id, title: 'Combustion' });
    const topic2 = await repos.academic.createTopic({ unitId: unit2.id, subjectId: subject.id, title: 'Benzene' });

    // Note 1: linked to unit 1 topic
    const note1 = await repos.notes.create({
      type: 'quickNote',
      title: 'Combustion equations',
      content: 'CH4 + 2O2 -> CO2 + 2H2O',
      subjectId: subject.id,
      topicId: topic1.id,
    });
    // Note 2: linked to unit 2 topic
    const note2 = await repos.notes.create({
      type: 'stickyNote',
      title: 'Kekule structure',
      content: 'Resonance energy is 150 kJ/mol',
      color: 'yellow',
      subjectId: subject.id,
      topicId: topic2.id,
    });
    // Note 3: linked only to subject, without a topic
    const note3 = await repos.notes.create({
      type: 'quickNote',
      title: 'Chemistry Office Hours',
      content: 'Tuesdays at 3pm',
      subjectId: subject.id,
      topicId: null,
    });

    const now = Date.now();
    await repos.focus.save(FocusSessionSchema.parse({
      id: 'session_unit_del_1',
      startedAt: now - 1800000,
      durationMs: 1500000,
      status: 'completed',
      pausedAt: null,
      pausedTotalMs: 0,
      completedAt: now,
      confirmedFocus: true,
      linkedTaskId: null,
      subjectId: subject.id,
      topicId: topic1.id,
    }));

    // Delete Unit 1
    await repos.academic.deleteUnit(unit1.id);
    expect(await repos.academic.getUnit(unit1.id)).toBeUndefined();
    expect(await repos.academic.getTopic(topic1.id)).toBeUndefined();
    // Unit 2 and topic 2 remain intact
    expect(await repos.academic.getUnit(unit2.id)).toBeDefined();
    expect(await repos.academic.getTopic(topic2.id)).toBeDefined();

    // Note 1: topicId disassociated, subjectId preserved
    const fetchedNote1 = await repos.notes.get(note1.id);
    expect(fetchedNote1?.topicId).toBeNull();
    expect(fetchedNote1?.subjectId).toBe(subject.id);

    // Note 2: untouched
    const fetchedNote2 = await repos.notes.get(note2.id);
    expect(fetchedNote2?.topicId).toBe(topic2.id);
    expect(fetchedNote2?.subjectId).toBe(subject.id);

    // Note 3: untouched
    const fetchedNote3 = await repos.notes.get(note3.id);
    expect(fetchedNote3?.topicId).toBeNull();
    expect(fetchedNote3?.subjectId).toBe(subject.id);

    // Focus session 1: topicId disassociated, subjectId preserved
    const sessions = await repos.focus.listCompleted();
    const session1 = sessions.find((s) => s.id === 'session_unit_del_1');
    expect(session1?.topicId).toBeNull();
    expect(session1?.subjectId).toBe(subject.id);
  });

  it('Subject deletion disassociates both subject and topic references', async () => {
    const { repos } = createFreshDb();
    const profile = await repos.academic.saveProfile({
      institution: 'ETH', degree: 'Computer Science', currentSemester: 2, totalSemesters: 6,
    });
    const subject = await repos.academic.createSubject({
      profileId: profile.id, name: 'Operating Systems', semester: 2,
    });
    const unit = await repos.academic.createUnit({ subjectId: subject.id, title: 'Concurrency' });
    const topic = await repos.academic.createTopic({ unitId: unit.id, subjectId: subject.id, title: 'Semaphores' });

    const note = await repos.notes.create({
      type: 'quickNote',
      title: 'Dijkstra Semaphores',
      content: 'P and V operations',
      subjectId: subject.id,
      topicId: topic.id,
    });

    const now = Date.now();
    await repos.focus.save(FocusSessionSchema.parse({
      id: 'session_subj_del_1',
      startedAt: now - 1800000,
      durationMs: 1500000,
      status: 'completed',
      pausedAt: null,
      pausedTotalMs: 0,
      completedAt: now,
      confirmedFocus: true,
      linkedTaskId: null,
      subjectId: subject.id,
      topicId: topic.id,
    }));

    await repos.academic.deleteSubject(subject.id);
    expect(await repos.academic.getSubject(subject.id)).toBeUndefined();
    expect(await repos.academic.getUnit(unit.id)).toBeUndefined();
    expect(await repos.academic.getTopic(topic.id)).toBeUndefined();

    // Note preserved with both subjectId and topicId nullified
    const fetchedNote = await repos.notes.get(note.id);
    expect(fetchedNote).toBeDefined();
    expect(fetchedNote?.subjectId).toBeNull();
    expect(fetchedNote?.topicId).toBeNull();
    expect(fetchedNote?.title).toBe('Dijkstra Semaphores');

    // Focus session preserved with both subjectId and topicId nullified
    const sessions = await repos.focus.listCompleted();
    const targetSession = sessions.find((s) => s.id === 'session_subj_del_1');
    expect(targetSession).toBeDefined();
    expect(targetSession?.subjectId).toBeNull();
    expect(targetSession?.topicId).toBeNull();
    expect(targetSession?.durationMs).toBe(1500000);
  });

  it('Profile deletion preserves user-owned Notes and Focus history across multiple subjects', async () => {
    const { repos } = createFreshDb();
    const profile = await repos.academic.saveProfile({
      institution: 'UC Berkeley', degree: 'EECS', currentSemester: 3, totalSemesters: 8,
    });
    const subjA = await repos.academic.createSubject({
      profileId: profile.id, name: 'Circuits', semester: 3,
    });
    const subjB = await repos.academic.createSubject({
      profileId: profile.id, name: 'Algorithms', semester: 3,
    });
    const unitA = await repos.academic.createUnit({ subjectId: subjA.id, title: 'RLC' });
    const unitB = await repos.academic.createUnit({ subjectId: subjB.id, title: 'Dynamic Programming' });
    const topicA = await repos.academic.createTopic({ unitId: unitA.id, subjectId: subjA.id, title: 'Resonance' });
    const topicB = await repos.academic.createTopic({ unitId: unitB.id, subjectId: subjB.id, title: 'Knapsack' });

    // Notes across subjects and independent note
    const noteA = await repos.notes.create({
      type: 'quickNote', title: 'RLC Formula', content: 'omega = 1/sqrt(LC)', subjectId: subjA.id, topicId: topicA.id,
    });
    const noteB = await repos.notes.create({
      type: 'stickyNote', title: 'DP memo', content: 'Subproblem optimality', color: 'green', subjectId: subjB.id, topicId: topicB.id,
    });
    const noteIndependent = await repos.notes.create({
      type: 'quickNote', title: 'Grocery List', content: 'Milk, Bread, Apples',
    });

    const now = Date.now();
    await repos.focus.save(FocusSessionSchema.parse({
      id: 'session_prof_del_A',
      startedAt: now - 3600000,
      durationMs: 1800000,
      status: 'completed',
      pausedAt: null,
      pausedTotalMs: 0,
      completedAt: now - 1800000,
      confirmedFocus: true,
      linkedTaskId: null,
      subjectId: subjA.id,
      topicId: topicA.id,
    }));
    await repos.focus.save(FocusSessionSchema.parse({
      id: 'session_prof_del_B',
      startedAt: now - 1800000,
      durationMs: 1500000,
      status: 'completed',
      pausedAt: null,
      pausedTotalMs: 0,
      completedAt: now,
      confirmedFocus: true,
      linkedTaskId: null,
      subjectId: subjB.id,
      topicId: topicB.id,
    }));

    // Delete profile
    await repos.academic.deleteProfile(profile.id);
    expect(await repos.academic.getProfileById(profile.id)).toBeUndefined();
    expect(await repos.academic.getSubject(subjA.id)).toBeUndefined();
    expect(await repos.academic.getSubject(subjB.id)).toBeUndefined();
    expect(await repos.academic.getTopic(topicA.id)).toBeUndefined();
    expect(await repos.academic.getTopic(topicB.id)).toBeUndefined();

    // All notes preserved
    const fetchedA = await repos.notes.get(noteA.id);
    expect(fetchedA).toBeDefined();
    expect(fetchedA?.subjectId).toBeNull();
    expect(fetchedA?.topicId).toBeNull();
    expect(fetchedA?.title).toBe('RLC Formula');

    const fetchedB = await repos.notes.get(noteB.id);
    expect(fetchedB).toBeDefined();
    expect(fetchedB?.subjectId).toBeNull();
    expect(fetchedB?.topicId).toBeNull();
    expect(fetchedB?.title).toBe('DP memo');

    const fetchedIndep = await repos.notes.get(noteIndependent.id);
    expect(fetchedIndep).toBeDefined();
    expect(fetchedIndep?.title).toBe('Grocery List');

    // All focus sessions preserved
    const sessions = await repos.focus.listCompleted();
    const sessionA = sessions.find((s) => s.id === 'session_prof_del_A');
    const sessionB = sessions.find((s) => s.id === 'session_prof_del_B');
    expect(sessionA).toBeDefined();
    expect(sessionA?.subjectId).toBeNull();
    expect(sessionA?.topicId).toBeNull();
    expect(sessionB).toBeDefined();
    expect(sessionB?.subjectId).toBeNull();
    expect(sessionB?.topicId).toBeNull();
  });
});

describe('Database Migration — Populated v8 to v9', () => {
  it('migrates a populated v8 database to v9, preserving all 12 tables and adding academic stores', async () => {
    const dbName = `migration-v8-to-v9-${Math.random()}`;

    // 1. Create and populate a legacy Dexie v8 database
    const v8Db = new Dexie(dbName);
    v8Db.version(8).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived, updatedAt',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, orderingMode, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
      personalEvents: 'id, startDate, endDate, category, type, timeZone, recurrence.type',
      notes: 'id, type, pinned, color, createdAt, updatedAt, [type+updatedAt], [type+pinned]',
    });
    await v8Db.open();

    const now = Date.now();
    await v8Db.table('projects').add({ id: 'p1', name: 'Project 1', status: 'active', color: '#3B82F6', createdAt: now, updatedAt: now, archivedAt: null });
    await v8Db.table('tasks').add({ id: 't1', title: 'Task 1', status: 'open', priority: 'medium', category: 'work', dueDate: null, planningStatus: 'planned', projectId: 'p1', startDate: null, description: '', tags: [], subtasks: [], createdAt: now, updatedAt: now });
    await v8Db.table('habits').add({ id: 'h1', name: 'Study', frequency: 'daily', weeklyTarget: 7, archived: false, createdAt: now, updatedAt: now, description: '' });
    await v8Db.table('habitLogs').add({ id: 'h1:2026-11-17', habitId: 'h1', date: '2026-11-17', createdAt: now });
    await v8Db.table('habitSchedules').add({ id: 's1', habitId: 'h1', effectiveFrom: '2026-11-01', effectiveTo: null, rule: { type: 'daily' }, targetPerWeek: 7 });
    await v8Db.table('routines').add({ id: 'r1', name: 'Study Routine', archived: false, orderingMode: 'ordered', createdAt: now, updatedAt: now });
    await v8Db.table('routineItems').add({ id: 'ri1', routineId: 'r1', habitId: 'h1', position: 0 });
    await v8Db.table('focusSessions').add({ id: 'f1', status: 'completed', durationMs: 1500000, startedAt: now - 1500000, pausedAt: null, pausedTotalMs: 0, completedAt: now, confirmedFocus: true, linkedTaskId: 't1', subjectId: null });
    await v8Db.table('preferences').add({ id: 'prefs', theme: 'light', accent: '#168C78', density: 'comfortable', fontScale: 1, reducedMotion: false, hiddenModules: [], preset: 'academic', showCompletedTasks: false, showCompletedByContext: {}, todayFocus: null });
    await v8Db.table('layouts').add({ id: 'preset:academic', name: 'Academic', presetKey: 'academic', widgets: [], updatedAt: now });
    await v8Db.table('personalEvents').add({ id: 'e1', title: 'Midterm Exam', type: 'timed', startDate: '2026-11-20', endDate: '2026-11-20', startTime: '09:00', endTime: '11:00', timeZone: 'UTC', startAt: '2026-11-20T09:00:00Z', endAt: '2026-11-20T11:00:00Z', category: 'personal', location: null, color: null, reminderOffsets: [], recurrence: null, createdAt: now, updatedAt: now });
    await v8Db.table('notes').add({ id: 'n1', type: 'quickNote', title: 'V8 Note', content: 'Preserved perfectly', color: 'neutral', items: [], pinned: false, projectId: null, taskId: null, subjectId: null, createdAt: now, updatedAt: now });
    v8Db.close();

    // 2. Open with modern AppDB (v9)
    const modernDb = new AppDB(dbName);
    await modernDb.open();
    expect(modernDb.verno).toBe(11);

    // Verify all 12 existing tables retain their data exactly
    expect(await modernDb.projects.count()).toBe(1);
    expect(await modernDb.tasks.count()).toBe(1);
    expect(await modernDb.habits.count()).toBe(1);
    expect(await modernDb.habitLogs.count()).toBe(1);
    expect(await modernDb.habitSchedules.count()).toBe(1);
    expect(await modernDb.routines.count()).toBe(1);
    expect(await modernDb.routineItems.count()).toBe(1);
    expect(await modernDb.focusSessions.count()).toBe(1);
    expect(await modernDb.preferences.count()).toBe(1);
    expect(await modernDb.layouts.count()).toBe(1);
    expect(await modernDb.personalEvents.count()).toBe(1);
    expect(await modernDb.notes.count()).toBe(1);

    // In-place initialization of topicId
    const migratedSession = await modernDb.focusSessions.get('f1');
    expect(migratedSession?.topicId).toBeNull();
    expect(migratedSession?.studyBlockId).toBeNull();
    const migratedNote = await modernDb.notes.get('n1');
    expect(migratedNote?.topicId).toBeNull();

    // Verify new academic tables exist and are initially empty
    expect(await modernDb.academicProfiles.count()).toBe(0);
    expect(await modernDb.subjects.count()).toBe(0);
    expect(await modernDb.syllabusUnits.count()).toBe(0);
    expect(await modernDb.syllabusTopics.count()).toBe(0);

    // Verify full CRUD works on newly upgraded database
    const repos = createRepositories(modernDb);
    const profile = await repos.academic.saveProfile({
      institution: 'MIT', degree: 'EECS', currentSemester: 1, totalSemesters: 8,
    });
    expect(await modernDb.academicProfiles.count()).toBe(1);
    expect(profile.institution).toBe('MIT');

    modernDb.close();
  });
});

describe('Backup Format v9 — Export, Import, Cascading & Rollback Policy', () => {
  it('exports complete v9 backup and imports with cascading backward compatibility across versions 1-9', async () => {
    const { repos: sourceRepos } = createFreshDb();

    // Create source academic data
    const profile = await sourceRepos.academic.saveProfile({
      institution: 'Harvard', degree: 'Bioengineering', currentSemester: 2, totalSemesters: 8,
    });
    const subject = await sourceRepos.academic.createSubject({
      profileId: profile.id, name: 'Cellular Biology', code: 'BIO101', semester: 2,
    });
    const unit = await sourceRepos.academic.createUnit({
      subjectId: subject.id, title: 'Cell Membrane',
    });
    const topic = await sourceRepos.academic.createTopic({
      unitId: unit.id, subjectId: subject.id, title: 'Phospholipid Bilayer',
    });

    // Link note and focus session
    await sourceRepos.notes.create({
      type: 'quickNote',
      title: 'Bilayer Notes',
      content: 'Hydrophobic tails inside',
      subjectId: subject.id,
      topicId: topic.id,
    });

    const backup = await sourceRepos.backup.exportData();
    expect(BackupFileSchema.parse(backup).version).toBe(BACKUP_VERSION);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(backup.version).toBe(11);
    expect(backup.data.academicProfiles).toHaveLength(1);
    expect(backup.data.subjects).toHaveLength(1);
    expect(backup.data.syllabusUnits).toHaveLength(1);
    expect(backup.data.syllabusTopics).toHaveLength(1);

    // Import into target database
    const { repos: targetRepos } = createFreshDb();
    const preview = await targetRepos.backup.previewImport(backup);
    expect(preview.added.academicProfiles).toBe(1);
    expect(preview.added.subjects).toBe(1);
    expect(preview.added.syllabusUnits).toBe(1);
    expect(preview.added.syllabusTopics).toBe(1);
    expect(preview.added.notes).toBe(1);

    const report = await targetRepos.backup.importData(backup);
    expect(report.added.subjects).toBe(1);
    expect(report.added.syllabusTopics).toBe(1);

    const targetHierarchy = await targetRepos.academic.getSubjectHierarchy(subject.id);
    expect(targetHierarchy?.subject.name).toBe('Cellular Biology');
    expect(targetHierarchy?.units[0].topics[0].title).toBe('Phospholipid Bilayer');

    // Cascading backward compatibility: import older legacy v8 backup
    const { academicProfiles: _a, subjects: _s, syllabusUnits: _u, syllabusTopics: _t, ...v8Data } = backup.data;
    const v8Backup = {
      ...backup,
      version: 8 as const,
      data: v8Data,
    };
    const { repos: legacyTargetRepos } = createFreshDb();
    const v8Report = await legacyTargetRepos.backup.importData(v8Backup);
    expect(v8Report.added.notes).toBe(1);
    expect(v8Report.added.subjects).toBe(0);
    expect(await legacyTargetRepos.academic.listSubjects()).toHaveLength(0);
  });

  it('rejects unsupported future backup versions', async () => {
    const futureBackup = {
      format: 'adaptive-life-platform-backup',
      version: 11,
      exportedAt: new Date().toISOString(),
      data: {},
    };
    expect(() => BackupImportFileSchema.parse(futureBackup)).toThrow();
  });

  it('atomically rolls back all 16 tables when an academic record write fails during import', async () => {
    const { repos: sourceRepos } = createFreshDb();
    const profile = await sourceRepos.academic.saveProfile({
      institution: 'Caltech', degree: 'Physics', currentSemester: 1, totalSemesters: 8,
    });
    await sourceRepos.academic.createSubject({
      profileId: profile.id, name: 'Quantum Mechanics', semester: 1,
    });
    await sourceRepos.tasks.create({ title: 'Task to be rolled back' });
    const backup = await sourceRepos.backup.exportData();

    const { db: targetDb, repos: targetRepos } = createFreshDb();
    // Inject hook failure on subjects table
    targetDb.subjects.hook('creating', () => {
      throw new Error('Injected subjects table write failure');
    });

    await expect(targetRepos.backup.importData(backup)).rejects.toThrow('Injected subjects table write failure');

    // Verify atomic rollback: neither tasks, nor profiles, nor subjects were written
    expect(await targetDb.tasks.count()).toBe(0);
    expect(await targetDb.academicProfiles.count()).toBe(0);
    expect(await targetDb.subjects.count()).toBe(0);
  });
});
