import { describe, expect, it } from 'vitest';
import { DESKTOP_NAV, MODULES, MOBILE_NAV, visibleDesktopNav, visibleModules } from '../data/modules';
import { NoteRecordSchema, type NoteRecord, type Subject, type SyllabusTopic } from '../data/schemas';
import { buildSearchItems, search } from '../utils/search';
import { contrastRatio, readableOn } from '../utils/contrast';
import { buildSearchItems as buildSearchItemsWithWidgets } from '../utils/search';

const realSubjects: Subject[] = [
  {
    id: 'sub-cs101',
    profileId: 'prof-1',
    name: 'Computer Science 101',
    code: 'CS101',
    color: '#3B82F6',
    credits: 3,
    semester: 1,
    status: 'active',
    createdAt: 1000,
    updatedAt: 1000,
  },
];

const realTopics: Array<SyllabusTopic & { subjectName?: string }> = [
  {
    id: 'top-edge',
    unitId: 'unit-1',
    subjectId: 'sub-cs101',
    subjectName: 'Computer Science 101',
    title: 'Edge Detection Algorithms',
    position: 0,
    masteryState: 'not_started',
    confidence: 0,
    difficulty: 'medium',
    estimatedMinutes: 45,
    targetCompletionDate: null,
    completedAt: null,
    masteryEvidence: null,
    masteryHistory: [],
    createdAt: 1000,
    updatedAt: 1000,
  },
];

const realNotes: NoteRecord[] = [
  NoteRecordSchema.parse({
    id: 'note-1',
    type: 'quickNote',
    title: 'Sprint Planning',
    content: 'Review architecture and implementation priorities',
    createdAt: 1000,
    updatedAt: 1000,
  }),
  NoteRecordSchema.parse({
    id: 'note-2',
    type: 'stickyNote',
    title: '',
    content: 'Buy milk and eggs from grocery store',
    color: 'yellow',
    createdAt: 1000,
    updatedAt: 1000,
  }),
  NoteRecordSchema.parse({
    id: 'note-3',
    type: 'checklist',
    title: '',
    items: [{ id: 'item-1', text: 'Prepare presentation slides', done: false, position: 0, createdAt: 1000, completedAt: null }],
    createdAt: 1000,
    updatedAt: 1000,
  }),
];

const items = buildSearchItems({
  tasks: [{ id: '1', title: 'Focus on lab report', planningStatus: 'planned', priority: 'high', category: 'academic', dueDate: null, status: 'open', completedAt: null, subtasks: [], createdAt: 1, updatedAt: 1, projectId: null, startDate: null, description: '', tags: [], subjectId: null, topicId: null, assessmentId: null }],
  habits: [{ id: 'h', name: 'Focus reading', description: '', frequency: 'daily', weeklyTarget: 7, archived: false, createdAt: 1, updatedAt: 1 }],
  notes: realNotes,
  subjects: realSubjects,
  topics: realTopics,
  modules: MODULES,
});

describe('global search', () => {
  it('groups results by type in a stable order', () => {
    expect(search(items, 'focus').map((g) => g.type)).toEqual(['task', 'habit', 'module', 'widget']);
  });
  it('searches academics and returns nothing for blank or unmatched queries', () => {
    expect(search(items, 'edge')[0].type).toBe('academic');
    expect(search(items, '  ')).toEqual([]);
    expect(search(items, 'zzzz')).toEqual([]);
  });
  it('indexes real academic subjects and topics with deep links', () => {
    const subjectResults = search(items, 'CS101');
    expect(subjectResults.length).toBeGreaterThan(0);
    expect(subjectResults[0].items[0].label).toBe('Computer Science 101');
    expect(subjectResults[0].items[0].to).toBe('/learn/subjects/sub-cs101');

    const topicResults = search(items, 'Edge Detection');
    expect(topicResults.length).toBeGreaterThan(0);
    expect(topicResults[0].items[0].label).toBe('Edge Detection Algorithms');
    expect(topicResults[0].items[0].to).toBe('/learn/subjects/sub-cs101?topicId=top-edge');

    // Never return mock academic records (DEF-01)
    expect(search(items, 'Image filtering')).toEqual([]);
  });
  it('indexes personal notes and generates defensive fallback labels (DEF-02)', () => {
    const note1 = search(items, 'Sprint Planning');
    expect(note1[0].type).toBe('note');
    expect(note1[0].items[0].label).toBe('Sprint Planning');
    expect(note1[0].items[0].to).toBe('/?noteId=note-1#note-note-1');

    // Content search
    const contentResult = search(items, 'implementation priorities');
    expect(contentResult[0].type).toBe('note');

    // Fallback label for empty title sticky note
    const stickyResult = search(items, 'Buy milk');
    expect(stickyResult[0].type).toBe('note');
    expect(stickyResult[0].items[0].label).toBe('Buy milk and eggs from grocery store');

    // Fallback label for checklist item
    const checklistResult = search(items, 'presentation slides');
    expect(checklistResult[0].type).toBe('note');
    expect(checklistResult[0].items[0].label).toBe('Checklist: Prepare presentation slides');
  });
  it('only exposes configured widgets and routes settings to actual section anchors', () => {
    const subset = buildSearchItemsWithWidgets({
      tasks: [], habits: [], modules: [], widgets: ['focus'],
    });
    expect(subset.some((item) => item.type === 'widget' && item.id === 'focus' && item.to === '/#widget-focus')).toBe(true);
    expect(subset.some((item) => item.type === 'widget' && item.id === 'habits')).toBe(false);
    expect(subset.find((item) => item.type === 'setting' && item.id === 'local-data')?.to).toBe('/settings#settings-local-data');
  });
});
describe('navigation data', () => {
  it('makes Discover a hub route and lets modules be hidden', () => {
    expect(MOBILE_NAV.map((n) => n.id)).toEqual(['today', 'plan', 'focus', 'discover', 'more']);
    expect(MOBILE_NAV[3].path).toBe('/discover');
    expect(visibleModules(['community']).some((m) => m.id === 'community')).toBe(false);
  });
  it('keeps desktop Today and Discover while honoring hidden core modules', () => {
    expect(DESKTOP_NAV.map((n) => n.path)).toEqual(['/', '/plan', '/plan/calendar', '/habits', '/focus', '/learn', '/discover']);
    expect(visibleDesktopNav(['plan', 'habits']).map((n) => n.path)).toEqual(['/', '/plan/calendar', '/focus', '/learn', '/discover']);
  });
});
describe('contrast', () => {
  it('white on the default accent fails AA, so a dark text colour is chosen', () => {
    expect(contrastRatio('#3B82F6', '#FFFFFF')).toBeLessThan(4.5);
    const text = readableOn('#3B82F6');
    expect(contrastRatio('#3B82F6', text)).toBeGreaterThanOrEqual(4.5);
  });
});
