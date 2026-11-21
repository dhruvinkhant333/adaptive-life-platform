import { describe, expect, it } from 'vitest';
import {
  deriveWorkloadTotals,
  formatMinutesToHours,
} from '../modules/learn/utils/workloadEngine';
import type { StudyPlanBlock } from '../data/schemas';

describe('Workload Calculation Engine (Slice 3.4.1)', () => {
  it('formats minutes to readable human strings accurately', () => {
    expect(formatMinutesToHours(0)).toBe('0m');
    expect(formatMinutesToHours(-10)).toBe('0m');
    expect(formatMinutesToHours(30)).toBe('30m');
    expect(formatMinutesToHours(60)).toBe('1h');
    expect(formatMinutesToHours(90)).toBe('1h 30m');
    expect(formatMinutesToHours(165)).toBe('2h 45m');
    expect(formatMinutesToHours(240)).toBe('4h');
  });

  it('aggregates timed blocks based on interval duration and date-only blocks', () => {
    const blocks: StudyPlanBlock[] = [
      // Timed: 14:00 to 15:30 -> 90 minutes
      {
        id: 'block-timed-1',
        subjectId: 'subj-1',
        topicId: 'top-1',
        assessmentId: null,
        title: 'Timed Study Block 1',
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
      },
      // Timed: 16:00 to 17:00 -> 60 minutes
      {
        id: 'block-timed-2',
        subjectId: 'subj-1',
        topicId: 'top-2',
        assessmentId: null,
        title: 'Timed Study Block 2',
        date: '2026-11-20',
        startTime: '16:00',
        endTime: '17:00',
        plannedDurationMinutes: 60,
        actualMinutes: 0,
        blockType: 'study',
        status: 'scheduled',
        schedulingMode: 'timed',
        timeZone: 'Asia/Kolkata',
        notes: '',
        completedAt: null,
        createdAt: 1000,
        updatedAt: 1000,
      },
      // Date-only: 45 minutes
      {
        id: 'block-date-only',
        subjectId: 'subj-2',
        topicId: null,
        assessmentId: null,
        title: 'Flexible Date Intention',
        date: '2026-11-20',
        startTime: null,
        endTime: null,
        plannedDurationMinutes: 45,
        actualMinutes: 0,
        blockType: 'study',
        status: 'scheduled',
        schedulingMode: 'date_only',
        timeZone: null,
        notes: '',
        completedAt: null,
        createdAt: 1000,
        updatedAt: 1000,
      },
      // Different date: should be ignored!
      {
        id: 'block-other-day',
        subjectId: 'subj-1',
        topicId: null,
        assessmentId: null,
        title: 'Tomorrow Session',
        date: '2026-11-21',
        startTime: '10:00',
        endTime: '11:00',
        plannedDurationMinutes: 60,
        actualMinutes: 0,
        blockType: 'study',
        status: 'scheduled',
        schedulingMode: 'timed',
        timeZone: 'Asia/Kolkata',
        notes: '',
        completedAt: null,
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];

    const result = deriveWorkloadTotals({
      studyBlocks: blocks,
      date: '2026-11-20',
    });

    expect(result.sessionCount).toBe(3);
    expect(result.timedMinutes).toBe(150); // 90 + 60
    expect(result.flexibleMinutes).toBe(45);
    expect(result.totalPlannedMinutes).toBe(195); // 150 + 45
    expect(result.unknownDurationCount).toBe(0);
    expect(result.formattedDuration).toBe('3h 15m');
  });

  it('treats all-day commitments as discrete events without inventing minutes', () => {
    const blocks: StudyPlanBlock[] = [
      {
        id: 'block-all-day',
        subjectId: 'subj-1',
        topicId: null,
        assessmentId: null,
        title: 'Hackathon / Full-Day Revision',
        date: '2026-11-20',
        startTime: null,
        endTime: null,
        plannedDurationMinutes: 45, // Schema default
        actualMinutes: 0,
        blockType: 'revision',
        status: 'scheduled',
        schedulingMode: 'all_day',
        timeZone: null,
        notes: '',
        completedAt: null,
        createdAt: 1000,
        updatedAt: 1000,
      },
      {
        id: 'block-timed',
        subjectId: 'subj-1',
        topicId: null,
        assessmentId: null,
        title: 'Morning Prep',
        date: '2026-11-20',
        startTime: '08:00',
        endTime: '09:00',
        plannedDurationMinutes: 60,
        actualMinutes: 0,
        blockType: 'study',
        status: 'scheduled',
        schedulingMode: 'timed',
        timeZone: 'UTC',
        notes: '',
        completedAt: null,
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];

    const result = deriveWorkloadTotals({
      studyBlocks: blocks,
      date: '2026-11-20',
    });

    // All-day block must NOT add 480 or 1440 minutes!
    expect(result.sessionCount).toBe(2);
    expect(result.totalPlannedMinutes).toBe(60); // only the 60m timed block
    expect(result.unknownDurationCount).toBe(1); // 1 all-day block tracked as unquantified
    expect(result.formattedDuration).toBe('1h');
  });

  it('strictly excludes cancelled study blocks from workload totals', () => {
    const blocks: StudyPlanBlock[] = [
      {
        id: 'block-cancelled',
        subjectId: 'subj-1',
        topicId: null,
        assessmentId: null,
        title: 'Cancelled Session',
        date: '2026-11-20',
        startTime: '10:00',
        endTime: '12:00',
        plannedDurationMinutes: 120,
        actualMinutes: 0,
        blockType: 'study',
        status: 'cancelled',
        schedulingMode: 'timed',
        timeZone: 'UTC',
        notes: '',
        completedAt: null,
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];

    const result = deriveWorkloadTotals({
      studyBlocks: blocks,
      date: '2026-11-20',
    });

    expect(result.sessionCount).toBe(0);
    expect(result.totalPlannedMinutes).toBe(0);
    expect(result.formattedDuration).toBe('0m');
  });
});
