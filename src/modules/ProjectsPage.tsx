import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Archive, ArrowLeft, ArrowRight, FolderKanban, Pencil, Plus, RotateCcw, Search } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { repos } from '../app/providers/services';
import type { AppData } from '../app/types';
import { Modal } from '../components/dialogs/Modal';
import { ProjectInputSchema, type Project, type ProjectInput } from '../data/schemas';
import { PageHeader } from '../components/PageHeader';
import { TaskWorkspaceList } from './TaskWorkspaceList';
import { PlanningNavigation } from './PlanningPages';
import { projectProgress } from '../utils/projectProgress';

interface ProjectsPageProps {
  data: AppData;
  onQuickAdd(projectId: string): void;
  notify(message: string): void;
}

export function ProjectsPage({ data, onQuickAdd, notify }: ProjectsPageProps) {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [dialogProject, setDialogProject] = useState<Project | null | undefined>(undefined);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived'>('active');
  const [query, setQuery] = useState('');
  const project = projectId ? data.projects.find((item) => item.id === projectId) : undefined;
  const filteredProjects = useMemo(() => data.projects
    .filter((item) => item.status === statusFilter)
    .filter((item) => `${item.name} ${item.description}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [data.projects, query, statusFilter]);

  const saveProject = async (input: ProjectInput) => {
    if (dialogProject) {
      await repos.projects.update(dialogProject.id, input);
      notify('Project updated.');
    } else {
      await repos.projects.create(input);
      notify('Project created.');
    }
    await data.refreshProjects();
    setDialogProject(undefined);
  };

  const archiveProject = async () => {
    if (!project) return;
    try {
      await repos.projects.archive(project.id);
      await data.refreshProjects();
      setArchiveOpen(false);
      notify('Project archived. Its tasks remain available in the project history.');
    } catch (error) {
      data.showError(error instanceof Error ? error.message : 'Project could not be archived.');
    }
  };

  const restoreProject = async () => {
    if (!project) return;
    try {
      await repos.projects.restore(project.id);
      await data.refreshProjects();
      notify('Project restored.');
    } catch (error) {
      data.showError(error instanceof Error ? error.message : 'Project could not be restored.');
    }
  };

  if (projectId) {
    if (!project) return <section className="page">
      <div className="empty-state"><div className="empty-icon"><FolderKanban /></div><h1>Project not found</h1><p>It may have been removed from this device.</p><Link className="button secondary" to="/plan/projects">Back to projects</Link></div>
    </section>;
    const progress = projectProgress(project.id, data.tasks);
    const projectTasks = data.tasks.filter((task) => task.projectId === project.id);
    return <section className="page">
      <div className="project-detail-back"><Link to="/plan/projects"><ArrowLeft size={16} /> All projects</Link><span>/</span><span>{project.name}</span>
        <label className="project-switcher">Switch project<select aria-label="Switch project" value={project.id} onChange={(event) => navigate(`/plan/projects/${event.target.value}`)}>{data.projects.map((item) => <option key={item.id} value={item.id}>{item.name}{item.status === 'archived' ? ' (archived)' : ''}</option>)}</select></label>
      </div>
      <div className="project-detail-heading">
        <span className="project-mark large" style={{ backgroundColor: project.color }} aria-hidden="true" />
        <div className="project-detail-copy"><p className="eyebrow">{project.status === 'active' ? 'ACTIVE PROJECT' : 'ARCHIVED PROJECT'}</p><h1>{project.name}</h1><p>{project.description || 'No description added.'}</p></div>
        <div className="project-detail-actions">
          <button className="button secondary" onClick={() => setDialogProject(project)}><Pencil size={15} /> Edit project</button>
          {project.status === 'active'
            ? <button className="button secondary" onClick={() => setArchiveOpen(true)}><Archive size={15} /> Archive</button>
            : <button className="button primary" onClick={() => void restoreProject()}><RotateCcw size={15} /> Restore project</button>}
        </div>
      </div>
      <div className="project-detail-stats">
        <div className="project-progress-card"><div className="project-progress-summary"><span>Progress</span><b>{progress.percent}%</b></div><div className="project-progress-track" role="progressbar" aria-label={`${project.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}><span style={{ width: `${progress.percent}%`, backgroundColor: project.color }} /></div><small>{progress.completed} of {progress.total} tasks complete</small></div>
        <div className="project-stat"><span>Open tasks</span><b>{progress.total - progress.completed}</b></div>
        <div className="project-stat"><span>Completed</span><b>{progress.completed}</b></div>
        <div className="project-stat"><span>Created</span><b>{new Date(project.createdAt).toLocaleDateString()}</b></div>
      </div>
      <div className="project-task-heading"><div><h2>Tasks</h2><p>{project.status === 'archived' ? 'Historical tasks stay linked to this archived project.' : 'Tasks are optional and remain part of your main plan.'}</p></div>
        {project.status === 'active' && <button className="button primary" onClick={() => onQuickAdd(project.id)}><Plus size={16} /> Add task</button>}
      </div>
      {project.status === 'archived' && <p className="project-archive-note" role="status">Archived projects cannot receive new tasks. Restore this project to add or move tasks here.</p>}
      <PlanningNavigation />
      <TaskWorkspaceList key={`${project.id}-${project.status}`} tasks={projectTasks} projects={data.projects} data={data} notify={notify} projectId={project.id} completedContext={`project:${project.id}`} initialPlanningStatus="all" onQuickAdd={project.status === 'active' ? () => onQuickAdd(project.id) : undefined} />
      {dialogProject !== undefined && <ProjectDialog project={dialogProject} open onClose={() => setDialogProject(undefined)} onSave={saveProject} />}
      <Modal title="Archive project?" open={archiveOpen} onClose={() => setArchiveOpen(false)}>
        <div className="form-stack"><p><b>{project.name}</b> will move to Archived. Its tasks and history will stay linked and can still be viewed.</p><div className="dialog-actions"><button className="button secondary" onClick={() => setArchiveOpen(false)}>Cancel</button><button className="button primary" onClick={() => void archiveProject()}>Archive project</button></div></div>
      </Modal>
    </section>;
  }

  return <section className="page">
    <PageHeader
      eyebrow="PLAN & ORGANIZE"
      title="Projects"
      subtitle="Group related tasks when it helps. Your task list still works without projects."
      actions={<button className="button primary" onClick={() => setDialogProject(null)}><Plus size={16} /> New project</button>}
    />
    <PlanningNavigation />
    <div className="projects-toolbar">
      <div className="project-filter-tabs" role="group" aria-label="Project status">
        <button type="button" aria-pressed={statusFilter === 'active'} onClick={() => setStatusFilter('active')}>Active <span>{data.projects.filter((item) => item.status === 'active').length}</span></button>
        <button type="button" aria-pressed={statusFilter === 'archived'} onClick={() => setStatusFilter('archived')}>Archived <span>{data.projects.filter((item) => item.status === 'archived').length}</span></button>
      </div>
      <label className="project-search"><Search size={16} /><input type="search" aria-label="Find a project" placeholder="Find a project…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    </div>
    {filteredProjects.length ? <div className="project-grid">{filteredProjects.map((item) => {
      const progress = projectProgress(item.id, data.tasks);
      return <Link className="project-card" to={`/plan/projects/${item.id}`} key={item.id}>
        <div className="project-card-top"><span className="project-mark" style={{ backgroundColor: item.color }} aria-hidden="true" /><span className={`project-status ${item.status}`}>{item.status}</span><ArrowRight size={16} /></div>
        <h2>{item.name}</h2><p>{item.description || 'No description added.'}</p>
        <div className="project-card-progress"><div className="project-progress-summary"><span>{progress.completed} of {progress.total} tasks</span><b>{progress.percent}%</b></div><div className="project-progress-track" role="progressbar" aria-label={`${item.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}><span style={{ width: `${progress.percent}%`, backgroundColor: item.color }} /></div></div>
        <small className="project-updated">Updated {new Date(item.updatedAt).toLocaleDateString()}</small>
      </Link>;
    })}</div> : <div className="empty-state project-empty"><div className="empty-icon"><FolderKanban /></div><h2>{query ? 'No matching projects' : statusFilter === 'active' ? 'Start with a project, if it helps' : 'No archived projects'}</h2><p>{query ? 'Try another name or description.' : statusFilter === 'active' ? 'Projects are optional. Create one to group related tasks, or keep using your task list as usual.' : 'Projects you archive will be kept here with their task history.'}</p>{statusFilter === 'active' && !query && <button className="button primary" onClick={() => setDialogProject(null)}><Plus size={16} /> Create a project</button>}</div>}
    {dialogProject !== undefined && <ProjectDialog project={dialogProject} open onClose={() => setDialogProject(undefined)} onSave={saveProject} />}
  </section>;
}

function ProjectDialog({ project, open, onClose, onSave }: {
  project: Project | null;
  open: boolean;
  onClose(): void;
  onSave(input: ProjectInput): Promise<void>;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#3B82F6');
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setName(project?.name ?? '');
      setDescription(project?.description ?? '');
      setColor(project?.color ?? '#3B82F6');
      setError(null);
    }
  }, [open, project]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = ProjectInputSchema.safeParse({ name, description, color });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path[0];
      setError({ message: issue?.message ?? 'Check the project details.', field: typeof field === 'string' ? field : undefined });
      return;
    }
    setSaving(true);
    setError(null);
    try { await onSave(parsed.data); }
    catch (e) { setError({ message: e instanceof Error ? e.message : 'Project could not be saved.' }); }
    finally { setSaving(false); }
  };
  return <Modal title={project ? 'Edit project' : 'Create project'} open={open} onClose={onClose}>
    <form className="form-stack" onSubmit={(event) => void submit(event)}>
      <label>Project name<input autoFocus maxLength={100} value={name} onChange={(event) => setName(event.target.value)} required aria-invalid={error?.field === 'name'} aria-describedby={error?.field === 'name' ? 'project-form-error' : undefined} /></label>
      <label>Description <span className="optional-label">Optional</span><textarea maxLength={2000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What are you working toward?" aria-invalid={error?.field === 'description'} aria-describedby={error?.field === 'description' ? 'project-form-error' : undefined} /></label>
      <label>Project color<input className="project-color-input" aria-label="Project color" type="color" value={color} onChange={(event) => setColor(event.target.value)} aria-invalid={error?.field === 'color'} aria-describedby={error?.field === 'color' ? 'project-form-error' : undefined} /></label>
      <p className="project-dialog-hint">Project names do not need to be unique.</p>
      {error && <p className="form-error" id="project-form-error" role="alert">{error.message}</p>}
      <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" type="submit" disabled={saving}>{saving ? 'Saving…' : project ? 'Save changes' : 'Create project'}</button></div>
    </form>
  </Modal>;
}
