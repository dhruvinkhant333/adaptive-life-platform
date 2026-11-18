import { Modal } from '../../components/dialogs/Modal';
import { AlertTriangle } from 'lucide-react';
import type { SyllabusTopic } from '../../data/schemas';

export interface ConfidenceRegressionModalProps {
  open: boolean;
  topic: SyllabusTopic | null;
  targetConfidence: number;
  onConfirm(): Promise<void> | void;
  onCancel(): void;
}

export function ConfidenceRegressionModal({
  open,
  topic,
  targetConfidence,
  onConfirm,
  onCancel,
}: ConfidenceRegressionModalProps) {
  if (!topic) return null;

  return (
    <Modal
      title="Move Topic to Needs Revision?"
      open={open}
      onClose={onCancel}
      className="confidence-regression-modal"
    >
      <div className="confidence-regression-content" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div
          className="regression-warning-box"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px',
            padding: '14px',
            borderRadius: 'var(--radius-md, 8px)',
            backgroundColor: 'color-mix(in srgb, var(--warn, #f59e0b) 12%, var(--surface))',
            border: '1px solid color-mix(in srgb, var(--warn, #f59e0b) 30%, transparent)',
          }}
        >
          <AlertTriangle
            size={20}
            className="text-warning"
            style={{ flexShrink: 0, marginTop: '2px', color: 'var(--warn, #f59e0b)' }}
            aria-hidden="true"
          />
          <div style={{ fontSize: 'calc(10.5px * var(--font-scale))', lineHeight: 1.5 }}>
            <p style={{ margin: '0 0 8px 0', fontWeight: 600 }}>
              Lowering confidence on &ldquo;{topic.title}&rdquo; to {targetConfidence} of 5 stars.
            </p>
            <p style={{ margin: '0 0 8px 0', color: 'var(--text-secondary, #475569)' }}>
              This topic is currently marked as <strong>Mastered</strong>. Lowering confidence below 4 will move it to <strong>Needs Revision</strong>.
            </p>
            <p style={{ margin: 0, color: 'var(--text-secondary, #475569)' }}>
              <strong>Your historical mastery evidence will be preserved.</strong> Past quiz scores and attestations remain safely recorded in your audit history, and the topic will appear on your Revision Radar.
            </p>
          </div>
        </div>

        <div
          className="dialog-actions"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}
        >
          <button
            type="button"
            className="button secondary"
            onClick={onCancel}
            aria-label="Cancel"
          >
            Cancel
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => void onConfirm()}
            aria-label="Move to Needs Revision"
          >
            Move to Needs Revision
          </button>
        </div>
      </div>
    </Modal>
  );
}
