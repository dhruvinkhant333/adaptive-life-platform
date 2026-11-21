import { Award, AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { MasteryHistoryEntry, TopicMasteryState } from '../../data/schemas';

interface MasteryHistoryTimelineProps {
  history: MasteryHistoryEntry[];
}

function formatMasteryState(state: TopicMasteryState): string {
  switch (state) {
    case 'not_started':
      return 'Not Started';
    case 'learning':
      return 'Learning';
    case 'practicing':
      return 'Practicing';
    case 'revision':
      return 'Needs Revision';
    case 'mastered':
      return 'Mastered';
    default:
      return state;
  }
}

export function MasteryHistoryTimeline({ history }: MasteryHistoryTimelineProps) {
  if (!history || history.length === 0) {
    return (
      <div className="learn-empty-history" role="status">
        <p>No mastery transitions recorded yet.</p>
        <small>Transitions are logged when mastery is recorded or when confidence changes.</small>
      </div>
    );
  }

  // Sort descending by timestamp (newest first)
  const sorted = [...history].sort((a, b) => b.timestamp - a.timestamp);

  return (
    <div className="learn-mastery-timeline" aria-label="Mastery history timeline">
      <h4 className="learn-timeline-title">Mastery & Confidence Audit Log</h4>
      <ol className="learn-timeline-list">
        {sorted.map((entry) => {
          const isAchieved = entry.transition === 'achieved';
          const dateStr = new Date(entry.timestamp).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });

          return (
            <li
              key={entry.id}
              className={`learn-timeline-item ${isAchieved ? 'item-achieved' : 'item-regressed'}`}
            >
              <div className="learn-timeline-marker" aria-hidden="true">
                {isAchieved ? (
                  <CheckCircle2 size={16} className="text-success" />
                ) : (
                  <AlertTriangle size={16} className="text-warning" />
                )}
              </div>
              <div className="learn-timeline-content">
                <div className="learn-timeline-header">
                  <span className={`learn-transition-badge badge-${entry.transition}`}>
                    {isAchieved ? 'Mastery Recorded' : 'Regression Logged'}
                  </span>
                  <time className="learn-timeline-time" dateTime={new Date(entry.timestamp).toISOString()}>
                    {dateStr}
                  </time>
                </div>

                <div className="learn-timeline-states">
                  <span className="state-pill from-state">{formatMasteryState(entry.fromState)}</span>
                  <ArrowRight size={13} className="state-arrow" aria-hidden="true" />
                  <span className="state-pill to-state">{formatMasteryState(entry.toState)}</span>
                  <span className="learn-confidence-pill">Confidence: {entry.confidence}/5</span>
                </div>

                {entry.reason && <p className="learn-timeline-reason">{entry.reason}</p>}

                {entry.evidence && (
                  <div className="learn-timeline-evidence">
                    <Award size={14} aria-hidden="true" />
                    {entry.evidence.type === 'quiz_score' ? (
                      <span>
                        Quiz score:{' '}
                        <strong>{entry.evidence.scorePercent}%</strong>
                        {entry.evidence.summary ? ` — ${entry.evidence.summary}` : ''}
                      </span>
                    ) : (
                      <span>
                        Attested active recall & problem-solving
                        {entry.evidence.notes ? ` (${entry.evidence.notes})` : ''}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
