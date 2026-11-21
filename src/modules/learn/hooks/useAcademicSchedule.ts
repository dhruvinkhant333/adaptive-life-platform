import { useCallback, useEffect, useState } from 'react';
import { repos } from '../../../app/providers/services';
import type {
  AcademicAssessment,
  AcademicAssessmentInput,
  AcademicAssessmentUpdate,
  StudyPlanBlock,
  StudyPlanBlockInput,
  StudyPlanBlockUpdate,
} from '../../../data/schemas';

export function useAcademicSchedule(subjectId?: string) {
  const [assessments, setAssessments] = useState<AcademicAssessment[]>([]);
  const [studyBlocks, setStudyBlocks] = useState<StudyPlanBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [fetchedAssessments, fetchedBlocks] = await Promise.all([
        repos.academic.listAssessments(subjectId),
        repos.academic.listStudyBlocks(subjectId),
      ]);
      setAssessments(fetchedAssessments);
      setStudyBlocks(fetchedBlocks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load academic schedule');
    } finally {
      setLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createAssessment = useCallback(
    async (input: AcademicAssessmentInput): Promise<AcademicAssessment> => {
      const created = await repos.academic.createAssessment(input);
      await refresh();
      return created;
    },
    [refresh],
  );

  const updateAssessment = useCallback(
    async (id: string, patch: AcademicAssessmentUpdate): Promise<AcademicAssessment> => {
      const updated = await repos.academic.updateAssessment(id, patch);
      await refresh();
      return updated;
    },
    [refresh],
  );

  const deleteAssessment = useCallback(
    async (id: string): Promise<void> => {
      await repos.academic.deleteAssessment(id);
      await refresh();
    },
    [refresh],
  );

  const createStudyBlock = useCallback(
    async (input: StudyPlanBlockInput): Promise<StudyPlanBlock> => {
      const created = await repos.academic.createStudyBlock(input);
      await refresh();
      return created;
    },
    [refresh],
  );

  const updateStudyBlock = useCallback(
    async (id: string, patch: StudyPlanBlockUpdate): Promise<StudyPlanBlock> => {
      const updated = await repos.academic.updateStudyBlock(id, patch);
      await refresh();
      return updated;
    },
    [refresh],
  );

  const deleteStudyBlock = useCallback(
    async (id: string): Promise<void> => {
      await repos.academic.deleteStudyBlock(id);
      await refresh();
    },
    [refresh],
  );

  return {
    assessments,
    studyBlocks,
    loading,
    error,
    refresh,
    createAssessment,
    updateAssessment,
    deleteAssessment,
    createStudyBlock,
    updateStudyBlock,
    deleteStudyBlock,
  };
}
