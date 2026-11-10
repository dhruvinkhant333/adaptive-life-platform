import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import { defaultWidgets } from '../data/presets';
import { addWidget, availableWidgets, moveWidget, removeWidget, resizeWidget, setWidgetOption } from '../features/customization/layoutOps';
import { loadPresetLayout, resetPresetLayout, saveCustomLayout, savePresetLayout } from '../features/customization/layoutService';

describe('widget operations', () => {
  it('adds, removes, moves, resizes and configures without mutating the input', () => {
    const base = defaultWidgets('minimal');
    const snapshot = JSON.stringify(base);
    let ws = addWidget(base, 'weekly');
    expect(ws.at(-1)?.type).toBe('weekly');
    expect(addWidget(ws, 'weekly')).toHaveLength(ws.length);
    ws = moveWidget(ws, 'weekly', -1);
    expect(ws.at(-2)?.type).toBe('weekly');
    expect(moveWidget(ws, 'welcome', -1)[0].type).toBe('welcome');
    ws = resizeWidget(ws, 'weekly', 'lg');
    ws = setWidgetOption(ws, 'weekly', 'metric', 'tasks');
    expect(ws.find((w) => w.id === 'weekly')).toMatchObject({ size: 'lg', options: { metric: 'tasks' } });
    expect(removeWidget(ws, 'weekly').some((w) => w.id === 'weekly')).toBe(false);
    expect(availableWidgets(base)).not.toEqual(expect.arrayContaining(['xp', 'quests']));
    expect(availableWidgets(base)).toEqual(expect.arrayContaining(['projectOverview', 'habitConsistency', 'weekly']));
    expect(JSON.stringify(base)).toBe(snapshot);
  });

  it('supports adding, moving, resizing, and removing new Phase A widgets', () => {
    let ws = defaultWidgets('minimal');
    ws = addWidget(ws, 'projectOverview');
    ws = addWidget(ws, 'habitConsistency');
    expect(ws.some((w) => w.type === 'projectOverview')).toBe(true);
    expect(ws.some((w) => w.type === 'habitConsistency')).toBe(true);
    // Duplicate additions are idempotent
    expect(addWidget(ws, 'projectOverview')).toHaveLength(ws.length);

    // Resizing
    ws = resizeWidget(ws, 'projectOverview', 'lg');
    expect(ws.find((w) => w.id === 'projectOverview')?.size).toBe('lg');
    ws = resizeWidget(ws, 'habitConsistency', 'sm');
    expect(ws.find((w) => w.id === 'habitConsistency')?.size).toBe('sm');

    // Reordering
    const initialIndex = ws.findIndex((w) => w.id === 'habitConsistency');
    ws = moveWidget(ws, 'habitConsistency', -1);
    expect(ws.findIndex((w) => w.id === 'habitConsistency')).toBe(initialIndex - 1);

    // Removal
    ws = removeWidget(ws, 'projectOverview');
    expect(ws.some((w) => w.type === 'projectOverview')).toBe(false);
    ws = removeWidget(ws, 'habitConsistency');
    expect(ws.some((w) => w.type === 'habitConsistency')).toBe(false);
  });
});

describe('per-preset layouts', () => {
  it('keeps each preset layout separate and restores defaults', async () => {
    const { layouts } = createRepositories(new AppDB(`layouts-${Math.random()}`));
    await savePresetLayout(layouts, 'minimal', removeWidget(defaultWidgets('minimal'), 'habits'));
    expect((await loadPresetLayout(layouts, 'minimal')).some((w) => w.id === 'habits')).toBe(false);
    expect(await loadPresetLayout(layouts, 'rpg')).toEqual(defaultWidgets('rpg')); // untouched by minimal's edit
    await resetPresetLayout(layouts, 'minimal');
    expect(await loadPresetLayout(layouts, 'minimal')).toEqual(defaultWidgets('minimal'));
  });
  it('switching preset does not delete task records and saves personal layouts', async () => {
    const repos = createRepositories(new AppDB(`switch-${Math.random()}`));
    await repos.tasks.create({ title: 'Keep me' });
    await repos.preferences.save({ preset: 'rpg' });
    await repos.preferences.save({ preset: 'analyst' });
    expect(await repos.tasks.list()).toHaveLength(1);
    await saveCustomLayout(repos.layouts, 'Exam week', defaultWidgets('academic'));
    expect((await repos.layouts.listCustom()).map((l) => l.name)).toEqual(['Exam week']);
  });
});
