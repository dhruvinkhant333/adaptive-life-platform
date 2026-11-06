import { AppDB } from '../../data/db';
import { createRepositories } from '../../data/repositories/dexie';
import { createTaskStore } from '../../stores/taskStore';

export const db = new AppDB();
export const repos = createRepositories(db);
export const useTaskStore = createTaskStore(repos.tasks);
