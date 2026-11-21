import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { Modal } from '../../components/dialogs/Modal';
import type { SyllabusUnit, SyllabusUnitInput } from '../../data/schemas';

interface SyllabusUnitDialogProps {
  open: boolean;
  onClose(): void;
  onSave(input: SyllabusUnitInput): Promise<void>;
  subjectId: string;
  defaultUnitNumber?: number;
  initialUnit?: SyllabusUnit | null;
}

export function SyllabusUnitDialog({
  open,
  onClose,
  onSave,
  subjectId,
  defaultUnitNumber,
  initialUnit,
}: SyllabusUnitDialogProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [weightage, setWeightage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialUnit) {
      setTitle(initialUnit.title);
      setDescription(initialUnit.description);
      setWeightage(initialUnit.weightage !== null ? String(initialUnit.weightage) : '');
    } else {
      setTitle('');
      setDescription('');
      setWeightage('');
    }
    setError(null);
  }, [initialUnit, open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Unit title is required.');
      return;
    }

    let parsedWeightage: number | null = null;
    if (weightage.trim()) {
      const num = Number(weightage.trim());
      if (isNaN(num) || num < 0 || num > 100) {
        setError('Weightage must be between 0 and 100%.');
        return;
      }
      parsedWeightage = num;
    }

    try {
      setSubmitting(true);
      await onSave({
        id: initialUnit?.id,
        subjectId,
        unitNumber: initialUnit?.unitNumber ?? defaultUnitNumber,
        title: title.trim(),
        description: description.trim(),
        weightage: parsedWeightage,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save syllabus unit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialUnit ? `Edit Unit ${initialUnit.unitNumber}` : 'Add Syllabus Unit'}
      className="unit-modal"
    >
      <form onSubmit={handleSubmit} className="dialog-form" noValidate>
        {error && (
          <div className="error-banner" role="alert" style={{ marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <div className="form-group">
          <label htmlFor="unit-title-input">
            <b>Unit Title</b>
          </label>
          <input
            id="unit-title-input"
            type="text"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Memory Virtualization & Paging"
            required
            autoFocus
          />
        </div>

        <details className="alp-form-collapsible" open>
          <summary className="alp-form-collapsible-summary">
            <span>Additional Details (Weightage, Objectives)</span>
            <ChevronDown size={14} />
          </summary>
          <div className="alp-form-collapsible-content">
            <div className="form-group">
              <label htmlFor="unit-weightage-input">
                <b>Exam Weightage (%)</b>
              </label>
              <input
                id="unit-weightage-input"
                type="number"
                min={0}
                max={100}
                className="input"
                placeholder="e.g. 25 (Optional)"
                value={weightage}
                onChange={(e) => setWeightage(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="unit-desc-input">
                <b>Description / Objectives</b>
              </label>
              <textarea
                id="unit-desc-input"
                className="input textarea"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key concepts, chapters covered, and primary learning outcomes..."
              />
            </div>
          </div>
        </details>

        <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px' }}>
          <button type="button" className="button secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={submitting}>
            {submitting ? 'Saving…' : initialUnit ? 'Save Changes' : 'Add Unit'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
