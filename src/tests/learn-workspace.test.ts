import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import type { Repositories } from '../data/repositories/types';
import type {
  AcademicProfile,
  Subject,
  SyllabusTopic,
  SyllabusUnit,
} from '../data/schemas';
import {
  getNextConfidence,
  isMasteryRegression,
  formatConfidenceLabel,
  formatConfidenceScore,
} from '../modules/learn/confidenceInteractions';

function createFreshDb() {
  const dbName = `learn-workspace-test-${Math.random()}`;
  const db = new AppDB(dbName);
  const repos = createRepositories(db);
  return { db, repos };
}

describe('Learn Workspace — Domain Integration & Pedagogical Engine', () => {
  let db: AppDB;
  let repos: Repositories;

  beforeEach(async () => {
    const fresh = createFreshDb();
    db = fresh.db;
    repos = fresh.repos;
  });

  afterEach(async () => {
    await db.delete();
  });

  describe('Academic Profile & Grading Scale Contracts', () => {
    it('creates and updates academic profile with scale-dependent targets', async () => {
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford University',
        degree: 'B.S. Computer Science',
        currentSemester: 3,
        totalSemesters: 8,
        gradingScale: 'gpa_4',
        targetGpa: 3.85,
        targetGrade: null,
      });

      expect(profile.id).toBeDefined();
      expect(profile.institution).toBe('Stanford University');
      expect(profile.degree).toBe('B.S. Computer Science');
      expect(profile.targetGpa).toBe(3.85);

      // Update profile
      const updated = await repos.academic.updateProfile(profile.id, {
        currentSemester: 4,
      });
      expect(updated.currentSemester).toBe(4);
    });

    it('supports letter grading scale with valid target letter grade', async () => {
      const profile = await repos.academic.saveProfile({
        institution: 'Oxford University',
        degree: 'Philosophy, Politics and Economics',
        currentSemester: 2,
        totalSemesters: 6,
        gradingScale: 'letter',
        targetGpa: null,
        targetGrade: 'A+',
      });

      expect(profile.gradingScale).toBe('letter');
      expect(profile.targetGrade).toBe('A+');
    });
  });

  describe('Subject Workspace & Syllabus Hierarchy Workflows', () => {
    let profile: AcademicProfile;
    let subject: Subject;

    beforeEach(async () => {
      profile = await repos.academic.saveProfile({
        institution: 'MIT',
        degree: 'B.S. Electrical Engineering and Computer Science',
        currentSemester: 3,
        totalSemesters: 8,
        gradingScale: 'gpa_10',
        targetGpa: 9.5,
      });

      subject = await repos.academic.createSubject({
        profileId: profile.id,
        name: 'Algorithms and Data Structures',
        code: '6.006',
        color: '#3B82F6',
        credits: 4,
        semester: 3,
        status: 'active',
      });
    });

    it('assembles multi-unit syllabus hierarchy with topics', async () => {
      const unit1 = await repos.academic.createUnit({
        subjectId: subject.id,
        title: 'Divide and Conquer',
        description: 'Recursive algorithms, master theorem, merge sort',
        weightage: 25,
      });

      const unit2 = await repos.academic.createUnit({
        subjectId: subject.id,
        title: 'Dynamic Programming',
        description: 'Memoization, bottom-up DP, bellman-ford',
        weightage: 35,
      });

      const topic1 = await repos.academic.createTopic({
        unitId: unit1.id,
        subjectId: subject.id,
        title: 'Master Theorem',
        difficulty: 'medium',
        estimatedMinutes: 45,
      });

      const topic2 = await repos.academic.createTopic({
        unitId: unit1.id,
        subjectId: subject.id,
        title: 'Binary Search Trees',
        difficulty: 'easy',
        estimatedMinutes: 30,
      });

      const topic3 = await repos.academic.createTopic({
        unitId: unit2.id,
        subjectId: subject.id,
        title: '0/1 Knapsack Problem',
        difficulty: 'hard',
        estimatedMinutes: 60,
      });

      expect(topic1.title).toBe('Master Theorem');
      expect(topic2.title).toBe('Binary Search Trees');
      expect(topic3.title).toBe('0/1 Knapsack Problem');

      const hierarchy = await repos.academic.getSubjectHierarchy(subject.id);
      expect(hierarchy).toBeDefined();
      expect(hierarchy!.subject.id).toBe(subject.id);
      expect(hierarchy!.units).toHaveLength(2);
      expect(hierarchy!.units[0].title).toBe('Divide and Conquer');
      expect(hierarchy!.units[0].topics).toHaveLength(2);
      expect(hierarchy!.units[1].title).toBe('Dynamic Programming');
      expect(hierarchy!.units[1].topics).toHaveLength(1);
    });

    it('reorders syllabus units safely with contiguous 1-indexed numbering', async () => {
      const u1 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Unit A' });
      const u2 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Unit B' });
      const u3 = await repos.academic.createUnit({ subjectId: subject.id, title: 'Unit C' });

      expect(u1.unitNumber).toBe(1);
      expect(u2.unitNumber).toBe(2);
      expect(u3.unitNumber).toBe(3);

      // Reorder to [u3, u1, u2]
      const reordered = await repos.academic.reorderUnits(subject.id, [u3.id, u1.id, u2.id]);
      expect(reordered[0].id).toBe(u3.id);
      expect(reordered[0].unitNumber).toBe(1);
      expect(reordered[1].id).toBe(u1.id);
      expect(reordered[1].unitNumber).toBe(2);
      expect(reordered[2].id).toBe(u2.id);
      expect(reordered[2].unitNumber).toBe(3);
    });
  });

  describe('Mastery Progression, Anti-Vanity Tri-Gate & Regression', () => {
    let subject: Subject;
    let unit: SyllabusUnit;
    let topic: SyllabusTopic;

    beforeEach(async () => {
      const profile = await repos.academic.saveProfile({
        institution: 'Stanford',
        degree: 'Physics',
        currentSemester: 1,
        totalSemesters: 8,
      });

      subject = await repos.academic.createSubject({
        profileId: profile.id,
        name: 'Classical Mechanics',
        semester: 1,
      });

      unit = await repos.academic.createUnit({
        subjectId: subject.id,
        title: 'Newtonian Dynamics',
      });

      topic = await repos.academic.createTopic({
        unitId: unit.id,
        subjectId: subject.id,
        title: 'Harmonic Oscillators',
        difficulty: 'medium',
      });
    });

    it('tracks interactive confidence ratings', async () => {
      expect(topic.confidence).toBe(0);
      expect(topic.masteryState).toBe('not_started');

      const updated = await repos.academic.setTopicConfidence(topic.id, 3);
      expect(updated.confidence).toBe(3);
    });

    it('enforces tri-gate mastery requirement: confidence >= 4 and explicit evidence', async () => {
      // 1. Move to practicing (valid precursor state for Gate 1)
      await repos.academic.setTopicMastery(topic.id, { masteryState: 'practicing' });
      // 2. Set confidence to 4 (Gate 2)
      await repos.academic.setTopicConfidence(topic.id, 4);

      // 3. Demonstrate mastery with quantitative quiz score (>= 80%) (Gate 3)
      const masteredTopic = await repos.academic.setTopicMastery(topic.id, {
        masteryState: 'mastered',
        confidence: 4,
        evidence: {
          type: 'quiz_score',
          scorePercent: 92,
          completedAt: Date.now(),
          summary: 'End-of-unit quiz on damped oscillations',
        },
      });

      expect(masteredTopic.masteryState).toBe('mastered');
      expect(masteredTopic.masteryEvidence).not.toBeNull();
      expect(masteredTopic.masteryEvidence?.type).toBe('quiz_score');
      expect(masteredTopic.masteryHistory.length).toBeGreaterThan(0);
      const lastEntry = masteredTopic.masteryHistory[masteredTopic.masteryHistory.length - 1];
      expect(lastEntry.transition).toBe('achieved');
      expect(lastEntry.toState).toBe('mastered');
    });

    it('regresses mastered topic to revision when confidence falls below 4, preserving history', async () => {
      // 1. Move to practicing
      await repos.academic.setTopicMastery(topic.id, { masteryState: 'practicing' });
      // 2. Set confidence to 5
      await repos.academic.setTopicConfidence(topic.id, 5);
      // 3. Master with attestation
      const mastered = await repos.academic.setTopicMastery(topic.id, {
        masteryState: 'mastered',
        confidence: 5,
        evidence: {
          type: 'attestation',
          memoryRecallConfirmed: true,
          independentProblemSolvingConfirmed: true,
          attestedAt: Date.now(),
          notes: 'Derived equation of motion independently on whiteboard',
        },
      });

      expect(mastered.masteryState).toBe('mastered');
      const evidenceSnapshot = mastered.masteryEvidence;

      // Lower confidence to 2 (below 4)
      const regressed = await repos.academic.setTopicConfidence(topic.id, 2);
      expect(regressed.masteryState).toBe('revision');
      expect(regressed.confidence).toBe(2);

      // Audit history preserves previous evidence
      expect(regressed.masteryHistory.length).toBeGreaterThanOrEqual(2);
      const regressionEntry = regressed.masteryHistory[regressed.masteryHistory.length - 1];
      expect(regressionEntry.transition).toBe('regressed');
      expect(regressionEntry.fromState).toBe('mastered');
      expect(regressionEntry.toState).toBe('revision');
      // The original evidence remains intact in the history
      const achievedEntry = regressed.masteryHistory.find((e) => e.transition === 'achieved');
      expect(achievedEntry?.evidence).toEqual(evidenceSnapshot);
    });

    it('prevents star-toggle-to-zero when clicking currently selected star', () => {
      // Re-clicking active star 4 preserves rating 4
      expect(getNextConfidence(4, 4)).toBe(4);
      // Re-clicking active star 5 preserves rating 5
      expect(getNextConfidence(5, 5)).toBe(5);
      // Clicking a different star updates to that rating
      expect(getNextConfidence(4, 3)).toBe(3);
      expect(getNextConfidence(0, 3)).toBe(3);
      expect(getNextConfidence(2, 5)).toBe(5);
    });

    it('identifies mastery regression triggers accurately', async () => {
      // Non-mastered topic
      expect(isMasteryRegression(topic, 2)).toBe(false);
      expect(isMasteryRegression(topic, 0)).toBe(false);

      // Master topic
      await repos.academic.setTopicMastery(topic.id, { masteryState: 'practicing' });
      await repos.academic.setTopicConfidence(topic.id, 4);
      const mastered = await repos.academic.setTopicMastery(topic.id, {
        masteryState: 'mastered',
        confidence: 4,
        evidence: {
          type: 'quiz_score',
          scorePercent: 90,
          completedAt: Date.now(),
        },
      });

      // On mastered topic: rating < 4 is regression
      expect(isMasteryRegression(mastered, 3)).toBe(true);
      expect(isMasteryRegression(mastered, 2)).toBe(true);
      expect(isMasteryRegression(mastered, 1)).toBe(true);
      expect(isMasteryRegression(mastered, 0)).toBe(true);

      // On mastered topic: rating >= 4 is NOT regression
      expect(isMasteryRegression(mastered, 4)).toBe(false);
      expect(isMasteryRegression(mastered, 5)).toBe(false);
    });

    it('formats unassessed confidence with clear semantic labels', () => {
      expect(formatConfidenceLabel(0)).toBe('Unassessed');
      expect(formatConfidenceScore(0)).toBe('Unassessed');

      expect(formatConfidenceLabel(4)).toBe('(4/5)');
      expect(formatConfidenceScore(4)).toBe('4 / 5');
    });

    it('allows regressed topic to regain mastered status through fresh valid evidence', async () => {
      // 1. Initial mastery
      await repos.academic.setTopicMastery(topic.id, { masteryState: 'practicing' });
      await repos.academic.setTopicConfidence(topic.id, 4);
      const m1 = await repos.academic.setTopicMastery(topic.id, {
        masteryState: 'mastered',
        confidence: 4,
        evidence: {
          type: 'quiz_score',
          scorePercent: 90,
          completedAt: Date.now(),
          summary: 'Quiz 1',
        },
      });
      expect(m1.masteryState).toBe('mastered');

      // 2. Regress to revision
      const regressed = await repos.academic.setTopicConfidence(topic.id, 2);
      expect(regressed.masteryState).toBe('revision');
      expect(regressed.completedAt).toBeNull();
      // Historical evidence remains
      expect(regressed.masteryEvidence).not.toBeNull();

      // 3. Setting confidence back to 4 DOES NOT automatically grant mastery
      const conf4 = await repos.academic.setTopicConfidence(topic.id, 4);
      expect(conf4.masteryState).toBe('revision');
      expect(conf4.confidence).toBe(4);

      // 4. Submit fresh evidence to regain mastery
      const reMastered = await repos.academic.setTopicMastery(topic.id, {
        masteryState: 'mastered',
        confidence: 4,
        evidence: {
          type: 'quiz_score',
          scorePercent: 98,
          completedAt: Date.now(),
          summary: 'Re-assessment Quiz 2',
        },
      });
      expect(reMastered.masteryState).toBe('mastered');
      expect(reMastered.completedAt).not.toBeNull();
      expect(reMastered.masteryHistory.length).toBe(3);
      expect(reMastered.masteryHistory[0].transition).toBe('achieved');
      expect(reMastered.masteryHistory[1].transition).toBe('regressed');
      expect(reMastered.masteryHistory[2].transition).toBe('achieved');

      // 5. Query fresh from db to verify complete persistence
      const freshTopic = await repos.academic.getTopic(topic.id);
      expect(freshTopic?.masteryState).toBe('mastered');
      expect(freshTopic?.confidence).toBe(4);
      expect(freshTopic?.masteryHistory).toHaveLength(3);
    });
  });

  describe('Zero-Duplication Cross-Domain Associations (Notes & Focus)', () => {
    it('associates notes and focus sessions to subjects and topics canonically', async () => {
      const profile = await repos.academic.saveProfile({
        institution: 'UC Berkeley',
        degree: 'Data Science',
        currentSemester: 2,
        totalSemesters: 8,
      });

      const subject = await repos.academic.createSubject({
        profileId: profile.id,
        name: 'Probability and Statistics',
        semester: 2,
      });

      const unit = await repos.academic.createUnit({
        subjectId: subject.id,
        title: 'Random Variables',
      });

      const topic = await repos.academic.createTopic({
        unitId: unit.id,
        subjectId: subject.id,
        title: 'Poisson Distribution',
      });

      // Create study note linked to this subject and topic
      const note = await repos.notes.create({
        type: 'quickNote',
        title: 'Poisson Approximation Formula',
        content: 'P(X = k) = (lambda^k * e^-lambda) / k!',
        subjectId: subject.id,
        topicId: topic.id,
      });

      expect(note.id).toBeDefined();
      expect(note.subjectId).toBe(subject.id);
      expect(note.topicId).toBe(topic.id);

      // Create focus session for this topic
      const now = Date.now();
      const session = {
        id: 'focus_sess_test',
        startedAt: now,
        durationMs: 25 * 60 * 1000,
        status: 'completed' as const,
        pausedAt: null,
        pausedTotalMs: 0,
        completedAt: now + 25 * 60 * 1000,
        confirmedFocus: true,
        linkedTaskId: null,
        subjectId: subject.id,
        topicId: topic.id,
        studyBlockId: null,
      };
      await repos.focus.save(session);

      expect(session.id).toBeDefined();
      expect(session.subjectId).toBe(subject.id);
      expect(session.topicId).toBe(topic.id);

      // Verify cascading disassociation: deleting topic preserves subjectId on note & session
      await repos.academic.deleteTopic(topic.id);

      const noteAfter = await repos.notes.get(note.id);
      expect(noteAfter).toBeDefined();
      expect(noteAfter!.subjectId).toBe(subject.id);
      expect(noteAfter!.topicId).toBeNull(); // Disassociated, zero data loss

      const completedSessions = await repos.focus.listCompleted();
      const sessionAfter = completedSessions.find((s) => s.id === session.id);
      expect(sessionAfter).toBeDefined();
      expect(sessionAfter!.subjectId).toBe(subject.id);
      expect(sessionAfter!.topicId).toBeNull(); // Disassociated, zero data loss
    });
  });
});
