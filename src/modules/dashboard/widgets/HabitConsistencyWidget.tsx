import type { ReactNode } from 'react';
import { Flame, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Habit, HabitLog, HabitSchedule } from '../../../data/schemas';
import { currentStreak, weeklyProgress } from '../../../utils/habits';
import { weekStartDateKey } from '../../../utils/dates';

interface HabitConsistencyWidgetProps {
  habits: readonly Habit[];
  schedules: readonly HabitSchedule[];
  logs: readonly HabitLog[];
  todayKey: string;
  dragHandle?: ReactNode;
}

export function HabitConsistencyWidget({
  habits,
  schedules,
  logs,
  todayKey,
  dragHandle,
}: HabitConsistencyWidgetProps) {
  const activeHabits = habits.filter((habit) => !habit.archived);
  const weekStart = weekStartDateKey(todayKey);

  return (
    <>
      <header className="widget-header">
        <div className="widget-title-icon">
          {dragHandle}
          <Flame size={16} aria-hidden="true" />
          <h2>Habit consistency</h2>
        </div>
        <span>{activeHabits.length} {activeHabits.length === 1 ? 'habit' : 'habits'}</span>
      </header>
      <div className="widget-body">
        <p className="weekly-summary-subtitle">Current streaks and weekly adherence across active habits.</p>
        {activeHabits.length > 0 ? (
          <ul className="habit-consistency-list" aria-label="Habit consistency overview">
            {activeHabits.slice(0, 5).map((habit) => {
              const streak = currentStreak(habit.id, logs as HabitLog[], todayKey);
              const progress = weeklyProgress(habit, logs as HabitLog[], weekStart, schedules, todayKey);
              const adherencePercent = Math.round(progress.ratio * 100);
              return (
                <li key={habit.id} className="habit-consistency-item">
                  <div className="habit-consistency-header">
                    <span className="habit-consistency-title">{habit.name}</span>
                    <span className={`habit-streak-badge ${streak > 0 ? 'has-streak' : ''}`}>
                      <Flame size={12} aria-hidden="true" />
                      {streak} {streak === 1 ? 'day streak' : 'days streak'}
                    </span>
                  </div>
                  <div
                    className="habit-adherence-track"
                    role="progressbar"
                    aria-label={`${habit.name} weekly adherence`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={adherencePercent}
                  >
                    <span style={{ width: `${adherencePercent}%` }} />
                  </div>
                  <div className="habit-consistency-meta">
                    <span>
                      {progress.done} of {progress.target} this week
                    </span>
                    <b>{adherencePercent}%</b>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="widget-empty">
            <p>No active habits. Create a habit to start building a consistent routine.</p>
          </div>
        )}
        <Link to="/habits" className="widget-footer-link">
          Manage habits <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}
