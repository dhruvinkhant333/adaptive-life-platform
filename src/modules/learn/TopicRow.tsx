import { useState, type MouseEvent } from 'react';
import { Award, CheckCircle, ChevronRight, Clock, Edit2, Play, Star, Trash2 } from 'lucide-react';
import type { SyllabusTopic, TopicDifficulty, TopicMasteryState } from '../../data/schemas';
import {
  getNextConfidence,
  formatConfidenceLabel,
  formatConfidenceAriaLabel,
} from './confidenceInteractions';

interface TopicRowProps {
  topic: SyllabusTopic;
  onSelect(topic: SyllabusTopic): void;
  onConfidenceChange(topicId: string, confidence: number): Promise<void>;
  onStartFocus(topic: SyllabusTopic): void;
  onEdit(topic: SyllabusTopic): void;
  onDelete(topicId: string): Promise<void>;
  onRequestMastery(topic: SyllabusTopic): void;
}

function formatDifficulty(diff: TopicDifficulty): string {
  switch (diff) {
    case 'easy':
      return 'Easy';
    case 'medium':
      return 'Medium';
    case 'hard':
      return 'Hard';
    default:
      return diff;
  }
}

function formatMasteryState(state: TopicMasteryState): string {
  switch (state) {
    case 'not_started':
      return 'Not Started';
    case 'learning':
      return 'Learning';
    case 'practicing':
      return 'Practicing';
    case 'revision':
      return 'Needs Revision';
    case 'mastered':
      return 'Mastered';
    default:
      return state;
  }
}

export function TopicRow({
  topic,
  onSelect,
  onConfidenceChange,
  onStartFocus,
  onEdit,
  onDelete,
  onRequestMastery,
}: TopicRowProps) {
  const [updatingConfidence, setUpdatingConfidence] = useState(false);

  const handleStarClick = async (e: MouseEvent, rating: number) => {
    e.stopPropagation();
    if (updatingConfidence) return;
    const nextRating = getNextConfidence(topic.confidence, rating);
    if (nextRating === topic.confidence) {
      // Re-clicking current rating preserves it (does not toggle to 0)
      return;
    }
    try {
      setUpdatingConfidence(true);
      await onConfidenceChange(topic.id, nextRating);
    } finally {
      setUpdatingConfidence(false);
    }
  };

  const isMastered = topic.masteryState === 'mastered';

  return (
    <div
      className={`learn-topic-row state-${topic.masteryState}`}
      role="group"
      aria-label={`Topic: ${topic.title}`}
      onClick={() => onSelect(topic)}
    >
      <div className="learn-topic-main">
        <div className="learn-topic-title-row">
          <button
            type="button"
            className="learn-topic-title-btn"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(topic);
            }}
            aria-label={`Open topic: ${topic.title}`}
          >
            {topic.title}
          </button>
          <span className={`learn-diff-badge diff-${topic.difficulty}`}>
            {formatDifficulty(topic.difficulty)}
          </span>
          <span className="learn-topic-est">
            <Clock size={12} aria-hidden="true" />
            <span>{topic.estimatedMinutes}m</span>
          </span>
          {topic.targetCompletionDate && (
            <span className="learn-topic-target-date">
              Due: {topic.targetCompletionDate}
            </span>
          )}
        </div>

        {/* Confidence star rating (0-5) */}
        <div
          className="learn-topic-confidence"
          role="group"
          aria-label={formatConfidenceAriaLabel(topic.title, topic.confidence)}
          onClick={(e) => e.stopPropagation()}
        >
          <span className="learn-confidence-label">Confidence:</span>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              className={`learn-star-btn ${star <= topic.confidence ? 'star-filled' : 'star-empty'}`}
              onClick={(e) => void handleStarClick(e, star)}
              disabled={updatingConfidence}
              aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
            >
              <Star size={14} aria-hidden="true" fill={star <= topic.confidence ? 'currentColor' : 'none'} />
            </button>
          ))}
          <span className={`learn-confidence-num ${topic.confidence === 0 ? 'unassessed' : ''}`}>
            {formatConfidenceLabel(topic.confidence)}
          </span>
        </div>
      </div>

      <div className="learn-topic-status-group" onClick={(e) => e.stopPropagation()}>
        {/* Mastery Status Badge */}
        <span className={`learn-mastery-badge badge-${topic.masteryState}`}>
          {isMastered && <CheckCircle size={13} aria-hidden="true" />}
          <span>{formatMasteryState(topic.masteryState)}</span>
        </span>

        {/* Quick Mastery Trigger if eligible & not yet mastered */}
        {!isMastered && (
          <button
            type="button"
            className="button secondary small learn-evidence-btn"
            title={topic.confidence >= 4 ? 'Record mastery evidence' : 'Requires confidence rating 4 or 5'}
            onClick={() => onRequestMastery(topic)}
            aria-label={`Record mastery for ${topic.title}`}
          >
            <Award size={13} aria-hidden="true" />
            <span>Demonstrate Mastery</span>
          </button>
        )}

        {/* Start Focus Timer Button */}
        <button
          type="button"
          className="button primary small learn-focus-btn"
          title={`Start focused study session for ${topic.title}`}
          onClick={() => onStartFocus(topic)}
          aria-label="Study"
        >
          <Play size={13} aria-hidden="true" />
          <span>Study</span>
        </button>

        {/* Edit and Delete action buttons */}
        <button
          type="button"
          className="icon-button small"
          title="Edit topic"
          onClick={() => onEdit(topic)}
          aria-label={`Edit ${topic.title}`}
        >
          <Edit2 size={14} />
        </button>
        <button
          type="button"
          className="icon-button small danger-hover"
          title="Delete topic"
          onClick={() => void onDelete(topic.id)}
          aria-label={`Delete ${topic.title}`}
        >
          <Trash2 size={14} />
        </button>
        <button
          type="button"
          className="icon-button small"
          title="Open topic details"
          onClick={() => onSelect(topic)}
          aria-label={`Open topic details for ${topic.title}`}
        >
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
