import type { ReactNode } from 'react';
import { FolderKanban, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Project, Task } from '../../../data/schemas';
import { projectProgress } from '../../../utils/projectProgress';

interface ProjectOverviewWidgetProps {
  projects: readonly Project[];
  tasks: readonly Task[];
  dragHandle?: ReactNode;
}

export function ProjectOverviewWidget({ projects, tasks, dragHandle }: ProjectOverviewWidgetProps) {
  const activeProjects = projects.filter((project) => project.status === 'active');

  return (
    <>
      <header className="widget-header">
        <div className="widget-title-icon">
          {dragHandle}
          <FolderKanban size={16} aria-hidden="true" />
          <h2>Project overview</h2>
        </div>
        <span>{activeProjects.length} active</span>
      </header>
      <div className="widget-body">
        <p className="weekly-summary-subtitle">Progress and open tasks across active projects.</p>
        {activeProjects.length > 0 ? (
          <ul className="project-overview-list" aria-label="Active projects overview">
            {activeProjects.slice(0, 5).map((project) => {
              const progress = projectProgress(project.id, tasks);
              const openCount = progress.total - progress.completed;
              return (
                <li key={project.id} className="project-overview-item">
                  <div className="project-overview-header">
                    <span className="project-overview-title">
                      <span
                        className="project-color-dot"
                        style={{ backgroundColor: project.color }}
                        aria-hidden="true"
                      />
                      <Link to={`/plan/projects/${encodeURIComponent(project.id)}`}>{project.name}</Link>
                    </span>
                    <b>{progress.percent}%</b>
                  </div>
                  <div
                    className="project-progress-track"
                    role="progressbar"
                    aria-label={`${project.name} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress.percent}
                  >
                    <span style={{ width: `${progress.percent}%`, backgroundColor: project.color }} />
                  </div>
                  <div className="project-overview-meta">
                    <span>
                      {progress.total === 0
                        ? 'No tasks yet'
                        : `${progress.completed} of ${progress.total} tasks complete`}
                    </span>
                    {openCount > 0 && <span>{openCount} open</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="widget-empty">
            <p>No active projects. Create a project in Plan to organize your work.</p>
          </div>
        )}
        <Link to="/plan/projects" className="widget-footer-link">
          View all projects <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}
