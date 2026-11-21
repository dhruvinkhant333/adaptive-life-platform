import type {
  AcademicAssessment,
  StudyPlanBlock,
  SyllabusTopic,
  TopicMasteryState,
} from '../../../data/schemas';

export type RevisionPriorityTier =
  | 'critical_exam'        // Tier 1: Imminent exam prep with incomplete mastery
  | 'needs_revision'       // Tier 2: Regressed topics or assessed low/medium confidence (1..3)
  | 'curriculum_progress'; // Tier 3: Active learning/practicing or unassessed active topics

export interface RevisionRecommendation {
  topicId: string;
  topicTitle: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  subjectColor: string;
  unitId: string;
  tier: RevisionPriorityTier;
  tierRank: number; // 1 = critical_exam, 2 = needs_revision, 3 = curriculum_progress
  reason: string;
  suggestedDurationMinutes: number;
  assessmentId: string | null;
  assessmentTitle: string | null;
  assessmentDate: string | null;
  assessmentType: string | null;
  assessmentWeightage: number | null;
  daysUntilAssessment: number | null;
  confidence: number; // 0 = unassessed, 1..5 = assessed
  masteryState: TopicMasteryState;
  hasExistingCommitment: boolean;
}

export interface SubjectSummary {
  id: string;
  name: string;
  code: string;
  color: string;
  status: string;
}

export interface DeriveRevisionRecommendationsParams {
  topics: readonly SyllabusTopic[];
  subjects: readonly SubjectSummary[];
  assessments: readonly AcademicAssessment[];
  studyBlocks: readonly StudyPlanBlock[];
  today: string; // YYYY-MM-DD local date
  includeCommitted?: boolean;
}

export function calculateDaysBetween(fromKey: string | null | undefined, toKey: string | null | undefined): number {
  if (!fromKey || !toKey || typeof fromKey !== 'string' || typeof toKey !== 'string') {
    return 0;
  }
  const parts1 = fromKey.split('-');
  const parts2 = toKey.split('-');
  if (parts1.length < 3 || parts2.length < 3) {
    return 0;
  }
  const [y1, m1, d1] = parts1.map(Number);
  const [y2, m2, d2] = parts2.map(Number);
  if (isNaN(y1) || isNaN(m1) || isNaN(d1) || isNaN(y2) || isNaN(m2) || isNaN(d2)) {
    return 0;
  }
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

export function formatAssessmentType(type: string | null): string {
  if (!type) return 'Assessment';
  switch (type.toLowerCase()) {
    case 'exam':
      return 'Exam';
    case 'quiz':
      return 'Quiz';
    case 'assignment':
      return 'Assignment';
    case 'project':
      return 'Project';
    case 'presentation':
      return 'Presentation';
    case 'lab':
      return 'Lab';
    default:
      return type.charAt(0).toUpperCase() + type.slice(1);
  }
}

/**
 * Derives epistemically honest, explainable study recommendations.
 * Pure in-memory calculation with deterministic 3-tier precedence and strict single-entry deduplication.
 */
export function deriveRevisionRecommendations(
  params: DeriveRevisionRecommendationsParams,
): RevisionRecommendation[] {
  const {
    topics = [],
    subjects = [],
    assessments = [],
    studyBlocks = [],
    today = '',
    includeCommitted = false,
  } = params || {};

  if (!today || typeof today !== 'string') {
    return [];
  }

  const activeSubjectMap = new Map(
    (subjects ?? []).filter((s) => s.status === 'active').map((s) => [s.id, s]),
  );

  const activeAssessments = (assessments ?? []).filter(
    (a) => a.status === 'upcoming' && a.date && a.date >= today,
  );

  const committedTopicIds = new Set<string>();
  for (const block of studyBlocks ?? []) {
    if (block.topicId && block.status === 'scheduled' && block.date && block.date >= today) {
      committedTopicIds.add(block.topicId);
    }
  }

  const recommendations: RevisionRecommendation[] = [];
  const seenTopicIds = new Set<string>();

  for (const topic of topics ?? []) {
    if (!topic.id || seenTopicIds.has(topic.id)) continue;
    const subject = activeSubjectMap.get(topic.subjectId);
    if (!subject) continue;

    const hasExistingCommitment = committedTopicIds.has(topic.id);
    if (hasExistingCommitment && !includeCommitted) {
      continue;
    }

    const coveringAssessments = activeAssessments.filter(
      (a) =>
        a.subjectId === topic.subjectId &&
        ((a.topicIds ?? []).includes(topic.id) || (a.unitIds ?? []).includes(topic.unitId)),
    );
    coveringAssessments.sort((a, b) => a.date.localeCompare(b.date));
    const nearestAssessment = coveringAssessments[0] ?? null;

    const daysUntil = nearestAssessment
      ? calculateDaysBetween(today, nearestAssessment.date)
      : null;

    const suggestedDuration = topic.estimatedMinutes > 0 ? topic.estimatedMinutes : 45;

    // =========================================================================
    // PRECEDENCE STEP 1: Critical Exam Preparation (Tier 1)
    // =========================================================================
    if (nearestAssessment && daysUntil !== null && daysUntil <= 14) {
      if (topic.masteryState !== 'mastered' || topic.confidence < 4) {
        const weightStr = nearestAssessment.weightage ? ` · ${nearestAssessment.weightage}% weight` : '';
        const dayLabel = daysUntil === 0 ? 'Today' : `${daysUntil}d`;
        recommendations.push({
          topicId: topic.id,
          topicTitle: topic.title,
          subjectId: subject.id,
          subjectName: subject.name,
          subjectCode: subject.code,
          subjectColor: subject.color,
          unitId: topic.unitId,
          tier: 'critical_exam',
          tierRank: 1,
          reason: `${formatAssessmentType(nearestAssessment.type)} in ${dayLabel}${weightStr}`,
          suggestedDurationMinutes: suggestedDuration,
          assessmentId: nearestAssessment.id,
          assessmentTitle: nearestAssessment.title,
          assessmentDate: nearestAssessment.date,
          assessmentType: nearestAssessment.type,
          assessmentWeightage: nearestAssessment.weightage,
          daysUntilAssessment: daysUntil,
          confidence: topic.confidence,
          masteryState: topic.masteryState,
          hasExistingCommitment,
        });
        seenTopicIds.add(topic.id);
        continue;
      } else if (topic.masteryState === 'mastered' && daysUntil <= 7) {
        const dayLabel = daysUntil === 0 ? 'Today' : `${daysUntil}d`;
        recommendations.push({
          topicId: topic.id,
          topicTitle: topic.title,
          subjectId: subject.id,
          subjectName: subject.name,
          subjectCode: subject.code,
          subjectColor: subject.color,
          unitId: topic.unitId,
          tier: 'critical_exam',
          tierRank: 1,
          reason: `Pre-exam review · ${formatAssessmentType(nearestAssessment.type)} in ${dayLabel}`,
          suggestedDurationMinutes: Math.min(suggestedDuration, 30),
          assessmentId: nearestAssessment.id,
          assessmentTitle: nearestAssessment.title,
          assessmentDate: nearestAssessment.date,
          assessmentType: nearestAssessment.type,
          assessmentWeightage: nearestAssessment.weightage,
          daysUntilAssessment: daysUntil,
          confidence: topic.confidence,
          masteryState: topic.masteryState,
          hasExistingCommitment,
        });
        seenTopicIds.add(topic.id);
        continue;
      }
    }

    // =========================================================================
    // PRECEDENCE STEP 2: Needs Revision (Tier 2)
    // Eligibility: topic.masteryState === 'revision' || (confidence > 0 && confidence < 4)
    // Invariant: confidence === 0 is strictly excluded from Tier 2!
    // =========================================================================
    const isNeedsRevision =
      topic.masteryState === 'revision' ||
      (topic.confidence > 0 && topic.confidence < 4);

    if (isNeedsRevision && topic.masteryState !== 'mastered') {
      const reason =
        topic.masteryState === 'revision'
          ? `Needs Revision · Confidence regressed to ${topic.confidence}/5`
          : `Assessed Low Confidence (${topic.confidence}/5) · Practice needed`;

      recommendations.push({
        topicId: topic.id,
        topicTitle: topic.title,
        subjectId: subject.id,
        subjectName: subject.name,
        subjectCode: subject.code,
        subjectColor: subject.color,
        unitId: topic.unitId,
        tier: 'needs_revision',
        tierRank: 2,
        reason,
        suggestedDurationMinutes: suggestedDuration,
        assessmentId: nearestAssessment?.id ?? null,
        assessmentTitle: nearestAssessment?.title ?? null,
        assessmentDate: nearestAssessment?.date ?? null,
        assessmentType: nearestAssessment?.type ?? null,
        assessmentWeightage: nearestAssessment?.weightage ?? null,
        daysUntilAssessment: daysUntil,
        confidence: topic.confidence,
        masteryState: topic.masteryState,
        hasExistingCommitment,
      });
      seenTopicIds.add(topic.id);
      continue;
    }

    // =========================================================================
    // PRECEDENCE STEP 3: Curriculum Progress (Tier 3)
    // =========================================================================
    if (topic.masteryState === 'learning' || topic.masteryState === 'practicing') {
      recommendations.push({
        topicId: topic.id,
        topicTitle: topic.title,
        subjectId: subject.id,
        subjectName: subject.name,
        subjectCode: subject.code,
        subjectColor: subject.color,
        unitId: topic.unitId,
        tier: 'curriculum_progress',
        tierRank: 3,
        reason:
          topic.confidence === 0
            ? 'Active learning · Unassessed topic'
            : `Active curriculum practice · Confidence ${topic.confidence}/5`,
        suggestedDurationMinutes: suggestedDuration,
        assessmentId: nearestAssessment?.id ?? null,
        assessmentTitle: nearestAssessment?.title ?? null,
        assessmentDate: nearestAssessment?.date ?? null,
        assessmentType: nearestAssessment?.type ?? null,
        assessmentWeightage: nearestAssessment?.weightage ?? null,
        daysUntilAssessment: daysUntil,
        confidence: topic.confidence,
        masteryState: topic.masteryState,
        hasExistingCommitment,
      });
      seenTopicIds.add(topic.id);
      continue;
    }

    if (topic.masteryState === 'not_started' && nearestAssessment) {
      recommendations.push({
        topicId: topic.id,
        topicTitle: topic.title,
        subjectId: subject.id,
        subjectName: subject.name,
        subjectCode: subject.code,
        subjectColor: subject.color,
        unitId: topic.unitId,
        tier: 'curriculum_progress',
        tierRank: 3,
        reason: `Unstarted topic covered in ${nearestAssessment.title} on ${nearestAssessment.date}`,
        suggestedDurationMinutes: suggestedDuration,
        assessmentId: nearestAssessment.id,
        assessmentTitle: nearestAssessment.title,
        assessmentDate: nearestAssessment.date,
        assessmentType: nearestAssessment.type,
        assessmentWeightage: nearestAssessment.weightage,
        daysUntilAssessment: daysUntil,
        confidence: 0,
        masteryState: 'not_started',
        hasExistingCommitment,
      });
      seenTopicIds.add(topic.id);
      continue;
    }

    // Mastered topics without exam OR Unstarted topics without exam are EXCLUDED
  }

  // 4. Deterministic Sorting
  return recommendations.sort((a, b) => {
    if (a.tierRank !== b.tierRank) return a.tierRank - b.tierRank;
    if (a.tierRank === 1 && a.daysUntilAssessment !== null && b.daysUntilAssessment !== null) {
      if (a.daysUntilAssessment !== b.daysUntilAssessment) {
        return a.daysUntilAssessment - b.daysUntilAssessment;
      }
    }
    if (a.tierRank === 2 && a.confidence !== b.confidence) {
      return a.confidence - b.confidence;
    }
    return a.topicTitle.localeCompare(b.topicTitle);
  });
}
