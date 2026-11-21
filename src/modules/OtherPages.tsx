import { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, Compass, Settings2, ShieldCheck } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { AppData } from '../app/types';
import { PageHeader } from '../components/PageHeader';
import { MODULES, visibleModules } from '../data/modules';
import type { ModuleId } from '../data/schemas';
import { PRESET_LABELS } from '../data/presets';
import { BackupPanel } from '../features/local-storage/BackupPanel';

export function DiscoverPage({ data }: { data: AppData }) {
  const modules = visibleModules(data.preferences.hiddenModules);
  return <section className="page">
    <PageHeader
      eyebrow="DISCOVER"
      title="Your module hub"
      subtitle="Explore tools for planning, wellbeing, learning and personal growth."
      actions={<Compass className="heading-mark" size={28} />}
    />
    <div className="module-grid">{modules.map((module) => <Link className="module-card" to={module.path} key={module.id}>
      <span className={`module-icon ${module.id}`}><ModuleIcon id={module.id} /></span><span className="module-status">{module.implemented ? <><Check size={12} /> Available</> : 'Preview'}</span>
      <h2>{module.label}</h2><p>{module.description}</p><span className="module-link">{module.implemented ? 'Open module' : 'Explore preview'} <ArrowRight size={14} /></span>
    </Link>)}</div>
    {modules.length === 0 && <div className="empty-state"><h2>All modules are hidden</h2><p>Choose which modules you want to see in Settings.</p><Link className="button primary" to="/settings">Open settings</Link></div>}
    <div className="local-note"><ShieldCheck size={17} /><span><b>Private by default.</b> This prototype stores records on this device only. No account or cloud sync is connected.</span></div>
  </section>;
}

export function MorePage({ data }: { data: AppData }) {
  return <section className="page">
    <PageHeader
      eyebrow="MORE"
      title="More for your workspace"
      subtitle="Secondary destinations, preferences and local data information."
    />
    <div className="more-list">
      <Link to="/settings" className="more-item"><span className="more-icon"><Settings2 /></span><span><b>Settings & customization</b><small>Appearance, presets, modules, accessibility and local data</small></span><ArrowRight /></Link>
      {MODULES.filter((module) => (module.group === 'More' || module.group === 'Connect') && !data.preferences.hiddenModules.includes(module.id)).map((module) => <Link to={module.path} className="more-item" key={module.id}><span className={`more-icon ${module.id}`}><ModuleIcon id={module.id} /></span><span><b>{module.label}</b><small>{module.description}</small></span><ArrowRight /></Link>)}
      <div className="more-item non-link"><span className="more-icon"><ShieldCheck /></span><span><b>Device synchronization</b><small>Not yet connected. Data stays in this browser’s IndexedDB.</small></span><span className="status-tag">Not connected</span></div>
    </div>
  </section>;
}

export function SettingsPage({ data }: { data: AppData }) {
  const [notice, setNotice] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const stateReturnTo = (location.state as { returnTo?: string } | null)?.returnTo;
  const queryReturnTo = searchParams.get('returnTo');
  const returnTo = (stateReturnTo && stateReturnTo.startsWith('/') && !stateReturnTo.startsWith('//'))
    ? stateReturnTo
    : (queryReturnTo && queryReturnTo.startsWith('/') && !queryReturnTo.startsWith('//'))
      ? queryReturnTo
      : '';

  const save = async (patch: Parameters<AppData['updatePreferences']>[0]) => {
    try { await data.updatePreferences(patch); setNotice('Preference saved on this device.'); window.setTimeout(() => setNotice(''), 2500); }
    catch (e) { data.showError(e instanceof Error ? e.message : 'Settings could not be saved.'); }
  };
  const toggleModule = (id: ModuleId, hidden: boolean) => {
    const hiddenModules = hidden ? [...new Set([...data.preferences.hiddenModules, id])] : data.preferences.hiddenModules.filter((item) => item !== id);
    void save({ hiddenModules });
  };
  return <section className="page settings-page">
    <PageHeader
      eyebrow="PREFERENCES"
      title="Settings"
      subtitle="Make your workspace feel like yours. Changes save locally."
    />
    {returnTo && (
      <div className="settings-return-bar">
        <button
          type="button"
          className="settings-return-btn"
          onClick={() => navigate(returnTo)}
          aria-label="Return to previous workspace"
        >
          <ArrowLeft size={15} /> Return to previous workspace
        </button>
      </div>
    )}
    {notice && <p className="inline-notice" role="status">{notice}</p>}
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        <a href="#settings-appearance">Appearance & Accessibility</a>
        <a href="#settings-dashboard">Home Screen</a>
        <a href="#settings-modules">Features & Modules</a>
        <a href="#settings-account-data">Account & Data</a>
      </nav>
      <div className="settings-content">
        {/* Section 1: Appearance & Accessibility */}
        <section className="settings-section" id="settings-appearance">
          <div className="settings-section-title">
            <div>
              <h2>Appearance & Accessibility</h2>
              <p>Visual theme, typography scale, density and motion preferences.</p>
            </div>
          </div>
          <div className="setting-row">
            <div><b>Theme</b><small>Dark, light or follow your device setting.</small></div>
            <select aria-label="Theme" value={data.preferences.theme} onChange={(event) => void save({ theme: event.target.value as typeof data.preferences.theme })}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </select>
          </div>
          <div className="setting-row">
            <div><b>Accent colour</b><small>Used for primary actions and keyboard focus.</small></div>
            <div className="accent-choices" role="group" aria-label="Accent colour">
              {[['Blue', '#3B82F6'], ['Violet', '#8B5CF6'], ['Teal', '#0F9D8A'], ['Amber', '#D18B12']].map(([label, color]) => (
                <button key={color} title={label} aria-label={`${label} accent`} aria-pressed={data.preferences.accent === color} className="accent-choice" style={{ backgroundColor: color }} onClick={() => void save({ accent: color })} />
              ))}
            </div>
          </div>
          <div className="setting-row">
            <div><b>Font size</b><small>Adjust interface text scale.</small></div>
            <div className="range-control">
              <input aria-label="Font size" type="range" min="0.85" max="1.3" step="0.05" value={data.preferences.fontScale} onChange={(event) => void save({ fontScale: Number(event.target.value) })} />
              <span>{Math.round(data.preferences.fontScale * 100)}%</span>
            </div>
          </div>
          <div className="setting-row">
            <div><b>Density</b><small>Space content comfortably or compactly.</small></div>
            <select aria-label="Content density" value={data.preferences.density} onChange={(event) => void save({ density: event.target.value as typeof data.preferences.density })}>
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
          </div>
          <div id="settings-accessibility" style={{ paddingTop: '8px' }}>
            <label className="setting-row setting-toggle">
              <span><b>Reduced motion</b><small>Limit decorative transitions and animation.</small></span>
              <input type="checkbox" checked={data.preferences.reducedMotion} onChange={(event) => void save({ reducedMotion: event.target.checked })} />
            </label>
            <p className="accessibility-note" style={{ marginTop: '8px' }}>
              Keyboard shortcut: <kbd>Ctrl</kbd> + <kbd>K</kbd> opens global search. All primary controls show a visible focus outline.
            </p>
          </div>
        </section>

        {/* Section 2: Home Screen */}
        <section className="settings-section" id="settings-dashboard">
          <div className="settings-section-title">
            <div>
              <h2>Home Screen & Layouts</h2>
              <p>Configure widgets, layouts and presets. Changes only affect dashboard arrangement, never your records.</p>
            </div>
            <Link className="text-button settings-dashboard-link" to="/">Open Today</Link>
          </div>
          <div className="notice-card" style={{ marginBottom: '16px' }}>
            <b>Layouts & Presets Reassurance</b>
            <p>Experience presets and personal layouts change how your dashboard widgets are arranged. Switching presets never alters, deletes, or modifies your saved tasks, habits, courses, or calendar events.</p>
          </div>
          <div className="setting-row">
            <div><b>Current layout</b><small>{data.widgets.length} widgets in the {PRESET_LABELS[data.preferences.preset]} layout.</small></div>
            <span className="status-tag">Saved locally</span>
          </div>
          <div className="setting-row">
            <div><b>Personal layouts</b><small>{data.customLayouts.length ? data.customLayouts.map((layout) => layout.name).join(', ') : 'Save a personal layout from the dashboard editor.'}</small></div>
            <span>{data.customLayouts.length} saved</span>
          </div>
          <div id="settings-experience-presets" style={{ paddingTop: '12px' }}>
            <b style={{ fontSize: 'calc(10.5px * var(--font-scale))', display: 'block', marginBottom: '8px' }}>Experience Presets</b>
            <div className="preset-settings">
              {Object.entries(PRESET_LABELS).map(([key, label]) => (
                <button
                  className={`preset-option ${data.preferences.preset === key ? 'selected' : ''}`}
                  key={key}
                  aria-pressed={data.preferences.preset === key}
                  onClick={() => void data.switchPreset(key as typeof data.preferences.preset).catch((e) => data.showError(e instanceof Error ? e.message : 'Preset could not be changed.'))}
                >
                  <span>{label}</span>
                  {data.preferences.preset === key && <Check size={15} />}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Features & Modules */}
        <section className="settings-section" id="settings-modules">
          <div className="settings-section-title">
            <div>
              <h2>Features & Modules</h2>
              <p>Choose what appears in Discover and secondary navigation. The five primary destinations remain available.</p>
            </div>
          </div>
          {MODULES.map((module) => (
            <label className="module-setting" key={module.id}>
              <input type="checkbox" checked={!data.preferences.hiddenModules.includes(module.id)} onChange={(event) => toggleModule(module.id, !event.target.checked)} />
              <span><b>{module.label}</b><small>{module.description}</small></span>
              <span className={`status-tag ${module.implemented ? 'available-tag' : ''}`}>{module.implemented ? 'Available' : 'Preview'}</span>
            </label>
          ))}
          <div id="settings-notifications" style={{ paddingTop: '16px' }}>
            <b style={{ fontSize: 'calc(10.5px * var(--font-scale))', display: 'block', marginBottom: '4px' }}>Notifications</b>
            <div className="notice-card"><b>Not connected</b><p>This prototype does not request browser notification permission or schedule reminders.</p></div>
          </div>
        </section>

        {/* Section 4: Account & Data */}
        <section className="settings-section" id="settings-account-data">
          <div className="settings-section-title">
            <div>
              <h2>Account & Local Data</h2>
              <p>Workspace mode, privacy, database status and local backup controls.</p>
            </div>
          </div>
          <div id="settings-profile" style={{ marginBottom: '16px' }}>
            <div className="notice-card">
              <b>Guest workspace</b>
              <p>No sign-in or external personal profile is stored. All records exist on this browser instance.</p>
            </div>
          </div>
          <div id="settings-local-data">
            <div className="local-note">
              <ShieldCheck size={17} />
              <span><b>Local-only mode</b><br />No backend, cloud synchronization or external account is connected. Clearing browser site data removes these records.</span>
            </div>
            <BackupPanel data={data} />
            <p className="pwa-note">
              <b>PWA/offline readiness plan:</b> the app currently needs its assets loaded once and has no service worker or install manifest. A later milestone should add a local asset cache, install prompt, offline route fallback and explicit sync conflict handling, then verify those behaviours in browser tests.
            </p>
          </div>
        </section>
      </div>
    </div>
  </section>;
}

export function PreviewPage({ title, description }: { title: string; description: string }) {
  return <section className="page">
    <PageHeader
      eyebrow="MODULE PREVIEW"
      title={title}
      subtitle={description}
      actions={<BookOpen className="heading-mark" size={28} />}
    />
    <div className="preview-card"><span className="preview-tag">Not implemented in v0.2</span><h2>This module is a preview</h2><p>This route is intentionally honest about its status. It does not create records or imply a connected service.</p><p>For now, use Plan, Habits and Focus for the workflows available in this milestone.</p></div>
  </section>;
}

function ModuleIcon({ id }: { id: ModuleId }) {
  if (id === 'plan') return <Check />;
  if (id === 'focus') return <Compass />;
  if (id === 'habits') return <ShieldCheck />;
  if (id === 'learn') return <BookOpen />;
  if (id === 'progress') return <Settings2 />;
  if (id === 'community') return <Compass />;
  if (id === 'space') return <Check />;
  return <Settings2 />;
}
