import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/dialogs/Modal';
import {
  GradingScaleSchema,
  STANDARD_LETTER_GRADES,
  type AcademicProfile,
  type AcademicProfileInput,
  type GradingScale,
} from '../../data/schemas';
import { getLearningTerms, type LearningPersona } from './utils/learningContext';

interface AcademicProfileDialogProps {
  open: boolean;
  onClose(): void;
  onSave(input: AcademicProfileInput): Promise<void>;
  initialProfile?: AcademicProfile | null;
}

interface TrackProfileCacheEntry {
  institution: string;
  degree: string;
  currentSemester?: number;
  totalSemesters?: number;
  gradingScale?: GradingScale;
  targetGpa?: string;
  targetGrade?: string;
}

type TrackProfileCache = Partial<Record<LearningPersona, TrackProfileCacheEntry>>;

const CACHE_STORAGE_KEY = 'alp_profile_track_cache';

function readTrackCache(): TrackProfileCache {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage?.getItem(CACHE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TrackProfileCache) : {};
  } catch {
    return {};
  }
}

function writeTrackCache(cache: TrackProfileCache): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(CACHE_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // ignore
  }
}

export function AcademicProfileDialog({
  open,
  onClose,
  onSave,
  initialProfile,
}: AcademicProfileDialogProps) {
  const [institution, setInstitution] = useState('');
  const [degree, setDegree] = useState('');
  const [track, setTrack] = useState<LearningPersona>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage?.getItem('alp_learning_track') as LearningPersona;
        if (stored && ['student', 'professional', 'vocational', 'self_directed'].includes(stored)) {
          return stored;
        }
      } catch {
        // ignore
      }
    }
    return 'student';
  });
  const [currentSemester, setCurrentSemester] = useState(1);
  const [totalSemesters, setTotalSemesters] = useState(8);
  const [gradingScale, setGradingScale] = useState<GradingScale>('gpa_10');
  const [targetGpa, setTargetGpa] = useState<string>('');
  const [targetGrade, setTargetGrade] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const terms = getLearningTerms(track);
  const isAcademic = track === 'student';

  useEffect(() => {
    if (!open) return;
    const activeTrack = (() => {
      if (typeof window !== 'undefined') {
        try {
          const stored = window.localStorage?.getItem('alp_learning_track') as LearningPersona;
          if (stored && ['student', 'professional', 'vocational', 'self_directed'].includes(stored)) {
            return stored;
          }
        } catch {
          // ignore
        }
      }
      return 'student';
    })();
    setTrack(activeTrack);

    const cache = readTrackCache();

    // Prime student cache if initialProfile exists with real academic data
    if (initialProfile) {
      if (!cache['student'] && initialProfile.totalSemesters >= 1) {
        cache['student'] = {
          institution: initialProfile.institution,
          degree: initialProfile.degree,
          currentSemester: initialProfile.currentSemester,
          totalSemesters: initialProfile.totalSemesters,
          gradingScale: initialProfile.gradingScale,
          targetGpa: initialProfile.targetGpa !== null ? String(initialProfile.targetGpa) : '',
          targetGrade: initialProfile.targetGrade ?? '',
        };
        writeTrackCache(cache);
      }
      if (activeTrack !== 'student' && !cache[activeTrack]) {
        cache[activeTrack] = {
          institution: initialProfile.institution,
          degree: initialProfile.degree,
        };
        writeTrackCache(cache);
      }
    }

    if (activeTrack === 'student') {
      const sData = cache['student'];
      setInstitution(sData?.institution ?? initialProfile?.institution ?? '');
      setDegree(sData?.degree ?? initialProfile?.degree ?? '');
      setCurrentSemester(sData?.currentSemester ?? initialProfile?.currentSemester ?? 1);
      setTotalSemesters(sData?.totalSemesters ?? initialProfile?.totalSemesters ?? 8);
      setGradingScale(sData?.gradingScale ?? initialProfile?.gradingScale ?? 'gpa_10');
      setTargetGpa(sData?.targetGpa ?? (initialProfile?.targetGpa !== null && initialProfile?.targetGpa !== undefined ? String(initialProfile.targetGpa) : ''));
      setTargetGrade(sData?.targetGrade ?? initialProfile?.targetGrade ?? '');
    } else {
      const tData = cache[activeTrack];
      setInstitution(tData?.institution ?? (initialProfile ? initialProfile.institution : ''));
      setDegree(tData?.degree ?? (initialProfile ? initialProfile.degree : ''));
    }

    setError(null);
  }, [initialProfile, open]);

  const handleTrackChange = (newTrack: LearningPersona) => {
    // Snapshot active inputs into cache for current track
    const cache = readTrackCache();
    cache[track] = {
      institution,
      degree,
      ...(track === 'student'
        ? {
            currentSemester,
            totalSemesters,
            gradingScale,
            targetGpa,
            targetGrade,
          }
        : {}),
    };
    writeTrackCache(cache);
    setTrack(newTrack);

    // Hydrate inputs for newTrack
    const nextData = cache[newTrack];
    if (nextData) {
      setInstitution(nextData.institution || '');
      setDegree(nextData.degree || '');
      if (newTrack === 'student') {
        setCurrentSemester(nextData.currentSemester ?? initialProfile?.currentSemester ?? 1);
        setTotalSemesters(nextData.totalSemesters ?? initialProfile?.totalSemesters ?? 8);
        setGradingScale(nextData.gradingScale ?? initialProfile?.gradingScale ?? 'gpa_10');
        setTargetGpa(
          nextData.targetGpa ??
            (initialProfile?.targetGpa !== null && initialProfile?.targetGpa !== undefined
              ? String(initialProfile.targetGpa)
              : ''),
        );
        setTargetGrade(nextData.targetGrade ?? initialProfile?.targetGrade ?? '');
      }
    } else {
      if (newTrack === 'student') {
        const sFallback = cache['student'];
        if (sFallback) {
          setInstitution(sFallback.institution || '');
          setDegree(sFallback.degree || '');
          setCurrentSemester(sFallback.currentSemester ?? 1);
          setTotalSemesters(sFallback.totalSemesters ?? 8);
          setGradingScale(sFallback.gradingScale ?? 'gpa_10');
          setTargetGpa(sFallback.targetGpa ?? '');
          setTargetGrade(sFallback.targetGrade ?? '');
        } else if (initialProfile && initialProfile.totalSemesters > 1) {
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
      } else {
        setInstitution('');
        setDegree('');
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!degree.trim()) {
      setError(`${isAcademic ? 'Degree or program name' : terms.degreeLabel} is required.`);
      return;
    }
    if (!institution.trim()) {
      setError(`${isAcademic ? 'Institution name' : terms.institutionLabel} is required.`);
      return;
    }

    // Persist active track inputs to cache
    const cache = readTrackCache();
    cache[track] = {
      institution: institution.trim(),
      degree: degree.trim(),
      ...(track === 'student'
        ? {
            currentSemester,
            totalSemesters,
            gradingScale,
            targetGpa,
            targetGrade,
          }
        : {}),
    };
    writeTrackCache(cache);

    let parsedCurrentSem = currentSemester;
    let parsedTotalSem = totalSemesters;
    let parsedScale = gradingScale;
    let parsedTargetGpa: number | null = null;
    let parsedTargetGrade: string | null = null;

    if (isAcademic) {
      if (currentSemester > totalSemesters) {
        setError('Current semester cannot exceed total semesters.');
        return;
      }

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

      parsedTargetGrade = gradingScale === 'letter' && targetGrade.trim() ? targetGrade.trim() : null;
    } else {
      // Non-student tracks: defensively preserve existing academic metadata if available
      const studentCache = cache['student'];
      const rawCurrent = studentCache?.currentSemester ?? initialProfile?.currentSemester ?? 1;
      const rawTotal = studentCache?.totalSemesters ?? initialProfile?.totalSemesters ?? 1;
      parsedCurrentSem = Math.min(rawCurrent, rawTotal);
      parsedTotalSem = Math.max(rawCurrent, rawTotal, 1);
      parsedScale = studentCache?.gradingScale ?? initialProfile?.gradingScale ?? 'letter';
      parsedTargetGpa =
        studentCache?.targetGpa !== undefined && studentCache.targetGpa !== ''
          ? Number(studentCache.targetGpa)
          : (initialProfile?.targetGpa ?? null);
      parsedTargetGrade = studentCache?.targetGrade ? studentCache.targetGrade : (initialProfile?.targetGrade ?? null);
    }

    try {
      setSubmitting(true);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage?.setItem('alp_learning_track', track);
        } catch {
          // ignore
        }
      }
      await onSave({
        id: initialProfile?.id,
        institution: institution.trim(),
        degree: degree.trim(),
        currentSemester: parsedCurrentSem,
        totalSemesters: parsedTotalSem,
        gradingScale: parsedScale,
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
          <label htmlFor="learning-track-select">
            <b>Learning Focus / Track</b>
          </label>
          <select
            id="learning-track-select"
            className="input"
            value={track}
            onChange={(e) => handleTrackChange(e.target.value as LearningPersona)}
            aria-label="Learning focus track"
          >
            <option value="student">Academic Degree (University / College)</option>
            <option value="professional">Professional Certification / Specialty</option>
            <option value="vocational">Vocational Qualification / Trade</option>
            <option value="self_directed">Independent / Self-Directed Study</option>
          </select>
          <small className="help-text" style={{ fontSize: '9px', color: 'var(--muted)', marginTop: '4px', display: 'block' }}>
            Adapts workspace terminology ({terms.subjectLabel}, {terms.unitLabel}, {terms.topicLabel}, {terms.assessmentLabel}).
          </small>
        </div>

        <div className="form-group">
          <label htmlFor="academic-degree-input">
            <b>{isAcademic ? 'Degree / Program Name' : terms.degreeLabel}</b>
          </label>
          <input
            id="academic-degree-input"
            type="text"
            className="input"
            value={degree}
            onChange={(e) => setDegree(e.target.value)}
            placeholder={
              track === 'professional'
                ? 'e.g. AWS Solutions Architect, PMP'
                : track === 'vocational'
                  ? 'e.g. Electrical Apprenticeship, NVQ Level 3'
                  : track === 'self_directed'
                    ? 'e.g. Full-Stack Web Development, Data Science'
                    : 'e.g. B.S. Computer Science'
            }
            required
            autoFocus
          />
        </div>

        <div className="form-group">
          <label htmlFor="academic-institution-input">
            <b>{isAcademic ? 'Institution / University' : terms.institutionLabel}</b>
          </label>
          <input
            id="academic-institution-input"
            type="text"
            className="input"
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
            placeholder={
              track === 'professional'
                ? 'e.g. Amazon Web Services, PMI'
                : track === 'vocational'
                  ? 'e.g. City & Guilds, Technical College'
                  : track === 'self_directed'
                    ? 'e.g. Coursera, Official Docs, Self-Paced'
                    : 'e.g. Stanford University'
            }
            required
          />
        </div>

        {isAcademic && (
          <>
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
          </>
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
