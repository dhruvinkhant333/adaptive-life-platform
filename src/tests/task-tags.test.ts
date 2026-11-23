import { describe, expect, it } from 'vitest';
import { parseTaskTags } from '../utils/taskTags';

describe('parseTaskTags', () => {
  it('trims tags and ignores empty tokens from repeated or trailing commas', () => {
    expect(parseTaskTags('work, , deep focus,work,')).toEqual(['work', 'deep focus']);
  });

  it('returns an empty list for blank input', () => {
    expect(parseTaskTags(' , , ')).toEqual([]);
  });

  it('keeps schema validation for tags that exceed the supported length', () => {
    expect(() => parseTaskTags('x'.repeat(41))).toThrow();
  });
});
