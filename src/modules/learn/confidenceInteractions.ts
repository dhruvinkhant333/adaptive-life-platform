import type { SyllabusTopic } from '../../data/schemas';

/**
 * Computes the next confidence rating when a user clicks a star rating.
 * In Slice 2.1:
 * - Clicking the currently active star keeps the rating unchanged (no toggle to 0).
 * - Clicking a different star returns that star's rating (1..5).
 */
export function getNextConfidence(currentConfidence: number, clickedStar: number): number {
  if (currentConfidence === clickedStar) {
    return currentConfidence;
  }
  return clickedStar;
}

/**
 * Returns true if changing a topic's confidence to targetConfidence
 * would trigger an anti-vanity regression from 'mastered' to 'revision'.
 */
export function isMasteryRegression(topic: SyllabusTopic, targetConfidence: number): boolean {
  return topic.masteryState === 'mastered' && targetConfidence < 4;
}

/**
 * Formats confidence for user-facing numeric labels in compact rows.
 * When confidence is 0, returns 'Unassessed'.
 * When confidence is 1..5, returns '(X/5)'.
 */
export function formatConfidenceLabel(confidence: number): string {
  if (confidence === 0) {
    return 'Unassessed';
  }
  return `(${confidence}/5)`;
}

/**
 * Formats confidence for score headings (e.g. in detail drawer).
 * When confidence is 0, returns 'Unassessed'.
 * When confidence is 1..5, returns 'X / 5'.
 */
export function formatConfidenceScore(confidence: number): string {
  if (confidence === 0) {
    return 'Unassessed';
  }
  return `${confidence} / 5`;
}

/**
 * Accessible description for the confidence rating group.
 */
export function formatConfidenceAriaLabel(topicTitle: string, confidence: number): string {
  if (confidence === 0) {
    return `Confidence rating for ${topicTitle}: Unassessed`;
  }
  return `Confidence rating for ${topicTitle}: ${confidence} of 5 stars`;
}
