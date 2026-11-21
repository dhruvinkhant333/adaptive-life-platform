/**
 * Learning Context & Taxonomy Projection Engine
 *
 * Implements Workstream I (Universal ALP user model and learning flexibility).
 * Provides a stateless terminology projection layer that maps canonical learning
 * models (subjects, units, topics, assessments, study blocks) into diverse learning
 * journeys without requiring Dexie schema migrations or database modifications.
 */

export type LearningPersona = 'student' | 'professional' | 'vocational' | 'self_directed';

export interface LearningTaxonomy {
  profileLabel: string;
  institutionLabel: string;
  degreeLabel: string;
  stageLabel: string;
  subjectLabel: string;
  subjectsLabel: string;
  unitLabel: string;
  unitsLabel: string;
  topicLabel: string;
  topicsLabel: string;
  assessmentLabel: string;
  assessmentsLabel: string;
  studyBlockLabel: string;
  creditsLabel: string;
}

export const LEARNING_TAXONOMIES: Record<LearningPersona, LearningTaxonomy> = {
  student: {
    profileLabel: 'Academic Degree',
    institutionLabel: 'University / College',
    degreeLabel: 'Degree / Major',
    stageLabel: 'Semester',
    subjectLabel: 'Course Subject',
    subjectsLabel: 'Course Subjects',
    unitLabel: 'Syllabus Unit',
    unitsLabel: 'Syllabus Units',
    topicLabel: 'Topic / Concept',
    topicsLabel: 'Topics & Concepts',
    assessmentLabel: 'Assessment / Exam',
    assessmentsLabel: 'Assessments & Exams',
    studyBlockLabel: 'Study Session',
    creditsLabel: 'Credits',
  },
  professional: {
    profileLabel: 'Professional Track',
    institutionLabel: 'Certifying Body / Platform',
    degreeLabel: 'Certification / Specialty',
    stageLabel: 'Preparation Phase',
    subjectLabel: 'Core Competency',
    subjectsLabel: 'Core Competencies',
    unitLabel: 'Knowledge Domain',
    unitsLabel: 'Knowledge Domains',
    topicLabel: 'Skill / Objective',
    topicsLabel: 'Skills & Objectives',
    assessmentLabel: 'Certification Exam',
    assessmentsLabel: 'Certification Exams',
    studyBlockLabel: 'Prep Session',
    creditsLabel: 'CEUs / Hours',
  },
  vocational: {
    profileLabel: 'Vocational Qualification',
    institutionLabel: 'Training Institute / Guild',
    degreeLabel: 'Trade / Qualification',
    stageLabel: 'Apprenticeship Term',
    subjectLabel: 'Practical Module',
    subjectsLabel: 'Practical Modules',
    unitLabel: 'Competency Standard',
    unitsLabel: 'Competency Standards',
    topicLabel: 'Practical Task',
    topicsLabel: 'Practical Tasks',
    assessmentLabel: 'Practical Assessment',
    assessmentsLabel: 'Practical Assessments',
    studyBlockLabel: 'Practice Block',
    creditsLabel: 'Training Hours',
  },
  self_directed: {
    profileLabel: 'Independent Learning Track',
    institutionLabel: 'Primary Resource / Platform',
    degreeLabel: 'Learning Focus',
    stageLabel: 'Milestone Level',
    subjectLabel: 'Topic Area',
    subjectsLabel: 'Topic Areas',
    unitLabel: 'Module / Section',
    unitsLabel: 'Modules & Sections',
    topicLabel: 'Concept / Lesson',
    topicsLabel: 'Concepts & Lessons',
    assessmentLabel: 'Milestone Checkpoint',
    assessmentsLabel: 'Milestone Checkpoints',
    studyBlockLabel: 'Deep Study Block',
    creditsLabel: 'Weight',
  },
};

/**
 * Resolves the appropriate learning taxonomy for a given profile or persona.
 * Fallback is always 'student' to maintain 100% backward compatibility.
 */
export function getLearningTerms(persona?: string | null): LearningTaxonomy {
  const raw = (persona || '').toLowerCase().trim();
  let candidate = '';

  // 1. If an explicit recognized track persona is passed directly, honor it
  if (['professional', 'vocational', 'self_directed'].includes(raw)) {
    candidate = raw;
  } else if (typeof window !== 'undefined') {
    // 2. Otherwise check user's saved track preference from localStorage
    try {
      const stored = window.localStorage?.getItem('alp_learning_track');
      if (stored) {
        candidate = stored.toLowerCase().trim();
      }
    } catch {
      // ignore in environments without localStorage
    }
  }

  // 3. Fall back to raw string / hints if no saved track in localStorage
  if (!candidate && raw) {
    candidate = raw;
  }

  if (!candidate) return LEARNING_TAXONOMIES.student;
  if (candidate === 'professional' || candidate.includes('prof') || candidate.includes('cert')) return LEARNING_TAXONOMIES.professional;
  if (candidate === 'vocational' || candidate.includes('voc') || candidate.includes('trade') || candidate.includes('apprentice')) return LEARNING_TAXONOMIES.vocational;
  if (candidate === 'self_directed' || candidate.includes('self') || candidate.includes('indep') || candidate.includes('free') || candidate.includes('audit')) return LEARNING_TAXONOMIES.self_directed;
  const key = candidate as LearningPersona;
  return LEARNING_TAXONOMIES[key] || LEARNING_TAXONOMIES.student;
}
