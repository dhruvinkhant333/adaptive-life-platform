import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/dialogs/Modal';
import {
  GradingScaleSchema,
  STANDARD_LETTER_GRADES,
  type AcademicProfile,
  type AcademicProfileInput,
  type GradingScale,
} from '../../data/schemas';

interface AcademicProfileDialogProps {
  open: boolean;
  onClose(): void;
  onSave(input: AcademicProfileInput): Promise<void>;
  initialProfile?: AcademicProfile | null;
}

export function AcademicProfileDialog({
  open,
  onClose,
  onSave,
  initialProfile,
}: AcademicProfileDialogProps) {
  const [institution, setInstitution] = useState('');
  const [degree, setDegree] = useState('');
  const [currentSemester, setCurrentSemester] = useState(1);
  const [totalSemesters, setTotalSemesters] = useState(8);
  const [gradingScale, setGradingScale] = useState<GradingScale>('gpa_10');
  const [targetGpa, setTargetGpa] = useState<string>('');
  const [targetGrade, setTargetGrade] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialProfile) {
      setInstitution(initialProfile.institution);
      setDegree(initialProfile.degree);
      setCurrentSemester(initialProfile.currentSemester);
      setTotalSemesters(initialProfile.totalSemesters);
      setGradingScale(initialProfile.gradingScale);
      setTargetGpa(initialProfile.targetGpa !== null ? String(initialProfile.targetGpa) : '');
      setTargetGrade(initialProfile.targetGrade ?? '');
    } else {
      setInstitution('');
      setDegree('');
      setCurrentSemester(1);
      setTotalSemesters(8);
      setGradingScale('gpa_10');
      setTargetGpa('');
      setTargetGrade('');
    }
    setError(null);
  }, [initialProfile, open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!degree.trim()) {
      setError('Degree or program name is required.');
      return;
    }
    if (!institution.trim()) {
      setError('Institution name is required.');
      return;
    }
    if (currentSemester > totalSemesters) {
      setError('Current semester cannot exceed total semesters.');
      return;
    }

    let parsedTargetGpa: number | null = null;
    if (targetGpa.trim()) {
      const num = Number(targetGpa.trim());
      if (isNaN(num) || num < 0) {
        setError('Target GPA must be a positive number.');
        return;
      }
      if (gradingScale === 'gpa_4' && num > 4.0) {
        setError('Target GPA cannot exceed 4.0 for a 4.0 scale.');
        return;
      }
      if (gradingScale === 'gpa_10' && num > 10.0) {
        setError('Target GPA cannot exceed 10.0 for a 10.0 scale.');
        return;
      }
      if (gradingScale === 'percentage' && num > 100.0) {
        setError('Target Percentage cannot exceed 100%.');
        return;
      }
      parsedTargetGpa = num;
    }

    const parsedTargetGrade = gradingScale === 'letter' && targetGrade.trim() ? targetGrade.trim() : null;

    try {
      setSubmitting(true);
      await onSave({
        id: initialProfile?.id,
        institution: institution.trim(),
        degree: degree.trim(),
        currentSemester,
        totalSemesters,
        gradingScale,
        targetGpa: parsedTargetGpa,
        targetGrade: parsedTargetGrade,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save academic profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialProfile ? 'Edit Academic Profile' : 'Set Up Academic Profile'}
      className="academic-profile-modal"
    >
      <form onSubmit={handleSubmit} className="dialog-form" noValidate>
        {error && (
          <div className="error-banner" role="alert" style={{ marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <div className="form-group">
          <label htmlFor="academic-degree-input">
            <b>Degree / Program Name</b>
          </label>
          <input
            id="academic-degree-input"
            type="text"
            className="input"
            value={degree}
            onChange={(e) => setDegree(e.target.value)}
            placeholder="e.g. B.S. Computer Science"
            required
            autoFocus
          />
        </div>

        <div className="form-group">
          <label htmlFor="academic-institution-input">
            <b>Institution / University</b>
          </label>
          <input
            id="academic-institution-input"
            type="text"
            className="input"
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
            placeholder="e.g. Stanford University"
            required
          />
        </div>

        <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-group">
            <label htmlFor="academic-curr-sem-input">
              <b>Current Semester</b>
            </label>
            <input
              id="academic-curr-sem-input"
              type="number"
              min={1}
              max={20}
              className="input"
              value={currentSemester}
              onChange={(e) => setCurrentSemester(Math.max(1, parseInt(e.target.value, 10) || 1))}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="academic-total-sem-input">
              <b>Total Semesters</b>
            </label>
            <input
              id="academic-total-sem-input"
              type="number"
              min={1}
              max={20}
              className="input"
              value={totalSemesters}
              onChange={(e) => setTotalSemesters(Math.max(1, parseInt(e.target.value, 10) || 1))}
              required
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="academic-scale-select">
            <b>Grading Scale</b>
          </label>
          <select
            id="academic-scale-select"
            className="input select"
            value={gradingScale}
            onChange={(e) => setGradingScale(GradingScaleSchema.parse(e.target.value))}
          >
            <option value="gpa_10">10.0 Scale (e.g. India, Europe CGPA)</option>
            <option value="gpa_4">4.0 Scale (e.g. US, Canada GPA)</option>
            <option value="percentage">Percentage (0–100%)</option>
            <option value="letter">Letter Grading / Honours Classification</option>
          </select>
        </div>

        {gradingScale === 'letter' ? (
          <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group">
              <label htmlFor="academic-target-grade-select">
                <b>Target Letter Grade</b>
              </label>
              <select
                id="academic-target-grade-select"
                className="input select"
                value={targetGrade}
                onChange={(e) => setTargetGrade(e.target.value)}
              >
                <option value="">None / Not set</option>
                {STANDARD_LETTER_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="academic-target-gpa-input">
                <b>Optional Numeric GPA</b>
              </label>
              <input
                id="academic-target-gpa-input"
                type="number"
                step="0.01"
                min="0"
                className="input"
                placeholder="Optional"
                value={targetGpa}
                onChange={(e) => setTargetGpa(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="form-group">
            <label htmlFor="academic-target-gpa-input">
              <b>Target {gradingScale === 'percentage' ? 'Percentage (%)' : 'GPA'}</b>
            </label>
            <input
              id="academic-target-gpa-input"
              type="number"
              step={gradingScale === 'percentage' ? '1' : '0.01'}
              min="0"
              max={gradingScale === 'percentage' ? 100 : gradingScale === 'gpa_4' ? 4 : 10}
              className="input"
              placeholder={gradingScale === 'percentage' ? 'e.g. 85' : gradingScale === 'gpa_4' ? 'e.g. 3.8' : 'e.g. 9.2'}
              value={targetGpa}
              onChange={(e) => setTargetGpa(e.target.value)}
            />
          </div>
        )}

        <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px' }}>
          <button type="button" className="button secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={submitting}>
            {submitting ? 'Saving…' : initialProfile ? 'Save Changes' : 'Complete Setup'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
