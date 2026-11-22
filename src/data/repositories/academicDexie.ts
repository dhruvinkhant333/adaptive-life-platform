import type { AppDB } from '../db';
import type { AcademicRepository } from './types';
import {
  AcademicProfileSchema,
  AcademicProfileInputSchema,
  AcademicProfileUpdateSchema,
  SubjectSchema,
  SubjectInputSchema,
  SubjectUpdateSchema,
  SyllabusUnitSchema,
  SyllabusUnitInputSchema,
  SyllabusUnitUpdateSchema,
  SyllabusTopicSchema,
  SyllabusTopicInputSchema,
  SyllabusTopicUpdateSchema,
  TopicMasteryTransitionInputSchema,
  AcademicAssessmentSchema,
  AcademicAssessmentInputSchema,
  AcademicAssessmentUpdateSchema,
  StudyPlanBlockSchema,
  StudyPlanBlockInputSchema,
  StudyPlanBlockUpdateSchema,
  type StudyPlanBlockCompletionSource,
  DateKeySchema,
  parseTimeToMinutes,
  validateWallTimeInTimeZone,
  type AcademicProfile,
  type AcademicProfileInput,
  type AcademicProfileUpdate,
  type Subject,
  type SubjectInput,
  type SubjectUpdate,
  type SyllabusUnit,
  type SyllabusUnitInput,
  type SyllabusUnitUpdate,
  type SyllabusTopic,
  type SyllabusTopicInput,
  type SyllabusTopicUpdate,
  type TopicMasteryTransitionInput,
  type MasteryHistoryEntry,
  type AcademicAssessment,
  type AcademicAssessmentInput,
  type AcademicAssessmentUpdate,
  type StudyPlanBlock,
  type StudyPlanBlockInput,
  type StudyPlanBlockUpdate,
} from '../schemas';
import { newId } from '../../utils/id';

export function createAcademicRepository(db: AppDB): AcademicRepository {
  return {
    // --- Academic Profile ---
    async getProfile(): Promise<AcademicProfile | undefined> {
      const row = await db.academicProfiles.toCollection().first();
      return row ? AcademicProfileSchema.parse(row) : undefined;
    },

    async getProfileById(id: string): Promise<AcademicProfile | undefined> {
      const row = await db.academicProfiles.get(id);
      return row ? AcademicProfileSchema.parse(row) : undefined;
    },

    async saveProfile(input: AcademicProfileInput): Promise<AcademicProfile> {
      const parsed = AcademicProfileInputSchema.parse(input);
      const now = Date.now();
      const existing = parsed.id ? await db.academicProfiles.get(parsed.id) : await db.academicProfiles.toCollection().first();
      const candidate = AcademicProfileSchema.parse({
        id: existing?.id ?? parsed.id ?? newId(),
        institution: parsed.institution,
        degree: parsed.degree,
        currentSemester: parsed.currentSemester,
        totalSemesters: parsed.totalSemesters,
        gradingScale: parsed.gradingScale ?? 'gpa_10',
        targetGpa: parsed.targetGpa ?? null,
        targetGrade: parsed.targetGrade ?? null,
        createdAt: existing?.createdAt ?? now,
        updatedAt: Math.max(now, existing?.createdAt ?? now),
      });
      await db.academicProfiles.put(candidate);
      return candidate;
    },

    async updateProfile(id: string, patch: AcademicProfileUpdate): Promise<AcademicProfile> {
      const parsedPatch = AcademicProfileUpdateSchema.parse(patch);
      const existing = await db.academicProfiles.get(id);
      if (!existing) {
        throw new Error(`Academic profile not found: ${id}`);
      }
      const candidate = AcademicProfileSchema.parse({
        ...existing,
        ...parsedPatch,
        updatedAt: Math.max(Date.now(), existing.createdAt),
      });
      await db.academicProfiles.put(candidate);
      return candidate;
    },

    async deleteProfile(id: string): Promise<void> {
      await db.transaction('rw', [
        db.academicProfiles,
        db.subjects,
        db.syllabusUnits,
        db.syllabusTopics,
        db.academicAssessments,
        db.studyPlanBlocks,
        db.notes,
        db.focusSessions,
        db.tasks,
      ], async () => {
        const subjects = await db.subjects.where('profileId').equals(id).toArray();
        for (const subject of subjects) {
          const topics = await db.syllabusTopics.where('subjectId').equals(subject.id).toArray();
          const topicIds = topics.map((t) => t.id);

          const assessments = await db.academicAssessments.where('subjectId').equals(subject.id).toArray();
          const assessmentIds = assessments.map((a) => a.id);

          const blocks = await db.studyPlanBlocks.where('subjectId').equals(subject.id).toArray();
          const blockIds = blocks.map((b) => b.id);

          await db.academicAssessments.where('subjectId').equals(subject.id).delete();
          await db.studyPlanBlocks.where('subjectId').equals(subject.id).delete();
          await db.syllabusTopics.where('subjectId').equals(subject.id).delete();
          await db.syllabusUnits.where('subjectId').equals(subject.id).delete();
          await db.subjects.delete(subject.id);

          // Disassociate notes
          const notesBySubject = await db.notes.where('subjectId').equals(subject.id).toArray();
          const notesByTopic = topicIds.length > 0 ? await db.notes.where('topicId').anyOf(topicIds).toArray() : [];
          const uniqueNotes = new Map<string, typeof notesBySubject[0]>();
          for (const n of [...notesBySubject, ...notesByTopic]) {
            uniqueNotes.set(n.id, n);
          }
          if (uniqueNotes.size > 0) {
            const now = Date.now();
            await db.notes.bulkPut(Array.from(uniqueNotes.values()).map((n) => ({
              ...n,
              subjectId: null,
              topicId: null,
              updatedAt: Math.max(now, n.createdAt),
            })));
          }

          // Disassociate focus sessions
          const sessionsBySubject = await db.focusSessions.where('subjectId').equals(subject.id).toArray();
          const sessionsByTopic = topicIds.length > 0 ? await db.focusSessions.where('topicId').anyOf(topicIds).toArray() : [];
          const sessionsByBlock = blockIds.length > 0 ? await db.focusSessions.where('studyBlockId').anyOf(blockIds).toArray() : [];
          const uniqueSessions = new Map<string, typeof sessionsBySubject[0]>();
          for (const s of [...sessionsBySubject, ...sessionsByTopic, ...sessionsByBlock]) {
            uniqueSessions.set(s.id, s);
          }
          if (uniqueSessions.size > 0) {
            await db.focusSessions.bulkPut(Array.from(uniqueSessions.values()).map((s) => ({
              ...s,
              subjectId: null,
              topicId: null,
              studyBlockId: null,
            })));
          }

          // Disassociate tasks
          const tasksBySubject = await db.tasks.where('subjectId').equals(subject.id).toArray();
          const tasksByTopic = topicIds.length > 0 ? await db.tasks.where('topicId').anyOf(topicIds).toArray() : [];
          const tasksByAssessment = assessmentIds.length > 0 ? await db.tasks.where('assessmentId').anyOf(assessmentIds).toArray() : [];
          const uniqueTasks = new Map<string, typeof tasksBySubject[0]>();
          for (const t of [...tasksBySubject, ...tasksByTopic, ...tasksByAssessment]) {
            uniqueTasks.set(t.id, t);
          }
          if (uniqueTasks.size > 0) {
            const now = Date.now();
            await db.tasks.bulkPut(Array.from(uniqueTasks.values()).map((t) => ({
              ...t,
              subjectId: null,
              topicId: null,
              assessmentId: null,
              updatedAt: Math.max(now, t.createdAt),
            })));
          }
        }
        await db.academicProfiles.delete(id);
      });
    },

    // --- Subject ---
    async listSubjects(profileId?: string): Promise<Subject[]> {
      const rows = profileId
        ? await db.subjects.where('profileId').equals(profileId).toArray()
        : await db.subjects.toArray();
      return rows
        .map((r) => SubjectSchema.parse(r))
        .sort((a, b) => a.semester - b.semester || a.name.localeCompare(b.name));
    },

    async getSubject(id: string): Promise<Subject | undefined> {
      const row = await db.subjects.get(id);
      return row ? SubjectSchema.parse(row) : undefined;
    },

    async createSubject(input: SubjectInput): Promise<Subject> {
      const parsed = SubjectInputSchema.parse(input);
      const profile = await db.academicProfiles.get(parsed.profileId);
      if (!profile) {
        throw new Error(`Referenced academic profile does not exist: ${parsed.profileId}`);
      }
      const now = Date.now();
      const candidate = SubjectSchema.parse({
        id: parsed.id ?? newId(),
        profileId: parsed.profileId,
        name: parsed.name,
        code: parsed.code ?? '',
        color: parsed.color ?? '#3B82F6',
        credits: parsed.credits ?? 3,
        semester: parsed.semester,
        status: parsed.status ?? 'active',
        createdAt: now,
        updatedAt: now,
      });
      await db.subjects.put(candidate);
      return candidate;
    },

    async updateSubject(id: string, patch: SubjectUpdate): Promise<Subject> {
      const parsedPatch = SubjectUpdateSchema.parse(patch);
      const existing = await db.subjects.get(id);
      if (!existing) {
        throw new Error(`Subject not found: ${id}`);
      }
      const candidate = SubjectSchema.parse({
        ...existing,
        ...parsedPatch,
        updatedAt: Math.max(Date.now(), existing.createdAt),
      });
      await db.subjects.put(candidate);
      return candidate;
    },

    async deleteSubject(id: string): Promise<void> {
      await db.transaction('rw', [
        db.subjects,
        db.syllabusUnits,
        db.syllabusTopics,
        db.academicAssessments,
        db.studyPlanBlocks,
        db.notes,
        db.focusSessions,
        db.tasks,
      ], async () => {
        const topics = await db.syllabusTopics.where('subjectId').equals(id).toArray();
        const topicIds = topics.map((t) => t.id);

        const assessments = await db.academicAssessments.where('subjectId').equals(id).toArray();
        const assessmentIds = assessments.map((a) => a.id);

        const blocks = await db.studyPlanBlocks.where('subjectId').equals(id).toArray();
        const blockIds = blocks.map((b) => b.id);

        await db.academicAssessments.where('subjectId').equals(id).delete();
        await db.studyPlanBlocks.where('subjectId').equals(id).delete();
        await db.syllabusTopics.where('subjectId').equals(id).delete();
        await db.syllabusUnits.where('subjectId').equals(id).delete();
        await db.subjects.delete(id);

        // Disassociate notes
        const notesBySubject = await db.notes.where('subjectId').equals(id).toArray();
        const notesByTopic = topicIds.length > 0 ? await db.notes.where('topicId').anyOf(topicIds).toArray() : [];
        const uniqueNotes = new Map<string, typeof notesBySubject[0]>();
        for (const n of [...notesBySubject, ...notesByTopic]) {
          uniqueNotes.set(n.id, n);
        }
        if (uniqueNotes.size > 0) {
          const now = Date.now();
          await db.notes.bulkPut(Array.from(uniqueNotes.values()).map((n) => ({
            ...n,
            subjectId: null,
            topicId: null,
            updatedAt: Math.max(now, n.createdAt),
          })));
        }

        // Disassociate focus sessions
        const sessionsBySubject = await db.focusSessions.where('subjectId').equals(id).toArray();
        const sessionsByTopic = topicIds.length > 0 ? await db.focusSessions.where('topicId').anyOf(topicIds).toArray() : [];
        const sessionsByBlock = blockIds.length > 0 ? await db.focusSessions.where('studyBlockId').anyOf(blockIds).toArray() : [];
        const uniqueSessions = new Map<string, typeof sessionsBySubject[0]>();
        for (const s of [...sessionsBySubject, ...sessionsByTopic, ...sessionsByBlock]) {
          uniqueSessions.set(s.id, s);
        }
        if (uniqueSessions.size > 0) {
          await db.focusSessions.bulkPut(Array.from(uniqueSessions.values()).map((s) => ({
            ...s,
            subjectId: null,
            topicId: null,
            studyBlockId: null,
          })));
        }

        // Disassociate tasks
        const tasksBySubject = await db.tasks.where('subjectId').equals(id).toArray();
        const tasksByTopic = topicIds.length > 0 ? await db.tasks.where('topicId').anyOf(topicIds).toArray() : [];
        const tasksByAssessment = assessmentIds.length > 0 ? await db.tasks.where('assessmentId').anyOf(assessmentIds).toArray() : [];
        const uniqueTasks = new Map<string, typeof tasksBySubject[0]>();
        for (const t of [...tasksBySubject, ...tasksByTopic, ...tasksByAssessment]) {
          uniqueTasks.set(t.id, t);
        }
        if (uniqueTasks.size > 0) {
          const now = Date.now();
          await db.tasks.bulkPut(Array.from(uniqueTasks.values()).map((t) => ({
            ...t,
            subjectId: null,
            topicId: null,
            assessmentId: null,
            updatedAt: Math.max(now, t.createdAt),
          })));
        }
      });
    },

    // --- Syllabus Unit ---
    async listUnits(subjectId: string): Promise<SyllabusUnit[]> {
      const rows = await db.syllabusUnits.where('subjectId').equals(subjectId).toArray();
      return rows
        .map((r) => SyllabusUnitSchema.parse(r))
        .sort((a, b) => a.unitNumber - b.unitNumber);
    },

    async getUnit(id: string): Promise<SyllabusUnit | undefined> {
      const row = await db.syllabusUnits.get(id);
      return row ? SyllabusUnitSchema.parse(row) : undefined;
    },

    async createUnit(input: SyllabusUnitInput): Promise<SyllabusUnit> {
      const parsed = SyllabusUnitInputSchema.parse(input);
      const subject = await db.subjects.get(parsed.subjectId);
      if (!subject) {
        throw new Error(`Referenced subject does not exist: ${parsed.subjectId}`);
      }
      let unitNumber = parsed.unitNumber;
      if (unitNumber === undefined) {
        const existingUnits = await db.syllabusUnits.where('subjectId').equals(parsed.subjectId).toArray();
        unitNumber = existingUnits.length + 1;
      }
      const now = Date.now();
      const candidate = SyllabusUnitSchema.parse({
        id: parsed.id ?? newId(),
        subjectId: parsed.subjectId,
        unitNumber,
        title: parsed.title,
        description: parsed.description ?? '',
        weightage: parsed.weightage ?? null,
        createdAt: now,
        updatedAt: now,
      });
      await db.syllabusUnits.put(candidate);
      return candidate;
    },

    async updateUnit(id: string, patch: SyllabusUnitUpdate): Promise<SyllabusUnit> {
      const parsedPatch = SyllabusUnitUpdateSchema.parse(patch);
      const existing = await db.syllabusUnits.get(id);
      if (!existing) {
        throw new Error(`Unit not found: ${id}`);
      }
      const candidate = SyllabusUnitSchema.parse({
        ...existing,
        ...parsedPatch,
        updatedAt: Math.max(Date.now(), existing.createdAt),
      });
      await db.syllabusUnits.put(candidate);
      return candidate;
    },

    async deleteUnit(id: string): Promise<void> {
      await db.transaction('rw', [
        db.syllabusUnits,
        db.syllabusTopics,
        db.academicAssessments,
        db.studyPlanBlocks,
        db.notes,
        db.focusSessions,
        db.tasks,
      ], async () => {
        const unit = await db.syllabusUnits.get(id);
        if (!unit) return;

        const topics = await db.syllabusTopics.where('unitId').equals(id).toArray();
        const topicIds = topics.map((t) => t.id);

        await db.syllabusTopics.where('unitId').equals(id).delete();
        await db.syllabusUnits.delete(id);

        // Safe re-indexing of remaining sibling units
        const siblings = (await db.syllabusUnits.where('subjectId').equals(unit.subjectId).toArray())
          .sort((a, b) => a.unitNumber - b.unitNumber);
        const renumberedSiblings = siblings.map((s, idx) => ({
          ...s,
          unitNumber: idx + 1,
          updatedAt: Math.max(Date.now(), s.createdAt),
        }));
        if (renumberedSiblings.length > 0) {
          await db.syllabusUnits.bulkPut(renumberedSiblings);
        }

        // Clean up assessments referencing this unit or child topics
        const assessments = await db.academicAssessments.where('subjectId').equals(unit.subjectId).toArray();
        const updatedAssessments = assessments
          .filter((a) => a.unitIds.includes(id) || a.topicIds.some((tid) => topicIds.includes(tid)))
          .map((a) => ({
            ...a,
            unitIds: a.unitIds.filter((uid) => uid !== id),
            topicIds: a.topicIds.filter((tid) => !topicIds.includes(tid)),
            updatedAt: Math.max(Date.now(), a.createdAt),
          }));
        if (updatedAssessments.length > 0) {
          await db.academicAssessments.bulkPut(updatedAssessments);
        }

        if (topicIds.length > 0) {
          // Disassociate study plan blocks
          const blocks = await db.studyPlanBlocks.where('topicId').anyOf(topicIds).toArray();
          if (blocks.length > 0) {
            const now = Date.now();
            await db.studyPlanBlocks.bulkPut(blocks.map((b) => ({
              ...b,
              topicId: null,
              updatedAt: Math.max(now, b.createdAt),
            })));
          }

          // Disassociate tasks
          const tasks = await db.tasks.where('topicId').anyOf(topicIds).toArray();
          if (tasks.length > 0) {
            const now = Date.now();
            await db.tasks.bulkPut(tasks.map((t) => ({
              ...t,
              topicId: null,
              updatedAt: Math.max(now, t.createdAt),
            })));
          }

          // Disassociate child topic references on notes, preserving subjectId
          const notesToUpdate = await db.notes.where('topicId').anyOf(topicIds).toArray();
          if (notesToUpdate.length > 0) {
            const now = Date.now();
            await db.notes.bulkPut(notesToUpdate.map((n) => ({
              ...n,
              topicId: null,
              updatedAt: Math.max(now, n.createdAt),
            })));
          }

          // Disassociate child topic references on focus sessions, preserving subjectId
          const sessionsToUpdate = await db.focusSessions.where('topicId').anyOf(topicIds).toArray();
          if (sessionsToUpdate.length > 0) {
            await db.focusSessions.bulkPut(sessionsToUpdate.map((s) => ({
              ...s,
              topicId: null,
            })));
          }
        }
      });
    },

    async reorderUnits(subjectId: string, orderedUnitIds: string[]): Promise<SyllabusUnit[]> {
      return await db.transaction('rw', [db.syllabusUnits], async () => {
        const existing = await db.syllabusUnits.where('subjectId').equals(subjectId).toArray();
        const existingMap = new Map(existing.map((u) => [u.id, u]));

        if (orderedUnitIds.length !== existing.length || new Set(orderedUnitIds).size !== existing.length) {
          throw new Error('Invalid unit reorder IDs: must contain exactly all units of subject without duplicates');
        }

        for (const id of orderedUnitIds) {
          if (!existingMap.has(id)) {
            throw new Error(`Unit ${id} does not belong to subject ${subjectId}`);
          }
        }

        const now = Date.now();
        const updatedUnits: SyllabusUnit[] = orderedUnitIds.map((id, index) => {
          const unit = existingMap.get(id)!;
          return SyllabusUnitSchema.parse({
            ...unit,
            unitNumber: index + 1,
            updatedAt: Math.max(now, unit.createdAt),
          });
        });

        await db.syllabusUnits.bulkPut(updatedUnits);
        return updatedUnits;
      });
    },

    // --- Syllabus Topic ---
    async listTopics(unitId: string): Promise<SyllabusTopic[]> {
      const rows = await db.syllabusTopics.where('unitId').equals(unitId).toArray();
      return rows
        .map((r) => SyllabusTopicSchema.parse(r))
        .sort((a, b) => a.position - b.position);
    },

    async listTopicsForSubject(subjectId: string): Promise<SyllabusTopic[]> {
      const rows = await db.syllabusTopics.where('subjectId').equals(subjectId).toArray();
      return rows
        .map((r) => SyllabusTopicSchema.parse(r))
        .sort((a, b) => a.position - b.position);
    },

    async getTopic(id: string): Promise<SyllabusTopic | undefined> {
      const row = await db.syllabusTopics.get(id);
      return row ? SyllabusTopicSchema.parse(row) : undefined;
    },

    async createTopic(input: SyllabusTopicInput): Promise<SyllabusTopic> {
      const parsed = SyllabusTopicInputSchema.parse(input);
      const unit = await db.syllabusUnits.get(parsed.unitId);
      if (!unit) {
        throw new Error(`Referenced syllabus unit does not exist: ${parsed.unitId}`);
      }
      if (unit.subjectId !== parsed.subjectId) {
        throw new Error(
          `Referential mismatch: topic subjectId ${parsed.subjectId} does not match parent unit subjectId ${unit.subjectId}`,
        );
      }

      let position = parsed.position;
      if (position === undefined) {
        const existingTopics = await db.syllabusTopics.where('unitId').equals(parsed.unitId).toArray();
        position = existingTopics.length;
      }

      const now = Date.now();
      const candidate = SyllabusTopicSchema.parse({
        id: parsed.id ?? newId(),
        unitId: parsed.unitId,
        subjectId: parsed.subjectId,
        title: parsed.title,
        position,
        masteryState: 'not_started',
        confidence: 0,
        difficulty: parsed.difficulty ?? 'medium',
        estimatedMinutes: parsed.estimatedMinutes ?? 45,
        targetCompletionDate: parsed.targetCompletionDate ?? null,
        completedAt: null,
        masteryEvidence: null,
        masteryHistory: [],
        createdAt: now,
        updatedAt: now,
      });
      await db.syllabusTopics.put(candidate);
      return candidate;
    },

    async updateTopic(id: string, patch: SyllabusTopicUpdate): Promise<SyllabusTopic> {
      const parsedPatch = SyllabusTopicUpdateSchema.parse(patch);
      const existing = await db.syllabusTopics.get(id);
      if (!existing) {
        throw new Error(`Topic not found: ${id}`);
      }

      let masteryState = existing.masteryState;
      let completedAt = existing.completedAt;
      const masteryEvidence = existing.masteryEvidence;
      const masteryHistory = [...(existing.masteryHistory ?? [])];

      if (parsedPatch.confidence !== undefined) {
        if (parsedPatch.confidence > 0 && masteryState === 'not_started') {
          masteryState = 'learning';
        }
        if (masteryState === 'mastered' && parsedPatch.confidence < 4) {
          // Invariant regression: confidence < 4 drops topic back to revision
          masteryState = 'revision';
          completedAt = null;
          // Mastery evidence is preserved so past evidence is not deleted
          masteryHistory.push({
            id: newId(),
            transition: 'regressed',
            fromState: 'mastered',
            toState: 'revision',
            confidence: parsedPatch.confidence,
            evidence: existing.masteryEvidence,
            timestamp: Date.now(),
            reason: `Confidence dropped to ${parsedPatch.confidence} (below threshold 4)`,
          });
        }
      }

      const candidate = SyllabusTopicSchema.parse({
        ...existing,
        ...parsedPatch,
        masteryState,
        completedAt,
        masteryEvidence,
        masteryHistory,
        updatedAt: Math.max(Date.now(), existing.createdAt),
      });
      await db.syllabusTopics.put(candidate);
      return candidate;
    },

    async deleteTopic(id: string): Promise<void> {
      await db.transaction('rw', [
        db.syllabusTopics,
        db.academicAssessments,
        db.studyPlanBlocks,
        db.notes,
        db.focusSessions,
        db.tasks,
      ], async () => {
        const topic = await db.syllabusTopics.get(id);
        if (!topic) return;

        await db.syllabusTopics.delete(id);

        // Safe re-indexing of remaining sibling topics in unit
        const siblings = (await db.syllabusTopics.where('unitId').equals(topic.unitId).toArray())
          .sort((a, b) => a.position - b.position);
        const reindexedSiblings = siblings.map((s, idx) => ({
          ...s,
          position: idx,
          updatedAt: Math.max(Date.now(), s.createdAt),
        }));
        if (reindexedSiblings.length > 0) {
          await db.syllabusTopics.bulkPut(reindexedSiblings);
        }

        // Remove topicId from academic assessments
        const assessments = await db.academicAssessments.where('subjectId').equals(topic.subjectId).toArray();
        const updatedAssessments = assessments
          .filter((a) => a.topicIds.includes(id))
          .map((a) => ({
            ...a,
            topicIds: a.topicIds.filter((tid) => tid !== id),
            updatedAt: Math.max(Date.now(), a.createdAt),
          }));
        if (updatedAssessments.length > 0) {
          await db.academicAssessments.bulkPut(updatedAssessments);
        }

        // Disassociate on study plan blocks
        const blocks = await db.studyPlanBlocks.where('topicId').equals(id).toArray();
        if (blocks.length > 0) {
          const now = Date.now();
          await db.studyPlanBlocks.bulkPut(blocks.map((b) => ({
            ...b,
            topicId: null,
            updatedAt: Math.max(now, b.createdAt),
          })));
        }

        // Disassociate on tasks
        const tasks = await db.tasks.where('topicId').equals(id).toArray();
        if (tasks.length > 0) {
          const now = Date.now();
          await db.tasks.bulkPut(tasks.map((t) => ({
            ...t,
            topicId: null,
            updatedAt: Math.max(now, t.createdAt),
          })));
        }

        // Disassociate on notes
        const notes = await db.notes.where('topicId').equals(id).toArray();
        if (notes.length > 0) {
          const now = Date.now();
          await db.notes.bulkPut(notes.map((n) => ({
            ...n,
            topicId: null,
            updatedAt: Math.max(now, n.createdAt),
          })));
        }

        // Disassociate on focus sessions
        const sessions = await db.focusSessions.where('topicId').equals(id).toArray();
        if (sessions.length > 0) {
          await db.focusSessions.bulkPut(sessions.map((s) => ({
            ...s,
            topicId: null,
          })));
        }
      });
    },

    async reorderTopics(unitId: string, orderedTopicIds: string[]): Promise<SyllabusTopic[]> {
      return await db.transaction('rw', [db.syllabusTopics], async () => {
        const existing = await db.syllabusTopics.where('unitId').equals(unitId).toArray();
        const existingMap = new Map(existing.map((t) => [t.id, t]));

        if (orderedTopicIds.length !== existing.length || new Set(orderedTopicIds).size !== existing.length) {
          throw new Error('Invalid topic reorder IDs: must contain exactly all topics of unit without duplicates');
        }

        for (const id of orderedTopicIds) {
          if (!existingMap.has(id)) {
            throw new Error(`Topic ${id} does not belong to unit ${unitId}`);
          }
        }

        const now = Date.now();
        const updatedTopics: SyllabusTopic[] = orderedTopicIds.map((id, index) => {
          const topic = existingMap.get(id)!;
          return SyllabusTopicSchema.parse({
            ...topic,
            position: index,
            updatedAt: Math.max(now, topic.createdAt),
          });
        });

        await db.syllabusTopics.bulkPut(updatedTopics);
        return updatedTopics;
      });
    },

    async moveTopic(topicId: string, targetUnitId: string, targetPosition?: number): Promise<SyllabusTopic> {
      return await db.transaction('rw', [db.syllabusUnits, db.syllabusTopics], async () => {
        const topic = await db.syllabusTopics.get(topicId);
        if (!topic) {
          throw new Error(`Topic not found: ${topicId}`);
        }
        const targetUnit = await db.syllabusUnits.get(targetUnitId);
        if (!targetUnit) {
          throw new Error(`Target unit not found: ${targetUnitId}`);
        }

        if (topic.unitId === targetUnitId) {
          // Reordering within the same unit
          const siblings = (await db.syllabusTopics.where('unitId').equals(targetUnitId).toArray())
            .filter((t) => t.id !== topicId)
            .sort((a, b) => a.position - b.position);
          const insertIdx = targetPosition !== undefined
            ? Math.max(0, Math.min(targetPosition, siblings.length))
            : siblings.length;
          siblings.splice(insertIdx, 0, topic);
          const reordered = siblings.map((t, idx) => SyllabusTopicSchema.parse({
            ...t,
            position: idx,
            updatedAt: Math.max(Date.now(), t.createdAt),
          }));
          await db.syllabusTopics.bulkPut(reordered);
          return reordered.find((t) => t.id === topicId)!;
        }

        // Moving across different units
        // 1. Re-index remaining topics in source unit
        const sourceSiblings = (await db.syllabusTopics.where('unitId').equals(topic.unitId).toArray())
          .filter((t) => t.id !== topicId)
          .sort((a, b) => a.position - b.position);
        const reindexedSource = sourceSiblings.map((t, idx) => SyllabusTopicSchema.parse({
          ...t,
          position: idx,
          updatedAt: Math.max(Date.now(), t.createdAt),
        }));
        if (reindexedSource.length > 0) {
          await db.syllabusTopics.bulkPut(reindexedSource);
        }

        // 2. Insert into target unit at specified or end position
        const targetSiblings = (await db.syllabusTopics.where('unitId').equals(targetUnitId).toArray())
          .sort((a, b) => a.position - b.position);
        const insertIdx = targetPosition !== undefined
          ? Math.max(0, Math.min(targetPosition, targetSiblings.length))
          : targetSiblings.length;

        const updatedMovedTopic = SyllabusTopicSchema.parse({
          ...topic,
          unitId: targetUnitId,
          subjectId: targetUnit.subjectId,
          position: insertIdx,
          updatedAt: Math.max(Date.now(), topic.createdAt),
        });

        targetSiblings.splice(insertIdx, 0, updatedMovedTopic);
        const reindexedTarget = targetSiblings.map((t, idx) => SyllabusTopicSchema.parse({
          ...t,
          position: idx,
          updatedAt: Math.max(Date.now(), t.createdAt),
        }));

        await db.syllabusTopics.bulkPut(reindexedTarget);
        return updatedMovedTopic;
      });
    },

    async setTopicMastery(topicId: string, input: TopicMasteryTransitionInput): Promise<SyllabusTopic> {
      const parsed = TopicMasteryTransitionInputSchema.parse(input);
      const existing = await db.syllabusTopics.get(topicId);
      if (!existing) {
        throw new Error(`Topic not found: ${topicId}`);
      }

      const now = Date.now();
      if (parsed.masteryState === 'mastered') {
        // Gate 1: Progression constraint (must be practicing or revision)
        if (existing.masteryState !== 'practicing' && existing.masteryState !== 'revision') {
          throw new Error(
            `Illegal mastery transition: Topic must be in 'practicing' or 'revision' before achieving 'mastered' state. Current state: ${existing.masteryState}`,
          );
        }

        // Gate 2: Confidence threshold (confidence >= 4)
        const confidence = parsed.confidence ?? existing.confidence;
        if (confidence < 4) {
          throw new Error('Confidence must be at least 4 (High or Very High) to achieve mastery');
        }

        // Gate 3: Explicit evidence
        if (!parsed.evidence) {
          throw new Error('Explicit mastery evidence is required to achieve mastered state');
        }

        const historyEntry: MasteryHistoryEntry = {
          id: newId(),
          transition: 'achieved',
          fromState: existing.masteryState,
          toState: 'mastered',
          confidence,
          evidence: parsed.evidence,
          timestamp: now,
        };

        const candidate = SyllabusTopicSchema.parse({
          ...existing,
          masteryState: 'mastered',
          confidence,
          completedAt: now,
          masteryEvidence: parsed.evidence,
          masteryHistory: [...(existing.masteryHistory ?? []), historyEntry],
          updatedAt: Math.max(now, existing.createdAt),
        });
        await db.syllabusTopics.put(candidate);
        return candidate;
      }

      // Transition to non-mastered state
      let confidence = 'confidence' in parsed && parsed.confidence !== undefined ? parsed.confidence : existing.confidence;
      if (parsed.masteryState === 'not_started') {
        confidence = 0;
      }

      const masteryHistory = [...(existing.masteryHistory ?? [])];
      if (existing.masteryState === 'mastered') {
        masteryHistory.push({
          id: newId(),
          transition: 'regressed',
          fromState: existing.masteryState,
          toState: parsed.masteryState,
          confidence,
          evidence: existing.masteryEvidence,
          timestamp: now,
          reason: `Transitioned explicitly to ${parsed.masteryState}`,
        });
      }

      const candidate = SyllabusTopicSchema.parse({
        ...existing,
        masteryState: parsed.masteryState,
        confidence,
        completedAt: null,
        masteryEvidence: parsed.masteryState === 'not_started' ? null : existing.masteryEvidence,
        masteryHistory,
        updatedAt: Math.max(now, existing.createdAt),
      });
      await db.syllabusTopics.put(candidate);
      return candidate;
    },

    async setTopicConfidence(topicId: string, confidence: number): Promise<SyllabusTopic> {
      return this.updateTopic(topicId, { confidence });
    },

    async getSubjectHierarchy(subjectId: string): Promise<{
      subject: Subject;
      units: Array<SyllabusUnit & { topics: SyllabusTopic[] }>;
    } | undefined> {
      const subject = await this.getSubject(subjectId);
      if (!subject) return undefined;

      const units = await this.listUnits(subjectId);
      const topics = await this.listTopicsForSubject(subjectId);

      const topicsByUnit = new Map<string, SyllabusTopic[]>();
      for (const topic of topics) {
        const list = topicsByUnit.get(topic.unitId) ?? [];
        list.push(topic);
        topicsByUnit.set(topic.unitId, list);
      }

      return {
        subject,
        units: units.map((u) => ({
          ...u,
          topics: (topicsByUnit.get(u.id) ?? []).sort((a, b) => a.position - b.position),
        })),
      };
    },

    // --- Academic Assessments ---
    async listAssessments(subjectId?: string): Promise<AcademicAssessment[]> {
      const rows = subjectId
        ? await db.academicAssessments.where('subjectId').equals(subjectId).toArray()
        : await db.academicAssessments.toArray();
      return rows
        .map((r) => AcademicAssessmentSchema.parse(r))
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title));
    },

    async listAssessmentsWithin(fromDate: string, toDate: string): Promise<AcademicAssessment[]> {
      const from = DateKeySchema.parse(fromDate);
      const to = DateKeySchema.parse(toDate);
      if (from > to) throw new Error('Assessment range start must not follow its end.');
      const rows = await db.academicAssessments.where('date').between(from, to, true, true).toArray();
      return rows
        .map((r) => AcademicAssessmentSchema.parse(r))
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title));
    },

    async getAssessment(id: string): Promise<AcademicAssessment | undefined> {
      const row = await db.academicAssessments.get(id);
      return row ? AcademicAssessmentSchema.parse(row) : undefined;
    },

    async createAssessment(input: AcademicAssessmentInput): Promise<AcademicAssessment> {
      const parsed = AcademicAssessmentInputSchema.parse(input);
      const subject = await db.subjects.get(parsed.subjectId);
      if (!subject) {
        throw new Error(`Referenced subject does not exist: ${parsed.subjectId}`);
      }
      if (parsed.unitIds && parsed.unitIds.length > 0) {
        const units = await db.syllabusUnits.where('id').anyOf(parsed.unitIds).toArray();
        for (const u of units) {
          if (u.subjectId !== parsed.subjectId) {
            throw new Error(`Referenced unit ${u.id} does not belong to subject ${parsed.subjectId}`);
          }
        }
      }
      if (parsed.topicIds && parsed.topicIds.length > 0) {
        const topics = await db.syllabusTopics.where('id').anyOf(parsed.topicIds).toArray();
        for (const t of topics) {
          if (t.subjectId !== parsed.subjectId) {
            throw new Error(`Referenced topic ${t.id} does not belong to subject ${parsed.subjectId}`);
          }
        }
      }
      const now = Date.now();
      const candidate = AcademicAssessmentSchema.parse({
        id: parsed.id ?? newId(),
        subjectId: parsed.subjectId,
        title: parsed.title,
        type: parsed.type ?? 'exam',
        date: parsed.date,
        time: parsed.time ?? null,
        endTime: parsed.endTime ?? null,
        timeZone: parsed.timeZone ?? null,
        location: parsed.location ?? null,
        weightage: parsed.weightage ?? null,
        unitIds: parsed.unitIds ?? [],
        topicIds: parsed.topicIds ?? [],
        status: parsed.status ?? 'upcoming',
        score: parsed.score ?? null,
        maxScore: parsed.maxScore ?? null,
        description: parsed.description ?? '',
        createdAt: now,
        updatedAt: now,
      });
      await db.academicAssessments.put(candidate);
      return candidate;
    },

    async updateAssessment(id: string, patch: AcademicAssessmentUpdate): Promise<AcademicAssessment> {
      const parsedPatch = AcademicAssessmentUpdateSchema.parse(patch);
      const existing = await db.academicAssessments.get(id);
      if (!existing) {
        throw new Error(`Academic assessment not found: ${id}`);
      }
      const now = Date.now();
      const merged = {
        ...existing,
        ...parsedPatch,
      };
      if (merged.time !== null) {
        if (!merged.timeZone) {
          throw new Error('Timed academic assessments must specify a valid IANA timezone');
        }
        const startCheck = validateWallTimeInTimeZone(merged.date, merged.time, merged.timeZone);
        if (!startCheck.valid) {
          throw new Error(startCheck.error ?? 'Invalid time in timezone');
        }
        if (merged.endTime) {
          const endCheck = validateWallTimeInTimeZone(merged.date, merged.endTime, merged.timeZone);
          if (!endCheck.valid) {
            throw new Error(endCheck.error ?? 'Invalid endTime in timezone');
          }
        }
      }
      const candidate = AcademicAssessmentSchema.parse({
        ...merged,
        updatedAt: Math.max(now, existing.createdAt),
      });
      await db.academicAssessments.put(candidate);
      return candidate;
    },

    async deleteAssessment(id: string): Promise<void> {
      await db.transaction('rw', [db.academicAssessments, db.tasks, db.studyPlanBlocks], async () => {
        const existing = await db.academicAssessments.get(id);
        if (!existing) return;

        // Disassociate related tasks: task.assessmentId = null
        const linkedTasks = await db.tasks.where('assessmentId').equals(id).toArray();
        if (linkedTasks.length > 0) {
          const now = Date.now();
          await db.tasks.bulkPut(linkedTasks.map((t) => ({
            ...t,
            assessmentId: null,
            updatedAt: Math.max(now, t.createdAt),
          })));
        }

        // Disassociate related study blocks: block.assessmentId = null
        const linkedBlocks = await db.studyPlanBlocks.where('assessmentId').equals(id).toArray();
        if (linkedBlocks.length > 0) {
          const now = Date.now();
          await db.studyPlanBlocks.bulkPut(linkedBlocks.map((b) => ({
            ...b,
            assessmentId: null,
            updatedAt: Math.max(now, b.createdAt),
          })));
        }

        await db.academicAssessments.delete(id);
      });
    },

    // --- Study Plan Blocks ---
    async listStudyBlocks(subjectId?: string): Promise<StudyPlanBlock[]> {
      const rows = subjectId
        ? await db.studyPlanBlocks.where('subjectId').equals(subjectId).toArray()
        : await db.studyPlanBlocks.toArray();
      return rows
        .map((r) => StudyPlanBlockSchema.parse(r))
        .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? '') || a.title.localeCompare(b.title));
    },

    async listStudyBlocksWithin(fromDate: string, toDate: string): Promise<StudyPlanBlock[]> {
      const from = DateKeySchema.parse(fromDate);
      const to = DateKeySchema.parse(toDate);
      if (from > to) throw new Error('Study block range start must not follow its end.');
      const rows = await db.studyPlanBlocks.where('date').between(from, to, true, true).toArray();
      return rows
        .map((r) => StudyPlanBlockSchema.parse(r))
        .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? '') || a.title.localeCompare(b.title));
    },

    async getStudyBlock(id: string): Promise<StudyPlanBlock | undefined> {
      const row = await db.studyPlanBlocks.get(id);
      return row ? StudyPlanBlockSchema.parse(row) : undefined;
    },

    async createStudyBlock(input: StudyPlanBlockInput): Promise<StudyPlanBlock> {
      const parsed = StudyPlanBlockInputSchema.parse(input);
      const subject = await db.subjects.get(parsed.subjectId);
      if (!subject) {
        throw new Error(`Referenced subject does not exist: ${parsed.subjectId}`);
      }
      if (parsed.topicId) {
        const topic = await db.syllabusTopics.get(parsed.topicId);
        if (!topic) throw new Error(`Referenced topic does not exist: ${parsed.topicId}`);
        if (topic.subjectId !== parsed.subjectId) {
          throw new Error(`Topic ${parsed.topicId} does not belong to subject ${parsed.subjectId}`);
        }
      }
      if (parsed.assessmentId) {
        const assessment = await db.academicAssessments.get(parsed.assessmentId);
        if (!assessment) throw new Error(`Referenced assessment does not exist: ${parsed.assessmentId}`);
        if (assessment.subjectId !== parsed.subjectId) {
          throw new Error(`Assessment ${parsed.assessmentId} does not belong to subject ${parsed.subjectId}`);
        }
      }
      const now = Date.now();
      const candidate = StudyPlanBlockSchema.parse({
        id: parsed.id ?? newId(),
        subjectId: parsed.subjectId,
        topicId: parsed.topicId ?? null,
        assessmentId: parsed.assessmentId ?? null,
        title: parsed.title,
        date: parsed.date,
        startTime: parsed.startTime ?? null,
        endTime: parsed.endTime ?? null,
        plannedDurationMinutes: parsed.plannedDurationMinutes ?? 45,
        actualMinutes: parsed.actualMinutes ?? 0,
        blockType: parsed.blockType ?? 'study',
        status: parsed.status ?? 'scheduled',
        schedulingMode: parsed.schedulingMode ?? 'date_only',
        timeZone: parsed.timeZone ?? null,
        notes: parsed.notes ?? '',
        completedAt: parsed.completedAt ?? null,
        createdAt: now,
        updatedAt: now,
      });
      await db.studyPlanBlocks.put(candidate);
      return candidate;
    },

    async updateStudyBlock(id: string, patch: StudyPlanBlockUpdate): Promise<StudyPlanBlock> {
      const parsedPatch = StudyPlanBlockUpdateSchema.parse(patch);
      const existing = await db.studyPlanBlocks.get(id);
      if (!existing) {
        throw new Error(`Study plan block not found: ${id}`);
      }
      if (parsedPatch.topicId !== undefined && parsedPatch.topicId !== null) {
        const topic = await db.syllabusTopics.get(parsedPatch.topicId);
        if (!topic) throw new Error(`Referenced topic does not exist: ${parsedPatch.topicId}`);
        if (topic.subjectId !== existing.subjectId) {
          throw new Error(`Topic ${parsedPatch.topicId} does not belong to subject ${existing.subjectId}`);
        }
      }
      if (parsedPatch.assessmentId !== undefined && parsedPatch.assessmentId !== null) {
        const assessment = await db.academicAssessments.get(parsedPatch.assessmentId);
        if (!assessment) throw new Error(`Referenced assessment does not exist: ${parsedPatch.assessmentId}`);
        if (assessment.subjectId !== existing.subjectId) {
          throw new Error(`Assessment ${parsedPatch.assessmentId} does not belong to subject ${existing.subjectId}`);
        }
      }
      const now = Date.now();
      const merged = {
        ...existing,
        ...parsedPatch,
      };

      // Handle status and completionSource synchronization
      if (parsedPatch.status === 'completed') {
        merged.completionSource = parsedPatch.completionSource ?? existing.completionSource ?? 'manual';
        merged.completedAt = merged.completedAt ?? now;
      } else if (parsedPatch.status !== undefined) {
        merged.completionSource = null;
        merged.completedAt = null;
      }

      // If plannedDurationMinutes was updated on a focus-completed block, re-evaluate against new threshold (Issue B)
      if (
        parsedPatch.plannedDurationMinutes !== undefined &&
        merged.status === 'completed' &&
        merged.completionSource === 'focus'
      ) {
        const threshold = Math.round(0.8 * merged.plannedDurationMinutes);
        if (merged.actualMinutes < threshold) {
          merged.status = merged.actualMinutes > 0 ? 'partially_completed' : 'scheduled';
          merged.completedAt = null;
          merged.completionSource = null;
        }
      }
      if (parsedPatch.schedulingMode === undefined) {
        if (merged.startTime && merged.endTime) {
          merged.schedulingMode = 'timed';
          if (parsedPatch.plannedDurationMinutes === undefined) {
            merged.plannedDurationMinutes = (parseTimeToMinutes(merged.endTime) - parseTimeToMinutes(merged.startTime));
          }
        } else if (existing.schedulingMode === 'timed' && (merged.startTime === null || merged.endTime === null)) {
          merged.schedulingMode = 'date_only';
        }
      }
      if (merged.schedulingMode === 'timed') {
        if (!merged.timeZone) {
          throw new Error('Timed study blocks must specify a valid IANA timezone');
        }
        const startCheck = validateWallTimeInTimeZone(merged.date, merged.startTime!, merged.timeZone);
        if (!startCheck.valid) {
          throw new Error(startCheck.error ?? 'Invalid start time in timezone');
        }
        const endCheck = validateWallTimeInTimeZone(merged.date, merged.endTime!, merged.timeZone);
        if (!endCheck.valid) {
          throw new Error(endCheck.error ?? 'Invalid end time in timezone');
        }
      }
      const candidate = StudyPlanBlockSchema.parse({
        ...merged,
        updatedAt: Math.max(now, existing.createdAt),
      });
      await db.studyPlanBlocks.put(candidate);
      return candidate;
    },

    async deleteStudyBlock(id: string): Promise<void> {
      await db.transaction('rw', [db.studyPlanBlocks, db.focusSessions], async () => {
        const existing = await db.studyPlanBlocks.get(id);
        if (!existing) return;

        // Disassociate related focus sessions: session.studyBlockId = null
        const linkedSessions = await db.focusSessions.where('studyBlockId').equals(id).toArray();
        if (linkedSessions.length > 0) {
          await db.focusSessions.bulkPut(linkedSessions.map((s) => ({
            ...s,
            studyBlockId: null,
          })));
        }

        await db.studyPlanBlocks.delete(id);
      });
    },

    async recalculateStudyBlockActuals(studyBlockId: string): Promise<StudyPlanBlock | null> {
      return await db.transaction('rw', [db.studyPlanBlocks, db.focusSessions], async () => {
        return await recalculateStudyBlockActualsInternal(db, studyBlockId);
      });
    },
  };
}

/**
 * Internal helper for study block recalculation. Accepts an active transaction context
 * to prevent Dexie nested transaction lock escalations.
 */
export async function recalculateStudyBlockActualsInternal(
  db: AppDB,
  studyBlockId: string,
  now = Date.now(),
): Promise<StudyPlanBlock | null> {
  const block = await db.studyPlanBlocks.get(studyBlockId);
  if (!block) {
    // FM-01 / FM-07: Gracefully unlink orphaned sessions without throwing
    const linked = await db.focusSessions.where('studyBlockId').equals(studyBlockId).toArray();
    if (linked.length > 0) {
      await db.focusSessions.bulkPut(linked.map((s) => ({ ...s, studyBlockId: null })));
    }
    return null;
  }

  const sessions = await db.focusSessions.where('studyBlockId').equals(studyBlockId).toArray();
  const completedSessions = sessions.filter((s) => s.status === 'completed');
  const totalDurationMs = completedSessions.reduce(
    (total, s) => total + s.durationMs,
    0,
  );
  const totalActualMinutes = Math.round(totalDurationMs / 60_000);

  // Invariant: Preserve cancelled state
  if (block.status === 'cancelled') {
    const candidate = StudyPlanBlockSchema.parse({
      ...block,
      actualMinutes: totalActualMinutes,
      updatedAt: Math.max(now, block.createdAt),
    });
    await db.studyPlanBlocks.put(candidate);
    return candidate;
  }

  const completionThreshold = Math.round(0.8 * block.plannedDurationMinutes);
  let status = block.status;
  let completedAt = block.completedAt;

  // Resolve provenance: explicit field or self-healing inference
  let completionSource: StudyPlanBlockCompletionSource | null =
    block.completionSource ??
    (block.status === 'completed' ? 'legacy' : null);

  if (completionSource === 'manual' || completionSource === 'legacy') {
    // Both manual and legacy completions are permanently protected against session demotions
    status = 'completed';
    completedAt = completedAt ?? now;
  } else if (totalActualMinutes >= completionThreshold) {
    // Auto completion threshold met via focus sessions
    status = 'completed';
    completedAt = completedAt ?? now;
    completionSource = 'focus';
  } else if (totalActualMinutes > 0) {
    // Focus sessions under threshold (or sessions removed / planned duration expanded - Issue B)
    status = 'partially_completed';
    completedAt = null;
    completionSource = null;
  } else {
    // Zero focus minutes and not manually completed
    status = 'scheduled';
    completedAt = null;
    completionSource = null;
  }

  const candidate = StudyPlanBlockSchema.parse({
    ...block,
    actualMinutes: totalActualMinutes,
    status,
    completedAt,
    completionSource,
    updatedAt: Math.max(now, block.createdAt),
  });
  await db.studyPlanBlocks.put(candidate);
  return candidate;
}
