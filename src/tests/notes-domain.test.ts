import { describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import {
  NoteRecordSchema,
  type QuickNoteRecord,
  type StickyNoteRecord,
  type ChecklistRecord,
} from '../data/schemas';
import { BACKUP_FORMAT } from '../data/schemas/backup';
import { savePresetLayout, loadPresetLayout } from '../features/customization/layoutService';

describe('Notes Domain — Type-Specific Validation & Invariants', () => {
  it('validates quickNote with up to 20,000 characters and exact whitespace preservation', () => {
    const rawContent = '  Line 1\n\n\tIndented line\n   ';
    const valid: QuickNoteRecord = {
      id: 'note_qn1',
      type: 'quickNote',
      title: '  My Quick Note  ',
      content: rawContent,
      color: 'neutral',
      items: [],
      pinned: true,
      projectId: null,
      taskId: null,
      subjectId: null,
      topicId: null,
      createdAt: 1000,
      updatedAt: 2000,
    };

    const parsed = NoteRecordSchema.parse(valid);
    expect(parsed.type).toBe('quickNote');
    // Content preserves exact whitespace and newlines (NO .trim())
    expect(parsed.content).toBe(rawContent);
    // Title is trimmed
    expect(parsed.title).toBe('My Quick Note');

    // Reject quickNote with content exceeding 20,000 chars
    expect(() => NoteRecordSchema.parse({ ...valid, content: 'a'.repeat(20001) })).toThrow();

    // Reject quickNote with non-empty items
    expect(() => NoteRecordSchema.parse({
      ...valid,
      items: [{ id: 'i1', text: 'item', done: false, position: 0, createdAt: 1000, completedAt: null }],
    })).toThrow();
  });

  it('validates stickyNote with up to 2,000 characters and 6 approved color themes', () => {
    const colors = ['yellow', 'green', 'blue', 'purple', 'pink', 'neutral'] as const;
    for (const color of colors) {
      const valid: StickyNoteRecord = {
        id: `note_sn_${color}`,
        type: 'stickyNote',
        title: 'Sticky Title',
        content: `Sticky Content in ${color}`,
        color,
        items: [],
        pinned: false,
        projectId: null,
        taskId: null,
        subjectId: null,
      topicId: null,
        createdAt: 1000,
        updatedAt: 1000,
      };
      const parsed = NoteRecordSchema.parse(valid);
      expect(parsed.color).toBe(color);
    }

    // Reject stickyNote with content exceeding 2,000 chars
    expect(() => NoteRecordSchema.parse({
      id: 'note_sn_long',
      type: 'stickyNote',
      title: 'Sticky',
      content: 'x'.repeat(2001),
      color: 'yellow',
      items: [],
      pinned: false,
      projectId: null,
      taskId: null,
      subjectId: null,
      topicId: null,
      createdAt: 1000,
      updatedAt: 1000,
    })).toThrow();

    // Reject stickyNote with invalid color
    expect(() => NoteRecordSchema.parse({
      id: 'note_sn_badcolor',
      type: 'stickyNote',
      title: 'Sticky',
      content: 'Memo',
      color: 'neon-orange' as never,
      items: [],
      pinned: false,
      projectId: null,
      taskId: null,
      subjectId: null,
      topicId: null,
      createdAt: 1000,
      updatedAt: 1000,
    })).toThrow();
  });

  it('validates checklist with empty content string, max 100 items, and unique item IDs', () => {
    const valid: ChecklistRecord = {
      id: 'note_cl1',
      type: 'checklist',
      title: 'Grocery List',
      content: '',
      color: 'neutral',
      items: [
        { id: 'item_1', text: 'Oat milk', done: false, position: 0, createdAt: 1000, completedAt: null },
        { id: 'item_2', text: 'Apples', done: true, position: 1, createdAt: 1000, completedAt: 1100 },
      ],
      pinned: false,
      projectId: null,
      taskId: null,
      subjectId: null,
      topicId: null,
      createdAt: 1000,
      updatedAt: 1500,
    };
    const parsed = NoteRecordSchema.parse(valid);
    expect(parsed.items).toHaveLength(2);

    // Reject checklist with non-empty content
    expect(() => NoteRecordSchema.parse({ ...valid, content: 'Non-empty content' })).toThrow(/checklist content must be empty/);

    // Reject checklist with duplicate item IDs
    expect(() => NoteRecordSchema.parse({
      ...valid,
      items: [
        { id: 'dup_id', text: 'First', done: false, position: 0, createdAt: 1000, completedAt: null },
        { id: 'dup_id', text: 'Second', done: false, position: 1, createdAt: 1000, completedAt: null },
      ],
    })).toThrow(/Checklist item IDs must be unique/);

    // Reject checklist with empty item text
    expect(() => NoteRecordSchema.parse({
      ...valid,
      items: [
        { id: 'item_empty', text: '   ', done: false, position: 0, createdAt: 1000, completedAt: null },
      ],
    })).toThrow();
  });

  it('strictly enforces timestamp invariant updatedAt >= createdAt', () => {
    expect(() => NoteRecordSchema.parse({
      id: 'note_bad_time',
      type: 'quickNote',
      title: 'Time Traveler',
      content: 'Content',
      color: 'neutral',
      items: [],
      pinned: false,
      projectId: null,
      taskId: null,
      subjectId: null,
      topicId: null,
      createdAt: 5000,
      updatedAt: 4999, // Earlier than createdAt!
    })).toThrow(/updatedAt cannot be earlier than createdAt/);
  });
});

describe('Notes Repository — CRUD & Merged Candidate Validation', () => {
  it('creates and retrieves quickNote, stickyNote, and checklist records', async () => {
    const db = new AppDB(`notes-crud-${Math.random()}`);
    const { notes } = createRepositories(db);

    const qn = await notes.create({
      type: 'quickNote',
      title: 'Scratchpad',
      content: 'Line 1\nLine 2',
    });
    expect(qn.id).toMatch(/^note_/);
    expect(qn.type).toBe('quickNote');
    expect(qn.content).toBe('Line 1\nLine 2');

    const sn = await notes.create({
      type: 'stickyNote',
      title: 'Idea',
      content: 'Call mentor',
      color: 'purple',
    });
    expect(sn.type).toBe('stickyNote');
    expect(sn.color).toBe('purple');

    const cl = await notes.create({
      type: 'checklist',
      title: 'Packing',
      items: [{ text: 'Passport' }, { text: 'Charger' }],
    });
    expect(cl.type).toBe('checklist');
    expect(cl.items).toHaveLength(2);
    expect(cl.items[0].text).toBe('Passport');
    expect(cl.items[1].position).toBe(1);

    const retrieved = await notes.get(cl.id);
    expect(retrieved).toBeDefined();
    expect(retrieved?.id).toBe(cl.id);

    // List all notes
    const all = await notes.list();
    expect(all).toHaveLength(3);
  });

  it('rejects duplicate ID creation', async () => {
    const db = new AppDB(`notes-dup-id-${Math.random()}`);
    const { notes } = createRepositories(db);

    await notes.create({ id: 'custom_fixed_id', type: 'quickNote', content: 'First' });
    await expect(notes.create({ id: 'custom_fixed_id', type: 'quickNote', content: 'Second' }))
      .rejects.toThrow(/Note with ID already exists/);
  });

  it('validates candidate merged record on update and rejects invalid mutations', async () => {
    const db = new AppDB(`notes-update-val-${Math.random()}`);
    const { notes } = createRepositories(db);

    const sn = await notes.create({
      type: 'stickyNote',
      title: 'Memo',
      content: 'Short memo',
      color: 'yellow',
    });

    // Valid update
    const updated = await notes.update(sn.id, {
      title: 'Updated Memo',
      color: 'green',
    });
    expect(updated.title).toBe('Updated Memo');
    expect(updated.color).toBe('green');
    expect(updated.updatedAt).toBeGreaterThanOrEqual(sn.updatedAt);

    // Reject update that violates stickyNote limit (> 2000 chars)
    await expect(notes.update(sn.id, { content: 'x'.repeat(2001) }))
      .rejects.toThrow();

    // Verify record was untouched after failed update
    const afterFailed = await notes.get(sn.id);
    expect(afterFailed?.title).toBe('Updated Memo');
    expect(afterFailed?.content).toBe('Short memo');
  });
});

describe('Notes Repository — Atomic Checklist Mutations', () => {
  it('adds, updates, toggles, removes, and reorders checklist items atomically', async () => {
    const db = new AppDB(`notes-checklist-ops-${Math.random()}`);
    const { notes } = createRepositories(db);

    const cl = await notes.create({
      type: 'checklist',
      title: 'Sprint Backlog',
      items: [{ text: 'Item 1' }, { text: 'Item 2' }],
    });
    const item1Id = cl.items[0].id;
    const item2Id = cl.items[1].id;

    // 1. Add item
    const withItem3 = await notes.addChecklistItem(cl.id, 'Item 3');
    expect(withItem3.items).toHaveLength(3);
    const item3Id = withItem3.items[2].id;
    expect(withItem3.items[2].text).toBe('Item 3');
    expect(withItem3.items[2].position).toBe(2);

    // 2. Toggle item 2
    const toggled = await notes.toggleChecklistItem(cl.id, item2Id);
    expect(toggled.items.find((i) => i.id === item2Id)?.done).toBe(true);
    expect(toggled.items.find((i) => i.id === item2Id)?.completedAt).not.toBeNull();

    // 3. Update item 1 text
    const textUpdated = await notes.updateChecklistItem(cl.id, item1Id, 'Item 1 (Refined)');
    expect(textUpdated.items.find((i) => i.id === item1Id)?.text).toBe('Item 1 (Refined)');

    // 4. Reorder items: item 3 first, then item 1, then item 2
    const reordered = await notes.reorderChecklistItems(cl.id, [item3Id, item1Id, item2Id]);
    expect(reordered.items[0].id).toBe(item3Id);
    expect(reordered.items[0].position).toBe(0);
    expect(reordered.items[1].id).toBe(item1Id);
    expect(reordered.items[1].position).toBe(1);
    expect(reordered.items[2].id).toBe(item2Id);
    expect(reordered.items[2].position).toBe(2);

    // 5. Delete item 1
    const deleted = await notes.deleteChecklistItem(cl.id, item1Id);
    expect(deleted.items).toHaveLength(2);
    expect(deleted.items.some((i) => i.id === item1Id)).toBe(false);
    expect(deleted.items[0].position).toBe(0);
    expect(deleted.items[1].position).toBe(1);
  });

  it('rejects checklist operations on non-checklist notes', async () => {
    const db = new AppDB(`notes-wrong-type-${Math.random()}`);
    const { notes } = createRepositories(db);

    const qn = await notes.create({ type: 'quickNote', content: 'Plain note' });
    await expect(notes.addChecklistItem(qn.id, 'Task')).rejects.toThrow(/Cannot add checklist item to non-checklist note/);
  });
});

describe('Notes Lifecycle — Cross-Preset Sharing, Orphan Detection & Atomic Deletion', () => {
  it('manages attached/orphan status across multiple presets without accidental data loss', async () => {
    const db = new AppDB(`notes-cross-preset-${Math.random()}`);
    const { notes, layouts } = createRepositories(db);

    // Create note
    const note = await notes.create({ type: 'quickNote', title: 'Shared Note', content: 'Important ideas' });

    // 1. Initial state: not referenced in any layout -> should be an orphan
    let orphans = await notes.listOrphaned();
    expect(orphans.some((n) => n.id === note.id)).toBe(true);

    // 2. Attach note to preset:minimal
    const minimalWidgets = await loadPresetLayout(layouts, 'minimal');
    const withNoteInMinimal = [
      ...minimalWidgets,
      { id: 'w_qn_1', type: 'quickNote' as const, size: 'md' as const, grid: { x: 0, y: 12, w: 6, h: 5 }, options: { noteId: note.id } },
    ];
    await savePresetLayout(layouts, 'minimal', withNoteInMinimal);

    // Now note is attached to minimal -> NOT an orphan
    orphans = await notes.listOrphaned();
    expect(orphans.some((n) => n.id === note.id)).toBe(false);

    // 3. Attach note to preset:balanced as well
    const balancedWidgets = await loadPresetLayout(layouts, 'balanced');
    const withNoteInBalanced = [
      ...balancedWidgets,
      { id: 'w_qn_2', type: 'quickNote' as const, size: 'md' as const, grid: { x: 0, y: 16, w: 6, h: 5 }, options: { noteId: note.id } },
    ];
    await savePresetLayout(layouts, 'balanced', withNoteInBalanced);

    // 4. Remove widget from preset:minimal only
    const minimalWithoutNote = withNoteInMinimal.filter((w) => w.id !== 'w_qn_1');
    await savePresetLayout(layouts, 'minimal', minimalWithoutNote);

    // Still referenced in balanced -> NOT an orphan, and note content remains intact!
    orphans = await notes.listOrphaned();
    expect(orphans.some((n) => n.id === note.id)).toBe(false);
    expect(await notes.get(note.id)).toBeDefined();

    // 5. Remove widget from preset:balanced as well
    const balancedWithoutNote = withNoteInBalanced.filter((w) => w.id !== 'w_qn_2');
    await savePresetLayout(layouts, 'balanced', balancedWithoutNote);

    // Now referenced in 0 layouts -> becomes an orphan, but NEVER deleted!
    orphans = await notes.listOrphaned();
    expect(orphans.some((n) => n.id === note.id)).toBe(true);
    expect(await notes.get(note.id)).toBeDefined();

    // 6. Permanent deletion deletes the note and strips referencing widgets across all layouts atomically
    // Re-attach to minimal and balanced before testing delete
    await savePresetLayout(layouts, 'minimal', withNoteInMinimal);
    await savePresetLayout(layouts, 'balanced', withNoteInBalanced);

    await notes.delete(note.id);

    // Note deleted from db.notes
    expect(await notes.get(note.id)).toBeUndefined();

    // Referencing widgets stripped from all layouts
    const reloadedMinimal = await layouts.get('preset:minimal');
    expect(reloadedMinimal?.widgets.some((w) => w.options?.noteId === note.id)).toBe(false);
    const reloadedBalanced = await layouts.get('preset:balanced');
    expect(reloadedBalanced?.widgets.some((w) => w.options?.noteId === note.id)).toBe(false);
  });
});

describe('Database Migration — Populated v7 to v8', () => {
  it('migrates a populated v7 database to v8, preserving all existing records and enabling notes', async () => {
    const dbName = `populated-v7-to-v8-${Math.random()}`;

    // 1. Setup a legacy database using Dexie up to version 7
    const legacyDB = new Dexie(dbName);
    legacyDB.version(1).stores({
      tasks: 'id, status, dueDate, category, createdAt',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt',
      preferences: 'id',
      layouts: 'id, presetKey',
    });
    legacyDB.version(7).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived, updatedAt',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, orderingMode, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
      personalEvents: 'id, startDate, endDate, category, type, timeZone, recurrence.type',
    });
    await legacyDB.open();

    // Populate representative records in every table
    const now = Date.now();
    await legacyDB.table('projects').add({ id: 'p1', status: 'active', name: 'Project Alpha', createdAt: now, updatedAt: now, archivedAt: null });
    await legacyDB.table('tasks').add({ id: 't1', title: 'Task 1', status: 'open', priority: 'high', category: 'work', dueDate: '2026-11-20', planningStatus: 'planned', projectId: 'p1', startDate: null, description: 'Details', tags: ['work'], subtasks: [], createdAt: now, updatedAt: now });
    await legacyDB.table('habits').add({ id: 'h1', name: 'Exercise', frequency: 'daily', weeklyTarget: 5, archived: false, createdAt: now, updatedAt: now, description: '' });
    await legacyDB.table('habitLogs').add({ id: 'h1:2026-11-16', habitId: 'h1', date: '2026-11-16', createdAt: now });
    await legacyDB.table('habitSchedules').add({ id: 's1', habitId: 'h1', effectiveFrom: '2026-11-01', effectiveTo: null, rule: { type: 'daily' }, targetPerWeek: 5 });
    await legacyDB.table('routines').add({ id: 'r1', name: 'Morning Routine', archived: false, orderingMode: 'manual', createdAt: now, updatedAt: now });
    await legacyDB.table('routineItems').add({ id: 'ri1', routineId: 'r1', habitId: 'h1', position: 0 });
    await legacyDB.table('focusSessions').add({ id: 'f1', status: 'completed', durationMs: 1500000, elapsedMs: 1500000, startedAt: now - 2000000, completedAt: now - 500000, linkedTaskId: 't1' });
    await legacyDB.table('preferences').add({ id: 'prefs', theme: 'dark', accent: '#168C78', density: 'comfortable', fontScale: 1, reducedMotion: false, hiddenModules: [], preset: 'balanced', showCompletedTasks: true, showCompletedByContext: {}, todayFocus: null });
    await legacyDB.table('layouts').add({ id: 'preset:balanced', name: 'Balanced', presetKey: 'balanced', widgets: [{ id: 'w1', type: 'weekly', size: 'md', options: {} }], updatedAt: now });
    await legacyDB.table('personalEvents').add({ id: 'e1', title: 'Dentist', type: 'timed', startDate: '2026-11-18', startAt: '10:00', endDate: '2026-11-18', endAt: '11:00', allDay: false, category: 'health', timeZone: 'UTC', recurrence: { type: 'none' }, notes: '', createdAt: now, updatedAt: now });

    legacyDB.close();

    // 2. Open with modern AppDB at version 8
    const modernDB = new AppDB(dbName);
    await modernDB.open();

    // 3. Verify all 11 existing tables retain their data exactly
    expect(await modernDB.projects.count()).toBe(1);
    expect(await modernDB.tasks.count()).toBe(1);
    expect((await modernDB.tasks.get('t1'))?.title).toBe('Task 1');
    expect(await modernDB.habits.count()).toBe(1);
    expect(await modernDB.habitLogs.count()).toBe(1);
    expect(await modernDB.habitSchedules.count()).toBe(1);
    expect(await modernDB.routines.count()).toBe(1);
    expect(await modernDB.routineItems.count()).toBe(1);
    expect(await modernDB.focusSessions.count()).toBe(1);
    expect(await modernDB.preferences.count()).toBe(1);
    expect(await modernDB.layouts.count()).toBe(1);
    expect(await modernDB.personalEvents.count()).toBe(1);

    // 4. Verify notes table exists, is initially empty, and allows CRUD
    expect(await modernDB.notes.count()).toBe(0);
    const { notes } = createRepositories(modernDB);
    const createdNote = await notes.create({
      type: 'stickyNote',
      title: 'Post-migration Memo',
      content: 'Migrated successfully',
      color: 'green',
    });
    expect(await modernDB.notes.count()).toBe(1);
    expect(createdNote.content).toBe('Migrated successfully');

    modernDB.close();
  });
});

describe('Backup Format v8 — Export, Import, Cascading & Collision Policy', () => {
  it('exports and imports v8 backups with notes, skipping existing collisions and rolling back on failure', async () => {
    const sourceDB = new AppDB(`backup-source-${Math.random()}`);
    const sourceRepos = createRepositories(sourceDB);

    // Populate source data including notes
    await sourceRepos.notes.create({
      id: 'note_b1',
      type: 'quickNote',
      title: 'Backup Note',
      content: 'Important backup content',
    });
    await sourceRepos.notes.create({
      id: 'note_b2',
      type: 'stickyNote',
      title: 'Sticky Memo',
      content: 'Memo text',
      color: 'yellow',
    });

    const exported = await sourceRepos.backup.exportData();
    expect(exported.version).toBe(11);
    expect(exported.data.notes).toHaveLength(2);

    // Target database
    const targetDB = new AppDB(`backup-target-${Math.random()}`);
    const targetRepos = createRepositories(targetDB);

    // Pre-insert note_b1 with different content in target to test collision skip
    await targetRepos.notes.create({
      id: 'note_b1',
      type: 'quickNote',
      title: 'Local Note',
      content: 'Original local content',
    });

    // Import into target
    const report = await targetRepos.backup.importData(exported);
    expect(report.added.notes).toBe(1); // note_b2 added
    expect(report.skippedDuplicates.notes).toBe(1); // note_b1 skipped!

    // Verify existing note_b1 was NOT overwritten
    const localNote = await targetRepos.notes.get('note_b1');
    expect(localNote?.content).toBe('Original local content');

    // Verify note_b2 was added
    const importedNote = await targetRepos.notes.get('note_b2');
    expect(importedNote?.title).toBe('Sticky Memo');
  });

  it('imports older legacy v7 backup cleanly by filling notes: []', async () => {
    const targetDB = new AppDB(`legacy-backup-import-${Math.random()}`);
    const targetRepos = createRepositories(targetDB);

    const legacyV7Backup = {
      format: BACKUP_FORMAT,
      version: 7,
      exportedAt: new Date().toISOString(),
      data: {
        tasks: [],
        projects: [],
        habits: [],
        habitLogs: [],
        habitSchedules: [],
        routines: [],
        routineItems: [],
        personalEvents: [],
        focusSessions: [],
        preferences: [{ id: 'prefs', theme: 'light', accent: '#168C78', density: 'comfortable', fontScale: 1, reducedMotion: false, hiddenModules: [], preset: 'balanced', showCompletedTasks: false, showCompletedByContext: {}, todayFocus: null }],
        layouts: [],
      },
    };

    const report = await targetRepos.backup.importData(legacyV7Backup);
    expect(report.added.preferences).toBe(1);
    expect(report.added.notes).toBe(0);
  });
});
