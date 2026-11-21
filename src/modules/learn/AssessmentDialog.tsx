import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Modal } from '../../components/dialogs/Modal';
import type {
  AcademicAssessment,
  AcademicAssessmentInput,
  AcademicAssessmentType,
  Subject,
  SyllabusTopic,
  SyllabusUnit,
} from '../../data/schemas';
import { repos } from '../../app/providers/services';

export interface AssessmentDialogProps {
  open: boolean;
  onClose(): void;
  assessment?: AcademicAssessment | null;
  subjects: Subject[];
  defaultSubjectId?: string;
  defaultDate?: string;
  units?: Array<SyllabusUnit & { topics: SyllabusTopic[] }>;
  onSubmit(input: AcademicAssessmentInput): Promise<void>;
}

const ASSESSMENT_TYPES: { type: AcademicAssessmentType; label: string }[] = [
  { type: 'exam', label: 'Examination' },
  { type: 'quiz', label: 'Quiz' },
  { type: 'assignment', label: 'Assignment' },
  { type: 'project', label: 'Project' },
  { type: 'presentation', label: 'Presentation' },
  { type: 'lab', label: 'Laboratory Practical' },
];

export function AssessmentDialog({
  open,
  onClose,
  assessment,
  subjects,
  defaultSubjectId,
  defaultDate,
  units: initialUnits,
  onSubmit,
}: AssessmentDialogProps) {
  const formId = useId();
  const isEditing = Boolean(assessment);

  const [subjectId, setSubjectId] = useState<string>(
    assessment?.subjectId ?? defaultSubjectId ?? subjects[0]?.id ?? '',
  );
  const [title, setTitle] = useState(assessment?.title ?? '');
  const [type, setType] = useState<AcademicAssessmentType>(assessment?.type ?? 'exam');
  const [date, setDate] = useState(
    assessment?.date ?? defaultDate ?? new Date().toISOString().slice(0, 10),
  );
  const [isTimed, setIsTimed] = useState(Boolean(assessment?.time));
  const [time, setTime] = useState(assessment?.time ?? '09:00');
  const [endTime, setEndTime] = useState(assessment?.endTime ?? '11:00');
  const [timeZone, setTimeZone] = useState(
    assessment?.timeZone ?? (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'),
  );
  const [location, setLocation] = useState(assessment?.location ?? '');
  const [weightage, setWeightage] = useState<string>(
    assessment?.weightage !== null && assessment?.weightage !== undefined ? String(assessment.weightage) : '',
  );
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>(assessment?.unitIds ?? []);
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>(assessment?.topicIds ?? []);
  const [status, setStatus] = useState<AcademicAssessment['status']>(assessment?.status ?? 'upcoming');
  const [score, setScore] = useState<string>(
    assessment?.score !== null && assessment?.score !== undefined ? String(assessment.score) : '',
  );
  const [maxScore, setMaxScore] = useState<string>(
    assessment?.maxScore !== null && assessment?.maxScore !== undefined ? String(assessment.maxScore) : '100',
  );
  const [description, setDescription] = useState(assessment?.description ?? '');

  const [availableUnits, setAvailableUnits] = useState<Array<SyllabusUnit & { topics: SyllabusTopic[] }>>(
    initialUnits ?? [],
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasInitializedRef = useRef(false);

  // Sync state when assessment or default values change
  useEffect(() => {
    if (open && !hasInitializedRef.current) {
      hasInitializedRef.current = true;
      setSubjectId(assessment?.subjectId ?? defaultSubjectId ?? subjects[0]?.id ?? '');
      setTitle(assessment?.title ?? '');
      setType(assessment?.type ?? 'exam');
      setDate(assessment?.date ?? defaultDate ?? new Date().toISOString().slice(0, 10));
      setIsTimed(Boolean(assessment?.time));
      setTime(assessment?.time ?? '09:00');
      setEndTime(assessment?.endTime ?? '11:00');
      setTimeZone(
        assessment?.timeZone ?? (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'),
      );
      setLocation(assessment?.location ?? '');
      setWeightage(
        assessment?.weightage !== null && assessment?.weightage !== undefined ? String(assessment.weightage) : '',
      );
      setSelectedUnitIds(assessment?.unitIds ?? []);
      setSelectedTopicIds(assessment?.topicIds ?? []);
      setStatus(assessment?.status ?? 'upcoming');
      setScore(
        assessment?.score !== null && assessment?.score !== undefined ? String(assessment.score) : '',
      );
      setMaxScore(
        assessment?.maxScore !== null && assessment?.maxScore !== undefined ? String(assessment.maxScore) : '100',
      );
      setDescription(assessment?.description ?? '');
      setError(null);
    } else if (!open) {
      hasInitializedRef.current = false;
    }
  }, [open, assessment, defaultSubjectId, defaultDate, subjects]);

  // Load syllabus units if not supplied or when subject changes
  useEffect(() => {
    let active = true;
    if (!subjectId) return;
    if (initialUnits && initialUnits.length > 0 && initialUnits[0].subjectId === subjectId) {
      setAvailableUnits(initialUnits);
      return;
    }
    void (async () => {
      try {
        const hierarchy = await repos.academic.getSubjectHierarchy(subjectId);
        if (active && hierarchy) {
          setAvailableUnits(hierarchy.units);
        }
      } catch {
        // syllabus load failed silently
      }
    })();
    return () => {
      active = false;
    };
  }, [subjectId, initialUnits]);

  const toggleUnit = (uId: string) => {
    setSelectedUnitIds((prev) =>
      prev.includes(uId) ? prev.filter((id) => id !== uId) : [...prev, uId],
    );
  };

  const toggleTopic = (tId: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(tId) ? prev.filter((id) => id !== tId) : [...prev, tId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Assessment title is required');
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
    if (isTimed) {
      if (!time || !endTime) {
        setError('Start time and end time are required for timed assessments');
        return;
      }
      if (endTime <= time) {
        setError('End time must follow start time');
        return;
      }
      if (!timeZone || !timeZone.trim()) {
        setError('Valid IANA timezone identifier is required for timed assessments');
        return;
      }
    }

    const parsedWeightage = weightage.trim() !== '' ? Number(weightage) : null;
    if (parsedWeightage !== null && (isNaN(parsedWeightage) || parsedWeightage < 0 || parsedWeightage > 100)) {
      setError('Weightage must be a number between 0% and 100%');
      return;
    }

    const parsedScore = score.trim() !== '' ? Number(score) : null;
    const parsedMaxScore = maxScore.trim() !== '' ? Number(maxScore) : null;
    if (parsedScore !== null && parsedMaxScore !== null && parsedScore > parsedMaxScore) {
      setError('Score cannot exceed maximum score');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await onSubmit({
        id: assessment?.id,
        subjectId,
        title: title.trim(),
        type,
        date,
        time: isTimed ? time : null,
        endTime: isTimed ? endTime : null,
        timeZone: isTimed ? timeZone.trim() : null,
        location: location.trim() ? location.trim() : null,
        weightage: parsedWeightage,
        unitIds: selectedUnitIds,
        topicIds: selectedTopicIds,
        status,
        score: parsedScore,
        maxScore: parsedMaxScore,
        description: description.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save academic assessment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={isEditing ? 'Edit Academic Assessment' : 'New Academic Assessment'}
      open={open}
      onClose={onClose}
    >
      <form id={formId} onSubmit={handleSubmit} className="learn-form assessment-dialog-form">
        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}

        <div className="form-group">
          <label htmlFor={`${formId}-title`}>
            Assessment Title <span className="required">*</span>
          </label>
          <input
            id={`${formId}-title`}
            type="text"
            className="input"
            placeholder="e.g. Midterm Examination, Final Project Presentation"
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
              onChange={(e) => setSubjectId(e.target.value)}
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
            <label htmlFor={`${formId}-type`}>Assessment Type</label>
            <select
              id={`${formId}-type`}
              className="select"
              value={type}
              onChange={(e) => setType(e.target.value as AcademicAssessmentType)}
            >
              {ASSESSMENT_TYPES.map(({ type: t, label }) => (
                <option key={t} value={t}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor={`${formId}-date`}>
              Date <span className="required">*</span>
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

          <div className="form-group">
            <label htmlFor={`${formId}-weightage`}>Grade Weightage (%)</label>
            <input
              id={`${formId}-weightage`}
              type="number"
              className="input"
              min="0"
              max="100"
              step="0.5"
              placeholder="e.g. 25"
              value={weightage}
              onChange={(e) => setWeightage(e.target.value)}
            />
          </div>
        </div>

        {/* Timed Scheduling Section */}
        <div className="form-section-box">
          <label className="checkbox-label timing-toggle">
            <input
              type="checkbox"
              checked={isTimed}
              onChange={(e) => setIsTimed(e.target.checked)}
            />
            <span>Timed assessment (scheduled clock interval)</span>
          </label>

          {isTimed && (
            <div className="timing-fields">
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor={`${formId}-time`}>Start Time</label>
                  <input
                    id={`${formId}-time`}
                    type="time"
                    className="input"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    required={isTimed}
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
                    required={isTimed}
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
                  required={isTimed}
                />
                <small className="help-text">
                  New timed assessments require a valid IANA timezone to prevent DST ambiguity.
                </small>
              </div>
            </div>
          )}
        </div>

        {/* Syllabus Coverage Selection */}
        {availableUnits.length > 0 && (
          <div className="form-section-box syllabus-coverage-section">
            <div className="section-title-row">
              <strong>Covered Syllabus Topics</strong>
              <small>{selectedTopicIds.length} topics selected</small>
            </div>
            <div className="syllabus-selection-tree">
              {availableUnits.map((u) => (
                <div key={u.id} className="unit-coverage-group">
                  <label className="checkbox-label unit-checkbox-header">
                    <input
                      type="checkbox"
                      checked={selectedUnitIds.includes(u.id)}
                      onChange={() => toggleUnit(u.id)}
                    />
                    <span>Unit {u.unitNumber}: {u.title}</span>
                  </label>
                  {u.topics.length > 0 && (
                    <div className="topic-coverage-list">
                      {u.topics.map((t) => (
                        <label key={t.id} className="checkbox-label topic-checkbox-item">
                          <input
                            type="checkbox"
                            checked={selectedTopicIds.includes(t.id)}
                            onChange={() => toggleTopic(t.id)}
                          />
                          <span>{t.title}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <details className="alp-form-collapsible" open>
          <summary className="alp-form-collapsible-summary">
            <span>Additional Details (Location, Scoring, Instructions)</span>
            <ChevronDown size={14} />
          </summary>
          <div className="alp-form-collapsible-content">
            <div className="form-group">
              <label htmlFor={`${formId}-location`}>Location / Venue (optional)</label>
              <input
                id={`${formId}-location`}
                type="text"
                className="input"
                placeholder="e.g. Hall 4B, Online Zoom, Lab 102"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={200}
              />
            </div>

            {/* Status and Scoring Section */}
            <div className="form-row">
              <div className="form-group">
                <label htmlFor={`${formId}-status`}>Status</label>
                <select
                  id={`${formId}-status`}
                  className="select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AcademicAssessment['status'])}
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="completed">Completed (Pending Grade)</option>
                  <option value="graded">Graded</option>
                </select>
              </div>

              {status === 'graded' && (
                <div className="form-row flex-1">
                  <div className="form-group">
                    <label htmlFor={`${formId}-score`}>Score Earned</label>
                    <input
                      id={`${formId}-score`}
                      type="number"
                      className="input"
                      min="0"
                      step="0.5"
                      value={score}
                      onChange={(e) => setScore(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor={`${formId}-maxscore`}>Max Score</label>
                    <input
                      id={`${formId}-maxscore`}
                      type="number"
                      className="input"
                      min="1"
                      step="0.5"
                      value={maxScore}
                      onChange={(e) => setMaxScore(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="form-group">
              <label htmlFor={`${formId}-desc`}>Description / Instructions (optional)</label>
              <textarea
                id={`${formId}-desc`}
                className="textarea"
                rows={2}
                placeholder="Important instructions, format details, permitted resources…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
              />
            </div>
          </div>
        </details>

        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={submitting}>
            {submitting ? 'Saving…' : isEditing ? 'Save Changes' : 'Create Assessment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
