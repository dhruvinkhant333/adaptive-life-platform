import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Edit2,
  GraduationCap,
  Play,
  Plus,
} from 'lucide-react';
import type { AppData } from '../../app/types';
import { repos } from '../../app/providers/services';
import type {
  AcademicProfile,
  AcademicProfileInput,
  GradingScale,
  StudyPlanBlockType,
  Subject,
  SubjectInput,
  SyllabusTopic,
} from '../../data/schemas';
import { addDays, toDateKey } from '../../utils/dates';
import { AcademicProfileDialog } from './AcademicProfileDialog';
import { SubjectDialog } from './SubjectDialog';
import { StudyBlockDialog } from './StudyBlockDialog';
import { useStudyPlanner } from './hooks/useStudyPlanner';
import { getLearningTerms } from './utils/learningContext';

interface AcademicOverviewProps {
  data: AppData;
  notify(message: string): void;
  profile: AcademicProfile | null;
  subjects: Subject[];
  loading: boolean;
  onSaveProfile(input: AcademicProfileInput): Promise<AcademicProfile>;
  onCreateSubject(input: SubjectInput): Promise<Subject>;
}

function formatTargetGrade(profile: AcademicProfile): string {
  if (profile.gradingScale === 'letter') {
    return profile.targetGrade ? `Target: Grade ${profile.targetGrade}` : 'Letter Grade';
  }
  if (profile.targetGpa !== null) {
    if (profile.gradingScale === 'gpa_10') return `Target: ${profile.targetGpa} / 10.0 GPA`;
    if (profile.gradingScale === 'gpa_4') return `Target: ${profile.targetGpa} / 4.0 GPA`;
    if (profile.gradingScale === 'percentage') return `Target: ${profile.targetGpa}%`;
  }
  return 'GPA Target Unset';
}

function formatScaleLabel(scale: GradingScale): string {
  switch (scale) {
    case 'gpa_10':
      return '10.0 Scale';
    case 'gpa_4':
      return '4.0 Scale';
    case 'percentage':
      return 'Percentage (0–100%)';
    case 'letter':
      return 'Letter Grading';
    default:
      return scale;
  }
}

function getDaysRemaining(dateKey: string, today: string): string {
  if (dateKey === today) return 'Today';
  const diffDays = Math.ceil(
    (new Date(dateKey + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) /
      (1000 * 60 * 60 * 24),
  );
  if (diffDays === 1) return 'Tomorrow';
  return `in ${diffDays} days`;
}

export function AcademicOverview({
  data,
  notify,
  profile,
  subjects,
  loading,
  onSaveProfile,
  onCreateSubject,
}: AcademicOverviewProps) {
  const navigate = useNavigate();

  // Modals state
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [subjectDialogOpen, setSubjectDialogOpen] = useState(false);
  const [studyBlockModalState, setStudyBlockModalState] = useState<{
    open: boolean;
    defaultSubjectId?: string;
    defaultTopicId?: string | null;
    defaultAssessmentId?: string | null;
    defaultBlockType?: StudyPlanBlockType;
    defaultTitle?: string;
    defaultDate?: string;
  }>({
    open: false,
  });

  // Filter semester
  const [selectedSemester, setSelectedSemester] = useState<string>('current');
  const [radarExpanded, setRadarExpanded] = useState(false);

  // Study Planner Hook for recommendations, assessments, and study blocks
  const {
    recommendations,
    assessments,
    createStudyBlock,
    refresh: refreshPlanner,
  } = useStudyPlanner();

  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const examHorizon = useMemo(() => {
    const horizonEnd = addDays(todayKey, 14);
    return assessments
      .filter((a) => a.date >= todayKey && a.date <= horizonEnd)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [assessments, todayKey]);

  // Topics per subject state
  const [topicsMap, setTopicsMap] = useState<Record<string, SyllabusTopic[]>>({});

  // Load topics across all subjects
  useEffect(() => {
    let cancelled = false;
    const fetchAllTopics = async () => {
      if (subjects.length === 0) {
        setTopicsMap({});
        return;
      }
      try {
        const results = await Promise.all(
          subjects.map(async (s) => ({
            subjectId: s.id,
            topics: await repos.academic.listTopicsForSubject(s.id),
          })),
        );
        if (!cancelled) {
          const map: Record<string, SyllabusTopic[]> = {};
          for (const item of results) {
            map[item.subjectId] = item.topics;
          }
          setTopicsMap(map);
        }
      } catch (err) {
        console.error('Failed to load syllabus topics:', err);
      }
    };

    void fetchAllTopics();
    return () => {
      cancelled = true;
    };
  }, [subjects]);

  // Filtered subjects based on selected semester
  const filteredSubjects = useMemo(() => {
    if (selectedSemester === 'all') return subjects;
    if (selectedSemester === 'current') {
      const currentSem = profile?.currentSemester ?? 1;
      return subjects.filter((s) => s.semester === currentSem);
    }
    const semNum = parseInt(selectedSemester, 10);
    return subjects.filter((s) => s.semester === semNum);
  }, [subjects, selectedSemester, profile]);

  // Semester tabs list
  const semesterTabs = useMemo(() => {
    const totalSem = profile?.totalSemesters ?? 8;
    const currentSem = profile?.currentSemester ?? 1;
    const tabs: Array<{ id: string; label: string }> = [
      { id: 'current', label: `Current (Sem ${currentSem})` },
      { id: 'all', label: 'All Semesters' },
    ];
    for (let i = 1; i <= totalSem; i++) {
      tabs.push({ id: String(i), label: `Sem ${i}` });
    }
    return tabs;
  }, [profile]);

  const handleStartTopicFocus = (topic: SyllabusTopic, subject: Subject) => {
    data.startFocus(topic.estimatedMinutes || 25, null, subject.id, topic.id);
    notify(`Focus session started for ${topic.title}`);
    navigate('/focus');
  };

  const terms = useMemo(() => getLearningTerms(profile?.degree), [profile]);

  const isAcademic = useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage?.getItem('alp_learning_track');
        if (stored && ['professional', 'vocational', 'self_directed'].includes(stored)) {
          return false;
        }
      } catch {
        // ignore
      }
    }
    return terms.profileLabel === 'Academic Degree';
  }, [terms]);

  if (loading) {
    return <div className="page-loading" role="status">Loading academic workspace…</div>;
  }

  const currentSemesterProgress = profile
    ? Math.round((profile.currentSemester / profile.totalSemesters) * 100)
    : 0;

  return (
    <div className="learn-overview-container">
      {/* 1. Profile Hero Section */}
      {!profile ? (
        <section className="learn-onboarding-banner" aria-label="Academic onboarding banner">
          <div className="learn-onboarding-icon" aria-hidden="true">
            <GraduationCap size={36} />
          </div>
          <div className="learn-onboarding-copy">
            <h2>Welcome to Learn & Academics</h2>
            <p>
              Build your university course syllabus, track topic-level confidence, demonstrate genuine
              mastery with evidence, and organize focused study sessions.
            </p>
          </div>
          <button
            type="button"
            className="button primary"
            onClick={() => setProfileDialogOpen(true)}
            aria-label="Set up academic profile"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Set Up Academic Profile</span>
          </button>
        </section>
      ) : (
        <section className="learn-profile-hero" aria-label="Academic profile summary">
          <div className="learn-profile-info">
            <div className="learn-profile-title-row">
              <GraduationCap size={24} className="text-accent" aria-hidden="true" />
              <div>
                <h1 className="learn-profile-degree">{profile.degree}</h1>
                <p className="learn-profile-institution">{profile.institution}</p>
              </div>
            </div>

            {isAcademic ? (
              <>
                <div className="learn-profile-meta-pills">
                  <span className="learn-meta-pill">
                    {terms.stageLabel} {profile.currentSemester} of {profile.totalSemesters}
                  </span>
                  <span className="learn-meta-pill">{formatScaleLabel(profile.gradingScale)}</span>
                  <span className="learn-meta-pill">{formatTargetGrade(profile)}</span>
                </div>

                {/* Semester progress bar */}
                <div
                  className="learn-sem-progress-bar"
                  role="progressbar"
                  aria-valuenow={profile.currentSemester}
                  aria-valuemin={1}
                  aria-valuemax={profile.totalSemesters}
                  aria-label={`Academic degree progress: ${currentSemesterProgress}% completed`}
                >
                  <div
                    className="learn-sem-progress-fill"
                    style={{ width: `${currentSemesterProgress}%` }}
                  />
                </div>
              </>
            ) : (
              <div className="learn-profile-meta-pills">
                <span className="learn-meta-pill learn-meta-track">
                  {terms.profileLabel}
                </span>
                <span className="learn-meta-pill">
                  {subjects.filter((s) => s.status === 'active').length} Active {terms.subjectsLabel}
                </span>
              </div>
            )}
          </div>

          <div className="learn-profile-actions">
            <button
              type="button"
              className="button secondary small"
              onClick={() => setProfileDialogOpen(true)}
              aria-label="Edit academic profile"
            >
              <Edit2 size={14} aria-hidden="true" />
              <span>Edit Profile</span>
            </button>
          </div>
        </section>
      )}

      {/* Continue Studying Quick-Action */}
      {recommendations.length > 0 && (() => {
        const topRec = recommendations[0];
        const topSubject = subjects.find((s) => s.id === topRec.subjectId);
        const topTopic = topicsMap[topRec.subjectId]?.find((t) => t.id === topRec.topicId);
        if (!topTopic || !topSubject) return null;
        return (
          <section className="learn-continue-card" aria-label="Continue studying recommendation">
            <div className="learn-continue-content">
              <div className="learn-continue-badge">
                <Play size={13} aria-hidden="true" />
                <span>Continue Studying</span>
              </div>
              <h3 className="learn-continue-title">{topTopic.title}</h3>
              <p className="learn-continue-subtitle">
                {topSubject.name} {topSubject.code ? `(${topSubject.code})` : ''} · {topRec.reason}
              </p>
            </div>
            <button
              type="button"
              className="button primary small learn-continue-btn"
              onClick={() => handleStartTopicFocus(topTopic, topSubject)}
              aria-label={`Start studying ${topTopic.title}`}
            >
              <Play size={14} aria-hidden="true" />
              <span>Study Now ({topTopic.estimatedMinutes || 25}m)</span>
            </button>
          </section>
        );
      })()}

      {/* 2. Revision Radar (prioritized recommendations) */}
      {recommendations.length > 0 && (
        <section className="learn-revision-radar" aria-label="Revision radar">
          <div className="learn-radar-header">
            <div className="learn-radar-title">
              <AlertTriangle size={18} className="text-warning" aria-hidden="true" />
              <h3>Revision Radar ({recommendations.length})</h3>
            </div>
            {recommendations.length > 2 && (
              <button
                type="button"
                className="learn-radar-toggle-btn"
                onClick={() => setRadarExpanded((prev) => !prev)}
                aria-expanded={radarExpanded}
                aria-label={radarExpanded ? 'Show fewer recommendations' : `Show all ${recommendations.length} recommendations`}
              >
                {radarExpanded ? 'Show Less' : `Show All (${recommendations.length})`}
              </button>
            )}
            <small>Curriculum topics prioritized by upcoming exams, retention status, and mastery progress</small>
          </div>

          <div className="learn-radar-items-grid">
            {(radarExpanded ? recommendations : recommendations.slice(0, 8)).map((rec) => {
              const subject = subjects.find((s) => s.id === rec.subjectId);
              const topic = topicsMap[rec.subjectId]?.find((t) => t.id === rec.topicId);
              return (
                <div key={rec.topicId} className="learn-radar-card">
                  <div className="learn-radar-card-top">
                    <span
                      className="learn-radar-subject"
                      style={{
                        borderColor: subject?.color ?? 'var(--line)',
                        color: subject?.color ?? 'var(--fg)',
                      }}
                    >
                      {subject?.code || subject?.name || 'Subject'}
                    </span>
                    <span className="learn-radar-conf">
                      Confidence: {rec.confidence === 0 ? 'Unassessed' : `${rec.confidence}/5`}
                    </span>
                  </div>
                  <div>
                    <span className={`learn-reason-badge tier-${rec.tier}`}>
                      {rec.reason}
                    </span>
                  </div>
                  <strong className="learn-radar-topic-title" title={rec.topicTitle}>
                    {rec.topicTitle}
                  </strong>
                  <div className="learn-radar-card-actions">
                    {topic && subject && (
                      <button
                        type="button"
                        className="button primary small"
                        onClick={() => handleStartTopicFocus(topic, subject)}
                        aria-label={`Review ${topic.title}`}
                      >
                        <Play size={12} aria-hidden="true" />
                        <span>Review ({topic.estimatedMinutes || 25}m)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() =>
                        setStudyBlockModalState({
                          open: true,
                          defaultSubjectId: rec.subjectId,
                          defaultTopicId: rec.topicId,
                          defaultAssessmentId: rec.assessmentId ?? undefined,
                          defaultBlockType: rec.tier === 'critical_exam' ? 'exam_prep' : 'revision',
                          defaultTitle:
                            rec.tier === 'critical_exam'
                              ? `Prep: ${rec.topicTitle}`
                              : `Revise: ${rec.topicTitle}`,
                          defaultDate: addDays(todayKey, 1),
                        })
                      }
                      aria-label={`Schedule study session for ${rec.topicTitle}`}
                    >
                      <Calendar size={12} aria-hidden="true" />
                      <span>Schedule</span>
                    </button>
                    {subject && (
                      <button
                        type="button"
                        className="button tertiary small"
                        onClick={() => navigate(`/learn/subjects/${subject.id}`)}
                        aria-label={`View syllabus for ${subject.name}`}
                      >
                        <span>View Syllabus</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Exam Horizon (upcoming assessments in next 14 days) */}
      {examHorizon.length > 0 && (
        <section className="learn-exam-horizon" aria-label="Exam horizon">
          <div className="learn-horizon-header">
            <div className="learn-horizon-title">
              <Calendar size={18} className="text-accent" aria-hidden="true" />
              <h3>Exam Horizon ({examHorizon.length})</h3>
            </div>
            <small>Assessments scheduled within the next 14 days</small>
          </div>

          <div className="learn-horizon-grid">
            {examHorizon.map((assessment) => {
              const subject = subjects.find((s) => s.id === assessment.subjectId);
              const daysLabel = getDaysRemaining(assessment.date, todayKey);
              return (
                <div key={assessment.id} className="learn-horizon-card">
                  <div className="learn-horizon-card-top">
                    <span
                      className="learn-radar-subject"
                      style={{
                        borderColor: subject?.color ?? 'var(--line)',
                        color: subject?.color ?? 'var(--fg)',
                      }}
                    >
                      {subject?.code || subject?.name || 'Subject'}
                    </span>
                    <span className="learn-horizon-days">{daysLabel}</span>
                  </div>
                  <strong className="learn-horizon-title-text" title={assessment.title}>
                    {assessment.title}
                  </strong>
                  <div className="learn-horizon-meta">
                    <span>{assessment.type.toUpperCase()}</span>
                    {assessment.weightage !== null && (
                      <>
                        <span>·</span>
                        <span>{assessment.weightage}% weight</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{assessment.date}</span>
                  </div>
                  <div className="learn-radar-card-actions">
                    <button
                      type="button"
                      className="button primary small"
                      onClick={() =>
                        setStudyBlockModalState({
                          open: true,
                          defaultSubjectId: assessment.subjectId,
                          defaultAssessmentId: assessment.id,
                          defaultBlockType: 'exam_prep',
                          defaultTitle: `Prep: ${assessment.title}`,
                          defaultDate: assessment.date > todayKey ? todayKey : assessment.date,
                        })
                      }
                      aria-label={`Plan study session for ${assessment.title}`}
                    >
                      <Plus size={12} aria-hidden="true" />
                      <span>Plan Study</span>
                    </button>
                    {subject && (
                      <button
                        type="button"
                        className="button tertiary small"
                        onClick={() => navigate(`/learn/subjects/${subject.id}`)}
                        aria-label={`View subject ${subject.name}`}
                      >
                        <span>View Subject</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Subjects Section Header & Controls */}
      <section className="learn-subjects-section" aria-label="Academic subjects">
        <div className="learn-section-toolbar">
          <div className="learn-toolbar-left">
            <h2>{terms.subjectsLabel}</h2>
            <span className="learn-subject-count-pill">{filteredSubjects.length}</span>
          </div>

          <div className="learn-toolbar-right">
            <button
              type="button"
              className="button primary"
              onClick={() => {
                if (!profile) {
                  notify('Please create an academic profile first.');
                  setProfileDialogOpen(true);
                  return;
                }
                setSubjectDialogOpen(true);
              }}
              aria-label="Add Subject"
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add Subject</span>
            </button>
          </div>
        </div>

        {/* Mobile Semester Select */}
        <div className="learn-semester-select-wrapper">
          <label htmlFor="mobile-semester-filter" className="sr-only">
            Filter courses by semester
          </label>
          <select
            id="mobile-semester-filter"
            className="learn-semester-select"
            value={selectedSemester}
            onChange={(e) => setSelectedSemester(e.target.value)}
            aria-label="Filter courses by semester"
          >
            {semesterTabs.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.label}
              </option>
            ))}
          </select>
        </div>

        {/* Semester Filter Tabs */}
        <div className="learn-semester-tabs" role="tablist" aria-label="Filter courses by semester">
          {semesterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selectedSemester === tab.id}
              className={`learn-sem-tab ${selectedSemester === tab.id ? 'active' : ''}`}
              onClick={() => setSelectedSemester(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Subjects Grid */}
        {filteredSubjects.length === 0 ? (
          <div className="learn-empty-subjects" role="status">
            <BookOpen size={36} className="text-muted" aria-hidden="true" />
            <h3>No courses for this semester</h3>
            <p>
              Add the courses you are currently taking or planning to take to start organizing your syllabus.
            </p>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                if (!profile) {
                  setProfileDialogOpen(true);
                  return;
                }
                setSubjectDialogOpen(true);
              }}
              aria-label="Add Course Subject"
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add Course Subject</span>
            </button>
          </div>
        ) : (
          <div className="learn-subjects-grid">
            {filteredSubjects.map((subject) => {
              const topics = topicsMap[subject.id] || [];
              const mastered = topics.filter((t) => t.masteryState === 'mastered').length;
              const percent =
                topics.length > 0 ? Math.round((mastered / topics.length) * 100) : 0;

              return (
                <article
                  key={subject.id}
                  className="learn-subject-card"
                  style={{ borderTopColor: subject.color }}
                  onClick={() => navigate(`/learn/subjects/${subject.id}`)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/learn/subjects/${subject.id}`);
                    }
                  }}
                  aria-label={`${subject.name} (${subject.code || 'No code'}). ${topics.length} topics, ${percent}% mastered.`}
                >
                  <div className="learn-card-header">
                    <span
                      className="learn-color-pip"
                      style={{ backgroundColor: subject.color }}
                      aria-hidden="true"
                    />
                    <div className="learn-card-code-status">
                      {subject.code && <span className="learn-card-code">{subject.code}</span>}
                      <span className={`learn-status-pill status-${subject.status}`}>
                        {subject.status}
                      </span>
                    </div>
                  </div>

                  <h3 className="learn-card-title">{subject.name}</h3>

                  <div className="learn-card-meta">
                    <span>Sem {subject.semester}</span>
                    <span>·</span>
                    <span>{subject.credits} Credits</span>
                    <span>·</span>
                    <span>{topics.length} Topics</span>
                  </div>

                  <div className="learn-card-progress">
                    <div className="learn-progress-labels">
                      <small>Mastery Progress</small>
                      <small className="learn-progress-val">
                        {topics.length > 0 ? `${mastered}/${topics.length} (${percent}%)` : '0 topics'}
                      </small>
                    </div>
                    <div className="learn-progress-track">
                      <div
                        className="learn-progress-bar"
                        style={{ width: `${percent}%`, backgroundColor: subject.color }}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Academic Profile Modal */}
      <AcademicProfileDialog
        open={profileDialogOpen}
        onClose={() => setProfileDialogOpen(false)}
        onSave={async (input) => {
          await onSaveProfile(input);
          setProfileDialogOpen(false);
          notify('Academic profile saved.');
        }}
        initialProfile={profile}
      />

      {/* Subject Creation Modal */}
      {profile && (
        <SubjectDialog
          open={subjectDialogOpen}
          onClose={() => setSubjectDialogOpen(false)}
          onSave={async (input) => {
            await onCreateSubject(input);
            setSubjectDialogOpen(false);
            notify('Subject added successfully.');
          }}
          profileId={profile.id}
          defaultSemester={profile.currentSemester}
        />
      )}

      {/* Study Block Creation Modal */}
      {studyBlockModalState.open && (
        <StudyBlockDialog
          open={studyBlockModalState.open}
          onClose={() => setStudyBlockModalState({ open: false })}
          subjects={subjects}
          defaultSubjectId={studyBlockModalState.defaultSubjectId}
          defaultTopicId={studyBlockModalState.defaultTopicId}
          defaultAssessmentId={studyBlockModalState.defaultAssessmentId}
          defaultBlockType={studyBlockModalState.defaultBlockType}
          defaultTitle={studyBlockModalState.defaultTitle}
          defaultDate={studyBlockModalState.defaultDate}
          onSubmit={async (input) => {
            await createStudyBlock(input);
            await refreshPlanner();
            setStudyBlockModalState({ open: false });
            notify('Study session scheduled.');
          }}
        />
      )}
    </div>
  );
}
