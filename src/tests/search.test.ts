import { describe, expect, it } from 'vitest';
import { DESKTOP_NAV, MODULES, MOBILE_NAV, visibleDesktopNav, visibleModules } from '../data/modules';
import { SAMPLE_ACADEMICS } from '../data/mock-data/academics';
import { buildSearchItems, search } from '../utils/search';
import { contrastRatio, readableOn } from '../utils/contrast';
import { buildSearchItems as buildSearchItemsWithWidgets } from '../utils/search';

const items = buildSearchItems({
  tasks: [{ id: '1', title: 'Focus on lab report', planningStatus: 'planned', priority: 'high', category: 'academic', dueDate: null, status: 'open', completedAt: null, subtasks: [], createdAt: 1, updatedAt: 1, projectId: null, startDate: null, description: '', tags: [], subjectId: null, topicId: null, assessmentId: null }],
  habits: [{ id: 'h', name: 'Focus reading', description: '', frequency: 'daily', weeklyTarget: 7, archived: false, createdAt: 1, updatedAt: 1 }],
  modules: MODULES, academics: SAMPLE_ACADEMICS,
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
  it('only exposes configured widgets and routes settings to actual section anchors', () => {
    const subset = buildSearchItemsWithWidgets({
      tasks: [], habits: [], modules: [], academics: [], widgets: ['focus'],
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
