import type { ReactNode } from 'react';
import { TrendingUp, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';

interface WeeklyProgressWidgetProps {
  weeklyTasks: { date: string; count: number }[];
  todayKey: string;
  dragHandle?: ReactNode;
}

export function WeeklyProgressWidget({ weeklyTasks, todayKey, dragHandle }: WeeklyProgressWidgetProps) {
  const totalCompleted = weeklyTasks.reduce((sum, item) => sum + item.count, 0);
  const maxCount = Math.max(1, ...weeklyTasks.map((item) => item.count));
  const hasCompletions = totalCompleted > 0;

  return (
    <>
      <header className="widget-header">
        <div className="widget-title-icon">
          {dragHandle}
          <TrendingUp size={16} aria-hidden="true" />
          <h2>Weekly progress</h2>
        </div>
        <span>{hasCompletions ? `${totalCompleted} completed` : 'This week'}</span>
      </header>
      <div className="widget-body">
        <p className="weekly-summary-subtitle">Tasks completed each day this week (Monday–Sunday).</p>
        {hasCompletions ? (
          <ul className="weekly-task-summary" aria-label="Monday through Sunday completed task counts">
            {weeklyTasks.map(({ date, count }) => {
              const isToday = date === todayKey;
              const dateObj = new Date(`${date}T12:00:00`);
              const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(dateObj);
              const fullDay = new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(dateObj);
              const percentage = Math.round((count / maxCount) * 100);
              return (
                <li key={date} className={isToday ? 'is-today' : undefined}>
                  <span>{shortDay}</span>
                  <div
                    className="weekly-count-track"
                    role="progressbar"
                    aria-label={`${fullDay} task completions`}
                    aria-valuemin={0}
                    aria-valuemax={maxCount}
                    aria-valuenow={count}
                  >
                    <i style={{ width: `${count ? Math.max(6, percentage) : 0}%` }} />
                  </div>
                  <b>{count}</b>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="widget-empty">
            <p>No tasks completed this week yet. That can change whenever it suits you.</p>
          </div>
        )}
        <Link to="/plan" className="widget-footer-link">
          View all tasks <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}
