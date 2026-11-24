import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AlarmClock, ArrowRight, Bell, CalendarDays, CheckSquare, ChevronDown, Command, Compass, Flame, FolderKanban, GraduationCap, House, Inbox, Laptop, Menu, Moon, MoreHorizontal, Plus, Search, Settings2, ShieldCheck, Sparkles, Sun, Timer, X, type LucideIcon } from 'lucide-react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useTaskStore } from '../providers/services';
import type { AppData } from '../types';
import type { TaskInput } from '../../data/schemas';
import { DESKTOP_NAV, MODULES, MOBILE_NAV, visibleDesktopNav } from '../../data/modules';
import { Modal } from '../../components/dialogs/Modal';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { QuickAddDialog } from '../../features/quick-actions/QuickAddDialog';
import { SearchDialog } from '../../features/global-search/SearchDialog';

interface AppShellProps { data: AppData; onDismissError(): void }

const NAV_ICONS: Record<(typeof DESKTOP_NAV)[number]['id'], LucideIcon> = { today: House, plan: CheckSquare, calendar: CalendarDays, habits: Flame, focus: Timer, learn: GraduationCap, discover: Compass };
const Dashboard = lazy(() => import('../../modules/dashboard/AdaptiveDashboard').then((module) => ({ default: module.Dashboard })));
const DiscoverPage = lazy(() => import('../../modules/OtherPages').then((module) => ({ default: module.DiscoverPage })));
const MorePage = lazy(() => import('../../modules/OtherPages').then((module) => ({ default: module.MorePage })));
const PreviewPage = lazy(() => import('../../modules/OtherPages').then((module) => ({ default: module.PreviewPage })));
const SettingsPage = lazy(() => import('../../modules/OtherPages').then((module) => ({ default: module.SettingsPage })));
const FocusPage = lazy(() => import('../../modules/WorkspacePages').then((module) => ({ default: module.FocusPage })));
const HabitsPage = lazy(() => import('../../modules/WorkspacePages').then((module) => ({ default: module.HabitsPage })));
const PlanPage = lazy(() => import('../../modules/WorkspacePages').then((module) => ({ default: module.PlanPage })));
const ProjectsPage = lazy(() => import('../../modules/ProjectsPage').then((module) => ({ default: module.ProjectsPage })));
const InboxPage = lazy(() => import('../../modules/PlanningPages').then((module) => ({ default: module.InboxPage })));
const UpcomingPage = lazy(() => import('../../modules/PlanningPages').then((module) => ({ default: module.UpcomingPage })));
const OverduePage = lazy(() => import('../../modules/PlanningPages').then((module) => ({ default: module.OverduePage })));
const TaskDetailPage = lazy(() => import('../../modules/PlanningPages').then((module) => ({ default: module.TaskDetailPage })));
const CalendarPage = lazy(() => import('../../features/calendar/CalendarPage').then((module) => ({ default: module.CalendarPage })));
const LearnWorkspace = lazy(() => import('../../modules/learn/LearnWorkspace').then((module) => ({ default: module.LearnWorkspace })));

export function AppShell({ data, onDismissError }: AppShellProps) {
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const avatarRef = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState('');
  const [quickAddProjectId, setQuickAddProjectId] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const currentReturnPath = `${location.pathname}${location.search}${location.hash}`;
  const addTask = useTaskStore((state) => state.add);
  const tasks = useTaskStore((state) => state.tasks);
  const visibleNav = visibleDesktopNav(data.preferences.hiddenModules);
  const title = location.pathname === '/' ? 'Today' : location.pathname === '/more' ? 'More' : location.pathname === '/discover' ? 'Discover'
    : location.pathname.startsWith('/plan/projects') ? 'Projects'
      : location.pathname.startsWith('/plan/inbox') ? 'Inbox'
        : location.pathname.startsWith('/plan/upcoming') ? 'Upcoming'
          : location.pathname.startsWith('/plan/overdue') ? 'Overdue'
              : location.pathname.startsWith('/plan/task/') ? 'Task details'
                : location.pathname.startsWith('/plan/calendar') ? 'Calendar'
                  : location.pathname.startsWith('/learn') ? 'Learn'
              : MODULES.find((item) => item.path === location.pathname)?.label ?? (location.pathname === '/settings' ? 'Settings' : 'Adaptive Life');
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3500);
  };
  const createTask = async (input: TaskInput) => {
    await addTask(input);
    notify('Task created successfully.');
  };
  const openQuickAdd = (projectId: string | null = null) => {
    setQuickAddProjectId(projectId);
    setQuickAddOpen(true);
  };
  const openQuickAddForCurrentProject = () => {
    const project = data.projects.find((item) => location.pathname === `/plan/projects/${encodeURIComponent(item.id)}`);
    openQuickAdd(project?.id ?? null);
  };
  const navigateTo = (path: string) => {
    navigate(path);
    const fragment = path.split('#')[1];
    if (fragment) window.setTimeout(() => document.getElementById(fragment)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (avatarRef.current && !avatarRef.current.contains(event.target as Node)) {
        setAvatarMenuOpen(false);
      }
    };
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setAvatarMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleShortcut);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? 'drawer-open' : ''}`} aria-label="Main navigation">
      <div className="brand-row"><Link className="brand-mark" to="/" aria-label="Adaptive Life home"><Sparkles size={18} /></Link><Link to="/" className="brand-name">adaptive<span>life</span></Link><button className="icon-button expand-nav-button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen} aria-label={menuOpen ? 'Collapse navigation rail' : 'Expand navigation rail'}><Menu size={18} /></button><button className="icon-button drawer-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>
      <div className="workspace-switch"><span className="workspace-avatar">A</span><span><b>My workspace</b><small>Personal · Local</small></span><ChevronDown size={15} /></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav className="primary-nav">{visibleNav.map((item) => {
        const Icon = NAV_ICONS[item.id];
        return <Fragment key={item.path}><NavLink to={item.path} end={item.path === '/' || item.path === '/plan'} aria-label={item.label} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
          <span className={`nav-glyph glyph-${item.id}`} aria-hidden="true"><Icon size={18} /></span><span>{item.label}</span>{item.path === '/plan' && tasks.filter((task) => task.status === 'open').length > 0 && <small className="nav-count">{tasks.filter((task) => task.status === 'open').length}</small>}
        </NavLink>{item.id === 'plan' && <>
          <NavLink to="/plan/inbox" end aria-label="Inbox" title="Inbox" className={({ isActive }) => `nav-link nav-sub-link ${isActive ? 'active' : ''}`} onClick={() => setMenuOpen(false)}><span className="nav-glyph"><Inbox size={17} /></span><span>Inbox</span></NavLink>
          <NavLink to="/plan/upcoming" end aria-label="Upcoming" title="Upcoming" className={({ isActive }) => `nav-link nav-sub-link ${isActive ? 'active' : ''}`} onClick={() => setMenuOpen(false)}><span className="nav-glyph"><CalendarDays size={17} /></span><span>Upcoming</span></NavLink>
          <NavLink to="/plan/overdue" end aria-label="Overdue" title="Overdue" className={({ isActive }) => `nav-link nav-sub-link ${isActive ? 'active' : ''}`} onClick={() => setMenuOpen(false)}><span className="nav-glyph"><AlarmClock size={17} /></span><span>Overdue</span></NavLink>
          <NavLink to="/plan/projects" aria-label="Projects" title="Projects" className={({ isActive }) => `nav-link nav-sub-link ${isActive ? 'active' : ''}`} onClick={() => setMenuOpen(false)}><span className="nav-glyph"><FolderKanban size={17} /></span><span>Projects</span></NavLink>
        </>}</Fragment>;
      })}</nav>
      <div className="nav-caption secondary-caption">YOUR SPACE</div>
      <nav className="primary-nav"><NavLink to="/more" className={({ isActive }) => `nav-link ${isActive || location.pathname === '/settings' ? 'active' : ''}`}><span className="nav-glyph"><MoreHorizontal size={18} /></span><span>More</span></NavLink></nav>
      <div className="sidebar-bottom"><div className="storage-status"><span className="status-dot" /><span><b>Saved on this device</b><small>Local-only mode</small></span></div><Link className="profile-link" to={`/settings?returnTo=${encodeURIComponent(currentReturnPath)}`} state={{ returnTo: currentReturnPath }}><span className="profile-avatar">AL</span><span><b>Guest workspace</b><small>Settings & profile</small></span><Settings2 size={16} /></Link></div>
    </aside>
    {menuOpen && <button className="drawer-scrim" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} />}
    <div className="main-column">
      <header className="topbar">
        <div className="mobile-topbar-start"><button className="icon-button menu-button" aria-label="Open navigation menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={20} /></button><Link className="mobile-brand" to="/">adaptive<span>life</span></Link></div>
        <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><b>{title}</b></div>
        <div className="topbar-actions">
          <button className="global-search-trigger" onClick={() => setSearchOpen(true)} aria-label="Search (Control K)"><Search size={16} /><span>Search anything…</span><kbd><Command size={11} /> K</kbd></button>
          <button className="button primary quick-add-button" aria-label="Quick Add task" onClick={openQuickAddForCurrentProject}><Plus size={16} /><span>Quick Add</span></button>
          <button className="icon-button assistant-button" title="Assistant is not available in this milestone" aria-label="Assistant unavailable" onClick={() => notify('Assistant features are not available in this milestone.')}><Sparkles size={17} /></button>
          <button className="icon-button notification-button" aria-label="Notifications (not connected)" onClick={() => setNotificationsOpen(true)}><Bell size={17} /></button>
          <div className="avatar-quick-menu-container" ref={avatarRef}>
            <button
              type="button"
              className="topbar-avatar"
              aria-label="Open profile and settings"
              aria-haspopup="menu"
              aria-expanded={avatarMenuOpen}
              onClick={() => setAvatarMenuOpen((prev) => !prev)}
            >
              AL
            </button>
            {avatarMenuOpen && (
              <div className="avatar-quick-menu" role="menu" aria-label="Quick preferences">
                <div className="avatar-menu-header">
                  <b>Guest workspace</b>
                  <small><ShieldCheck size={12} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '3px' }} />Saved locally on this device</small>
                </div>
                <div className="avatar-theme-section">
                  <span className="avatar-theme-label">Theme</span>
                  <div className="avatar-theme-toggle" role="group" aria-label="Theme selection">
                    <button
                      type="button"
                      className={data.preferences.theme === 'light' ? 'active' : ''}
                      aria-pressed={data.preferences.theme === 'light'}
                      onClick={() => void data.updatePreferences({ theme: 'light' })}
                    >
                      <Sun size={12} /> Light
                    </button>
                    <button
                      type="button"
                      className={data.preferences.theme === 'dark' ? 'active' : ''}
                      aria-pressed={data.preferences.theme === 'dark'}
                      onClick={() => void data.updatePreferences({ theme: 'dark' })}
                    >
                      <Moon size={12} /> Dark
                    </button>
                    <button
                      type="button"
                      className={data.preferences.theme === 'system' ? 'active' : ''}
                      aria-pressed={data.preferences.theme === 'system'}
                      onClick={() => void data.updatePreferences({ theme: 'system' })}
                    >
                      <Laptop size={12} /> System
                    </button>
                  </div>
                </div>
                <div className="avatar-theme-section">
                  <span className="avatar-theme-label">Accent colour</span>
                  <div className="accent-choices" role="group" aria-label="Accent colour">
                    {[['Blue', '#3B82F6'], ['Violet', '#8B5CF6'], ['Teal', '#0F9D8A'], ['Amber', '#D18B12']].map(([label, color]) => (
                      <button
                        key={color}
                        type="button"
                        title={label}
                        aria-label={`${label} accent`}
                        aria-pressed={data.preferences.accent === color}
                        className="accent-choice"
                        style={{ backgroundColor: color }}
                        onClick={() => void data.updatePreferences({ accent: color })}
                      />
                    ))}
                  </div>
                </div>
                <div className="avatar-menu-actions">
                  <Link
                    to={`/settings?returnTo=${encodeURIComponent(currentReturnPath)}`}
                    state={{ returnTo: currentReturnPath }}
                    className="avatar-menu-link"
                    role="menuitem"
                    onClick={() => setAvatarMenuOpen(false)}
                  >
                    <Settings2 size={15} />
                    <span>All Settings & Preferences</span>
                    <ArrowRight size={13} style={{ marginLeft: 'auto' }} />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="main-content">
        {data.error && <div className="error-banner" role="alert"><span>Local data error: {data.error}</span><button className="icon-button" aria-label="Dismiss error" onClick={onDismissError}><X size={16} /></button></div>}
        <Suspense fallback={<div className="page-loading" role="status">Loading this workspace…</div>}>
          <ErrorBoundary fallbackTitle="This workspace encountered a problem">
            <Routes>
              <Route path="/" element={<Dashboard data={data} onQuickAdd={() => openQuickAdd()} notify={notify} />} />
              <Route path="/plan" element={<PlanPage data={data} onQuickAdd={() => openQuickAdd()} notify={notify} />} />
              <Route path="/plan/inbox" element={<InboxPage data={data} notify={notify} />} />
              <Route path="/plan/upcoming" element={<UpcomingPage data={data} notify={notify} />} />
              <Route path="/plan/overdue" element={<OverduePage data={data} notify={notify} />} />
              <Route path="/plan/task/:taskId" element={<TaskDetailPage data={data} notify={notify} />} />
              <Route path="/plan/projects" element={<ProjectsPage data={data} onQuickAdd={(projectId) => openQuickAdd(projectId)} notify={notify} />} />
              <Route path="/plan/projects/:projectId" element={<ProjectsPage data={data} onQuickAdd={(projectId) => openQuickAdd(projectId)} notify={notify} />} />
              <Route path="/plan/calendar" element={<CalendarPage data={data} />} />
              <Route path="/habits" element={<HabitsPage data={data} />} />
              <Route path="/focus" element={<FocusPage data={data} />} />
              <Route path="/learn/*" element={<LearnWorkspace data={data} notify={notify} />} />
              <Route path="/discover" element={<DiscoverPage data={data} />} />
              <Route path="/more" element={<MorePage data={data} />} />
              <Route path="/settings" element={<SettingsPage data={data} />} />
              {MODULES.filter((module) => !module.implemented).map((module) => <Route key={module.path} path={module.path} element={<PreviewPage title={module.label} description={module.description} />} />)}
              <Route path="*" element={<PreviewPage title="Page not found" description="This route is not available in this milestone." />} />
            </Routes>
          </ErrorBoundary>
        </Suspense>
      </main>
      <nav className="mobile-nav" aria-label="Mobile navigation">{MOBILE_NAV.map((item) => {
        const Icon = item.id === 'today' ? CalendarDays : item.id === 'plan' ? CheckSquare : item.id === 'focus' ? Timer : item.id === 'discover' ? Compass : MoreHorizontal;
        const pathname = location.pathname;
        const active = item.id === 'today'
          ? pathname === '/'
          : item.id === 'plan'
            ? pathname === '/plan' || pathname.startsWith('/plan/')
            : item.id === 'focus'
              ? pathname === '/focus'
              : item.id === 'discover'
                ? pathname === '/discover' || pathname === '/habits' || pathname === '/learn' || pathname.startsWith('/learn/')
                : ['/more', '/settings', '/progress', '/community', '/space', '/extensions'].includes(pathname);
        return <Link to={item.path} key={item.id} aria-current={active ? 'page' : undefined} className={`mobile-nav-link ${active ? 'active' : ''}`}><span className={`mobile-nav-icon mobile-${item.id}`} aria-hidden="true"><Icon size={19} /></span><span>{item.label}</span></Link>;
      })}</nav>
    </div>
    <QuickAddDialog open={quickAddOpen} onClose={() => { setQuickAddOpen(false); setQuickAddProjectId(null); }} onCreate={createTask} projects={data.projects} initialProjectId={quickAddProjectId} />
    <SearchDialog
      open={searchOpen}
      onClose={() => setSearchOpen(false)}
      tasks={tasks}
      projects={data.projects}
      habits={data.habits}
      notes={data.notes}
      academicSubjects={data.academicSubjects}
      academicTopics={data.academicTopics}
      hiddenModules={data.preferences.hiddenModules}
      widgets={data.widgets.map((widget) => widget.type)}
      onNavigate={navigateTo}
    />
    <Modal title="Notifications" open={notificationsOpen} onClose={() => setNotificationsOpen(false)}>
      <div className="notice-card"><b>Not connected</b><p>Production notifications and reminders are not implemented. This prototype does not request notification permissions.</p></div>
    </Modal>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
