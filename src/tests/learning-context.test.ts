import { describe, expect, it } from 'vitest';
import { getLearningTerms, LEARNING_TAXONOMIES, type LearningPersona } from '../modules/learn/utils/learningContext';

describe('Universal Learning Taxonomy Engine (Workstream I)', () => {
  it('returns default student taxonomy when persona is null or undefined', () => {
    const termsNull = getLearningTerms(null);
    expect(termsNull.profileLabel).toBe('Academic Degree');
    expect(termsNull.subjectLabel).toBe('Course Subject');
    expect(termsNull.assessmentLabel).toBe('Assessment / Exam');

    const termsUndefined = getLearningTerms(undefined);
    expect(termsUndefined.profileLabel).toBe('Academic Degree');
  });

  it('supports professional certification tracks', () => {
    const terms = getLearningTerms('professional');
    expect(terms.profileLabel).toBe('Professional Track');
    expect(terms.subjectLabel).toBe('Core Competency');
    expect(terms.unitLabel).toBe('Knowledge Domain');
    expect(terms.topicLabel).toBe('Skill / Objective');
    expect(terms.assessmentLabel).toBe('Certification Exam');
    expect(terms.creditsLabel).toBe('CEUs / Hours');
  });

  it('supports vocational qualification tracks', () => {
    const terms = getLearningTerms('vocational');
    expect(terms.profileLabel).toBe('Vocational Qualification');
    expect(terms.stageLabel).toBe('Apprenticeship Term');
    expect(terms.subjectLabel).toBe('Practical Module');
    expect(terms.unitLabel).toBe('Competency Standard');
    expect(terms.creditsLabel).toBe('Training Hours');
  });

  it('supports self-directed independent tracks', () => {
    const terms = getLearningTerms('self_directed');
    expect(terms.profileLabel).toBe('Independent Learning Track');
    expect(terms.degreeLabel).toBe('Learning Focus');
    expect(terms.subjectLabel).toBe('Topic Area');
    expect(terms.unitLabel).toBe('Module / Section');
    expect(terms.assessmentLabel).toBe('Milestone Checkpoint');
  });

  it('safely falls back to student for unknown personas', () => {
    const terms = getLearningTerms('astronaut');
    expect(terms).toEqual(LEARNING_TAXONOMIES.student);
  });

  it('allows localStorage track preference to override degree titles', () => {
    const originalWindow = (globalThis as unknown as { window?: unknown }).window;
    const store: Record<string, string> = { alp_learning_track: 'vocational' };
    const mockStorage = {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, val: string) => { store[key] = val; },
      removeItem: (key: string) => { delete store[key]; },
    };
    (globalThis as unknown as { window?: unknown }).window = { localStorage: mockStorage };
    try {
      const terms = getLearningTerms('BSc Computer Science');
      expect(terms.profileLabel).toBe('Vocational Qualification');
      expect(terms.subjectLabel).toBe('Practical Module');

      // Explicit track argument overrides localStorage
      const explicitTerms = getLearningTerms('professional');
      expect(explicitTerms.profileLabel).toBe('Professional Track');
    } finally {
      (globalThis as unknown as { window?: unknown }).window = originalWindow;
    }
  });

  it('guarantees complete taxonomy keys across all personas', () => {
    const requiredKeys: (keyof typeof LEARNING_TAXONOMIES.student)[] = [
      'profileLabel',
      'institutionLabel',
      'degreeLabel',
      'stageLabel',
      'subjectLabel',
      'subjectsLabel',
      'unitLabel',
      'unitsLabel',
      'topicLabel',
      'topicsLabel',
      'assessmentLabel',
      'assessmentsLabel',
      'studyBlockLabel',
      'creditsLabel',
    ];

    const personas: LearningPersona[] = ['student', 'professional', 'vocational', 'self_directed'];
    for (const persona of personas) {
      const taxonomy = LEARNING_TAXONOMIES[persona];
      for (const key of requiredKeys) {
        expect(taxonomy[key]).toBeDefined();
        expect(typeof taxonomy[key]).toBe('string');
        expect(taxonomy[key].length).toBeGreaterThan(0);
      }
    }
  });
});
