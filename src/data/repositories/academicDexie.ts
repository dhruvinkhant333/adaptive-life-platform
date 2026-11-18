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
        db.notes,
        db.focusSessions,
      ], async () => {
        const subjects = await db.subjects.where('profileId').equals(id).toArray();
        for (const subject of subjects) {
          const topics = await db.syllabusTopics.where('subjectId').equals(subject.id).toArray();
          const topicIds = topics.map((t) => t.id);

          await db.syllabusTopics.where('subjectId').equals(subject.id).delete();
          await db.syllabusUnits.where('subjectId').equals(subject.id).delete();
          await db.subjects.delete(subject.id);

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

          const sessionsBySubject = await db.focusSessions.where('subjectId').equals(subject.id).toArray();
          const sessionsByTopic = topicIds.length > 0 ? await db.focusSessions.where('topicId').anyOf(topicIds).toArray() : [];
          const uniqueSessions = new Map<string, typeof sessionsBySubject[0]>();
          for (const s of [...sessionsBySubject, ...sessionsByTopic]) {
            uniqueSessions.set(s.id, s);
          }
          if (uniqueSessions.size > 0) {
            await db.focusSessions.bulkPut(Array.from(uniqueSessions.values()).map((s) => ({
              ...s,
              subjectId: null,
              topicId: null,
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
        db.notes,
        db.focusSessions,
      ], async () => {
        const topics = await db.syllabusTopics.where('subjectId').equals(id).toArray();
        const topicIds = topics.map((t) => t.id);

        await db.syllabusTopics.where('subjectId').equals(id).delete();
        await db.syllabusUnits.where('subjectId').equals(id).delete();
        await db.subjects.delete(id);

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

        const sessionsBySubject = await db.focusSessions.where('subjectId').equals(id).toArray();
        const sessionsByTopic = topicIds.length > 0 ? await db.focusSessions.where('topicId').anyOf(topicIds).toArray() : [];
        const uniqueSessions = new Map<string, typeof sessionsBySubject[0]>();
        for (const s of [...sessionsBySubject, ...sessionsByTopic]) {
          uniqueSessions.set(s.id, s);
        }
        if (uniqueSessions.size > 0) {
          await db.focusSessions.bulkPut(Array.from(uniqueSessions.values()).map((s) => ({
            ...s,
            subjectId: null,
            topicId: null,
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
        db.notes,
        db.focusSessions,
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

        // Disassociate child topic references on notes, preserving subjectId
        if (topicIds.length > 0) {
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
        db.notes,
        db.focusSessions,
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
  };
}
