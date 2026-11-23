import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  CheckSquare,
  Clock,
  Edit2,
  FileText,
  Play,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react';
import type { AppData } from '../../app/types';
import type {
  AcademicAssessment,
  MasteryEvidence,
  StudyPlanBlock,
  StudyPlanBlockType,
  Subject,
  SubjectInput,
  SubjectUpdate,
  SyllabusTopic,
  SyllabusTopicInput,
  SyllabusUnit,
  SyllabusUnitInput,
  TopicMasteryState,
} from '../../data/schemas';
import { useSubjectHierarchy } from './hooks/useSubjectHierarchy';
import { useAcademicSchedule } from './hooks/useAcademicSchedule';
import { AssessmentDialog } from './AssessmentDialog';
import { StudyBlockDialog } from './StudyBlockDialog';
import { AssessmentDetailDrawer } from './AssessmentDetailDrawer';
import { MasteryEvidenceModal } from './MasteryEvidenceModal';
import { SubjectDialog } from './SubjectDialog';
import { SyllabusExplorer } from './SyllabusExplorer';
import { SyllabusUnitDialog } from './SyllabusUnitDialog';
import { TopicDetailDrawer } from './TopicDetailDrawer';
import { TopicDialog } from './TopicDialog';
import { ConfidenceRegressionModal } from './ConfidenceRegressionModal';
import { isMasteryRegression } from './confidenceInteractions';
import { Modal } from '../../components/dialogs/Modal';
import { statusLabel } from '../../features/calendar/adapter';

interface SubjectWorkspaceProps {
  subjectId: string;
  data: AppData;
  notify(message: string): void;
  onUpdateSubject(id: string, patch: SubjectUpdate): Promise<Subject>;
  onDeleteSubject(id: string): Promise<void>;
}

type WorkspaceTab = 'syllabus' | 'assessments' | 'study-plan' | 'notes' | 'focus';

export function SubjectWorkspace({
  subjectId,
  data,
  notify,
  onUpdateSubject,
  onDeleteSubject,
}: SubjectWorkspaceProps) {
  const navigate = useNavigate();
  const {
    subject,
    units,
    loading,
    error,
    refresh: refreshHierarchy,
    createUnit,
    updateUnit,
    deleteUnit,
    reorderUnits,
    createTopic,
    updateTopic,
    deleteTopic,
    reorderTopics,
    setTopicMastery,
    setTopicConfidence,
  } = useSubjectHierarchy(subjectId);

  const {
    assessments,
    studyBlocks,
    refresh: refreshSchedule,
    createAssessment,
    updateAssessment,
    deleteAssessment,
    createStudyBlock,
    updateStudyBlock,
    deleteStudyBlock,
  } = useAcademicSchedule(subjectId);

  // Synchronize hierarchy and schedule when backup or global academic state updates
  useEffect(() => {
    if (data.academicRevision > 0) {
      void refreshHierarchy();
      void refreshSchedule();
    }
  }, [data.academicRevision, refreshHierarchy, refreshSchedule]);

  // Active view tab synchronized with query param
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const initialTab = (searchParams.get('tab') as WorkspaceTab) || 'syllabus';
  const [activeTab, setActiveTabState] = useState<WorkspaceTab>(
    ['syllabus', 'assessments', 'schedule', 'notes'].includes(initialTab) ? initialTab : 'syllabus'
  );
  const setActiveTab = (tab: WorkspaceTab) => {
    setActiveTabState(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  // Modal dialog states
  const [editSubjectOpen, setEditSubjectOpen] = useState(false);
  const [unitModalState, setUnitModalState] = useState<{
    open: boolean;
    unit: SyllabusUnit | null;
  }>({ open: false, unit: null });
  const [topicModalState, setTopicModalState] = useState<{
    open: boolean;
    unitId: string;
    topic: SyllabusTopic | null;
  }>({ open: false, unitId: '', topic: null });
  const [masteryEvidenceTopic, setMasteryEvidenceTopic] = useState<SyllabusTopic | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);

  const queryTopicId = searchParams.get('topicId');
  useEffect(() => {
    if (queryTopicId) {
      setSelectedTopicId(queryTopicId);
    }
  }, [queryTopicId]);

  const closeTopicDrawer = () => {
    setSelectedTopicId(null);
    if (searchParams.has('topicId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('topicId');
      setSearchParams(next, { replace: true });
    }
  };

  const [regressionModalState, setRegressionModalState] = useState<{
    open: boolean;
    topic: SyllabusTopic | null;
    targetConfidence: number;
  }>({ open: false, topic: null, targetConfidence: 0 });

  // Slice 3.3 Modal states
  const [assessmentModalState, setAssessmentModalState] = useState<{
    open: boolean;
    assessment: AcademicAssessment | null;
  }>({ open: false, assessment: null });
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);

  const [studyBlockModalState, setStudyBlockModalState] = useState<{
    open: boolean;
    studyBlock: StudyPlanBlock | null;
    defaultTopicId?: string | null;
    defaultAssessmentId?: string | null;
    defaultDate?: string;
    defaultBlockType?: StudyPlanBlockType;
    defaultTitle?: string;
  }>({ open: false, studyBlock: null });

  // Filter states
  const [assessmentStatusFilter, setAssessmentStatusFilter] = useState<string>('all');
  const [assessmentTypeFilter, setAssessmentTypeFilter] = useState<string>('all');
  const [studyModeFilter, setStudyModeFilter] = useState<string>('all');
  const [studyStatusFilter, setStudyStatusFilter] = useState<string>('all');

  // Note creation dialog state
  const [noteDialogOpen, setNoteDialogOpen] = useState(false);
  const [noteTargetTopicId, setNoteTargetTopicId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteType, setNoteType] = useState<'quickNote' | 'stickyNote'>('quickNote');
  const [submittingNote, setSubmittingNote] = useState(false);

  // Flattened topics across all units
  const allTopics = useMemo(() => {
    return units.flatMap((u) => u.topics);
  }, [units]);

  // Selected topic object (for drawer)
  const selectedTopic = useMemo(() => {
    if (!selectedTopicId) return null;
    return allTopics.find((t) => t.id === selectedTopicId) ?? null;
  }, [allTopics, selectedTopicId]);

  // Selected topic's parent unit title
  const selectedTopicUnit = useMemo(() => {
    if (!selectedTopic) return undefined;
    const parentUnit = units.find((u) => u.id === selectedTopic.unitId);
    return parentUnit ? `Unit ${parentUnit.unitNumber}: ${parentUnit.title}` : undefined;
  }, [units, selectedTopic]);

  // Filter notes belonging to this subject
  const subjectNotes = useMemo(() => {
    return data.notes.filter((n) => n.subjectId === subjectId);
  }, [data.notes, subjectId]);

  // Filter focus sessions belonging to this subject
  const subjectFocusSessions = useMemo(() => {
    return data.completedFocus.filter((s) => s.subjectId === subjectId);
  }, [data.completedFocus, subjectId]);

  // Aggregated study metrics
  const totalTopics = allTopics.length;
  const masteredTopics = allTopics.filter((t) => t.masteryState === 'mastered').length;
  const revisionTopics = allTopics.filter((t) => t.masteryState === 'revision').length;
  const masteryPercentage =
    totalTopics > 0 ? Math.round((masteredTopics / totalTopics) * 100) : 0;

  const totalStudyMinutes = Math.round(
    subjectFocusSessions.reduce(
      (acc, s) => acc + s.durationMs / 60000,
      0,
    ),
  );
  const studyHours = (totalStudyMinutes / 60).toFixed(1);

  // Memoized subject list for modal dialogs
  const subjectsList = useMemo(() => (subject ? [subject] : []), [subject]);

  // Derived filtered assessments
  const selectedAssessment = useMemo(() => {
    if (!selectedAssessmentId) return null;
    return assessments.find((a) => a.id === selectedAssessmentId) ?? null;
  }, [assessments, selectedAssessmentId]);

  const filteredAssessments = useMemo(() => {
    return assessments.filter((a) => {
      if (assessmentStatusFilter !== 'all' && a.status !== assessmentStatusFilter) return false;
      if (assessmentTypeFilter !== 'all' && a.type !== assessmentTypeFilter) return false;
      return true;
    });
  }, [assessments, assessmentStatusFilter, assessmentTypeFilter]);

  const upcomingAssessments = useMemo(() => {
    return filteredAssessments.filter((a) => a.status === 'upcoming');
  }, [filteredAssessments]);

  // Derived filtered study blocks
  const filteredStudyBlocks = useMemo(() => {
    return studyBlocks.filter((b) => {
      if (studyModeFilter !== 'all' && b.schedulingMode !== studyModeFilter) return false;
      if (studyStatusFilter !== 'all' && b.status !== studyStatusFilter) return false;
      return true;
    });
  }, [studyBlocks, studyModeFilter, studyStatusFilter]);

  const totalPlannedStudyMinutes = studyBlocks
    .filter((b) => b.status === 'scheduled')
    .reduce((acc, b) => acc + b.plannedDurationMinutes, 0);
  const plannedStudyHours = (totalPlannedStudyMinutes / 60).toFixed(1);

  // Handlers
  const handleStartFocus = (topic?: SyllabusTopic) => {
    const duration = topic?.estimatedMinutes || 25;
    data.startFocus(duration, null, subjectId, topic?.id || null);
    notify(`Focus session started for ${topic ? topic.title : subject?.name ?? 'Subject'}`);
    navigate('/focus');
  };

  const handleConfidenceChange = async (topicId: string, confidence: number) => {
    const targetTopic = allTopics.find((t) => t.id === topicId);
    if (targetTopic && isMasteryRegression(targetTopic, confidence)) {
      setRegressionModalState({
        open: true,
        topic: targetTopic,
        targetConfidence: confidence,
      });
      return;
    }
    await setTopicConfidence(topicId, confidence);
    notify(
      confidence === 0
        ? 'Confidence reset to Unassessed'
        : `Confidence rating updated to ${confidence}/5`,
    );
  };

  const handleConfirmRegression = async () => {
    if (!regressionModalState.topic) return;
    const { topic, targetConfidence } = regressionModalState;
    setRegressionModalState({ open: false, topic: null, targetConfidence: 0 });
    await setTopicConfidence(topic.id, targetConfidence);
    notify(`${topic.title} moved to Needs Revision (confidence ${targetConfidence}/5).`);
  };

  const handleCancelRegression = () => {
    setRegressionModalState({ open: false, topic: null, targetConfidence: 0 });
  };

  const handleMasteryStateChange = async (
    topicId: string,
    newState: TopicMasteryState,
  ) => {
    if (newState === 'mastered') return; // Handled via evidence modal
    if (newState === 'not_started') {
      await setTopicMastery(topicId, { masteryState: 'not_started' });
    } else {
      await setTopicMastery(topicId, { masteryState: newState });
    }
    notify(`Topic status updated to ${newState}`);
  };

  const handleMasteryEvidenceConfirm = async (evidence: MasteryEvidence) => {
    if (!masteryEvidenceTopic) return;
    await setTopicMastery(masteryEvidenceTopic.id, {
      masteryState: 'mastered',
      evidence,
      confidence: Math.max(4, masteryEvidenceTopic.confidence),
    });
    setMasteryEvidenceTopic(null);
    notify(`Mastery recorded for ${masteryEvidenceTopic.title}!`);
  };

  const handleSaveUnit = async (input: SyllabusUnitInput) => {
    if (unitModalState.unit) {
      await updateUnit(unitModalState.unit.id, {
        title: input.title,
        description: input.description,
        weightage: input.weightage,
      });
      notify('Unit updated successfully.');
    } else {
      await createUnit(input);
      notify('Unit created successfully.');
    }
    setUnitModalState({ open: false, unit: null });
  };

  const handleSaveTopic = async (input: SyllabusTopicInput) => {
    if (topicModalState.topic) {
      await updateTopic(topicModalState.topic.id, {
        title: input.title,
        difficulty: input.difficulty,
        estimatedMinutes: input.estimatedMinutes,
        targetCompletionDate: input.targetCompletionDate,
      });
      notify('Topic updated successfully.');
    } else {
      await createTopic(input);
      notify('Topic created successfully.');
    }
    void data.refreshAcademic();
    setTopicModalState({ open: false, unitId: '', topic: null });
  };

  const handleSaveSubject = async (input: SubjectInput) => {
    if (!subject) return;
    await onUpdateSubject(subject.id, {
      name: input.name,
      code: input.code,
      color: input.color,
      credits: input.credits,
      semester: input.semester,
      status: input.status,
    });
    setEditSubjectOpen(false);
    notify('Subject updated successfully.');
  };

  const handleDeleteSubject = async () => {
    if (!subject) return;
    if (
      window.confirm(
        `Are you sure you want to delete ${subject.name}? This will remove all syllabus units and topics. Notes and Focus records will be preserved.`,
      )
    ) {
      await onDeleteSubject(subject.id);
      notify('Subject deleted.');
      navigate('/learn');
    }
  };

  const handleOpenNoteDialog = (topic?: SyllabusTopic) => {
    setNoteTargetTopicId(topic?.id || null);
    setNoteTitle(topic ? `Notes: ${topic.title}` : '');
    setNoteContent('');
    setNoteType('quickNote');
    setNoteDialogOpen(true);
  };

  const handleCreateNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteContent.trim()) {
      notify('Note cannot be completely empty.');
      return;
    }
    try {
      setSubmittingNote(true);
      await data.createNote({
        type: noteType,
        title: noteTitle.trim() || 'Untitled Note',
        content: noteContent.trim(),
        subjectId,
        topicId: noteTargetTopicId,
      });
      notify('Study note created successfully.');
      setNoteDialogOpen(false);
    } finally {
      setSubmittingNote(false);
    }
  };

  if (loading) {
    return <div className="page-loading" role="status">Loading subject workspace…</div>;
  }

  if (error || !subject) {
    return (
      <div className="learn-error-state" role="alert">
        <AlertTriangle size={32} className="text-warning" />
        <h2>Subject Not Found</h2>
        <p>{error || 'The requested subject does not exist or has been deleted.'}</p>
        <button
          type="button"
          className="button primary"
          onClick={() => navigate('/learn')}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Return to Learn Overview</span>
        </button>
      </div>
    );
  }

  return (
    <div className="learn-subject-workspace">
      {/* Top Breadcrumb Bar */}
      <nav className="learn-workspace-nav" aria-label="Subject breadcrumb">
        <button
          type="button"
          className="button tertiary small learn-back-btn"
          onClick={() => {
            const stateReturnTo = (location.state as { returnTo?: string } | null)?.returnTo;
            const queryReturnTo = searchParams.get('returnTo');
            const target = (stateReturnTo && stateReturnTo.startsWith('/') && !stateReturnTo.startsWith('//'))
              ? stateReturnTo
              : (queryReturnTo && queryReturnTo.startsWith('/') && !queryReturnTo.startsWith('//'))
                ? queryReturnTo
                : '/learn';
            navigate(target);
          }}
          aria-label="Back to Learn overview"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Learn Overview</span>
        </button>
      </nav>

      {/* Hero Header */}
      <header className="learn-subject-hero" style={{ borderLeftColor: subject.color }}>
        <div className="learn-hero-main">
          <div className="learn-hero-title-row">
            <span
              className="learn-color-badge"
              style={{ backgroundColor: subject.color }}
              aria-hidden="true"
            />
            {subject.code && <span className="learn-subject-code">{subject.code}</span>}
            <h1 className="learn-subject-title">{subject.name}</h1>
            <span className={`learn-status-badge status-${subject.status}`}>
              {subject.status.toUpperCase()}
            </span>
          </div>

          <div className="learn-hero-meta-pills">
            <span className="learn-meta-pill">Semester {subject.semester}</span>
            <span className="learn-meta-pill">{subject.credits} Credits</span>
            <span className="learn-meta-pill">{units.length} Units</span>
            <span className="learn-meta-pill">{totalTopics} Topics</span>
          </div>
        </div>

        <div className="learn-hero-actions">
          <button
            type="button"
            className="button primary"
            onClick={() => handleStartFocus()}
            aria-label={`Start general focus session for ${subject.name}`}
          >
            <Play size={15} aria-hidden="true" />
            <span>Start Focus</span>
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => setEditSubjectOpen(true)}
            title="Edit subject settings"
            aria-label="Edit subject settings"
          >
            <Edit2 size={16} />
          </button>
          <button
            type="button"
            className="icon-button danger-hover"
            onClick={() => void handleDeleteSubject()}
            title="Delete subject"
            aria-label="Delete subject"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </header>

      {/* KPI & Metrics Strip */}
      <section className="learn-metrics-strip" aria-label="Subject progress metrics">
        <div className="learn-metric-card">
          <Award size={18} className="metric-icon text-accent" aria-hidden="true" />
          <div className="metric-content">
            <span className="metric-value">{masteryPercentage}%</span>
            <span className="metric-label">
              Mastery ({masteredTopics}/{totalTopics} topics)
            </span>
          </div>
          <div className="metric-progress-bg">
            <div
              className="metric-progress-fill"
              style={{ width: `${masteryPercentage}%`, backgroundColor: subject.color }}
            />
          </div>
        </div>

        <div className="learn-metric-card">
          <Timer size={18} className="metric-icon text-focus" aria-hidden="true" />
          <div className="metric-content">
            <span className="metric-value">{studyHours} hrs</span>
            <span className="metric-label">
              Study Time ({subjectFocusSessions.length} sessions)
            </span>
          </div>
        </div>

        <div className="learn-metric-card">
          <Calendar size={18} className="metric-icon text-accent" aria-hidden="true" />
          <div className="metric-content">
            <span className="metric-value">{plannedStudyHours} hrs</span>
            <span className="metric-label">
              Planned Study ({studyBlocks.length} blocks)
            </span>
          </div>
        </div>

        <div className="learn-metric-card">
          <CheckSquare size={18} className="metric-icon text-notes" aria-hidden="true" />
          <div className="metric-content">
            <span className="metric-value">{upcomingAssessments.length}</span>
            <span className="metric-label">
              Upcoming Assessments ({assessments.length} total)
            </span>
          </div>
        </div>

        <div className="learn-metric-card">
          <AlertTriangle size={18} className="metric-icon text-warning" aria-hidden="true" />
          <div className="metric-content">
            <span className="metric-value">{revisionTopics}</span>
            <span className="metric-label">Topics in Revision</span>
          </div>
        </div>
      </section>

      {/* Workspace Tabs Navigation */}
      <div className="learn-tabs-bar" role="tablist" aria-label="Subject workspace tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'syllabus'}
          className={`learn-tab-btn ${activeTab === 'syllabus' ? 'active' : ''}`}
          onClick={() => setActiveTab('syllabus')}
        >
          <BookOpen size={16} aria-hidden="true" />
          <span>Syllabus & Topics ({totalTopics})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'assessments'}
          className={`learn-tab-btn ${activeTab === 'assessments' ? 'active' : ''}`}
          onClick={() => setActiveTab('assessments')}
        >
          <CheckSquare size={16} aria-hidden="true" />
          <span>Assessments ({assessments.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'study-plan'}
          className={`learn-tab-btn ${activeTab === 'study-plan' ? 'active' : ''}`}
          onClick={() => setActiveTab('study-plan')}
        >
          <Calendar size={16} aria-hidden="true" />
          <span>Study Plan ({studyBlocks.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'notes'}
          className={`learn-tab-btn ${activeTab === 'notes' ? 'active' : ''}`}
          onClick={() => setActiveTab('notes')}
        >
          <FileText size={16} aria-hidden="true" />
          <span>Study Notes ({subjectNotes.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'focus'}
          className={`learn-tab-btn ${activeTab === 'focus' ? 'active' : ''}`}
          onClick={() => setActiveTab('focus')}
        >
          <Clock size={16} aria-hidden="true" />
          <span>Focus History ({subjectFocusSessions.length})</span>
        </button>
      </div>

      {/* Tab Panels */}
      <main className="learn-tab-content">
        {/* Tab 1: Syllabus Explorer */}
        {activeTab === 'syllabus' && (
          <SyllabusExplorer
            subjectId={subjectId}
            units={units}
            onAddUnit={() => setUnitModalState({ open: true, unit: null })}
            onEditUnit={(unit) => setUnitModalState({ open: true, unit })}
            onDeleteUnit={async (unitId) => {
              if (window.confirm('Delete this unit and its topics?')) {
                await deleteUnit(unitId);
                notify('Unit deleted.');
              }
            }}
            onReorderUnits={reorderUnits}
            onAddTopic={(unitId) => setTopicModalState({ open: true, unitId, topic: null })}
            onEditTopic={(topic) =>
              setTopicModalState({ open: true, unitId: topic.unitId, topic })
            }
            onDeleteTopic={async (topicId) => {
              if (window.confirm('Delete this topic?')) {
                await deleteTopic(topicId);
                void data.refreshAcademic();
                notify('Topic deleted.');
              }
            }}
            onReorderTopics={reorderTopics}
            onSelectTopic={(topic) => setSelectedTopicId(topic.id)}
            onConfidenceChange={handleConfidenceChange}
            onStartFocus={handleStartFocus}
            onRequestMastery={(topic) => setMasteryEvidenceTopic(topic)}
          />
        )}

        {/* Tab 2: Assessments */}
        {activeTab === 'assessments' && (
          <section className="learn-assessments-tab-view" aria-label="Subject assessments">
            <div className="learn-tab-controls-row">
              <div className="learn-filter-group">
                <label htmlFor="assessment-status-filter" className="sr-only">Filter by status</label>
                <select
                  id="assessment-status-filter"
                  className="learn-filter-select"
                  value={assessmentStatusFilter}
                  onChange={(e) => setAssessmentStatusFilter(e.target.value)}
                  aria-label="Filter by assessment status"
                >
                  <option value="all">All statuses</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="completed">Completed</option>
                  <option value="graded">Graded</option>
                </select>

                <label htmlFor="assessment-type-filter" className="sr-only">Filter by type</label>
                <select
                  id="assessment-type-filter"
                  className="learn-filter-select"
                  value={assessmentTypeFilter}
                  onChange={(e) => setAssessmentTypeFilter(e.target.value)}
                  aria-label="Filter by assessment type"
                >
                  <option value="all">All types</option>
                  <option value="exam">Exam</option>
                  <option value="quiz">Quiz</option>
                  <option value="assignment">Assignment</option>
                  <option value="project">Project</option>
                  <option value="presentation">Presentation</option>
                  <option value="lab">Lab</option>
                </select>
              </div>

              <button
                type="button"
                className="button primary small"
                onClick={() => setAssessmentModalState({ open: true, assessment: null })}
                aria-label="New Assessment"
              >
                <Plus size={14} aria-hidden="true" />
                <span>New Assessment</span>
              </button>
            </div>

            {filteredAssessments.length === 0 ? (
              <div className="learn-empty-tab-state" role="status">
                <CheckSquare size={32} className="text-muted" aria-hidden="true" />
                <h4>No assessments match the selected filter</h4>
                <p>Add your syllabus exams, quizzes, labs, or coursework milestones to prepare systematically.</p>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => setAssessmentModalState({ open: true, assessment: null })}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Add Assessment</span>
                </button>
              </div>
            ) : (
              <div className="learn-assessments-grid">
                {filteredAssessments.map((assessment) => {
                  const coveredTopicNames = allTopics
                    .filter((t) => assessment.topicIds.includes(t.id))
                    .map((t) => t.title);
                  const typeName = statusLabel[assessment.type] ?? assessment.type;
                  const statusName = statusLabel[assessment.status] ?? assessment.status;

                  return (
                    <article key={assessment.id} className="learn-assessment-card">
                      <div className="card-header-row">
                        <div className="card-badge-group">
                          <span className={`assessment-type-pill type-${assessment.type}`}>
                            {typeName}
                          </span>
                          {assessment.weightage !== null && assessment.weightage !== undefined && (
                            <span className="weightage-pill">
                              {assessment.weightage}% weight
                            </span>
                          )}
                        </div>
                        <span className={`status-pill status-${assessment.status}`}>
                          {statusName}
                        </span>
                      </div>

                      <button
                        type="button"
                        className="card-title clickable-title"
                        onClick={() => setSelectedAssessmentId(assessment.id)}
                        title="View details and preparation tasks"
                        aria-label={`View details for ${assessment.title}`}
                      >
                        {assessment.title}
                      </button>

                      <div className="card-meta-row">
                        <span className="card-meta-item">
                          <Calendar size={14} aria-hidden="true" />
                          <span>{assessment.date}</span>
                        </span>
                        {assessment.time && (
                          <span className="card-meta-item">
                            <Clock size={14} aria-hidden="true" />
                            <span>{assessment.time} {assessment.timeZone ? `(${assessment.timeZone})` : ''}</span>
                          </span>
                        )}
                        {assessment.score !== null && assessment.score !== undefined && (
                          <span className="card-meta-item">
                            <Award size={14} aria-hidden="true" />
                            <span>Grade: {assessment.score}{assessment.maxScore ? ` / ${assessment.maxScore}` : ''}</span>
                          </span>
                        )}
                      </div>

                      {coveredTopicNames.length > 0 && (
                        <div className="card-syllabus-summary">
                          <span>Covers: {coveredTopicNames.slice(0, 2).join(', ')}{coveredTopicNames.length > 2 ? ` +${coveredTopicNames.length - 2} more` : ''}</span>
                        </div>
                      )}

                      <div className="card-footer-actions">
                        <button
                          type="button"
                          className="button tertiary small"
                          onClick={() => setSelectedAssessmentId(assessment.id)}
                          aria-label={`Open details for ${assessment.title}`}
                        >
                          Details & Tasks
                        </button>
                        <button
                          type="button"
                          className="icon-button small"
                          onClick={() => setAssessmentModalState({ open: true, assessment })}
                          title="Edit assessment"
                          aria-label={`Edit ${assessment.title}`}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-button small danger-hover"
                          onClick={async () => {
                            if (window.confirm(`Delete assessment "${assessment.title}"? Associated prep tasks will be retained as subject tasks.`)) {
                              await deleteAssessment(assessment.id);
                              notify('Assessment deleted.');
                            }
                          }}
                          title="Delete assessment"
                          aria-label={`Delete ${assessment.title}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Study Plan */}
        {activeTab === 'study-plan' && (
          <section className="learn-study-plan-tab-view" aria-label="Subject study plan">
            <div className="learn-tab-controls-row">
              <div className="learn-filter-group">
                <label htmlFor="study-mode-filter" className="sr-only">Filter by mode</label>
                <select
                  id="study-mode-filter"
                  className="learn-filter-select"
                  value={studyModeFilter}
                  onChange={(e) => setStudyModeFilter(e.target.value)}
                  aria-label="Filter by scheduling mode"
                >
                  <option value="all">All modes</option>
                  <option value="timed">Timed interval</option>
                  <option value="all_day">All day</option>
                  <option value="date_only">Date only (flexible)</option>
                </select>

                <label htmlFor="study-status-filter" className="sr-only">Filter by status</label>
                <select
                  id="study-status-filter"
                  className="learn-filter-select"
                  value={studyStatusFilter}
                  onChange={(e) => setStudyStatusFilter(e.target.value)}
                  aria-label="Filter by study block status"
                >
                  <option value="all">All statuses</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="partially_completed">Partially Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <button
                type="button"
                className="button primary small"
                onClick={() => setStudyBlockModalState({ open: true, studyBlock: null })}
                aria-label="Schedule Study Block"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Schedule Study Block</span>
              </button>
            </div>

            {filteredStudyBlocks.length === 0 ? (
              <div className="learn-empty-tab-state" role="status">
                <Calendar size={32} className="text-muted" aria-hidden="true" />
                <h4>No study blocks match the selected filter</h4>
                <p>Plan deliberate study sessions for topics or assessment prep to organize your academic calendar.</p>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => setStudyBlockModalState({ open: true, studyBlock: null })}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Schedule Study Block</span>
                </button>
              </div>
            ) : (
              <div className="learn-study-blocks-grid">
                {filteredStudyBlocks.map((block) => {
                  const linkedTopic = block.topicId ? allTopics.find((t) => t.id === block.topicId) : null;
                  const linkedAssessment = block.assessmentId ? assessments.find((a) => a.id === block.assessmentId) : null;
                  const modeLabel = block.schedulingMode === 'timed' ? 'Timed' : block.schedulingMode === 'all_day' ? 'All Day' : 'Flexible Date';
                  const typeName = statusLabel[block.blockType] ?? block.blockType;
                  const statusName = statusLabel[block.status] ?? block.status;

                  return (
                    <article key={block.id} className="learn-study-block-card">
                      <div className="card-header-row">
                        <div className="card-badge-group">
                          <span className="block-mode-pill">{modeLabel}</span>
                          <span className="block-type-pill">{typeName}</span>
                        </div>
                        <span className={`block-status-pill status-${block.status}`}>
                          {statusName}
                        </span>
                      </div>

                      <h4 className="card-title">{block.title}</h4>

                      <div className="card-meta-row">
                        <span className="card-meta-item">
                          <Calendar size={14} aria-hidden="true" />
                          <span>{block.date}</span>
                        </span>
                        {block.schedulingMode === 'timed' && block.startTime && block.endTime && (
                          <span className="card-meta-item">
                            <Clock size={14} aria-hidden="true" />
                            <span>{block.startTime}–{block.endTime}</span>
                          </span>
                        )}
                        <span className="card-meta-item">
                          <Timer size={14} aria-hidden="true" />
                          <span>{block.plannedDurationMinutes}m planned {block.actualMinutes !== undefined && block.actualMinutes > 0 ? `· ${block.actualMinutes}m actual` : ''}</span>
                        </span>
                      </div>

                      {(linkedTopic || linkedAssessment) && (
                        <div className="card-pills-row">
                          {linkedTopic && (
                            <span className="card-count-pill">
                              Topic: {linkedTopic.title}
                            </span>
                          )}
                          {linkedAssessment && (
                            <span className="card-count-pill">
                              Prep: {linkedAssessment.title}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="card-footer-actions">
                        <button
                          type="button"
                          className="button primary small"
                          onClick={() => {
                            data.startFocus(
                              block.plannedDurationMinutes,
                              null,
                              subjectId,
                              block.topicId || null,
                              block.id,
                            );
                            notify(`Focus session started for ${block.title}`);
                            navigate('/focus');
                          }}
                          aria-label={`Start Focus for ${block.title}`}
                        >
                          <Play size={13} aria-hidden="true" />
                          <span>Focus</span>
                        </button>
                        <button
                          type="button"
                          className="icon-button small"
                          onClick={() => setStudyBlockModalState({ open: true, studyBlock: block })}
                          title="Edit study block"
                          aria-label={`Edit ${block.title}`}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-button small danger-hover"
                          onClick={async () => {
                            if (window.confirm(`Delete study block "${block.title}"? Completed focus records will remain preserved.`)) {
                              await deleteStudyBlock(block.id);
                              notify('Study block deleted.');
                            }
                          }}
                          title="Delete study block"
                          aria-label={`Delete ${block.title}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Connected Study Notes */}
        {activeTab === 'notes' && (
          <section className="learn-notes-tab-view" aria-label="Subject study notes">
            <div className="learn-tab-header-row">
              <h3>Subject Notes ({subjectNotes.length})</h3>
              <button
                type="button"
                className="button primary small"
                onClick={() => handleOpenNoteDialog()}
                aria-label="New Study Note"
              >
                <Plus size={14} aria-hidden="true" />
                <span>New Study Note</span>
              </button>
            </div>

            {subjectNotes.length === 0 ? (
              <div className="learn-empty-tab-state" role="status">
                <FileText size={32} className="text-muted" aria-hidden="true" />
                <h4>No notes connected to this subject yet</h4>
                <p>Keep your course summaries, lecture notes, and formula sheets organized right here.</p>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => handleOpenNoteDialog()}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Create First Note</span>
                </button>
              </div>
            ) : (
              <div className="learn-notes-grid">
                {subjectNotes.map((note) => {
                  const linkedTopic = note.topicId
                    ? allTopics.find((t) => t.id === note.topicId)
                    : null;
                  return (
                    <article key={note.id} className="learn-note-card">
                      <div className="learn-note-card-header">
                        <span className={`note-type-pill type-${note.type}`}>
                          {note.type === 'quickNote' ? 'Quick Note' : 'Sticky Note'}
                        </span>
                        {linkedTopic && (
                          <span className="note-topic-badge">Topic: {linkedTopic.title}</span>
                        )}
                        <button
                          type="button"
                          className="icon-button small danger-hover note-delete-btn"
                          onClick={async () => {
                            if (window.confirm('Delete this note?')) {
                              await data.deleteNote(note.id);
                              notify('Note deleted.');
                            }
                          }}
                          aria-label={`Delete note: ${note.title || 'Untitled'}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <h4 className="learn-note-card-title">{note.title || 'Untitled Note'}</h4>
                      {note.content && <p className="learn-note-card-content">{note.content}</p>}
                      <div className="learn-note-card-footer">
                        <small>{new Date(note.updatedAt).toLocaleDateString()}</small>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Focus History */}
        {activeTab === 'focus' && (
          <section className="learn-focus-tab-view" aria-label="Subject focus history">
            <div className="learn-tab-header-row">
              <h3>Focus Sessions ({subjectFocusSessions.length})</h3>
              <button
                type="button"
                className="button primary small"
                onClick={() => handleStartFocus()}
                aria-label="Start new focus session"
              >
                <Play size={14} aria-hidden="true" />
                <span>Start Session</span>
              </button>
            </div>

            {subjectFocusSessions.length === 0 ? (
              <div className="learn-empty-tab-state" role="status">
                <Timer size={32} className="text-muted" aria-hidden="true" />
                <h4>No focus sessions logged for this subject yet</h4>
                <p>Track your deliberate deep work time on syllabus topics to understand your learning investment.</p>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => handleStartFocus()}
                >
                  <Play size={16} aria-hidden="true" />
                  <span>Start First Session</span>
                </button>
              </div>
            ) : (
              <div className="learn-focus-table-container">
                <table className="learn-focus-table" aria-label="Focus sessions table">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Topic</th>
                      <th scope="col">Duration</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjectFocusSessions.map((session) => {
                      const linkedTopic = session.topicId
                        ? allTopics.find((t) => t.id === session.topicId)
                        : null;
                      const sessionMinutes = Math.round(
                        (session.durationMs - session.pausedTotalMs) / 60000,
                      );
                      return (
                        <tr key={session.id}>
                          <td>{new Date(session.startedAt).toLocaleDateString()}</td>
                          <td>
                            {linkedTopic ? (
                              <button
                                type="button"
                                className="table-topic-link"
                                onClick={() => setSelectedTopicId(linkedTopic.id)}
                              >
                                {linkedTopic.title}
                              </button>
                            ) : (
                              <span className="text-muted">General Subject Study</span>
                            )}
                          </td>
                          <td>{sessionMinutes} min</td>
                          <td>
                            <span className="table-status-pill">Completed</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Topic Detail Drawer */}
      <TopicDetailDrawer
        open={Boolean(selectedTopic)}
        onClose={closeTopicDrawer}
        topic={selectedTopic}
        subject={subject}
        unitTitle={selectedTopicUnit}
        notes={data.notes}
        focusSessions={data.completedFocus}
        studyBlocks={studyBlocks}
        assessments={assessments}
        onStartFocus={(topic) => handleStartFocus(topic)}
        onScheduleStudy={(topic) => {
          setStudyBlockModalState({
            open: true,
            studyBlock: null,
            defaultTopicId: topic.id,
            defaultTitle: `Study: ${topic.title}`,
          });
        }}
        onConfidenceChange={handleConfidenceChange}
        onMasteryStateChange={handleMasteryStateChange}
        onRequestMasteryEvidence={(topic) => setMasteryEvidenceTopic(topic)}
        onCreateNote={(topic) => handleOpenNoteDialog(topic)}
        onEditTopic={(topic) => {
          closeTopicDrawer();
          setTopicModalState({ open: true, unitId: topic.unitId, topic });
        }}
      />

      {/* Assessment Detail Drawer */}
      {selectedAssessment && (
        <AssessmentDetailDrawer
          open={Boolean(selectedAssessment)}
          onClose={() => setSelectedAssessmentId(null)}
          assessment={selectedAssessment}
          subject={subject}
          units={units}
          studyBlocks={studyBlocks}
          data={data}
          notify={notify}
          onEditAssessment={(assessment) => {
            setSelectedAssessmentId(null);
            setAssessmentModalState({ open: true, assessment });
          }}
          onDeleteAssessment={async (assessmentId) => {
            await deleteAssessment(assessmentId);
            setSelectedAssessmentId(null);
            await data.refreshTasks();
            notify('Assessment deleted.');
          }}
          onScheduleStudyBlock={(assessmentId) => {
            const a = assessments.find((item) => item.id === assessmentId);
            setStudyBlockModalState({
              open: true,
              studyBlock: null,
              defaultAssessmentId: assessmentId,
              defaultTitle: a ? `Prep: ${a.title}` : 'Study Session',
            });
          }}
        />
      )}

      {/* Assessment Dialog */}
      {assessmentModalState.open && (
        <AssessmentDialog
          open={assessmentModalState.open}
          onClose={() => setAssessmentModalState({ open: false, assessment: null })}
          assessment={assessmentModalState.assessment}
          subjects={subjectsList}
          defaultSubjectId={subjectId}
          units={units}
          onSubmit={async (input) => {
            if (assessmentModalState.assessment) {
              await updateAssessment(assessmentModalState.assessment.id, input);
              notify('Assessment updated.');
            } else {
              await createAssessment(input);
              notify('Assessment created.');
            }
            setAssessmentModalState({ open: false, assessment: null });
          }}
        />
      )}

      {/* Study Block Dialog */}
      {studyBlockModalState.open && (
        <StudyBlockDialog
          open={studyBlockModalState.open}
          onClose={() => setStudyBlockModalState({ open: false, studyBlock: null })}
          studyBlock={studyBlockModalState.studyBlock}
          subjects={subjectsList}
          defaultSubjectId={subjectId}
          defaultTopicId={studyBlockModalState.defaultTopicId}
          defaultAssessmentId={studyBlockModalState.defaultAssessmentId}
          defaultDate={studyBlockModalState.defaultDate}
          defaultBlockType={studyBlockModalState.defaultBlockType}
          defaultTitle={studyBlockModalState.defaultTitle}
          onSubmit={async (input) => {
            if (studyBlockModalState.studyBlock) {
              await updateStudyBlock(studyBlockModalState.studyBlock.id, input);
              notify('Study block updated.');
            } else {
              await createStudyBlock(input);
              notify('Study block scheduled.');
            }
            setStudyBlockModalState({ open: false, studyBlock: null });
          }}
        />
      )}

      {/* Mastery Evidence Modal */}
      {masteryEvidenceTopic && (
        <MasteryEvidenceModal
          open={Boolean(masteryEvidenceTopic)}
          onClose={() => setMasteryEvidenceTopic(null)}
          topic={masteryEvidenceTopic}
          onConfirm={handleMasteryEvidenceConfirm}
        />
      )}

      {/* Confidence Regression Confirmation Modal */}
      {regressionModalState.open && regressionModalState.topic && (
        <ConfidenceRegressionModal
          open={regressionModalState.open}
          topic={regressionModalState.topic}
          targetConfidence={regressionModalState.targetConfidence}
          onConfirm={handleConfirmRegression}
          onCancel={handleCancelRegression}
        />
      )}

      {/* Unit Modal */}
      <SyllabusUnitDialog
        open={unitModalState.open}
        onClose={() => setUnitModalState({ open: false, unit: null })}
        onSave={handleSaveUnit}
        subjectId={subjectId}
        defaultUnitNumber={units.length + 1}
        initialUnit={unitModalState.unit}
      />

      {/* Topic Modal */}
      <TopicDialog
        open={topicModalState.open}
        onClose={() => setTopicModalState({ open: false, unitId: '', topic: null })}
        onSave={handleSaveTopic}
        unitId={topicModalState.unitId}
        subjectId={subjectId}
        initialTopic={topicModalState.topic}
      />

      {/* Edit Subject Modal */}
      <SubjectDialog
        open={editSubjectOpen}
        onClose={() => setEditSubjectOpen(false)}
        onSave={handleSaveSubject}
        profileId={subject.profileId}
        initialSubject={subject}
      />

      {/* Note Creation Modal */}
      <Modal
        title={noteTargetTopicId ? 'New Topic Note' : 'New Subject Note'}
        open={noteDialogOpen}
        onClose={() => setNoteDialogOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateNoteSubmit(e)} className="form">
          <div className="field">
            <label htmlFor="note-type">Note Type</label>
            <select
              id="note-type"
              value={noteType}
              onChange={(e) => setNoteType(e.target.value as 'quickNote' | 'stickyNote')}
            >
              <option value="quickNote">Quick Note (Rich formatting)</option>
              <option value="stickyNote">Sticky Note (Memo)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="note-title">Title</label>
            <input
              id="note-title"
              type="text"
              placeholder="Note title…"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="note-content">Content</label>
            <textarea
              id="note-content"
              rows={4}
              placeholder="Note content, formulas, takeaways…"
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
            />
          </div>

          <div className="dialog-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setNoteDialogOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="button primary" disabled={submittingNote}>
              {submittingNote ? 'Saving…' : 'Save Note'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
