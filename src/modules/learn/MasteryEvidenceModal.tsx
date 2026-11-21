import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/dialogs/Modal';
import type { MasteryEvidence, SyllabusTopic } from '../../data/schemas';

interface MasteryEvidenceModalProps {
  open: boolean;
  onClose(): void;
  topic: SyllabusTopic;
  onConfirm(evidence: MasteryEvidence): Promise<void>;
}

export function MasteryEvidenceModal({
  open,
  onClose,
  topic,
  onConfirm,
}: MasteryEvidenceModalProps) {
  const [evidenceType, setEvidenceType] = useState<'quiz_score' | 'attestation'>('attestation');
  // Quiz score fields
  const [scorePercent, setScorePercent] = useState<number>(85);
  const [quizSummary, setQuizSummary] = useState('');
  // Attestation fields
  const [memoryRecall, setMemoryRecall] = useState(false);
  const [problemSolving, setProblemSolving] = useState(false);
  const [attestationNotes, setAttestationNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const confidenceValid = topic.confidence >= 4;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!confidenceValid) {
      setError('Confidence rating must be at least 4 (High or Very High) before recording mastery.');
      return;
    }

    const now = Date.now();
    let evidence: MasteryEvidence;

    if (evidenceType === 'quiz_score') {
      if (scorePercent < 80 || scorePercent > 100) {
        setError('Quiz score must be at least 80% to demonstrate topic mastery.');
        return;
      }
      evidence = {
        type: 'quiz_score',
        scorePercent,
        completedAt: now,
        summary: quizSummary.trim() || undefined,
      };
    } else {
      if (!memoryRecall || !problemSolving) {
        setError('Both active recall and independent problem solving must be confirmed.');
        return;
      }
      evidence = {
        type: 'attestation',
        memoryRecallConfirmed: true,
        independentProblemSolvingConfirmed: true,
        attestedAt: now,
        notes: attestationNotes.trim() || undefined,
      };
    }

    try {
      setSubmitting(true);
      await onConfirm(evidence);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm mastery.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Demonstrate Topic Mastery"
      className="mastery-evidence-modal"
    >
      <form onSubmit={handleSubmit} className="dialog-form" noValidate>
        {error && (
          <div className="error-banner" role="alert" style={{ marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <div className="mastery-intro" style={{ marginBottom: '14px', fontSize: 'calc(10px * var(--font-scale))', color: 'var(--muted)' }}>
          To maintain anti-vanity pedagogical rigor, topic mastery requires assessed confidence $\ge 4$ and verifiable evidence.
        </div>

        {!confidenceValid && (
          <div className="inline-notice" style={{ background: 'color-mix(in srgb, var(--warn) 15%, var(--surface))', color: 'var(--warn)', borderColor: 'var(--warn)', marginBottom: '14px' }}>
            Current topic confidence is <b>{topic.confidence} / 5</b>. Please increase confidence to 4 or 5 before submitting evidence.
          </div>
        )}

        <div className="form-group">
          <label>
            <b>Evidence Type</b>
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '6px' }}>
            <button
              type="button"
              className={`button ${evidenceType === 'attestation' ? 'primary' : 'secondary'}`}
              onClick={() => setEvidenceType('attestation')}
              style={{ fontSize: 'calc(10px * var(--font-scale))' }}
            >
              Active Recall Attestation
            </button>
            <button
              type="button"
              className={`button ${evidenceType === 'quiz_score' ? 'primary' : 'secondary'}`}
              onClick={() => setEvidenceType('quiz_score')}
              style={{ fontSize: 'calc(10px * var(--font-scale))' }}
            >
              Quantitative Quiz Score
            </button>
          </div>
        </div>

        {evidenceType === 'quiz_score' ? (
          <div className="evidence-panel" style={{ padding: '12px', border: '1px solid var(--line)', borderRadius: '10px', marginTop: '12px' }}>
            <div className="form-group">
              <label htmlFor="mastery-score-input">
                <b>Quiz Score (%) — Minimum 80%</b>
              </label>
              <input
                id="mastery-score-input"
                type="number"
                min={80}
                max={100}
                className="input"
                value={scorePercent}
                onChange={(e) => setScorePercent(parseInt(e.target.value, 10) || 80)}
                required
              />
            </div>
            <div className="form-group" style={{ marginTop: '10px' }}>
              <label htmlFor="mastery-summary-input">
                <b>Quiz Summary / Reference</b>
              </label>
              <input
                id="mastery-summary-input"
                type="text"
                className="input"
                placeholder="e.g. Midterm diagnostic quiz or textbook chapter test"
                value={quizSummary}
                onChange={(e) => setQuizSummary(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="evidence-panel" style={{ padding: '12px', border: '1px solid var(--line)', borderRadius: '10px', marginTop: '12px' }}>
            <div style={{ display: 'grid', gap: '10px' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', fontSize: 'calc(10px * var(--font-scale))' }}>
                <input
                  type="checkbox"
                  checked={memoryRecall}
                  onChange={(e) => setMemoryRecall(e.target.checked)}
                  style={{ marginTop: '3px' }}
                />
                <span>
                  <b>Active Memory Recall:</b> I can explain core concepts, definitions, and theorems from memory without consulting study notes.
                </span>
              </label>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', fontSize: 'calc(10px * var(--font-scale))' }}>
                <input
                  type="checkbox"
                  checked={problemSolving}
                  onChange={(e) => setProblemSolving(e.target.checked)}
                  style={{ marginTop: '3px' }}
                />
                <span>
                  <b>Independent Problem Solving:</b> I can formulate solutions or code implementations for this topic independently without external hints.
                </span>
              </label>
            </div>
            <div className="form-group" style={{ marginTop: '12px' }}>
              <label htmlFor="attestation-notes-input">
                <b>Self-Reflection / Proof of Mastery</b>
              </label>
              <textarea
                id="attestation-notes-input"
                className="input textarea"
                rows={3}
                placeholder="Briefly state key insights or summary of how you verified understanding..."
                value={attestationNotes}
                onChange={(e) => setAttestationNotes(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px' }}>
          <button type="button" className="button secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button
            type="submit"
            className="button primary"
            disabled={submitting || !confidenceValid}
          >
            {submitting ? 'Verifying…' : 'Confirm Mastery'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
