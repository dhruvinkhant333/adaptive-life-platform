import { Route, Routes, useParams } from 'react-router-dom';
import type { AppData } from '../../app/types';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { useAcademicData } from './hooks/useAcademicData';
import { AcademicOverview } from './AcademicOverview';
import { SubjectWorkspace } from './SubjectWorkspace';
import './learn.css';

interface LearnWorkspaceProps {
  data: AppData;
  notify(message: string): void;
}

function SubjectRouteWrapper({
  data,
  notify,
  onUpdateSubject,
  onDeleteSubject,
}: {
  data: AppData;
  notify(message: string): void;
  onUpdateSubject: ReturnType<typeof useAcademicData>['updateSubject'];
  onDeleteSubject: ReturnType<typeof useAcademicData>['deleteSubject'];
}) {
  const { subjectId } = useParams<{ subjectId: string }>();
  if (!subjectId) {
    return null;
  }
  return (
    <SubjectWorkspace
      subjectId={subjectId}
      data={data}
      notify={notify}
      onUpdateSubject={onUpdateSubject}
      onDeleteSubject={onDeleteSubject}
    />
  );
}

export function LearnWorkspace({ data, notify }: LearnWorkspaceProps) {
  const {
    profile,
    subjects,
    loading,
    error,
    refresh,
    saveProfile,
    createSubject,
    updateSubject,
    deleteSubject,
  } = useAcademicData(data.academicRevision);

  const handleCreateSubject = async (input: Parameters<typeof createSubject>[0]) => {
    const res = await createSubject(input);
    void data.refreshAcademic();
    return res;
  };
  const handleUpdateSubject = async (id: string, patch: Parameters<typeof updateSubject>[1]) => {
    const res = await updateSubject(id, patch);
    void data.refreshAcademic();
    return res;
  };
  const handleDeleteSubject = async (id: string) => {
    await deleteSubject(id);
    void data.refreshAcademic();
  };

  if (error) {
    return (
      <div className="learn-error-banner" role="alert">
        <span>Academic data error: {error}</span>
        <button
          type="button"
          className="button secondary small"
          onClick={() => void refresh()}
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <ErrorBoundary fallbackTitle="Learn workspace could not be displayed">
      <div className="learn-root-container">
        <Routes>
          <Route
            index
            element={
              <AcademicOverview
                data={data}
                notify={notify}
                profile={profile}
                subjects={subjects}
                loading={loading}
                onSaveProfile={saveProfile}
                onCreateSubject={handleCreateSubject}
              />
            }
          />
          <Route
            path="subjects/:subjectId"
            element={
              <SubjectRouteWrapper
                data={data}
                notify={notify}
                onUpdateSubject={handleUpdateSubject}
                onDeleteSubject={handleDeleteSubject}
              />
            }
          />
          <Route
            path="*"
            element={
              <AcademicOverview
                data={data}
                notify={notify}
                profile={profile}
                subjects={subjects}
                loading={loading}
                onSaveProfile={saveProfile}
                onCreateSubject={handleCreateSubject}
              />
            }
          />
        </Routes>
      </div>
    </ErrorBoundary>
  );
}
