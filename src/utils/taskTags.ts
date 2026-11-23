import { TaskTagsSchema } from '../data/schemas';

/** Parses comma-separated task tags without treating empty separators as invalid tags. */
export function parseTaskTags(input: string): string[] {
  return TaskTagsSchema.parse(input.split(',').map((tag) => tag.trim()).filter(Boolean));
}
