import { z } from 'zod';
import { DateKeySchema } from './dateKey';

export const GradingScaleSchema = z.enum(['gpa_4', 'gpa_10', 'percentage', 'letter']);
export type GradingScale = z.infer<typeof GradingScaleSchema>;

export const LetterGradeSchema = z.string().trim().min(1).max(10).regex(
  /^[A-Za-z0-9+:\- ]+$/,
  'Target grade must be a valid grade notation (e.g. A+, A, A-, B, 1st, 2:1, HD)',
);
export type LetterGrade = z.infer<typeof LetterGradeSchema>;

export const STANDARD_LETTER_GRADES = [
  'A+', 'A', 'A-',
  'B+', 'B', 'B-',
  'C+', 'C', 'C-',
  'D+', 'D', 'D-',
  'F',
  'O', 'S', // Asian / Indian university honor grades (Outstanding, Satisfactory)
  '1st', '2:1', '2:2', '3rd', // UK / Commonwealth degree classifications
  'HD', 'D', 'CR', 'P', // Australian honours
] as const;

export const getGradingScaleMaxGpa = (scale: GradingScale): number | null => {
  switch (scale) {
    case 'gpa_4':
      return 4.0;
    case 'gpa_10':
      return 10.0;
    case 'percentage':
      return 100.0;
    case 'letter':
      return null; // Letter grading does not assume a universal numeric ceiling
  }
};

export const isTargetGpaValidForScale = (targetGpa: number | null, scale: GradingScale): boolean => {
  if (targetGpa === null) return true;
  if (targetGpa < 0) return false;
  const max = getGradingScaleMaxGpa(scale);
  if (max === null) return true; // Letter scale allows optional numeric GPA without universal 4.0 cap
  return targetGpa <= max;
};

export const SubjectStatusSchema = z.enum(['active', 'completed', 'dropped', 'archived']);
export type SubjectStatus = z.infer<typeof SubjectStatusSchema>;

export const TopicMasteryStateSchema = z.enum([
  'not_started',
  'learning',
  'practicing',
  'revision',
  'mastered',
]);
export type TopicMasteryState = z.infer<typeof TopicMasteryStateSchema>;

export const TopicDifficultySchema = z.enum(['easy', 'medium', 'hard']);
export type TopicDifficulty = z.infer<typeof TopicDifficultySchema>;

/**
 * 1. AcademicProfileSchema
 * Global student profile representing institution, degree program, and active semester.
 */
export const AcademicProfileSchema = z.object({
  id: z.string().trim().min(1, 'Profile ID is required'),
  institution: z.string().trim().min(1, 'Institution name is required').max(150),
  degree: z.string().trim().min(1, 'Degree/Program name is required').max(150),
  currentSemester: z.number().int().min(1).max(20),
  totalSemesters: z.number().int().min(1).max(20),
  gradingScale: GradingScaleSchema.default('gpa_10'),
  targetGpa: z.number().min(0).max(100).nullable().default(null),
  targetGrade: LetterGradeSchema.nullable().default(null),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).refine((p) => p.currentSemester <= p.totalSemesters, {
  message: 'Current semester cannot exceed total semesters',
  path: ['currentSemester'],
}).refine((p) => p.updatedAt >= p.createdAt, {
  message: 'updatedAt cannot be earlier than createdAt',
  path: ['updatedAt'],
}).refine((p) => isTargetGpaValidForScale(p.targetGpa, p.gradingScale), {
  message: 'Target GPA exceeds maximum for the selected grading scale',
  path: ['targetGpa'],
}).refine((p) => {
  if (p.gradingScale !== 'letter' && p.targetGrade !== null) {
    return false;
  }
  return true;
}, {
  message: 'Target letter grade is only applicable when grading scale is letter',
  path: ['targetGrade'],
});
export type AcademicProfile = z.infer<typeof AcademicProfileSchema>;

export const AcademicProfileInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  institution: AcademicProfileSchema.shape.institution,
  degree: AcademicProfileSchema.shape.degree,
  currentSemester: AcademicProfileSchema.shape.currentSemester,
  totalSemesters: AcademicProfileSchema.shape.totalSemesters,
  gradingScale: GradingScaleSchema.default('gpa_10'),
  targetGpa: z.number().min(0).max(100).nullable().default(null),
  targetGrade: LetterGradeSchema.nullable().default(null),
}).refine((p) => p.currentSemester <= p.totalSemesters, {
  message: 'Current semester cannot exceed total semesters',
  path: ['currentSemester'],
}).refine((p) => isTargetGpaValidForScale(p.targetGpa, p.gradingScale), {
  message: 'Target GPA exceeds maximum for the selected grading scale',
  path: ['targetGpa'],
}).refine((p) => {
  if (p.gradingScale !== 'letter' && p.targetGrade !== null) {
    return false;
  }
  return true;
}, {
  message: 'Target letter grade is only applicable when grading scale is letter',
  path: ['targetGrade'],
});
export type AcademicProfileInput = z.input<typeof AcademicProfileInputSchema>;

export const AcademicProfileUpdateSchema = z.object({
  institution: AcademicProfileSchema.shape.institution.optional(),
  degree: AcademicProfileSchema.shape.degree.optional(),
  currentSemester: AcademicProfileSchema.shape.currentSemester.optional(),
  totalSemesters: AcademicProfileSchema.shape.totalSemesters.optional(),
  gradingScale: GradingScaleSchema.optional(),
  targetGpa: z.number().min(0).max(100).nullable().optional(),
  targetGrade: LetterGradeSchema.nullable().optional(),
}).refine((patch) => Object.keys(patch).length > 0, 'At least one profile field is required');
export type AcademicProfileUpdate = z.infer<typeof AcademicProfileUpdateSchema>;

/**
 * 2. SubjectSchema
 * Academic course/subject enrolled within an academic profile.
 */
export const SubjectSchema = z.object({
  id: z.string().trim().min(1, 'Subject ID is required'),
  profileId: z.string().trim().min(1, 'Profile ID is required'),
  name: z.string().trim().min(1, 'Subject name is required').max(150),
  code: z.string().trim().max(30).default(''),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid 6-character hex color').default('#3B82F6'),
  credits: z.number().min(0).max(60).default(3),
  semester: z.number().int().min(1).max(20),
  status: SubjectStatusSchema.default('active'),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).refine((s) => s.updatedAt >= s.createdAt, {
  message: 'updatedAt cannot be earlier than createdAt',
  path: ['updatedAt'],
});
export type Subject = z.infer<typeof SubjectSchema>;

export const SubjectInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  profileId: SubjectSchema.shape.profileId,
  name: SubjectSchema.shape.name,
  code: SubjectSchema.shape.code.default(''),
  color: SubjectSchema.shape.color.default('#3B82F6'),
  credits: SubjectSchema.shape.credits.default(3),
  semester: SubjectSchema.shape.semester,
  status: SubjectStatusSchema.default('active'),
});
export type SubjectInput = z.input<typeof SubjectInputSchema>;

export const SubjectUpdateSchema = z.object({
  name: SubjectSchema.shape.name.optional(),
  code: SubjectSchema.shape.code.optional(),
  color: SubjectSchema.shape.color.optional(),
  credits: SubjectSchema.shape.credits.optional(),
  semester: SubjectSchema.shape.semester.optional(),
  status: SubjectStatusSchema.optional(),
}).refine((patch) => Object.keys(patch).length > 0, 'At least one subject field is required');
export type SubjectUpdate = z.infer<typeof SubjectUpdateSchema>;

/**
 * 3. SyllabusUnitSchema
 * Logical module/chapter grouping within a subject syllabus.
 */
export const SyllabusUnitSchema = z.object({
  id: z.string().trim().min(1, 'Unit ID is required'),
  subjectId: z.string().trim().min(1, 'Subject ID is required'),
  unitNumber: z.number().int().min(1, 'Unit number must be at least 1'),
  title: z.string().trim().min(1, 'Unit title is required').max(200),
  description: z.string().trim().max(2000).default(''),
  weightage: z.number().min(0).max(100).nullable().default(null),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).refine((u) => u.updatedAt >= u.createdAt, {
  message: 'updatedAt cannot be earlier than createdAt',
  path: ['updatedAt'],
});
export type SyllabusUnit = z.infer<typeof SyllabusUnitSchema>;

export const SyllabusUnitInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  subjectId: SyllabusUnitSchema.shape.subjectId,
  unitNumber: SyllabusUnitSchema.shape.unitNumber.optional(),
  title: SyllabusUnitSchema.shape.title,
  description: SyllabusUnitSchema.shape.description.default(''),
  weightage: SyllabusUnitSchema.shape.weightage.default(null),
});
export type SyllabusUnitInput = z.input<typeof SyllabusUnitInputSchema>;

export const SyllabusUnitUpdateSchema = z.object({
  title: SyllabusUnitSchema.shape.title.optional(),
  description: SyllabusUnitSchema.shape.description.optional(),
  weightage: SyllabusUnitSchema.shape.weightage.optional(),
}).refine((patch) => Object.keys(patch).length > 0, 'At least one unit field is required');
export type SyllabusUnitUpdate = z.infer<typeof SyllabusUnitUpdateSchema>;

/**
 * MasteryEvidenceSchema
 * Discriminated union capturing quantitative quiz scores or deliberate checklist attestation.
 */
export const QuizMasteryEvidenceSchema = z.object({
  type: z.literal('quiz_score'),
  scorePercent: z.number().min(80, 'Score must be at least 80% to demonstrate mastery').max(100),
  completedAt: z.number().int().nonnegative(),
  summary: z.string().trim().max(500).optional(),
});
export type QuizMasteryEvidence = z.infer<typeof QuizMasteryEvidenceSchema>;

export const AttestationMasteryEvidenceSchema = z.object({
  type: z.literal('attestation'),
  memoryRecallConfirmed: z.literal(true, {
    message: 'Active memory recall must be confirmed',
  }),
  independentProblemSolvingConfirmed: z.literal(true, {
    message: 'Independent problem solving must be confirmed',
  }),
  attestedAt: z.number().int().nonnegative(),
  notes: z.string().trim().max(500).optional(),
});
export type AttestationMasteryEvidence = z.infer<typeof AttestationMasteryEvidenceSchema>;

export const MasteryEvidenceSchema = z.discriminatedUnion('type', [
  QuizMasteryEvidenceSchema,
  AttestationMasteryEvidenceSchema,
]);
export type MasteryEvidence = z.infer<typeof MasteryEvidenceSchema>;

/**
 * MasteryHistoryEntrySchema
 * Auditable record of topic mastery state transitions and regressions.
 */
export const MasteryHistoryEntrySchema = z.object({
  id: z.string().trim().min(1, 'History entry ID is required'),
  transition: z.enum(['achieved', 'regressed']),
  fromState: TopicMasteryStateSchema,
  toState: TopicMasteryStateSchema,
  confidence: z.number().int().min(0).max(5),
  evidence: MasteryEvidenceSchema.nullable().default(null),
  timestamp: z.number().int().nonnegative(),
  reason: z.string().trim().max(500).optional(),
});
export type MasteryHistoryEntry = z.infer<typeof MasteryHistoryEntrySchema>;

/**
 * 4. SyllabusTopicSchema
 * Atomic pedagogical concept with 5-state mastery and 0-5 confidence rating.
 */
export const SyllabusTopicSchema = z.object({
  id: z.string().trim().min(1, 'Topic ID is required'),
  unitId: z.string().trim().min(1, 'Unit ID is required'),
  subjectId: z.string().trim().min(1, 'Subject ID is required'), // denormalized for direct indexed queries
  title: z.string().trim().min(1, 'Topic title is required').max(250),
  position: z.number().int().min(0, 'Position must be non-negative'),
  masteryState: TopicMasteryStateSchema.default('not_started'),
  confidence: z.number().int().min(0).max(5).default(0), // 0 = Unassessed, 1-5 = Assessed
  difficulty: TopicDifficultySchema.default('medium'),
  estimatedMinutes: z.number().int().min(0).max(1440).default(45),
  targetCompletionDate: DateKeySchema.nullable().default(null),
  completedAt: z.number().int().nullable().default(null),
  masteryEvidence: MasteryEvidenceSchema.nullable().default(null),
  masteryHistory: z.array(MasteryHistoryEntrySchema).default([]),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).refine((t) => t.masteryState !== 'mastered' || t.completedAt !== null, {
  message: 'Mastered topics must have a completedAt timestamp',
  path: ['completedAt'],
}).refine((t) => t.masteryState === 'mastered' || t.completedAt === null, {
  message: 'Unmastered topics must not have a completedAt timestamp',
  path: ['completedAt'],
}).refine((t) => t.masteryState !== 'mastered' || t.masteryEvidence !== null, {
  message: 'Mastered topics must have explicit mastery evidence',
  path: ['masteryEvidence'],
}).refine((t) => t.masteryState !== 'not_started' || t.masteryEvidence === null, {
  message: 'Topics in not_started state cannot have mastery evidence',
  path: ['masteryEvidence'],
}).refine((t) => t.masteryState !== 'mastered' || t.confidence >= 4, {
  message: 'Mastered topics must have confidence of at least 4',
  path: ['confidence'],
}).refine((t) => (t.confidence === 0) || (t.masteryState !== 'not_started'), {
  message: 'Topics with assessed confidence (1-5) must not be in not_started state',
  path: ['confidence'],
}).refine((t) => t.updatedAt >= t.createdAt, {
  message: 'updatedAt cannot be earlier than createdAt',
  path: ['updatedAt'],
});
export type SyllabusTopic = z.infer<typeof SyllabusTopicSchema>;

export const SyllabusTopicInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  unitId: SyllabusTopicSchema.shape.unitId,
  subjectId: SyllabusTopicSchema.shape.subjectId,
  title: SyllabusTopicSchema.shape.title,
  position: SyllabusTopicSchema.shape.position.optional(),
  difficulty: TopicDifficultySchema.default('medium'),
  estimatedMinutes: SyllabusTopicSchema.shape.estimatedMinutes.default(45),
  targetCompletionDate: DateKeySchema.nullable().default(null),
});
export type SyllabusTopicInput = z.input<typeof SyllabusTopicInputSchema>;

export const SyllabusTopicUpdateSchema = z.object({
  title: SyllabusTopicSchema.shape.title.optional(),
  difficulty: TopicDifficultySchema.optional(),
  estimatedMinutes: SyllabusTopicSchema.shape.estimatedMinutes.optional(),
  targetCompletionDate: DateKeySchema.nullable().optional(),
  confidence: SyllabusTopicSchema.shape.confidence.optional(),
}).refine((patch) => Object.keys(patch).length > 0, 'At least one topic field is required');
export type SyllabusTopicUpdate = z.infer<typeof SyllabusTopicUpdateSchema>;

export const TopicMasteryTransitionInputSchema = z.discriminatedUnion('masteryState', [
  z.object({
    masteryState: z.literal('not_started'),
  }),
  z.object({
    masteryState: z.literal('learning'),
    confidence: z.number().int().min(0).max(5).optional(),
  }),
  z.object({
    masteryState: z.literal('practicing'),
    confidence: z.number().int().min(1).max(5).optional(),
  }),
  z.object({
    masteryState: z.literal('revision'),
    confidence: z.number().int().min(1).max(5).optional(),
  }),
  z.object({
    masteryState: z.literal('mastered'),
    confidence: z.number().int().min(4, 'Confidence must be at least 4 (High or Very High) to achieve mastery').max(5).default(4),
    evidence: MasteryEvidenceSchema,
  }),
]);
export type TopicMasteryTransitionInput = z.infer<typeof TopicMasteryTransitionInputSchema>;
