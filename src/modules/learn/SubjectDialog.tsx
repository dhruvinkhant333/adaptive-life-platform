import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { Modal } from '../../components/dialogs/Modal';
import {
  SubjectStatusSchema,
  type Subject,
  type SubjectInput,
  type SubjectStatus,
} from '../../data/schemas';

interface SubjectDialogProps {
  open: boolean;
  onClose(): void;
  onSave(input: SubjectInput): Promise<void>;
  profileId: string;
  defaultSemester?: number;
  initialSubject?: Subject | null;
}

const PRESET_COLORS = [
  '#3B82F6', // Blue
  '#10B981', // Emerald
  '#8B5CF6', // Purple
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#EF4444', // Red
  '#6366F1', // Indigo
];

export function SubjectDialog({
  open,
  onClose,
  onSave,
  profileId,
  defaultSemester = 1,
  initialSubject,
}: SubjectDialogProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [credits, setCredits] = useState(3);
  const [semester, setSemester] = useState(defaultSemester);
  const [color, setColor] = useState('#3B82F6');
  const [status, setStatus] = useState<SubjectStatus>('active');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialSubject) {
      setName(initialSubject.name);
      setCode(initialSubject.code);
      setCredits(initialSubject.credits);
      setSemester(initialSubject.semester);
      setColor(initialSubject.color);
      setStatus(initialSubject.status);
    } else {
      setName('');
      setCode('');
      setCredits(3);
      setSemester(defaultSemester);
      setColor('#3B82F6');
      setStatus('active');
    }
    setError(null);
  }, [initialSubject, defaultSemester, open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Subject name is required.');
      return;
    }
    if (credits < 0 || credits > 60) {
      setError('Credits must be between 0 and 60.');
      return;
    }

    try {
      setSubmitting(true);
      await onSave({
        id: initialSubject?.id,
        profileId,
        name: name.trim(),
        code: code.trim().toUpperCase(),
        credits,
        semester,
        color,
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save subject.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialSubject ? 'Edit Subject' : 'Add New Subject'}
      className="subject-modal"
    >
      <form onSubmit={handleSubmit} className="dialog-form" noValidate>
        {error && (
          <div className="error-banner" role="alert" style={{ marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <div className="form-group">
          <label htmlFor="subject-name-input">
            <b>Subject Name</b>
          </label>
          <input
            id="subject-name-input"
            type="text"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Distributed Systems"
            required
            autoFocus
          />
        </div>

        <div className="form-group">
          <label>
            <b>Color Tag</b>
          </label>
          <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
            {PRESET_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  background: hex,
                  border: color === hex ? '3px solid var(--fg)' : '2px solid transparent',
                  cursor: 'pointer',
                  outline: 'none',
                  transition: 'transform 0.1s',
                  transform: color === hex ? 'scale(1.15)' : 'scale(1)',
                }}
                aria-label={`Select color ${hex}`}
              />
            ))}
          </div>
        </div>

        <details className="alp-form-collapsible" open>
          <summary className="alp-form-collapsible-summary">
            <span>Additional Details (Code, Credits, Semester)</span>
            <ChevronDown size={14} />
          </summary>
          <div className="alp-form-collapsible-content">
            <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label htmlFor="subject-code-input">
                  <b>Course Code</b>
                </label>
                <input
                  id="subject-code-input"
                  type="text"
                  className="input"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. CS451"
                />
              </div>

              <div className="form-group">
                <label htmlFor="subject-credits-input">
                  <b>Credits</b>
                </label>
                <input
                  id="subject-credits-input"
                  type="number"
                  min={0}
                  max={60}
                  className="input"
                  value={credits}
                  onChange={(e) => setCredits(Math.max(0, parseInt(e.target.value, 10) || 0))}
                />
              </div>
            </div>

            <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label htmlFor="subject-semester-input">
                  <b>Semester</b>
                </label>
                <input
                  id="subject-semester-input"
                  type="number"
                  min={1}
                  max={20}
                  className="input"
                  value={semester}
                  onChange={(e) => setSemester(Math.max(1, parseInt(e.target.value, 10) || 1))}
                />
              </div>

              <div className="form-group">
                <label htmlFor="subject-status-select">
                  <b>Status</b>
                </label>
                <select
                  id="subject-status-select"
                  className="input select"
                  value={status}
                  onChange={(e) => setStatus(SubjectStatusSchema.parse(e.target.value))}
                >
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="dropped">Dropped</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
          </div>
        </details>

        <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px' }}>
          <button type="button" className="button secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={submitting}>
            {submitting ? 'Saving…' : initialSubject ? 'Save Changes' : 'Add Subject'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
