import { useEffect, useState } from 'react';
import { toDateKey } from '../utils/dates';

const DATE_REFRESH_INTERVAL_MS = 60_000;

/**
 * Keeps the local calendar date current while the app remains open.
 * The visibility and focus handlers also catch date changes after a suspended tab resumes.
 */
export function useTodayKey(): string {
  const [todayKey, setTodayKey] = useState(() => toDateKey());

  useEffect(() => {
    const refreshToday = () => {
      const nextKey = toDateKey();
      setTodayKey((currentKey) => currentKey === nextKey ? currentKey : nextKey);
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshToday();
    };

    const intervalId = window.setInterval(refreshToday, DATE_REFRESH_INTERVAL_MS);
    window.addEventListener('focus', refreshToday);
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshToday);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);

  return todayKey;
}
