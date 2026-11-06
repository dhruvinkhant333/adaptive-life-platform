import type { Task } from '../data/schemas';

export interface ProjectProgress {
  total: number;
  completed: number;
  percent: number;
}

export function projectProgress(projectId: string, tasks: readonly Task[]): ProjectProgress {
  const projectTasks = tasks.filter((task) => task.projectId === projectId);
  const completed = projectTasks.filter((task) => task.status === 'done').length;
  return {
    total: projectTasks.length,
    completed,
    percent: projectTasks.length === 0 ? 0 : Math.round((completed / projectTasks.length) * 100),
  };
}
