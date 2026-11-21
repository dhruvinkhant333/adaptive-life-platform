import { useCallback, useEffect, useState } from 'react';
import { repos } from '../../../app/providers/services';
import type {
  Subject,
  SyllabusUnit,
  SyllabusTopic,
  SyllabusUnitInput,
  SyllabusUnitUpdate,
  SyllabusTopicInput,
  SyllabusTopicUpdate,
  TopicMasteryTransitionInput,
} from '../../../data/schemas';

export type HierarchyUnit = SyllabusUnit & { topics: SyllabusTopic[] };

export function useSubjectHierarchy(subjectId: string) {
  const [subject, setSubject] = useState<Subject | null>(null);
  const [units, setUnits] = useState<HierarchyUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!subjectId) return;
    try {
      setLoading(true);
      setError(null);
      const hierarchy = await repos.academic.getSubjectHierarchy(subjectId);
      if (hierarchy) {
        setSubject(hierarchy.subject);
        setUnits(hierarchy.units);
      } else {
        setSubject(null);
        setUnits([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load subject hierarchy');
    } finally {
      setLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createUnit = useCallback(
    async (input: SyllabusUnitInput): Promise<SyllabusUnit> => {
      const created = await repos.academic.createUnit(input);
      await refresh();
      return created;
    },
    [refresh],
  );

  const updateUnit = useCallback(
    async (id: string, patch: SyllabusUnitUpdate): Promise<SyllabusUnit> => {
      const updated = await repos.academic.updateUnit(id, patch);
      await refresh();
      return updated;
    },
    [refresh],
  );

  const deleteUnit = useCallback(
    async (id: string): Promise<void> => {
      await repos.academic.deleteUnit(id);
      await refresh();
    },
    [refresh],
  );

  const reorderUnits = useCallback(
    async (orderedUnitIds: string[]): Promise<SyllabusUnit[]> => {
      const reordered = await repos.academic.reorderUnits(subjectId, orderedUnitIds);
      await refresh();
      return reordered;
    },
    [subjectId, refresh],
  );

  const createTopic = useCallback(
    async (input: SyllabusTopicInput): Promise<SyllabusTopic> => {
      const created = await repos.academic.createTopic(input);
      await refresh();
      return created;
    },
    [refresh],
  );

  const updateTopic = useCallback(
    async (id: string, patch: SyllabusTopicUpdate): Promise<SyllabusTopic> => {
      const updated = await repos.academic.updateTopic(id, patch);
      await refresh();
      return updated;
    },
    [refresh],
  );

  const deleteTopic = useCallback(
    async (id: string): Promise<void> => {
      await repos.academic.deleteTopic(id);
      await refresh();
    },
    [refresh],
  );

  const reorderTopics = useCallback(
    async (unitId: string, orderedTopicIds: string[]): Promise<SyllabusTopic[]> => {
      const reordered = await repos.academic.reorderTopics(unitId, orderedTopicIds);
      await refresh();
      return reordered;
    },
    [refresh],
  );

  const moveTopic = useCallback(
    async (topicId: string, targetUnitId: string, targetPosition?: number): Promise<SyllabusTopic> => {
      const moved = await repos.academic.moveTopic(topicId, targetUnitId, targetPosition);
      await refresh();
      return moved;
    },
    [refresh],
  );

  const setTopicMastery = useCallback(
    async (topicId: string, input: TopicMasteryTransitionInput): Promise<SyllabusTopic> => {
      const updated = await repos.academic.setTopicMastery(topicId, input);
      await refresh();
      return updated;
    },
    [refresh],
  );

  const setTopicConfidence = useCallback(
    async (topicId: string, confidence: number): Promise<SyllabusTopic> => {
      const updated = await repos.academic.setTopicConfidence(topicId, confidence);
      await refresh();
      return updated;
    },
    [refresh],
  );

  return {
    subject,
    units,
    loading,
    error,
    refresh,
    createUnit,
    updateUnit,
    deleteUnit,
    reorderUnits,
    createTopic,
    updateTopic,
    deleteTopic,
    reorderTopics,
    moveTopic,
    setTopicMastery,
    setTopicConfidence,
  };
}
