import { describe, expect, it } from 'vitest';
import {
  calculateDaysBetween,
  deriveRevisionRecommendations,
  formatAssessmentType,
} from '../modules/learn/utils/revisionEngine';
import type { AcademicAssessment, StudyPlanBlock, SyllabusTopic } from '../data/schemas';

describe('Revision Recommendation Engine (Slice 3.4.1)', () => {
  const mockSubjects = [
    { id: 'subj-1', name: 'Operating Systems', code: 'CS304', color: '#3B82F6', status: 'active' },
    { id: 'subj-2', name: 'Databases', code: 'CS308', color: '#10B981', status: 'active' },
    { id: 'subj-archived', name: 'Legacy Course', code: 'OLD101', color: '#6B7280', status: 'archived' },
  ];

  const today = '2026-11-20';

  it('calculates calendar days between DateKey strings correctly in UTC', () => {
    expect(calculateDaysBetween('2026-11-20', '2026-11-20')).toBe(0);
    expect(calculateDaysBetween('2026-11-20', '2026-11-26')).toBe(6);
    expect(calculateDaysBetween('2026-11-20', '2026-11-19')).toBe(-1);
    expect(calculateDaysBetween('2026-11-20', '2026-12-04')).toBe(14);
  });

  it('formats assessment types properly', () => {
    expect(formatAssessmentType('exam')).toBe('Exam');
    expect(formatAssessmentType('quiz')).toBe('Quiz');
    expect(formatAssessmentType('assignment')).toBe('Assignment');
    expect(formatAssessmentType('project')).toBe('Project');
    expect(formatAssessmentType('presentation')).toBe('Presentation');
    expect(formatAssessmentType('lab')).toBe('Lab');
    expect(formatAssessmentType(null)).toBe('Assessment');
  });

  it('classifies unmastered topic with assessment <= 14 days as Tier 1 (critical_exam)', () => {
    const topics: SyllabusTopic[] = [
      {
        id: 'top-1',
        subjectId: 'subj-1',
        unitId: 'unit-1',
        title: 'Virtual Memory & Paging',
        position: 1,
        masteryState: 'learning',
        confidence: 2,
        difficulty: 'medium',
        estimatedMinutes: 45,
        targetCompletionDate: null,
        completedAt: null,
        masteryEvidence: null,
        masteryHistory: [],
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];

    const assessments: AcademicAssessment[] = [
      {
        id: 'ass-1',
        subjectId: 'subj-1',
        title: 'Midterm Examination',
        type: 'exam',
        date: '2026-11-26', // in 6 days
        time: '09:00',
        endTime: '12:00',
        timeZone: 'Asia/Kolkata',
        location: 'Hall A',
        weightage: 30,
        unitIds: ['unit-1'],
        topicIds: ['top-1'],
        status: 'upcoming',
        score: null,
        maxScore: null,
        description: '',
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];

    const recs = deriveRevisionRecommendations({
      topics,
      subjects: mockSubjects,
      assessments,
      studyBlocks: [],
      today,
    });

    expect(recs).toHaveLength(1);
    expect(recs[0]?.tier).toBe('critical_exam');
    expect(recs[0]?.tierRank).toBe(1);
    expect(recs[0]?.daysUntilAssessment).toBe(6);
    expect(recs[0]?.reason).toContain('Exam in 6d · 30% weight');
    expect(recs[0]?.suggestedDurationMinutes).toBe(45);
  });

  it('includes mastered topic in Tier 1 ONLY if assessment is imminent (<= 7 days)', () => {
    const masteredTopic: SyllabusTopic = {
      id: 'top-m',
      subjectId: 'subj-1',
      unitId: 'unit-1',
      title: 'Process Scheduling',
      position: 2,
      masteryState: 'mastered',
      confidence: 5,
      difficulty: 'medium',
      estimatedMinutes: 45,
      targetCompletionDate: null,
      completedAt: 1000,
      masteryEvidence: {
        type: 'quiz_score',
        scorePercent: 95,
        completedAt: 1000,
      },
      masteryHistory: [],
      createdAt: 1000,
      updatedAt: 1000,
    };

    // Assessment in 10 days (> 7 days) -> Mastered topic is omitted!
    const recsFar = deriveRevisionRecommendations({
      topics: [masteredTopic],
      subjects: mockSubjects,
      assessments: [
        {
          id: 'ass-far',
          subjectId: 'subj-1',
          title: 'Final Exam',
          type: 'exam',
          date: '2026-11-30', // 10 days away
          time: null,
          endTime: null,
          timeZone: null,
          location: null,
          weightage: 40,
          unitIds: [],
          topicIds: ['top-m'],
          status: 'upcoming',
          score: null,
          maxScore: null,
          description: '',
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
      studyBlocks: [],
      today,
    });
    expect(recsFar).toHaveLength(0);

    // Assessment in 4 days (<= 7 days) -> Mastered topic included as pre-exam review
    const recsNear = deriveRevisionRecommendations({
      topics: [masteredTopic],
      subjects: mockSubjects,
      assessments: [
        {
          id: 'ass-near',
          subjectId: 'subj-1',
          title: 'Midterm',
          type: 'exam',
          date: '2026-11-24', // 4 days away
          time: null,
          endTime: null,
          timeZone: null,
          location: null,
          weightage: 30,
          unitIds: [],
          topicIds: ['top-m'],
          status: 'upcoming',
          score: null,
          maxScore: null,
          description: '',
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
      studyBlocks: [],
      today,
    });
    expect(recsNear).toHaveLength(1);
    expect(recsNear[0]?.tier).toBe('critical_exam');
    expect(recsNear[0]?.reason).toContain('Pre-exam review · Exam in 4d');
    expect(recsNear[0]?.suggestedDurationMinutes).toBe(30); // Capped at 30 for pre-exam review
  });

  it('classifies regressed and low assessed confidence topics as Tier 2 (needs_revision)', () => {
    const regressedTopic: SyllabusTopic = {
      id: 'top-reg',
      subjectId: 'subj-1',
      unitId: 'unit-1',
      title: 'Deadlocks',
      position: 3,
      masteryState: 'revision',
      confidence: 2,
      difficulty: 'hard',
      estimatedMinutes: 60,
      targetCompletionDate: null,
      completedAt: null,
      masteryEvidence: null,
      masteryHistory: [],
      createdAt: 1000,
      updatedAt: 1000,
    };

    const lowConfTopic: SyllabusTopic = {
      id: 'top-low',
      subjectId: 'subj-1',
      unitId: 'unit-1',
      title: 'Thread Synchronization',
      position: 4,
      masteryState: 'practicing',
      confidence: 2,
      difficulty: 'medium',
      estimatedMinutes: 45,
      targetCompletionDate: null,
      completedAt: null,
      masteryEvidence: null,
      masteryHistory: [],
      createdAt: 1000,
      updatedAt: 1000,
    };

    const recs = deriveRevisionRecommendations({
      topics: [regressedTopic, lowConfTopic],
      subjects: mockSubjects,
      assessments: [], // No upcoming exams
      studyBlocks: [],
      today,
    });

    expect(recs).toHaveLength(2);
    expect(recs[0]?.tier).toBe('needs_revision');
    expect(recs[0]?.tierRank).toBe(2);
    expect(recs[0]?.reason).toContain('Needs Revision · Confidence regressed to 2/5');
    expect(recs[1]?.tier).toBe('needs_revision');
    expect(recs[1]?.reason).toContain('Assessed Low Confidence (2/5) · Practice needed');
  });

  it('strictly excludes confidence === 0 (Unassessed) from Tier 2', () => {
    const unassessedTopic: SyllabusTopic = {
      id: 'top-unassessed',
      subjectId: 'subj-1',
      unitId: 'unit-1',
      title: 'File System Allocation',
      position: 5,
      masteryState: 'learning',
      confidence: 0, // Unassessed!
      difficulty: 'medium',
      estimatedMinutes: 45,
      targetCompletionDate: null,
      completedAt: null,
      masteryEvidence: null,
      masteryHistory: [],
      createdAt: 1000,
      updatedAt: 1000,
    };

    const recs = deriveRevisionRecommendations({
      topics: [unassessedTopic],
      subjects: mockSubjects,
      assessments: [],
      studyBlocks: [],
      today,
    });

    expect(recs).toHaveLength(1);
    expect(recs[0]?.tier).toBe('curriculum_progress'); // Must be Tier 3, NOT Tier 2!
    expect(recs[0]?.tierRank).toBe(3);
    expect(recs[0]?.reason).toContain('Active learning · Unassessed topic');
    expect(recs[0]?.reason).not.toContain('Low Confidence');
    expect(recs[0]?.reason).not.toContain('Needs Revision');
  });

  it('enforces single-entry deduplication across tiers (SeenSet invariant)', () => {
    // Topic is both covered in an upcoming exam (Tier 1) AND has low confidence (Tier 2)
    const multiQualifyingTopic: SyllabusTopic = {
      id: 'top-multi',
      subjectId: 'subj-1',
      unitId: 'unit-1',
      title: 'Page Replacement Algorithms',
      position: 6,
      masteryState: 'revision',
      confidence: 1,
      difficulty: 'hard',
      estimatedMinutes: 50,
      targetCompletionDate: null,
      completedAt: null,
      masteryEvidence: null,
      masteryHistory: [],
      createdAt: 1000,
      updatedAt: 1000,
    };

    const assessment: AcademicAssessment = {
      id: 'ass-exam',
      subjectId: 'subj-1',
      title: 'Midterm',
      type: 'exam',
      date: '2026-11-25', // in 5 days
      time: null,
      endTime: null,
      timeZone: null,
      location: null,
      weightage: 25,
      unitIds: [],
      topicIds: ['top-multi'],
      status: 'upcoming',
      score: null,
      maxScore: null,
      description: '',
      createdAt: 1000,
      updatedAt: 1000,
    };

    const recs = deriveRevisionRecommendations({
      topics: [multiQualifyingTopic],
      subjects: mockSubjects,
      assessments: [assessment],
      studyBlocks: [],
      today,
    });

    // Must appear exactly ONCE under Tier 1 (highest precedence)
    expect(recs).toHaveLength(1);
    expect(recs[0]?.tier).toBe('critical_exam');
    expect(recs[0]?.topicId).toBe('top-multi');
  });

  it('deduplicates topics that already have scheduled study commitments on or after today', () => {
    const topic: SyllabusTopic = {
      id: 'top-sched',
      subjectId: 'subj-1',
      unitId: 'unit-1',
      title: 'CPU Scheduling',
      position: 7,
      masteryState: 'revision',
      confidence: 2,
      difficulty: 'medium',
      estimatedMinutes: 45,
      targetCompletionDate: null,
      completedAt: null,
      masteryEvidence: null,
      masteryHistory: [],
      createdAt: 1000,
      updatedAt: 1000,
    };

    const studyBlock: StudyPlanBlock = {
      id: 'block-1',
      subjectId: 'subj-1',
      topicId: 'top-sched',
      assessmentId: null,
      title: 'Revise CPU Scheduling',
      date: '2026-11-21', // Tomorrow
      startTime: null,
      endTime: null,
      plannedDurationMinutes: 45,
      actualMinutes: 0,
      blockType: 'revision',
      status: 'scheduled',
      schedulingMode: 'date_only',
      timeZone: null,
      notes: '',
      completedAt: null,
      createdAt: 1000,
      updatedAt: 1000,
    };

    // By default, suppressed from recommendations
    const recs = deriveRevisionRecommendations({
      topics: [topic],
      subjects: mockSubjects,
      assessments: [],
      studyBlocks: [studyBlock],
      today,
    });
    expect(recs).toHaveLength(0);

    // If includeCommitted is true, returned with hasExistingCommitment: true
    const recsCommitted = deriveRevisionRecommendations({
      topics: [topic],
      subjects: mockSubjects,
      assessments: [],
      studyBlocks: [studyBlock],
      today,
      includeCommitted: true,
    });
    expect(recsCommitted).toHaveLength(1);
    expect(recsCommitted[0]?.hasExistingCommitment).toBe(true);
  });

  it('completely ignores archived and inactive subjects', () => {
    const topicInArchivedSubject: SyllabusTopic = {
      id: 'top-archived',
      subjectId: 'subj-archived',
      unitId: 'unit-old',
      title: 'Old Syllabus Topic',
      position: 1,
      masteryState: 'revision',
      confidence: 1,
      difficulty: 'easy',
      estimatedMinutes: 30,
      targetCompletionDate: null,
      completedAt: null,
      masteryEvidence: null,
      masteryHistory: [],
      createdAt: 1000,
      updatedAt: 1000,
    };

    const recs = deriveRevisionRecommendations({
      topics: [topicInArchivedSubject],
      subjects: mockSubjects,
      assessments: [],
      studyBlocks: [],
      today,
    });
    expect(recs).toHaveLength(0);
  });
});
