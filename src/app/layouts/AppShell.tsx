import { lazy, Suspense, useEffect, useState } from 'react';
import { Bell, CalendarDays, CheckSquare, ChevronDown, Command, Compass, Flame, Menu, MoreHorizontal, Plus, Search, Settings2, Sparkles, Timer, X, type LucideIcon } from 'lucide-react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useTaskStore } from '../providers/services';
import type { AppData } from '../types';
import type { TaskInput } from '../../data/schemas';
import { DESKTOP_NAV, MODULES, MOBILE_NAV, visibleDesktopNav } from '../../data/modules';
import { Modal } from '../../components/dialogs/Modal';
import { QuickAddDialog } from '../../features/quick-actions/QuickAddDialog';
import { SearchDialog } from '../../features/global-search/SearchDialog';

interface AppShellProps { data: AppData; onDismissError(): void }

const NAV_ICONS: Record<(typeof DESKTOP_NAV)[number]['id'], LucideIcon> = { today: CalendarDays, plan: CheckSquare, habits: Flame, focus: Timer, discover: Compass };
const Dashboard = lazy(() => import('../../modules/dashboard/Dashboard').then((module) => ({ default: module.Dashboard })));
const DiscoverPage = lazy(() => import('../../modules/OtherPages').then((module) => ({ default: module.DiscoverPage })));
const MorePage = lazy(() => import('../../modules/OtherPages').then((module) => ({ default: module.MorePage })));
const PreviewPage = lazy(() => import('../../modules/OtherPages').then((module) => ({ default: module.PreviewPage })));
const SettingsPage = lazy(() => import('../../modules/OtherPages').then((module) => ({ default: module.SettingsPage })));
const FocusPage = lazy(() => import('../../modules/WorkspacePages').then((module) => ({ default: module.FocusPage })));
const HabitsPage = lazy(() => import('../../modules/WorkspacePages').then((module) => ({ default: module.HabitsPage })));
const PlanPage = lazy(() => import('../../modules/WorkspacePages').then((module) => ({ default: module.PlanPage })));

export function AppShell({ data, onDismissError }: AppShellProps) {
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const addTask = useTaskStore((state) => state.add);
  const tasks = useTaskStore((state) => state.tasks);
  const visibleNav = visibleDesktopNav(data.preferences.hiddenModules);
  const title = location.pathname === '/' ? 'Today' : location.pathname === '/more' ? 'More' : location.pathname === '/discover' ? 'Discover' : MODULES.find((item) => item.path === location.pathname)?.label ?? (location.pathname === '/settings' ? 'Settings' : 'Adaptive Life');
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3500);
  };
  const createTask = async (input: TaskInput) => {
    await addTask(input);
    notify('Task created successfully.');
  };
  const navigateTo = (path: string) => {
    navigate(path);
    const fragment = path.split('#')[1];
    if (fragment) window.setTimeout(() => document.getElementById(fragment)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? 'drawer-open' : ''}`} aria-label="Main navigation">
      <div className="brand-row"><Link className="brand-mark" to="/" aria-label="Adaptive Life home"><Sparkles size={18} /></Link><Link to="/" className="brand-name">adaptive<span>life</span></Link><button className="icon-button expand-nav-button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen} aria-label={menuOpen ? 'Collapse navigation rail' : 'Expand navigation rail'}><Menu size={18} /></button><button className="icon-button drawer-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>
      <div className="workspace-switch"><span className="workspace-avatar">A</span><span><b>My workspace</b><small>Personal · Local</small></span><ChevronDown size={15} /></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav className="primary-nav">{visibleNav.map((item) => {
        const Icon = NAV_ICONS[item.id];
        return <NavLink key={item.path} to={item.path} end={item.path === '/'} aria-label={item.label} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
          <span className={`nav-glyph glyph-${item.id}`} aria-hidden="true"><Icon size={18} /></span><span>{item.label}</span>{item.path === '/plan' && tasks.filter((task) => task.status === 'open').length > 0 && <small className="nav-count">{tasks.filter((task) => task.status === 'open').length}</small>}
        </NavLink>;
      })}</nav>
      <div className="nav-caption secondary-caption">YOUR SPACE</div>
      <nav className="primary-nav"><NavLink to="/more" className={({ isActive }) => `nav-link ${isActive || location.pathname === '/settings' ? 'active' : ''}`}><span className="nav-glyph"><MoreHorizontal size={18} /></span><span>More</span></NavLink></nav>
      <div className="sidebar-bottom"><div className="storage-status"><span className="status-dot" /><span><b>Saved on this device</b><small>Local-only mode</small></span></div><Link className="profile-link" to="/settings"><span className="profile-avatar">AL</span><span><b>Guest workspace</b><small>Settings & profile</small></span><Settings2 size={16} /></Link></div>
    </aside>
    {menuOpen && <button className="drawer-scrim" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} />}
    <div className="main-column">
      <header className="topbar">
        <div className="mobile-topbar-start"><button className="icon-button menu-button" aria-label="Open navigation menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={20} /></button><Link className="mobile-brand" to="/">adaptive<span>life</span></Link></div>
        <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><b>{title}</b></div>
        <div className="topbar-actions">
          <button className="global-search-trigger" onClick={() => setSearchOpen(true)} aria-label="Search (Control K)"><Search size={16} /><span>Search anything…</span><kbd><Command size={11} /> K</kbd></button>
          <button className="button primary quick-add-button" aria-label="Quick Add task" onClick={() => setQuickAddOpen(true)}><Plus size={16} /><span>Quick Add</span></button>
          <button className="icon-button assistant-button" title="Assistant is not available in this milestone" aria-label="Assistant unavailable" onClick={() => notify('Assistant features are not available in v0.2.')}><Sparkles size={17} /></button>
          <button className="icon-button notification-button" aria-label="Notifications (not connected)" onClick={() => setNotificationsOpen(true)}><Bell size={17} /></button>
          <Link to="/settings" className="topbar-avatar" aria-label="Open profile and settings">AL</Link>
        </div>
      </header>
      <main className="main-content">
        {data.error && <div className="error-banner" role="alert"><span>Local data error: {data.error}</span><button className="icon-button" aria-label="Dismiss error" onClick={onDismissError}><X size={16} /></button></div>}
        <Suspense fallback={<div className="page-loading" role="status">Loading this workspace…</div>}><Routes>
          <Route path="/" element={<Dashboard data={data} onQuickAdd={() => setQuickAddOpen(true)} notify={notify} />} />
          <Route path="/plan" element={<PlanPage data={data} onQuickAdd={() => setQuickAddOpen(true)} notify={notify} />} />
          <Route path="/habits" element={<HabitsPage data={data} />} />
          <Route path="/focus" element={<FocusPage data={data} />} />
          <Route path="/discover" element={<DiscoverPage data={data} />} />
          <Route path="/more" element={<MorePage data={data} />} />
          <Route path="/settings" element={<SettingsPage data={data} />} />
          {MODULES.filter((module) => !module.implemented).map((module) => <Route key={module.path} path={module.path} element={<PreviewPage title={module.label} description={module.description} />} />)}
          <Route path="*" element={<PreviewPage title="Page not found" description="This route is not part of the v0.2 prototype." />} />
        </Routes></Suspense>
      </main>
      <nav className="mobile-nav" aria-label="Mobile navigation">{MOBILE_NAV.map((item) => {
        const Icon = item.id === 'today' ? CalendarDays : item.id === 'plan' ? CheckSquare : item.id === 'focus' ? Timer : item.id === 'discover' ? Compass : MoreHorizontal;
        return <NavLink to={item.path} end={item.path === '/'} key={item.id} className={({ isActive }) => `mobile-nav-link ${isActive || item.id === 'more' && ['/settings', '/learn', '/progress', '/community', '/space', '/extensions'].includes(location.pathname) ? 'active' : ''}`}><span className={`mobile-nav-icon mobile-${item.id}`} aria-hidden="true"><Icon size={19} /></span><span>{item.label}</span></NavLink>;
      })}</nav>
    </div>
    <QuickAddDialog open={quickAddOpen} onClose={() => setQuickAddOpen(false)} onCreate={createTask} />
    <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} tasks={tasks} habits={data.habits} hiddenModules={data.preferences.hiddenModules} widgets={data.widgets.map((widget) => widget.type)} onNavigate={navigateTo} />
    <Modal title="Notifications" open={notificationsOpen} onClose={() => setNotificationsOpen(false)}>
      <div className="notice-card"><b>Not connected</b><p>Production notifications and reminders are not implemented. This prototype does not request notification permissions.</p></div>
    </Modal>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
