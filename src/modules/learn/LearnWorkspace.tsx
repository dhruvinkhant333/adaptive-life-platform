import { Route, Routes, useParams } from 'react-router-dom';
import type { AppData } from '../../app/types';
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
    saveProfile,
    createSubject,
    updateSubject,
    deleteSubject,
  } = useAcademicData();

  if (error) {
    return (
      <div className="learn-error-banner" role="alert">
        <span>Academic data error: {error}</span>
      </div>
    );
  }

  return (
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
              onCreateSubject={createSubject}
            />
          }
        />
        <Route
          path="subjects/:subjectId"
          element={
            <SubjectRouteWrapper
              data={data}
              notify={notify}
              onUpdateSubject={updateSubject}
              onDeleteSubject={deleteSubject}
            />
          }
        />
      </Routes>
    </div>
  );
}
