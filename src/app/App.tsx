import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { defaultWidgets } from '../data/presets';
import { DEFAULT_PREFERENCES } from '../data/repositories/dexie';
import {
  DateKeySchema, PreferencesSchema, type FocusSession, type Habit, type HabitSchedule, type Layout, type Preferences,
  type Project, type WidgetConfig, type NoteRecord, type Subject, type SyllabusTopic,
} from '../data/schemas';
import { loadPresetLayout, resetPresetLayout, saveCustomLayout, savePresetLayout } from '../features/customization/layoutService';
import { repos, useTaskStore } from './providers/services';
import { AppShell } from './layouts/AppShell';
import type { AppData } from './types';
import { toDateKey, weekStartKey } from '../utils/dates';
import { confirmFocus, createSession, finishEarly, pause, resume, settle } from '../utils/timer';
import { readableOn } from '../utils/contrast';
import { deriveCanonicalLayout } from '../utils/layoutEngine';
import { getCalendarRange as readCalendarRange } from '../features/calendar';
import type { CalendarRangeRequest } from '../features/calendar';

export function App() {
  const taskState = useTaskStore();
  const loadTasks = taskState.load;
  const [projects, setProjects] = useState<Project[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [archivedHabits, setArchivedHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<AppData['habitLogs']>([]);
  const [habitSchedules, setHabitSchedules] = useState<HabitSchedule[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const preferencesRef = useRef(preferences);
  const [widgets, setWidgetsState] = useState<WidgetConfig[]>(defaultWidgets('balanced'));
  const layoutWriteQueueRef = useRef<Promise<void>>(Promise.resolve());
  const writeSeqRef = useRef(0);
  const latestAppliedSeqRef = useRef(0);
  const [customLayouts, setCustomLayouts] = useState<Layout[]>([]);
  const [activeFocus, setActiveFocus] = useState<FocusSession | null>(null);
  const startingFocusRef = useRef(false);
  const [completedFocus, setCompletedFocus] = useState<FocusSession[]>([]);
  const [academicSubjects, setAcademicSubjects] = useState<Subject[]>([]);
  const [academicTopics, setAcademicTopics] = useState<Array<SyllabusTopic & { subjectName?: string }>>([]);
  const [academicRevision, setAcademicRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshTasks = useCallback(async () => { await loadTasks(); }, [loadTasks]);
  const commitPreferences = useCallback((next: Preferences) => {
    preferencesRef.current = next;
    setPreferences(next);
  }, []);
  const refreshProjects = useCallback(async () => { setProjects(await repos.projects.list()); }, []);
  const refreshNotes = useCallback(async () => { setNotes(await repos.notes.list()); }, []);
  const refreshAcademic = useCallback(async () => {
    try {
      const subjectsList = await repos.academic.listSubjects();
      const allTopics = await Promise.all(
        subjectsList.map(async (s) => {
          const tList = await repos.academic.listTopicsForSubject(s.id);
          return tList.map((t) => ({ ...t, subjectName: s.name }));
        }),
      );
      setAcademicSubjects(subjectsList);
      setAcademicTopics(allTopics.flat());
      setAcademicRevision((r) => r + 1);
    } catch (e) {
      console.error('Failed to load academic data:', e);
    }
  }, []);
  const refreshHabits = useCallback(async () => {
    const [nextHabits, nextArchivedHabits, logs] = await Promise.all([
      repos.habits.list(),
      repos.habits.listArchived(),
      repos.habitLogs.listBetween(weekStartKey(), toDateKey()),
    ]);
    const schedulesByHabit = await Promise.all([...nextHabits, ...nextArchivedHabits]
      .map((habit) => repos.habitSchedules.listForHabit(habit.id)));
    setHabits(nextHabits);
    setArchivedHabits(nextArchivedHabits);
    setHabitLogs(logs);
    setHabitSchedules(schedulesByHabit.flat());
  }, []);
  const refreshFocus = useCallback(async () => {
    const [active, completed] = await Promise.all([repos.focus.getActive(), repos.focus.listCompleted()]);
    let completedSessions = completed;
    if (active) {
      const current = settle(active, Date.now());
      if (current.status === 'completed') await repos.focus.save(current);
      setActiveFocus(current.status === 'completed' ? null : current);
      if (current.status === 'completed') completedSessions = await repos.focus.listCompleted();
    } else {
      setActiveFocus(null);
    }
    setCompletedFocus(completedSessions);
  }, []);
  const refreshTaskRelationships = useCallback(async () => {
    const [nextPreferences] = await Promise.all([
      repos.preferences.get(),
      refreshNotes(),
      refreshFocus(),
    ]);
    commitPreferences(nextPreferences);
  }, [commitPreferences, refreshFocus, refreshNotes]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadTasks(), refreshHabits(), refreshProjects(), refreshNotes(), refreshAcademic()]);
    const [prefs, storedActive, sessions, custom, noteList] = await Promise.all([
      repos.preferences.get(), repos.focus.getActive(), repos.focus.listCompleted(), repos.layouts.listCustom(), repos.notes.list(),
    ]);
    const layout = await loadPresetLayout(repos.layouts, prefs.preset);
    const active = storedActive ? settle(storedActive, Date.now()) : null;
    if (active?.status === 'completed') await repos.focus.save(active);
    const recoveredSessions = active?.status === 'completed' ? await repos.focus.listCompleted() : sessions;
    commitPreferences(prefs);
    setWidgetsState(layout);
    setNotes(noteList);
    setActiveFocus(active && active.status !== 'completed' ? active : null);
    setCompletedFocus(recoveredSessions);
    setCustomLayouts(custom);
  }, [commitPreferences, loadTasks, refreshAcademic, refreshHabits, refreshNotes, refreshProjects]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        await refreshAll();
        if (!mounted) return;
        setLoading(false);
      } catch (e) {
        if (mounted) {
          setError(e instanceof Error ? e.message : 'Local data could not be loaded.');
          setLoading(false);
        }
      }
    })();
    return () => { mounted = false; };
  }, [refreshAll]);

  useEffect(() => {
    const applyTheme = () => {
      document.documentElement.dataset.theme = preferences.theme === 'system'
        ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
        : preferences.theme;
    };
    const media = window.matchMedia('(prefers-color-scheme: light)');
    applyTheme();
    media.addEventListener('change', applyTheme);
    document.documentElement.style.setProperty('--accent', preferences.accent);
    document.documentElement.style.setProperty('--on-accent', readableOn(preferences.accent));
    document.documentElement.dataset.motion = preferences.reducedMotion ? 'reduce' : 'full';
    document.documentElement.dataset.density = preferences.density;
    document.documentElement.style.setProperty('--font-scale', String(preferences.fontScale));
    return () => media.removeEventListener('change', applyTheme);
  }, [preferences]);

  const updatePreferences: AppData['updatePreferences'] = async (patch) => {
    const previous = preferencesRef.current;
    const optimistic = PreferencesSchema.parse({ ...previous, ...patch, id: 'prefs' });
    commitPreferences(optimistic);
    try {
      commitPreferences(await repos.preferences.save(patch));
    } catch (error) {
      if (preferencesRef.current === optimistic) commitPreferences(previous);
      throw error;
    }
  };
  const switchPreset: AppData['switchPreset'] = async (preset) => {
    const seq = ++writeSeqRef.current;
    const switchOp = layoutWriteQueueRef.current.then(async () => {
      const nextWidgets = await loadPresetLayout(repos.layouts, preset);
      const nextPrefs = await repos.preferences.save({ preset });
      if (seq >= latestAppliedSeqRef.current) {
        latestAppliedSeqRef.current = seq;
        commitPreferences(nextPrefs);
        setWidgetsState(nextWidgets);
      }
    });
    layoutWriteQueueRef.current = switchOp.catch((error) => {
      console.error('Failed to switch preset layout:', error);
    });
    await switchOp;
  };
  const setWidgets: AppData['setWidgets'] = (next) => {
    const seq = ++writeSeqRef.current;
    const targetPreset = preferencesRef.current.preset;

    const writeOp = layoutWriteQueueRef.current.then(async () => {
      await savePresetLayout(repos.layouts, targetPreset, next);
      if (seq >= latestAppliedSeqRef.current && preferencesRef.current.preset === targetPreset) {
        latestAppliedSeqRef.current = seq;
        setWidgetsState(next);
      }
    });

    layoutWriteQueueRef.current = writeOp.catch((error) => {
      console.error('Failed to persist layout:', error);
    });

    return writeOp;
  };
  const restoreWidgets: AppData['restoreWidgets'] = async () => {
    const seq = ++writeSeqRef.current;
    const targetPreset = preferencesRef.current.preset;
    const resetOp = layoutWriteQueueRef.current.then(async () => {
      await resetPresetLayout(repos.layouts, targetPreset);
      if (seq >= latestAppliedSeqRef.current && preferencesRef.current.preset === targetPreset) {
        latestAppliedSeqRef.current = seq;
        setWidgetsState(defaultWidgets(targetPreset));
      }
    });
    layoutWriteQueueRef.current = resetOp.catch((error) => {
      console.error('Failed to restore default layout:', error);
    });
    await resetOp;
  };
  const savePersonalLayout: AppData['savePersonalLayout'] = async (name) => {
    await saveCustomLayout(repos.layouts, name, widgets);
    setCustomLayouts(await repos.layouts.listCustom());
  };
  const loadPersonalLayout: AppData['loadPersonalLayout'] = async (id) => {
    const layout = customLayouts.find((item) => item.id === id);
    if (layout) await setWidgets(layout.widgets);
  };
  const addHabit: AppData['addHabit'] = async (name, frequency, weeklyTarget) => {
    await repos.habits.create({ name, frequency, weeklyTarget });
    await refreshHabits();
  };
  const createHabit: AppData['createHabit'] = async (input) => {
    await repos.habits.create(input);
    await refreshHabits();
  };
  const updateHabit: AppData['updateHabit'] = async (id, patch) => {
    await repos.habits.update(id, patch);
    await refreshHabits();
  };
  const scheduleHabit: AppData['scheduleHabit'] = async (id, rule, effectiveFrom) => {
    const date = DateKeySchema.parse(effectiveFrom);
    if (date === toDateKey()) await repos.habitSchedules.applyEffectiveChange(id, rule, date);
    else await repos.habitSchedules.scheduleFutureChange(id, rule, date);
    await refreshHabits();
  };
  const archiveHabit: AppData['archiveHabit'] = async (id) => {
    await repos.habits.archive(id);
    await refreshHabits();
  };
  const restoreHabit: AppData['restoreHabit'] = async (id) => {
    await repos.habits.restore(id);
    await refreshHabits();
  };
  const setHabitCheckIn: AppData['setHabitCheckIn'] = async (id, checked) => {
    await repos.habitLogs.setForDate(id, toDateKey(), checked);
    await refreshHabits();
  };
  const toggleHabit: AppData['toggleHabit'] = async (id) => {
    await repos.habitLogs.toggle(id, toDateKey());
    await refreshHabits();
  };
  const startFocus: AppData['startFocus'] = async (durationMinutes, linkedTaskId = null, subjectId = null, topicId = null, studyBlockId = null) => {
    if (activeFocus || startingFocusRef.current) return;
    startingFocusRef.current = true;
    try {
      const session = createSession(durationMinutes * 60_000, Date.now(), linkedTaskId, subjectId, topicId, studyBlockId);
      await repos.focus.save(session);
      setActiveFocus(session);
    } finally {
      startingFocusRef.current = false;
    }
  };
  const pauseFocus: AppData['pauseFocus'] = async () => {
    if (!activeFocus) return;
    const next = pause(activeFocus, Date.now());
    await repos.focus.save(next);
    setActiveFocus(next);
  };
  const resumeFocus: AppData['resumeFocus'] = async () => {
    if (!activeFocus) return;
    const next = resume(activeFocus, Date.now());
    await repos.focus.save(next);
    setActiveFocus(next);
  };
  const resetFocus: AppData['resetFocus'] = async () => {
    if (!activeFocus) return;
    const next = { ...activeFocus, status: 'abandoned' as const };
    await repos.focus.save(next);
    setActiveFocus(null);
  };
  const finishFocusEarly: AppData['finishFocusEarly'] = async () => {
    if (!activeFocus) return;
    const next = finishEarly(activeFocus, Date.now());
    await repos.focus.save(next);
    setActiveFocus(null);
    await refreshFocus();
  };
  const reviewFocusSession: AppData['reviewFocusSession'] = async (id, focused) => {
    const session = (await repos.focus.listCompleted()).find((item) => item.id === id);
    if (!session) throw new Error('Completed focus session was not found.');
    await repos.focus.save(confirmFocus(session, focused));
    await refreshFocus();
  };
  const createNote: AppData['createNote'] = async (input) => {
    const created = await repos.notes.create(input);
    await refreshNotes();
    return created;
  };
  const updateNote: AppData['updateNote'] = async (id, patch) => {
    const updated = await repos.notes.update(id, patch);
    await refreshNotes();
    return updated;
  };
  const deleteNote: AppData['deleteNote'] = async (id) => {
    await repos.notes.delete(id);
    setWidgetsState((prev) => deriveCanonicalLayout(prev.filter((w) => w.options?.noteId !== id)));
    await refreshNotes();
  };
  const addChecklistItem: AppData['addChecklistItem'] = async (noteId, text) => {
    const updated = await repos.notes.addChecklistItem(noteId, text);
    await refreshNotes();
    return updated;
  };
  const updateChecklistItem: AppData['updateChecklistItem'] = async (noteId, itemId, text) => {
    const updated = await repos.notes.updateChecklistItem(noteId, itemId, text);
    await refreshNotes();
    return updated;
  };
  const toggleChecklistItem: AppData['toggleChecklistItem'] = async (noteId, itemId) => {
    const updated = await repos.notes.toggleChecklistItem(noteId, itemId);
    await refreshNotes();
    return updated;
  };
  const deleteChecklistItem: AppData['deleteChecklistItem'] = async (noteId, itemId) => {
    const updated = await repos.notes.deleteChecklistItem(noteId, itemId);
    await refreshNotes();
    return updated;
  };
  const reorderChecklistItems: AppData['reorderChecklistItems'] = async (noteId, orderedItemIds) => {
    const updated = await repos.notes.reorderChecklistItems(noteId, orderedItemIds);
    await refreshNotes();
    return updated;
  };
  const listOrphanedNotes: AppData['listOrphanedNotes'] = () => repos.notes.listOrphaned();

  const showError = (message: string) => setError(message);
  const getCalendarRange = useCallback((request: CalendarRangeRequest) => readCalendarRange(repos, request), []);
  const data: AppData = {
    tasks: taskState.tasks, projects, habits, archivedHabits, habitLogs, habitSchedules, notes, preferences, widgets, customLayouts, activeFocus, completedFocus,
    academicSubjects, academicTopics, academicRevision,
    loading, error, refreshTasks, refreshProjects, refreshHabits, refreshNotes, refreshAcademic, refreshTaskRelationships, refreshAll, createHabit, addHabit, updateHabit, scheduleHabit,
    archiveHabit, restoreHabit, setHabitCheckIn, toggleHabit, createNote, updateNote, deleteNote, addChecklistItem, updateChecklistItem,
    toggleChecklistItem, deleteChecklistItem, reorderChecklistItems, listOrphanedNotes, updatePreferences, switchPreset,
    setWidgets, restoreWidgets, savePersonalLayout, loadPersonalLayout, startFocus, pauseFocus, resumeFocus,
    resetFocus, finishFocusEarly, reviewFocusSession, refreshFocus, showError, getCalendarRange,
  };

  if (loading) return <main className="loading-screen" aria-live="polite">Loading your local workspace…</main>;
  return <BrowserRouter><AppShell data={data} onDismissError={() => setError(null)} /></BrowserRouter>;
}
