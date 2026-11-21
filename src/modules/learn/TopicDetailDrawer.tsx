import { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle,
  Clock,
  Edit2,
  FileText,
  Play,
  Plus,
  Star,
  Timer,
  X,
} from 'lucide-react';
import type {
  AcademicAssessment,
  FocusSession,
  NoteRecord,
  StudyPlanBlock,
  Subject,
  SyllabusTopic,
  TopicDifficulty,
  TopicMasteryState,
} from '../../data/schemas';
import { MasteryHistoryTimeline } from './MasteryHistoryTimeline';
import {
  getNextConfidence,
  formatConfidenceScore,
} from './confidenceInteractions';

interface TopicDetailDrawerProps {
  open: boolean;
  onClose(): void;
  topic: SyllabusTopic | null;
  subject: Subject | null;
  unitTitle?: string;
  notes: NoteRecord[];
  focusSessions: FocusSession[];
  studyBlocks?: StudyPlanBlock[];
  assessments?: AcademicAssessment[];
  onStartFocus(topic: SyllabusTopic): void;
  onScheduleStudy?(topic: SyllabusTopic): void;
  onConfidenceChange(topicId: string, confidence: number): Promise<void>;
  onMasteryStateChange(topicId: string, newState: TopicMasteryState): Promise<void>;
  onRequestMasteryEvidence(topic: SyllabusTopic): void;
  onCreateNote(topic: SyllabusTopic): void;
  onEditTopic(topic: SyllabusTopic): void;
}

const ALL_MASTERY_STATES: { state: TopicMasteryState; label: string }[] = [
  { state: 'not_started', label: 'Not Started' },
  { state: 'learning', label: 'Learning' },
  { state: 'practicing', label: 'Practicing' },
  { state: 'revision', label: 'Needs Revision' },
  { state: 'mastered', label: 'Mastered' },
];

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

export function TopicDetailDrawer({
  open,
  onClose,
  topic,
  subject,
  unitTitle,
  notes,
  focusSessions,
  studyBlocks = [],
  assessments = [],
  onStartFocus,
  onScheduleStudy,
  onConfidenceChange,
  onMasteryStateChange,
  onRequestMasteryEvidence,
  onCreateNote,
  onEditTopic,
}: TopicDetailDrawerProps) {
  const [updating, setUpdating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const triggerElement = document.activeElement as HTMLElement | null;
    const container = drawerRef.current;

    const focusable = container?.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (focusable && focusable.length > 0) {
      focusable[0]?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && container) {
        const focusableElements = container.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (!focusableElements.length) return;
        const first = focusableElements[0];
        const last = focusableElements[focusableElements.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      triggerElement?.focus();
    };
  }, [open, onClose]);

  if (!open || !topic) return null;

  // Filter notes linked directly to this topic
  const topicNotes = notes.filter((n) => n.topicId === topic.id);

  // Filter study blocks for this topic
  const topicStudyBlocks = studyBlocks.filter((b) => b.topicId === topic.id);

  // Filter assessments covering this topic
  const topicAssessments = assessments.filter((a) => a.topicIds.includes(topic.id));

  // Filter focus sessions completed for this topic
  const topicSessions = focusSessions.filter(
    (s) => s.topicId === topic.id && s.status === 'completed',
  );
  const totalMinutesStudied = Math.round(
    topicSessions.reduce((acc, s) => acc + (s.durationMs - s.pausedTotalMs) / 60000, 0),
  );

  const handleConfidenceClick = async (star: number) => {
    if (updating) return;
    const nextRating = getNextConfidence(topic.confidence, star);
    if (nextRating === topic.confidence) {
      return;
    }
    try {
      setUpdating(true);
      setErrorMessage(null);
      await onConfidenceChange(topic.id, nextRating);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update confidence');
    } finally {
      setUpdating(false);
    }
  };

  const handleStateClick = async (targetState: TopicMasteryState) => {
    if (updating || targetState === topic.masteryState) return;

    if (targetState === 'mastered') {
      if (topic.confidence < 4) {
        setErrorMessage(
          'Confidence rating of at least 4 (High or Very High) is required before recording mastery.',
        );
        return;
      }
      // Open the mastery evidence modal
      onRequestMasteryEvidence(topic);
      return;
    }

    try {
      setUpdating(true);
      setErrorMessage(null);
      await onMasteryStateChange(topic.id, targetState);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update mastery status');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="learn-drawer-overlay" onClick={onClose}>
      <aside
        ref={drawerRef}
        className="learn-drawer-container"
        role="dialog"
        aria-modal="true"
        aria-label={`Topic details: ${topic.title}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <header className="learn-drawer-header">
          <div className="learn-drawer-breadcrumb">
            {subject && (
              <span className="learn-drawer-subject" style={{ color: subject.color }}>
                {subject.code || subject.name}
              </span>
            )}
            {unitTitle && (
              <>
                <span className="crumb-slash">/</span>
                <span className="learn-drawer-unit">{unitTitle}</span>
              </>
            )}
          </div>
          <div className="learn-drawer-actions">
            <button
              type="button"
              className="icon-button"
              title="Edit topic details"
              aria-label="Edit topic details"
              onClick={() => onEditTopic(topic)}
            >
              <Edit2 size={16} />
            </button>
            <button
              type="button"
              className="icon-button"
              title="Close drawer"
              aria-label="Close drawer"
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {/* Drawer Content */}
        <div className="learn-drawer-body">
          {errorMessage && (
            <div className="error-banner" role="alert">
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Title and Metadata */}
          <section className="learn-drawer-hero">
            <h2 className="learn-drawer-title">{topic.title}</h2>
            <div className="learn-drawer-meta-pills">
              <span className={`learn-diff-badge diff-${topic.difficulty}`}>
                {formatDifficulty(topic.difficulty)}
              </span>
              <span className="learn-meta-pill">
                <Clock size={13} aria-hidden="true" />
                <span>{topic.estimatedMinutes} min estimated</span>
              </span>
              {topic.targetCompletionDate && (
                <span className="learn-meta-pill">
                  <Calendar size={13} aria-hidden="true" />
                  <span>Target: {topic.targetCompletionDate}</span>
                </span>
              )}
            </div>
          </section>

          {/* Quick Study Actions */}
          <section className="learn-drawer-actions-card">
            <button
              type="button"
              className="button primary learn-action-button"
              onClick={() => onStartFocus(topic)}
              aria-label="Start Focus (25m)"
            >
              <Play size={15} aria-hidden="true" />
              <span>Start Focus (25m)</span>
            </button>
            {onScheduleStudy && (
              <button
                type="button"
                className="button secondary learn-action-button"
                onClick={() => onScheduleStudy(topic)}
                aria-label="Schedule Study"
              >
                <Calendar size={15} aria-hidden="true" />
                <span>Schedule Study</span>
              </button>
            )}
            <button
              type="button"
              className="button secondary learn-action-button"
              onClick={() => onCreateNote(topic)}
              aria-label="New Note"
            >
              <Plus size={15} aria-hidden="true" />
              <span>New Note</span>
            </button>
          </section>

          {/* Mastery Status Selector */}
          <section className="learn-drawer-section">
            <h3 className="learn-section-heading">Mastery Status</h3>
            <div className="learn-mastery-selector" role="group" aria-label="Topic mastery progression">
              {ALL_MASTERY_STATES.map(({ state, label }) => {
                const isActive = topic.masteryState === state;
                return (
                  <button
                    key={state}
                    type="button"
                    className={`learn-state-btn ${isActive ? 'active' : ''} btn-${state}`}
                    onClick={() => void handleStateClick(state)}
                    disabled={updating}
                    aria-pressed={isActive}
                  >
                    {state === 'mastered' && <CheckCircle size={13} aria-hidden="true" />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {topic.masteryState !== 'mastered' && (
              <div className="learn-mastery-helper">
                <p>
                  To achieve <strong>Mastered</strong>, set confidence to 4+ and verify with a quiz
                  score or active recall attestation.
                </p>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => {
                    if (topic.confidence < 4) {
                      setErrorMessage('Confidence must be 4 or 5 to record mastery evidence.');
                      return;
                    }
                    onRequestMasteryEvidence(topic);
                  }}
                  aria-label="Demonstrate mastery with evidence"
                >
                  <Award size={14} aria-hidden="true" />
                  <span>Demonstrate Mastery</span>
                </button>
              </div>
            )}
          </section>

          {/* Confidence Rating */}
          <section className="learn-drawer-section">
            <div className="learn-confidence-header">
              <h3 className="learn-section-heading">Confidence Rating</h3>
              <span className={`learn-confidence-score ${topic.confidence === 0 ? 'unassessed' : ''}`}>
                {formatConfidenceScore(topic.confidence)}
              </span>
            </div>
            <div
              className="learn-confidence-stars-large"
              role="radiogroup"
              aria-label={topic.confidence === 0 ? 'Confidence rating: Unassessed' : `Confidence rating: ${topic.confidence} of 5`}
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  className={`learn-star-btn-lg ${star <= topic.confidence ? 'star-filled' : 'star-empty'}`}
                  onClick={() => void handleConfidenceClick(star)}
                  disabled={updating}
                  aria-label={`Set confidence to ${star} of 5`}
                >
                  <Star size={20} fill={star <= topic.confidence ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
            <p className="learn-helper-text">
              Lowering confidence below 4 on a mastered topic moves it to <strong>Needs Revision</strong> after confirmation.
            </p>
          </section>

          {/* Study Metrics */}
          <section className="learn-drawer-section">
            <h3 className="learn-section-heading">Study Time</h3>
            <div className="learn-stats-row">
              <div className="learn-stat-card">
                <Timer size={16} aria-hidden="true" />
                <div>
                  <strong>{totalMinutesStudied} min</strong>
                  <small>Total Time Studied</small>
                </div>
              </div>
              <div className="learn-stat-card">
                <BookOpen size={16} aria-hidden="true" />
                <div>
                  <strong>{topicSessions.length}</strong>
                  <small>Completed Sessions</small>
                </div>
              </div>
            </div>
          </section>

          {/* Connected Notes */}
          <section className="learn-drawer-section">
            <div className="learn-section-header-row">
              <h3 className="learn-section-heading">Study Notes ({topicNotes.length})</h3>
              <button
                type="button"
                className="button tertiary small"
                onClick={() => onCreateNote(topic)}
                aria-label="Add topic note"
              >
                <Plus size={13} aria-hidden="true" />
                <span>Add Note</span>
              </button>
            </div>
            {topicNotes.length === 0 ? (
              <div className="learn-empty-shelf">
                <FileText size={20} className="text-muted" aria-hidden="true" />
                <p>No notes connected to this topic yet.</p>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => onCreateNote(topic)}
                >
                  Create first note
                </button>
              </div>
            ) : (
              <ul className="learn-notes-list">
                {topicNotes.map((note) => (
                  <li key={note.id} className="learn-note-item">
                    <FileText size={15} aria-hidden="true" />
                    <div className="learn-note-info">
                      <strong className="learn-note-title">{note.title || 'Untitled Note'}</strong>
                      <small className="learn-note-date">
                        {new Date(note.updatedAt).toLocaleDateString()}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Planned Study Commitments */}
          {topicStudyBlocks.length > 0 && (
            <section className="learn-drawer-section">
              <div className="learn-section-header-row">
                <h3 className="learn-section-heading">Planned Study ({topicStudyBlocks.length})</h3>
                {onScheduleStudy && (
                  <button
                    type="button"
                    className="button tertiary small"
                    onClick={() => onScheduleStudy(topic)}
                    aria-label="Schedule study for topic"
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>Schedule</span>
                  </button>
                )}
              </div>
              <ul className="learn-notes-list">
                {topicStudyBlocks.map((block) => (
                  <li key={block.id} className="learn-note-item">
                    <Calendar size={15} aria-hidden="true" />
                    <div className="learn-note-info">
                      <strong className="learn-note-title">{block.title}</strong>
                      <small className="learn-note-date">
                        {block.date} · {block.plannedDurationMinutes}m planned · {block.status}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Assessments Covering This Topic */}
          {topicAssessments.length > 0 && (
            <section className="learn-drawer-section">
              <h3 className="learn-section-heading">Covered in Assessments ({topicAssessments.length})</h3>
              <ul className="learn-notes-list">
                {topicAssessments.map((a) => (
                  <li key={a.id} className="learn-note-item">
                    <Award size={15} aria-hidden="true" />
                    <div className="learn-note-info">
                      <strong className="learn-note-title">{a.title} ({a.type})</strong>
                      <small className="learn-note-date">
                        {a.date} · {a.weightage ? `${a.weightage}% grade` : 'Milestone'}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Mastery History Timeline */}
          <section className="learn-drawer-section">
            <MasteryHistoryTimeline history={topic.masteryHistory} />
          </section>
        </div>
      </aside>
    </div>
  );
}
