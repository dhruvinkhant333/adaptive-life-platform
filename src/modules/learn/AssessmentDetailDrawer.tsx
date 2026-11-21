import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  Calendar,
  Clock,
  Edit2,
  MapPin,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { AppData } from '../../app/types';
import type {
  AcademicAssessment,
  StudyPlanBlock,
  Subject,
  SyllabusTopic,
  SyllabusUnit,
} from '../../data/schemas';
import { useTaskStore } from '../../app/providers/services';
import { statusLabel } from '../../features/calendar/adapter';

export interface AssessmentDetailDrawerProps {
  open: boolean;
  onClose(): void;
  assessment: AcademicAssessment | null;
  subject: Subject | null;
  units: Array<SyllabusUnit & { topics: SyllabusTopic[] }>;
  studyBlocks: StudyPlanBlock[];
  data: AppData;
  notify(message: string): void;
  onEditAssessment(assessment: AcademicAssessment): void;
  onDeleteAssessment(id: string): Promise<void>;
  onScheduleStudyBlock(assessmentId: string): void;
}

export function AssessmentDetailDrawer({
  open,
  onClose,
  assessment,
  subject,
  units,
  studyBlocks,
  data,
  notify,
  onEditAssessment,
  onDeleteAssessment,
  onScheduleStudyBlock,
}: AssessmentDetailDrawerProps) {
  const navigate = useNavigate();
  const taskState = useTaskStore();

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [addingTask, setAddingTask] = useState(false);
  const [attachingTaskId, setAttachingTaskId] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toggledTaskIds, setToggledTaskIds] = useState<Record<string, boolean>>({});
  const drawerRef = useRef<HTMLElement>(null);

  // Close on Escape key and trap keyboard focus
  useEffect(() => {
    if (!open) return;
    const triggerElement = document.activeElement as HTMLElement | null;
    const container = drawerRef.current;

    const focusable = container?.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (focusable && focusable.length > 0) {
      focusable[0]?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteConfirmOpen) {
          setDeleteConfirmOpen(false);
        } else {
          onClose();
        }
        return;
      }
      if (e.key === 'Tab' && container) {
        const focusableElements = container.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (!focusableElements.length) return;
        const first = focusableElements[0];
        const last = focusableElements[focusableElements.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      triggerElement?.focus();
    };
  }, [open, deleteConfirmOpen, onClose]);

  if (!open || !assessment) return null;

  // Filter tasks belonging to this assessment from reactive task store
  const tasksSource = taskState.tasks.length > 0 ? taskState.tasks : data.tasks;
  const linkedTasks = tasksSource.filter((t) => t.assessmentId === assessment.id);

  // Filter available unassigned tasks from the same subject
  const unassignedSubjectTasks = tasksSource.filter(
    (t) => t.subjectId === assessment.subjectId && !t.assessmentId,
  );

  // Filter study blocks associated with this assessment
  const linkedStudyBlocks = studyBlocks.filter((b) => b.assessmentId === assessment.id);

  // Flattened topics lookup
  const allTopics = units.flatMap((u) => u.topics);
  const coveredTopics = allTopics.filter((t) => assessment.topicIds.includes(t.id));
  const coveredUnits = units.filter((u) => assessment.unitIds.includes(u.id));

  // Handler: Add preparation task
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    try {
      setAddingTask(true);
      await taskState.add({
        title: newTaskTitle.trim(),
        subjectId: assessment.subjectId,
        assessmentId: assessment.id,
        planningStatus: 'planned',
        priority: 'medium',
      });
      void data.refreshTasks();
      setNewTaskTitle('');
      notify('Preparation task added');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add task');
    } finally {
      setAddingTask(false);
    }
  };

  // Handler: Attach existing task
  const handleAttachTask = async () => {
    if (!attachingTaskId) return;
    try {
      await taskState.edit(attachingTaskId, { assessmentId: assessment.id });
      void data.refreshTasks();
      setAttachingTaskId('');
      notify('Task connected to assessment');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to connect task');
    }
  };

  // Handler: Disassociate task (without deleting)
  const handleDetachTask = async (taskId: string) => {
    try {
      await taskState.edit(taskId, { assessmentId: null });
      void data.refreshTasks();
      notify('Task disassociated from assessment');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove task association');
    }
  };

  // Handler: Toggle task completion
  const handleToggleTask = async (taskId: string, currentStatus: string) => {
    const nextDone = currentStatus !== 'done';
    setToggledTaskIds((prev) => ({ ...prev, [taskId]: nextDone }));
    try {
      await taskState.toggle(taskId);
      void data.refreshTasks();
    } catch {
      setToggledTaskIds((prev) => {
        const copy = { ...prev };
        delete copy[taskId];
        return copy;
      });
    }
  };

  // Handler: Start focus from study block
  const handleStartFocus = (block: StudyPlanBlock) => {
    data.startFocus(
      block.plannedDurationMinutes,
      null,
      block.subjectId,
      block.topicId,
      block.id,
    );
    notify(`Focus session started for ${block.title}`);
    onClose();
    navigate('/focus');
  };

  // Handler: Delete assessment
  const handleDelete = async () => {
    try {
      setDeleting(true);
      await onDeleteAssessment(assessment.id);
      setDeleteConfirmOpen(false);
      onClose();
      notify('Assessment deleted');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete assessment');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="learn-drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        ref={drawerRef}
        className="learn-drawer-panel assessment-detail-drawer"
        onClick={(e) => e.stopPropagation()}
        aria-labelledby="assessment-drawer-title"
        role="dialog"
        aria-modal="true"
      >
        <div className="learn-drawer-header">
          <div className="learn-drawer-title-row">
            <span className={`assessment-type-pill type-${assessment.type}`}>
              {statusLabel[assessment.type] ?? assessment.type}
            </span>
            <span className={`status-pill status-${assessment.status}`}>
              {statusLabel[assessment.status] ?? assessment.status}
            </span>
            {assessment.weightage !== null && assessment.weightage !== undefined && (
              <span className="weightage-pill">{assessment.weightage}% of grade</span>
            )}
          </div>
          <h2 id="assessment-drawer-title" className="learn-drawer-heading">
            {assessment.title}
          </h2>
          {subject && (
            <p className="assessment-subject-code">
              {subject.code ? `${subject.code} · ` : ''}{subject.name}
            </p>
          )}
          <button
            type="button"
            className="icon-button close-button"
            onClick={onClose}
            aria-label="Close assessment details"
          >
            <X size={18} />
          </button>
        </div>

        <div className="learn-drawer-body">
          {/* Schedule & Timing Info */}
          <div className="drawer-info-grid">
            <div className="info-item">
              <Calendar size={15} aria-hidden="true" />
              <div>
                <strong>Date</strong>
                <span>{assessment.date}</span>
              </div>
            </div>

            {assessment.time && (
              <div className="info-item">
                <Clock size={15} aria-hidden="true" />
                <div>
                  <strong>Time Window</strong>
                  <span>
                    {assessment.time} {assessment.endTime ? `– ${assessment.endTime}` : ''}
                    {assessment.timeZone ? ` (${assessment.timeZone})` : ''}
                  </span>
                </div>
              </div>
            )}

            {assessment.location && (
              <div className="info-item">
                <MapPin size={15} aria-hidden="true" />
                <div>
                  <strong>Location</strong>
                  <span>{assessment.location}</span>
                </div>
              </div>
            )}

            {assessment.status === 'graded' && assessment.score !== null && (
              <div className="info-item highlight-grade">
                <Award size={15} aria-hidden="true" />
                <div>
                  <strong>Score Received</strong>
                  <span>
                    {assessment.score} / {assessment.maxScore ?? 100} ({Math.round(((assessment.score) / (assessment.maxScore ?? 100)) * 100)}%)
                  </span>
                </div>
              </div>
            )}
          </div>

          {assessment.description && (
            <div className="drawer-section">
              <h3 className="section-title">Instructions & Scope</h3>
              <p className="assessment-description-text">{assessment.description}</p>
            </div>
          )}

          {/* Covered Syllabus Topics */}
          {(coveredUnits.length > 0 || coveredTopics.length > 0) && (
            <div className="drawer-section">
              <h3 className="section-title">Syllabus Coverage</h3>
              <div className="covered-topics-chips">
                {coveredUnits.map((u) => (
                  <span key={u.id} className="coverage-chip unit-chip">
                    Unit {u.unitNumber}: {u.title}
                  </span>
                ))}
                {coveredTopics.map((t) => (
                  <span key={t.id} className="coverage-chip topic-chip">
                    {t.title}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Workstream B: Preparation Tasks */}
          <div className="drawer-section">
            <div className="section-header-row">
              <h3 className="section-title">Preparation Tasks ({linkedTasks.length})</h3>
            </div>
            <p className="section-hint">Actionable study and preparation to complete before the milestone.</p>

            <form onSubmit={handleCreateTask} className="quick-task-form">
              <input
                type="text"
                className="input"
                placeholder="Add preparation task…"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                disabled={addingTask}
              />
              <button
                type="submit"
                className="button secondary"
                disabled={addingTask || !newTaskTitle.trim()}
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add</span>
              </button>
            </form>

            {unassignedSubjectTasks.length > 0 && (
              <div className="attach-task-row">
                <select
                  className="select compact"
                  value={attachingTaskId}
                  onChange={(e) => setAttachingTaskId(e.target.value)}
                  aria-label="Select existing subject task to connect"
                >
                  <option value="">Attach existing subject task…</option>
                  {unassignedSubjectTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="button secondary compact"
                  onClick={handleAttachTask}
                  disabled={!attachingTaskId}
                >
                  Connect
                </button>
              </div>
            )}

            {linkedTasks.length === 0 ? (
              <p className="empty-subtext">No preparation tasks connected yet.</p>
            ) : (
              <ul className="drawer-task-list">
                {linkedTasks.map((task) => {
                  const isDone = toggledTaskIds[task.id] !== undefined ? toggledTaskIds[task.id] : task.status === 'done';
                  return (
                    <li key={task.id} className={`drawer-task-item ${isDone ? 'is-done' : ''}`}>
                      <label className="checkbox-label flex-1">
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => void handleToggleTask(task.id, isDone ? 'done' : 'open')}
                        />
                        <span className="task-title">{task.title}</span>
                      </label>
                      {task.dueDate && <span className="task-due-date">{task.dueDate}</span>}
                      <button
                        type="button"
                        className="text-button detach-btn"
                        onClick={() => handleDetachTask(task.id)}
                        title="Disconnect task from assessment"
                        aria-label={`Disconnect task ${task.title}`}
                      >
                        Disconnect
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Workstream C: Associated Study Blocks */}
          <div className="drawer-section">
            <div className="section-header-row">
              <h3 className="section-title">Planned Study Commitments ({linkedStudyBlocks.length})</h3>
              <button
                type="button"
                className="button secondary compact"
                onClick={() => onScheduleStudyBlock(assessment.id)}
              >
                <Plus size={13} aria-hidden="true" />
                <span>Schedule Study</span>
              </button>
            </div>

            {linkedStudyBlocks.length === 0 ? (
              <p className="empty-subtext">No study sessions reserved for this assessment yet.</p>
            ) : (
              <ul className="drawer-block-list">
                {linkedStudyBlocks.map((block) => (
                  <li key={block.id} className="drawer-block-item">
                    <div className="block-main">
                      <strong>{block.title}</strong>
                      <span className="block-meta">
                        {block.date} · {block.plannedDurationMinutes}m planned · {block.actualMinutes ?? 0}m completed
                      </span>
                    </div>
                    <div className="block-actions">
                      <span className={`block-status-pill status-${block.status}`}>
                        {statusLabel[block.status] ?? block.status}
                      </span>
                      {block.status === 'scheduled' && (
                        <button
                          type="button"
                          className="button primary compact"
                          onClick={() => handleStartFocus(block)}
                          title="Start focus timer for this study block"
                        >
                          <Play size={12} aria-hidden="true" />
                          <span>Focus</span>
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="learn-drawer-footer">
          <button
            type="button"
            className="button secondary"
            onClick={() => onEditAssessment(assessment)}
          >
            <Edit2 size={14} aria-hidden="true" />
            <span>Edit Assessment</span>
          </button>
          <button
            type="button"
            className="button secondary danger-hover"
            onClick={() => setDeleteConfirmOpen(true)}
          >
            <Trash2 size={14} aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>

        {/* Delete Confirmation Modal */}
        {deleteConfirmOpen && (
          <div className="modal-backdrop confirmation-backdrop" role="presentation">
            <div className="modal-card confirmation-card" role="alertdialog" aria-labelledby="delete-confirm-title">
              <h3 id="delete-confirm-title">Delete Assessment</h3>
              <p>
                Are you sure you want to delete <strong>{assessment.title}</strong>?
                Connected tasks and study blocks will remain safe, but their association with this assessment will be removed.
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setDeleteConfirmOpen(false)}
                  disabled={deleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button danger"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  {deleting ? 'Deleting…' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
