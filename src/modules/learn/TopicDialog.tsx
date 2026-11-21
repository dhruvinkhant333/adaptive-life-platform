import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { Modal } from '../../components/dialogs/Modal';
import {
  TopicDifficultySchema,
  type SyllabusTopic,
  type SyllabusTopicInput,
  type TopicDifficulty,
} from '../../data/schemas';

interface TopicDialogProps {
  open: boolean;
  onClose(): void;
  onSave(input: SyllabusTopicInput): Promise<void>;
  unitId: string;
  subjectId: string;
  initialTopic?: SyllabusTopic | null;
}

export function TopicDialog({
  open,
  onClose,
  onSave,
  unitId,
  subjectId,
  initialTopic,
}: TopicDialogProps) {
  const [title, setTitle] = useState('');
  const [difficulty, setDifficulty] = useState<TopicDifficulty>('medium');
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [targetCompletionDate, setTargetCompletionDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialTopic) {
      setTitle(initialTopic.title);
      setDifficulty(initialTopic.difficulty);
      setEstimatedMinutes(initialTopic.estimatedMinutes);
      setTargetCompletionDate(initialTopic.targetCompletionDate ?? '');
    } else {
      setTitle('');
      setDifficulty('medium');
      setEstimatedMinutes(45);
      setTargetCompletionDate('');
    }
    setError(null);
  }, [initialTopic, open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Topic title is required.');
      return;
    }
    if (estimatedMinutes < 0 || estimatedMinutes > 1440) {
      setError('Estimated study time must be between 0 and 1440 minutes (24 hours).');
      return;
    }

    try {
      setSubmitting(true);
      await onSave({
        id: initialTopic?.id,
        unitId,
        subjectId,
        title: title.trim(),
        difficulty,
        estimatedMinutes,
        targetCompletionDate: targetCompletionDate.trim() ? targetCompletionDate.trim() : null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save syllabus topic.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialTopic ? 'Edit Topic' : 'Add Syllabus Topic'}
      className="topic-modal"
    >
      <form onSubmit={handleSubmit} className="dialog-form" noValidate>
        {error && (
          <div className="error-banner" role="alert" style={{ marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <div className="form-group">
          <label htmlFor="topic-title-input">
            <b>Topic Title / Concept</b>
          </label>
          <input
            id="topic-title-input"
            type="text"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Multi-level Page Tables & TLB Hit Rate"
            required
            autoFocus
          />
        </div>

        <details className="alp-form-collapsible" open>
          <summary className="alp-form-collapsible-summary">
            <span>Additional Details (Difficulty, Estimated Time, Target Date)</span>
            <ChevronDown size={14} />
          </summary>
          <div className="alp-form-collapsible-content">
            <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label htmlFor="topic-difficulty-select">
                  <b>Difficulty</b>
                </label>
                <select
                  id="topic-difficulty-select"
                  className="input select"
                  value={difficulty}
                  onChange={(e) => setDifficulty(TopicDifficultySchema.parse(e.target.value))}
                >
                  <option value="easy">Easy (Introductory)</option>
                  <option value="medium">Medium (Standard)</option>
                  <option value="hard">Hard (Advanced / Complex)</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="topic-minutes-input">
                  <b>Est. Study Time (Mins)</b>
                </label>
                <input
                  id="topic-minutes-input"
                  type="number"
                  min={0}
                  max={1440}
                  className="input"
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(Math.max(0, parseInt(e.target.value, 10) || 0))}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="topic-target-date-input">
                <b>Target Completion Date</b>
              </label>
              <input
                id="topic-target-date-input"
                type="date"
                className="input"
                value={targetCompletionDate}
                onChange={(e) => setTargetCompletionDate(e.target.value)}
              />
            </div>
          </div>
        </details>

        <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px' }}>
          <button type="button" className="button secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={submitting}>
            {submitting ? 'Saving…' : initialTopic ? 'Save Changes' : 'Add Topic'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
