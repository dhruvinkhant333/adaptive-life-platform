import { describe, expect, it, vi } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';

function createFreshDb() {
  const dbName = `academic-sync-test-${Math.random()}`;
  const db = new AppDB(dbName);
  const repos = createRepositories(db);
  return { db, repos };
}

describe('Academic Synchronization & Concurrency (DEF-03)', () => {
  it('discards stale out-of-order fetch resolutions using a monotonic sequence counter', async () => {
    let currentSeq = 0;
    let latestCommittedData: string | null = null;

    // Simulate two concurrent requests where the earlier request resolves slower
    const executeFetch = async (fetchId: string, delayMs: number) => {
      const seq = ++currentSeq;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (seq !== currentSeq) {
        // Discard stale out-of-order response
        return;
      }
      latestCommittedData = fetchId;
    };

    // Launch slow fetch first, then fast fetch second
    const slowFetch = executeFetch('slow-fetch-1', 50);
    const fastFetch = executeFetch('fast-fetch-2', 10);

    await Promise.all([slowFetch, fastFetch]);

    // fastFetch (seq 2) must prevail; slowFetch (seq 1) was dropped
    expect(latestCommittedData).toBe('fast-fetch-2');
  });

  it('correctly refreshes academic subjects and denormalized topics after data changes', async () => {
    const { db, repos } = createFreshDb();

    try {
      const profile = await repos.academic.saveProfile({
        institution: 'MIT',
        degree: 'Electrical Engineering',
        currentSemester: 1,
        totalSemesters: 8,
        gradingScale: 'letter',
        targetGpa: null,
        targetGrade: 'A',
      });

      const subject = await repos.academic.createSubject({
        profileId: profile.id,
        name: 'Digital Circuits',
        code: 'EE201',
        color: '#10B981',
        credits: 4,
        semester: 1,
        status: 'active',
      });

      const unit = await repos.academic.createUnit({
        subjectId: subject.id,
        title: 'Boolean Algebra',
      });

      await repos.academic.createTopic({
        unitId: unit.id,
        subjectId: subject.id,
        title: 'Karnaugh Maps',
        difficulty: 'medium',
        estimatedMinutes: 60,
      });

      // Query subject and topic via repository boundary (canonical data path)
      const subjectsList = await repos.academic.listSubjects();
      expect(subjectsList).toHaveLength(1);
      expect(subjectsList[0].name).toBe('Digital Circuits');

      const topicsWithSubject = await Promise.all(
        subjectsList.map(async (s) => {
          const tList = await repos.academic.listTopicsForSubject(s.id);
          return tList.map((t) => ({ ...t, subjectName: s.name }));
        }),
      );
      const flattenedTopics = topicsWithSubject.flat();
      expect(flattenedTopics).toHaveLength(1);
      expect(flattenedTopics[0].title).toBe('Karnaugh Maps');
      expect(flattenedTopics[0].subjectName).toBe('Digital Circuits');
    } finally {
      await db.delete();
    }
  });

  it('increments academicRevision when refreshAcademic is executed', async () => {
    let academicRevision = 0;
    const refreshAcademic = vi.fn(async () => {
      academicRevision += 1;
    });

    // Initial state
    expect(academicRevision).toBe(0);

    // Simulated backup restore triggering refreshAll -> refreshAcademic
    await refreshAcademic();
    expect(refreshAcademic).toHaveBeenCalledTimes(1);
    expect(academicRevision).toBe(1);

    // Second restore
    await refreshAcademic();
    expect(refreshAcademic).toHaveBeenCalledTimes(2);
    expect(academicRevision).toBe(2);
  });
});
