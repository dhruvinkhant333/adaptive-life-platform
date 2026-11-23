import { useCallback, useEffect, useRef, useState } from 'react';
import { repos } from '../../../app/providers/services';
import type {
  AcademicProfile,
  AcademicProfileInput,
  AcademicProfileUpdate,
  Subject,
  SubjectInput,
  SubjectUpdate,
} from '../../../data/schemas';

export function useAcademicData(revision = 0) {
  const [profile, setProfile] = useState<AcademicProfile | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetchSeqRef = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      setLoading(true);
      setError(null);
      const [fetchedProfile, fetchedSubjects] = await Promise.all([
        repos.academic.getProfile(),
        repos.academic.listSubjects(),
      ]);
      if (seq !== fetchSeqRef.current) return;
      setProfile(fetchedProfile ?? null);
      setSubjects(fetchedSubjects);
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load academic data');
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, revision]);

  const saveProfile = useCallback(
    async (input: AcademicProfileInput): Promise<AcademicProfile> => {
      const saved = await repos.academic.saveProfile(input);
      setProfile(saved);
      return saved;
    },
    [],
  );

  const updateProfile = useCallback(
    async (id: string, patch: AcademicProfileUpdate): Promise<AcademicProfile> => {
      const updated = await repos.academic.updateProfile(id, patch);
      setProfile(updated);
      return updated;
    },
    [],
  );

  const createSubject = useCallback(
    async (input: SubjectInput): Promise<Subject> => {
      const created = await repos.academic.createSubject(input);
      setSubjects((prev) => [...prev, created].sort((a, b) => a.semester - b.semester || a.name.localeCompare(b.name)));
      return created;
    },
    [],
  );

  const updateSubject = useCallback(
    async (id: string, patch: SubjectUpdate): Promise<Subject> => {
      const updated = await repos.academic.updateSubject(id, patch);
      setSubjects((prev) =>
        prev.map((s) => (s.id === id ? updated : s)).sort((a, b) => a.semester - b.semester || a.name.localeCompare(b.name)),
      );
      return updated;
    },
    [],
  );

  const deleteSubject = useCallback(
    async (id: string): Promise<void> => {
      await repos.academic.deleteSubject(id);
      setSubjects((prev) => prev.filter((s) => s.id !== id));
    },
    [],
  );

  return {
    profile,
    subjects,
    loading,
    error,
    refresh,
    saveProfile,
    updateProfile,
    createSubject,
    updateSubject,
    deleteSubject,
  };
}
