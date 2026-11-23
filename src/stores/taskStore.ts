import { create } from 'zustand';
import type { Task, TaskInput } from '../data/schemas';
import type { TaskDeletionSnapshot, TaskRepository } from '../data/repositories/types';

export interface TaskState {
  tasks: Task[];
  loaded: boolean;
  lastRemoved: TaskDeletionSnapshot | null;
  load(): Promise<void>;
  add(input: TaskInput): Promise<Task>;
  toggle(id: string): Promise<void>;
  edit(id: string, patch: Parameters<TaskRepository['update']>[1]): Promise<void>;
  toggleSubtask(id: string, subtaskId: string): Promise<void>;
  remove(id: string): Promise<void>;
  undoRemove(): Promise<void>;
}
/** Factory keeps the store testable: tests inject a repository backed by a throwaway database. */
export function createTaskStore(repo: TaskRepository) {
  const replace = (u: Task) => (s: TaskState) => ({ tasks: s.tasks.map((t) => (t.id === u.id ? u : t)) });
  return create<TaskState>((set, get) => ({
    tasks: [], loaded: false, lastRemoved: null,
    load: async () => set({ tasks: await repo.list(), loaded: true }),
    add: async (input) => { const t = await repo.create(input); set((s) => ({ tasks: [t, ...s.tasks] })); return t; },
    toggle: async (id) => {
      const cur = get().tasks.find((t) => t.id === id);
      if (cur) set(replace(await repo.setStatus(id, cur.status === 'done' ? 'open' : 'done')));
    },
    edit: async (id, patch) => set(replace(await repo.update(id, patch))),
    toggleSubtask: async (id, sid) => set(replace(await repo.toggleSubtask(id, sid))),
    remove: async (id) => {
      if (!get().tasks.some((task) => task.id === id)) return;
      const snapshot = await repo.remove(id);
      if (!snapshot) return;
      set((s) => ({ tasks: s.tasks.filter((task) => task.id !== id), lastRemoved: snapshot }));
    },
    undoRemove: async () => {
      const snapshot = get().lastRemoved;
      if (!snapshot) return;
      await repo.restore(snapshot);
      const task = snapshot.task;
      set((s) => ({ tasks: [task, ...s.tasks].sort((a, b) => b.createdAt - a.createdAt), lastRemoved: null }));
    },
  }));
}
