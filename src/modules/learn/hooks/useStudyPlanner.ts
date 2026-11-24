import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { repos } from '../../../app/providers/services';
import type {
  AcademicAssessment,
  StudyPlanBlock,
  StudyPlanBlockInput,
  StudyPlanBlockUpdate,
  Subject,
  SyllabusTopic,
} from '../../../data/schemas';
import { useTodayKey } from '../../../hooks/useTodayKey';
import {
  deriveRevisionRecommendations,
} from '../utils/revisionEngine';
import {
  deriveWorkloadTotals,
  type WorkloadTotals,
} from '../utils/workloadEngine';

export function useStudyPlanner(subjectId?: string) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [topics, setTopics] = useState<SyllabusTopic[]>([]);
  const [assessments, setAssessments] = useState<AcademicAssessment[]>([]);
  const [studyBlocks, setStudyBlocks] = useState<StudyPlanBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const todayKey = useTodayKey();

  const refresh = useCallback(async () => {
    const requestSeq = ++requestSeqRef.current;
    try {
      setLoading(true);
      setError(null);
      const [fetchedSubjects, fetchedAssessments, fetchedBlocks] = await Promise.all([
        repos.academic.listSubjects(),
        repos.academic.listAssessments(subjectId),
        repos.academic.listStudyBlocks(subjectId),
      ]);
      if (requestSeq !== requestSeqRef.current) return;

      // Fetch topics for relevant subjects
      const activeSubjects = subjectId
        ? fetchedSubjects.filter((s) => s.id === subjectId)
        : fetchedSubjects.filter((s) => s.status === 'active');

      const topicLists = await Promise.all(
        activeSubjects.map((s) => repos.academic.listTopicsForSubject(s.id)),
      );
      if (requestSeq !== requestSeqRef.current) return;

      setSubjects(fetchedSubjects);
      setAssessments(fetchedAssessments);
      setStudyBlocks(fetchedBlocks);
      setTopics(topicLists.flat());
    } catch (err) {
      if (requestSeq === requestSeqRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to load study planner data');
      }
    } finally {
      if (requestSeq === requestSeqRef.current) setLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    void refresh();
    return () => {
      requestSeqRef.current += 1;
    };
  }, [refresh]);

  const recommendations = useMemo(() => {
    return deriveRevisionRecommendations({
      topics,
      subjects,
      assessments,
      studyBlocks,
      today: todayKey,
    });
  }, [topics, subjects, assessments, studyBlocks, todayKey]);

  const workloadToday = useMemo(() => {
    return deriveWorkloadTotals({
      studyBlocks,
      date: todayKey,
    });
  }, [studyBlocks, todayKey]);

  const getWorkloadForDate = useCallback(
    (date: string): WorkloadTotals => {
      return deriveWorkloadTotals({
        studyBlocks,
        date,
      });
    },
    [studyBlocks],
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
    subjects,
    topics,
    assessments,
    studyBlocks,
    recommendations,
    todayKey,
    workloadToday,
    getWorkloadForDate,
    loading,
    error,
    refresh,
    createStudyBlock,
    updateStudyBlock,
    deleteStudyBlock,
  };
}
