import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Modal } from '../../components/dialogs/Modal';
import {
  calculateIntervalMinutes,
  validateWallTimeInTimeZone,
  type AcademicAssessment,
  type StudyPlanBlock,
  type StudyPlanBlockInput,
  type StudyPlanBlockSchedulingMode,
  type StudyPlanBlockType,
  type Subject,
  type SyllabusTopic,
} from '../../data/schemas';
import { repos } from '../../app/providers/services';

export interface StudyBlockDialogProps {
  open: boolean;
  onClose(): void;
  studyBlock?: StudyPlanBlock | null;
  subjects: Subject[];
  defaultSubjectId?: string;
  defaultTopicId?: string | null;
  defaultAssessmentId?: string | null;
  defaultDate?: string;
  defaultBlockType?: StudyPlanBlockType;
  defaultTitle?: string;
  onSubmit(input: StudyPlanBlockInput): Promise<void>;
}

const BLOCK_TYPES: { type: StudyPlanBlockType; label: string }[] = [
  { type: 'study', label: 'Conceptual Study' },
  { type: 'revision', label: 'Active Recall / Revision' },
  { type: 'assignment_work', label: 'Assignment Work' },
  { type: 'exam_prep', label: 'Exam Preparation' },
];

export function StudyBlockDialog({
  open,
  onClose,
  studyBlock,
  subjects,
  defaultSubjectId,
  defaultTopicId,
  defaultAssessmentId,
  defaultDate,
  defaultBlockType,
  defaultTitle,
  onSubmit,
}: StudyBlockDialogProps) {
  const formId = useId();
  const isEditing = Boolean(studyBlock);

  const [subjectId, setSubjectId] = useState<string>(
    studyBlock?.subjectId ?? defaultSubjectId ?? subjects[0]?.id ?? '',
  );
  const [topicId, setTopicId] = useState<string | null>(
    studyBlock?.topicId ?? defaultTopicId ?? null,
  );
  const [assessmentId, setAssessmentId] = useState<string | null>(
    studyBlock?.assessmentId ?? defaultAssessmentId ?? null,
  );
  const [title, setTitle] = useState(
    studyBlock?.title ?? defaultTitle ?? '',
  );
  const [blockType, setBlockType] = useState<StudyPlanBlockType>(
    studyBlock?.blockType ?? defaultBlockType ?? 'study',
  );
  const [date, setDate] = useState(
    studyBlock?.date ?? defaultDate ?? new Date().toISOString().slice(0, 10),
  );
  const [schedulingMode, setSchedulingMode] = useState<StudyPlanBlockSchedulingMode>(
    studyBlock?.schedulingMode ?? 'date_only',
  );
  const [startTime, setStartTime] = useState(studyBlock?.startTime ?? '14:00');
  const [endTime, setEndTime] = useState(studyBlock?.endTime ?? '15:30');
  const [timeZone, setTimeZone] = useState(
    studyBlock?.timeZone ?? (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'),
  );
  const [plannedDuration, setPlannedDuration] = useState<number>(
    studyBlock?.plannedDurationMinutes ?? 45,
  );
  const [status, setStatus] = useState<StudyPlanBlock['status']>(
    studyBlock?.status ?? 'scheduled',
  );
  const [notes, setNotes] = useState(studyBlock?.notes ?? '');

  const [availableTopics, setAvailableTopics] = useState<SyllabusTopic[]>([]);
  const [availableAssessments, setAvailableAssessments] = useState<AcademicAssessment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasInitializedRef = useRef(false);

  // Sync state on open
  useEffect(() => {
    if (open && !hasInitializedRef.current) {
      hasInitializedRef.current = true;
      const activeSubjectId = studyBlock?.subjectId ?? defaultSubjectId ?? subjects[0]?.id ?? '';
      setSubjectId(activeSubjectId);
      setTopicId(studyBlock?.topicId ?? defaultTopicId ?? null);
      setAssessmentId(studyBlock?.assessmentId ?? defaultAssessmentId ?? null);
      setTitle(studyBlock?.title ?? defaultTitle ?? '');
      setBlockType(studyBlock?.blockType ?? defaultBlockType ?? 'study');
      setDate(studyBlock?.date ?? defaultDate ?? new Date().toISOString().slice(0, 10));
      setSchedulingMode(studyBlock?.schedulingMode ?? 'date_only');
      setStartTime(studyBlock?.startTime ?? '14:00');
      setEndTime(studyBlock?.endTime ?? '15:30');
      setTimeZone(
        studyBlock?.timeZone ?? (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'),
      );
      setPlannedDuration(studyBlock?.plannedDurationMinutes ?? 45);
      setStatus(studyBlock?.status ?? 'scheduled');
      setNotes(studyBlock?.notes ?? '');
      setError(null);
    } else if (!open) {
      hasInitializedRef.current = false;
    }
  }, [open, studyBlock, defaultSubjectId, defaultTopicId, defaultAssessmentId, defaultDate, defaultBlockType, defaultTitle, subjects]);

  // Load subject topics and assessments
  useEffect(() => {
    let active = true;
    if (!subjectId) return;
    void (async () => {
      try {
        const [topics, assessments] = await Promise.all([
          repos.academic.listTopicsForSubject(subjectId),
          repos.academic.listAssessments(subjectId),
        ]);
        if (active) {
          setAvailableTopics(topics);
          setAvailableAssessments(assessments);
        }
      } catch {
        // error handled gracefully
      }
    })();
    return () => {
      active = false;
    };
  }, [subjectId]);

  // Dynamic interval calculation for timed mode
  const calculatedInterval = useMemo(() => {
    if (schedulingMode !== 'timed' || !startTime || !endTime) return null;
    if (endTime <= startTime) return null;
    return calculateIntervalMinutes(startTime, endTime);
  }, [schedulingMode, startTime, endTime]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Title is required');
      return;
    }
    if (!subjectId) {
      setError('Subject selection is required');
      return;
    }
    if (!date) {
      setError('Date is required');
      return;
    }

    let finalDuration = plannedDuration;
    if (schedulingMode === 'timed') {
      if (!startTime || !endTime) {
        setError('Start time and end time are required for timed blocks');
        return;
      }
      if (endTime <= startTime) {
        setError('End time must follow start time within the same day');
        return;
      }
      finalDuration = calculateIntervalMinutes(startTime, endTime);
      if (finalDuration < 5 || finalDuration > 480) {
        setError('Timed study duration must be between 5 and 480 minutes');
        return;
      }
      if (!timeZone || !timeZone.trim()) {
        setError('Valid IANA timezone identifier is required for timed blocks');
        return;
      }
      const startCheck = validateWallTimeInTimeZone(date, startTime, timeZone.trim());
      if (!startCheck.valid) {
        setError(startCheck.error ?? 'Invalid start time in timezone');
        return;
      }
      const endCheck = validateWallTimeInTimeZone(date, endTime, timeZone.trim());
      if (!endCheck.valid) {
        setError(endCheck.error ?? 'Invalid end time in timezone');
        return;
      }
    } else {
      if (plannedDuration < 5 || plannedDuration > 480) {
        setError('Planned duration must be between 5 and 480 minutes');
        return;
      }
    }

    try {
      setSubmitting(true);
      setError(null);
      await onSubmit({
        id: studyBlock?.id,
        subjectId,
        topicId: topicId || null,
        assessmentId: assessmentId || null,
        title: title.trim(),
        blockType,
        schedulingMode,
        date,
        startTime: schedulingMode === 'timed' ? startTime : null,
        endTime: schedulingMode === 'timed' ? endTime : null,
        timeZone: schedulingMode === 'timed' ? timeZone.trim() : null,
        plannedDurationMinutes: finalDuration,
        status,
        completionSource: status === 'completed'
          ? (studyBlock?.status === 'completed' && (studyBlock?.completionSource === 'focus' || studyBlock?.completionSource === 'legacy')
              ? studyBlock.completionSource
              : 'manual')
          : null,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save study plan block');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={isEditing ? 'Edit Study Commitment' : 'Schedule Study Commitment'}
      open={open}
      onClose={onClose}
    >
      <form id={formId} onSubmit={handleSubmit} className="learn-form study-block-dialog-form">
        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}

        <div className="form-group">
          <label htmlFor={`${formId}-title`}>
            Study Block Title <span className="required">*</span>
          </label>
          <input
            id={`${formId}-title`}
            type="text"
            className="input"
            placeholder="e.g. Review Dynamic Programming, Raft Implementation"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
            autoFocus
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor={`${formId}-subject`}>Subject</label>
            <select
              id={`${formId}-subject`}
              className="select"
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setTopicId(null);
                setAssessmentId(null);
              }}
              disabled={isEditing || (subjects.length === 1 && Boolean(defaultSubjectId))}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code ? `${s.code} · ` : ''}{s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor={`${formId}-blocktype`}>Study Purpose</label>
            <select
              id={`${formId}-blocktype`}
              className="select"
              value={blockType}
              onChange={(e) => setBlockType(e.target.value as StudyPlanBlockType)}
            >
              {BLOCK_TYPES.map(({ type: t, label }) => (
                <option key={t} value={t}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor={`${formId}-topic`}>Connected Topic (optional)</label>
            <select
              id={`${formId}-topic`}
              className="select"
              value={topicId ?? ''}
              onChange={(e) => setTopicId(e.target.value ? e.target.value : null)}
            >
              <option value="">(No specific topic)</option>
              {availableTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor={`${formId}-assessment`}>Connected Assessment (optional)</label>
            <select
              id={`${formId}-assessment`}
              className="select"
              value={assessmentId ?? ''}
              onChange={(e) => setAssessmentId(e.target.value ? e.target.value : null)}
            >
              <option value="">(No connected assessment)</option>
              {availableAssessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.type})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Scheduling Mode Selector */}
        <div className="form-section-box">
          <label className="section-label">Scheduling Mode</label>
          <div className="scheduling-mode-options" role="radiogroup" aria-label="Scheduling mode selection">
            <label className={`mode-card ${schedulingMode === 'date_only' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="schedulingMode"
                value="date_only"
                checked={schedulingMode === 'date_only'}
                onChange={() => {
                  setSchedulingMode('date_only');
                  if (plannedDuration === 480) setPlannedDuration(45);
                }}
              />
              <div className="mode-card-content">
                <strong>Anytime / Daily Intention</strong>
                <p>Flexible study amount on this date without reserving hours.</p>
              </div>
            </label>

            <label className={`mode-card ${schedulingMode === 'all_day' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="schedulingMode"
                value="all_day"
                checked={schedulingMode === 'all_day'}
                onChange={() => {
                  setSchedulingMode('all_day');
                  if (plannedDuration === 45) setPlannedDuration(480);
                }}
              />
              <div className="mode-card-content">
                <strong>All-Day Commitment</strong>
                <p>Full-day dedicated revision or study retreat.</p>
              </div>
            </label>

            <label className={`mode-card ${schedulingMode === 'timed' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="schedulingMode"
                value="timed"
                checked={schedulingMode === 'timed'}
                onChange={() => setSchedulingMode('timed')}
              />
              <div className="mode-card-content">
                <strong>Timed Reserved Slot</strong>
                <p>Reserved clock interval with start and end times.</p>
              </div>
            </label>
          </div>

          <div className="form-row mt-3">
            <div className="form-group">
              <label htmlFor={`${formId}-date`}>
                Scheduled Date <span className="required">*</span>
              </label>
              <input
                id={`${formId}-date`}
                type="date"
                className="input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>

            {schedulingMode !== 'timed' ? (
              <div className="form-group">
                <label htmlFor={`${formId}-duration`}>Planned Duration (minutes)</label>
                <input
                  id={`${formId}-duration`}
                  type="number"
                  className="input"
                  min="5"
                  max="480"
                  step="5"
                  value={plannedDuration}
                  onChange={(e) => setPlannedDuration(Number(e.target.value))}
                  required
                />
              </div>
            ) : (
              <div className="form-group">
                <label>Reserved Duration</label>
                <div className="duration-computed-badge">
                  {calculatedInterval !== null ? `${calculatedInterval} minutes` : 'Invalid interval'}
                </div>
              </div>
            )}
          </div>

          {schedulingMode === 'timed' && (
            <div className="timed-mode-fields">
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor={`${formId}-starttime`}>Start Time</label>
                  <input
                    id={`${formId}-starttime`}
                    type="time"
                    className="input"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor={`${formId}-endtime`}>End Time</label>
                  <input
                    id={`${formId}-endtime`}
                    type="time"
                    className="input"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor={`${formId}-timezone`}>Timezone (IANA)</label>
                <input
                  id={`${formId}-timezone`}
                  type="text"
                  className="input"
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  placeholder="e.g. America/New_York, Europe/London"
                  required
                />
              </div>
            </div>
          )}
        </div>

        <details className="alp-form-collapsible" open>
          <summary className="alp-form-collapsible-summary">
            <span>Additional Details (Status, Notes)</span>
            <ChevronDown size={14} />
          </summary>
          <div className="alp-form-collapsible-content">
            <div className="form-row">
              <div className="form-group">
                <label htmlFor={`${formId}-status`}>Status</label>
                <select
                  id={`${formId}-status`}
                  className="select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StudyPlanBlock['status'])}
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="partially_completed">Partially Completed</option>
                  <option value="missed">Missed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor={`${formId}-notes`}>Notes / Study Plan Goals (optional)</label>
              <textarea
                id={`${formId}-notes`}
                className="textarea"
                rows={2}
                placeholder="Key concepts to practice, problem numbers, review goals…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={1000}
              />
            </div>
          </div>
        </details>

        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={submitting}>
            {submitting ? 'Saving…' : isEditing ? 'Save Changes' : 'Schedule Commitment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
