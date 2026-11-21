import { describe, expect, it } from 'vitest';
import {
  evaluateStudyBlockTiming,
  formatDurationAccounting,
  resolveStudyBlockDuration,
} from '../modules/learn/utils/studyBlockTiming';
import type { StudyPlanBlock } from '../data/schemas';

describe('Study Block Timing & Duration Accounting (Slice 3.4.1)', () => {
  const baseBlock: StudyPlanBlock = {
    id: 'block-1',
    subjectId: 'subj-1',
    topicId: 'top-1',
    assessmentId: null,
    title: 'Operating Systems Study',
    date: '2026-11-20',
    startTime: '14:00',
    endTime: '15:30',
    plannedDurationMinutes: 90,
    actualMinutes: 0,
    blockType: 'study',
    status: 'scheduled',
    schedulingMode: 'timed',
    timeZone: 'Asia/Kolkata',
    notes: '',
    completedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const today = '2026-11-20';

  describe('evaluateStudyBlockTiming (Correction 1 & Correction D)', () => {
    it('treats non-scheduled blocks as on_track and never overdue', () => {
      const completedBlock: StudyPlanBlock = {
        ...baseBlock,
        date: '2026-11-10', // 10 days ago
        status: 'completed',
        completedAt: 5000,
      };
      const result = evaluateStudyBlockTiming({ block: completedBlock, today });
      expect(result.classification).toBe('on_track');
      expect(result.isMissed).toBe(false);
      expect(result.isIndeterminate).toBe(false);
    });

    it('treats future commitments as on_track and never overdue', () => {
      const futureBlock: StudyPlanBlock = {
        ...baseBlock,
        date: '2026-11-25', // 5 days in future
      };
      const result = evaluateStudyBlockTiming({ block: futureBlock, today });
      expect(result.classification).toBe('on_track');
      expect(result.isMissed).toBe(false);
    });

    it('evaluates date_only commitments strictly against the local date boundary', () => {
      const pastDateOnly: StudyPlanBlock = {
        ...baseBlock,
        date: '2026-11-19', // Yesterday
        schedulingMode: 'date_only',
        startTime: null,
        endTime: null,
        timeZone: null,
      };
      const resultPast = evaluateStudyBlockTiming({ block: pastDateOnly, today });
      expect(resultPast.classification).toBe('overdue');
      expect(resultPast.isMissed).toBe(true);

      const todayDateOnly: StudyPlanBlock = {
        ...baseBlock,
        date: '2026-11-20', // Today
        schedulingMode: 'date_only',
        startTime: null,
        endTime: null,
        timeZone: null,
      };
      const resultToday = evaluateStudyBlockTiming({ block: todayDateOnly, today });
      expect(resultToday.classification).toBe('on_track');
      expect(resultToday.isMissed).toBe(false);
    });

    it('evaluates all_day commitments strictly against the local date boundary', () => {
      const pastAllDay: StudyPlanBlock = {
        ...baseBlock,
        date: '2026-11-18', // 2 days ago
        schedulingMode: 'all_day',
        startTime: null,
        endTime: null,
        timeZone: null,
      };
      const result = evaluateStudyBlockTiming({ block: pastAllDay, today });
      expect(result.classification).toBe('overdue');
      expect(result.isMissed).toBe(true);
    });

    it('Correction 1: returns unclassified_timing with isIndeterminate: true for legacy null-timezone timed records', () => {
      const legacyTimedBlock: StudyPlanBlock = {
        ...baseBlock,
        date: '2026-11-19', // Yesterday
        schedulingMode: 'timed',
        startTime: '10:00',
        endTime: '11:00',
        timeZone: null, // Legacy null timezone!
      };

      const result = evaluateStudyBlockTiming({ block: legacyTimedBlock, today });
      // Must NOT guess client timezone!
      expect(result.classification).toBe('unclassified_timing');
      expect(result.isMissed).toBe(false);
      expect(result.isIndeterminate).toBe(true);
      expect(result.reason).toContain('unknown timezone');
    });

    it('evaluates timed blocks with valid IANA timezone accurately against UTC instant', () => {
      // 14:00 to 15:30 on 2026-11-20 in Asia/Kolkata (UTC+5:30)
      // 15:30 IST is 10:00:00 UTC
      const timedBlock: StudyPlanBlock = {
        ...baseBlock,
        date: '2026-11-20',
        startTime: '14:00',
        endTime: '15:30',
        timeZone: 'Asia/Kolkata',
      };

      // Current instant is 09:30 UTC -> 15:00 IST (During session -> on_track)
      const duringResult = evaluateStudyBlockTiming({
        block: timedBlock,
        today,
        nowInstant: '2026-11-20T09:30:00Z',
      });
      expect(duringResult.classification).toBe('on_track');
      expect(duringResult.isMissed).toBe(false);

      // Current instant is 10:15 UTC -> 15:45 IST (After session -> overdue)
      const afterResult = evaluateStudyBlockTiming({
        block: timedBlock,
        today,
        nowInstant: '2026-11-20T10:15:00Z',
      });
      expect(afterResult.classification).toBe('overdue');
      expect(afterResult.isMissed).toBe(true);
    });
  });

  describe('resolveStudyBlockDuration & formatDurationAccounting (Correction 2)', () => {
    it('identifies unrecorded actual duration on scheduled blocks and does NOT claim zero', () => {
      const scheduledBlock = {
        plannedDurationMinutes: 45,
        actualMinutes: 0,
        status: 'scheduled',
      };
      const model = resolveStudyBlockDuration(scheduledBlock);
      expect(model.actualDurationKind).toBe('unrecorded');
      expect(model.actualDurationMinutes).toBeNull();
      expect(model.isRecorded).toBe(false);
      expect(model.displayActualLabel).toBe('Actual not recorded');

      expect(formatDurationAccounting(45, 0, 'scheduled', 'compact')).toBe('Unrecorded · 45m planned');
      expect(formatDurationAccounting(45, 0, 'scheduled', 'full')).toBe('Actual not recorded · 45m planned');
    });

    it('handles positive recorded actual duration truthfully', () => {
      const recordedBlock = {
        plannedDurationMinutes: 45,
        actualMinutes: 30,
        status: 'completed',
      };
      const model = resolveStudyBlockDuration(recordedBlock);
      expect(model.actualDurationKind).toBe('recorded_positive');
      expect(model.actualDurationMinutes).toBe(30);
      expect(model.isRecorded).toBe(true);

      expect(formatDurationAccounting(45, 30, 'completed')).toBe('30m actual · 45m planned');
    });

    it('distinguishes explicitly recorded zero actual duration', () => {
      const explicitZeroBlock = {
        plannedDurationMinutes: 45,
        actualMinutes: 0,
        status: 'cancelled',
        completedAt: 1000,
      };
      const model = resolveStudyBlockDuration(explicitZeroBlock);
      expect(model.actualDurationKind).toBe('recorded_zero');
      expect(model.actualDurationMinutes).toBe(0);
      expect(model.isRecorded).toBe(true);

      expect(formatDurationAccounting(45, 0, 'cancelled')).toBe('0m actual · 45m planned');
    });
  });
});
