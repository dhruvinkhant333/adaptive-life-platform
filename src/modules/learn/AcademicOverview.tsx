import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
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
  Subject,
  SubjectInput,
  SyllabusTopic,
} from '../../data/schemas';
import { AcademicProfileDialog } from './AcademicProfileDialog';
import { SubjectDialog } from './SubjectDialog';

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

  // Filter semester
  const [selectedSemester, setSelectedSemester] = useState<string>('current');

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

  // Aggregate topics needing revision across all active subjects
  const revisionTopics = useMemo(() => {
    const list: Array<{ topic: SyllabusTopic; subject: Subject }> = [];
    for (const subject of subjects) {
      if (subject.status !== 'active') continue;
      const topics = topicsMap[subject.id] || [];
      for (const topic of topics) {
        if (topic.masteryState === 'revision') {
          list.push({ topic, subject });
        }
      }
    }
    return list;
  }, [subjects, topicsMap]);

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

            <div className="learn-profile-meta-pills">
              <span className="learn-meta-pill">
                Semester {profile.currentSemester} of {profile.totalSemesters}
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

      {/* 2. Revision Radar (cross-subject topics needing attention) */}
      {revisionTopics.length > 0 && (
        <section className="learn-revision-radar" aria-label="Revision radar">
          <div className="learn-radar-header">
            <div className="learn-radar-title">
              <AlertTriangle size={18} className="text-warning" aria-hidden="true" />
              <h3>Revision Radar ({revisionTopics.length})</h3>
            </div>
            <small>Topics with regressed confidence requiring active review</small>
          </div>

          <div className="learn-radar-items-grid">
            {revisionTopics.map(({ topic, subject }) => (
              <div key={topic.id} className="learn-radar-card">
                <div className="learn-radar-card-top">
                  <span
                    className="learn-radar-subject"
                    style={{ borderColor: subject.color, color: subject.color }}
                  >
                    {subject.code || subject.name}
                  </span>
                  <span className="learn-radar-conf">
                    Confidence: {topic.confidence === 0 ? 'Unassessed' : `${topic.confidence}/5`}
                  </span>
                </div>
                <strong className="learn-radar-topic-title">{topic.title}</strong>
                <div className="learn-radar-card-actions">
                  <button
                    type="button"
                    className="button primary small"
                    onClick={() => handleStartTopicFocus(topic, subject)}
                    aria-label={`Review ${topic.title}`}
                  >
                    <Play size={12} aria-hidden="true" />
                    <span>Review ({topic.estimatedMinutes}m)</span>
                  </button>
                  <button
                    type="button"
                    className="button tertiary small"
                    onClick={() => navigate(`/learn/subjects/${subject.id}`)}
                    aria-label={`View syllabus for ${subject.name}`}
                  >
                    <span>View Syllabus</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Subjects Section Header & Controls */}
      <section className="learn-subjects-section" aria-label="Academic subjects">
        <div className="learn-section-toolbar">
          <div className="learn-toolbar-left">
            <h2>Course Subjects</h2>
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
    </div>
  );
}
