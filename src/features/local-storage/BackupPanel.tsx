import { useState, type ChangeEvent } from 'react';
import { Download, FileUp, ShieldCheck } from 'lucide-react';
import { Modal } from '../../components/dialogs/Modal';
import type { AppData } from '../../app/types';
import type { BackupCounts, ImportReport } from '../../data/schemas/backup';
import { repos } from '../../app/providers/services';

const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const RECORD_LABELS: Record<keyof BackupCounts, string> = {
  tasks: 'Tasks',
  projects: 'Projects',
  habits: 'Habits',
  habitLogs: 'Habit logs',
  habitSchedules: 'Habit schedules',
  personalEvents: 'Personal events',
  notes: 'Personal notes',
  routines: 'Routines',
  routineItems: 'Routine memberships',
  focusSessions: 'Focus sessions',
  preferences: 'Preferences',
  layouts: 'Dashboard layouts',
  academicProfiles: 'Academic profiles',
  subjects: 'Academic subjects',
  syllabusUnits: 'Syllabus units',
  syllabusTopics: 'Syllabus topics',
  academicAssessments: 'Academic assessments',
  studyPlanBlocks: 'Study plan blocks',
};

interface PendingImport {
  fileName: string;
  contents: unknown;
  preview: ImportReport;
}

export function BackupPanel({ data }: { data: AppData }) {
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [confirmExport, setConfirmExport] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const prepareImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setError('');
    setMessage('');
    if (file.size > MAX_BACKUP_BYTES) {
      setError('Backup files must be 10 MB or smaller.');
      return;
    }
    try {
      const contents: unknown = JSON.parse(await file.text());
      const preview = await repos.backup.previewImport(contents);
      setPending({ fileName: file.name, contents, preview });
    } catch (reason) {
      setError(reason instanceof Error ? `Backup was not accepted: ${reason.message}` : 'Backup file could not be read.');
    }
  };

  const exportBackup = async () => {
    setBusy(true);
    setError('');
    try {
      const backup = await repos.backup.exportData();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `adaptive-life-backup-${backup.exportedAt.slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setConfirmExport(false);
      setMessage('Local backup exported. Keep the downloaded file somewhere safe.');
    } catch (reason) {
      setError(reason instanceof Error ? `Backup export failed: ${reason.message}` : 'Backup export failed.');
    } finally {
      setBusy(false);
    }
  };

  const importBackup = async () => {
    if (!pending) return;
    setBusy(true);
    setError('');
    try {
      const actual = await repos.backup.importData(pending.contents);
      await data.refreshAll();
      setPending(null);
      setMessage(`Import complete: ${countTotal(actual.added)} records added; ${countTotal(actual.skippedDuplicates)} duplicates, ${countTotal(actual.skippedReferences)} records with missing linked records and ${countTotal(actual.skippedConflicts)} conflicting active timer records skipped.`);
    } catch (reason) {
      setError(reason instanceof Error ? `Backup import failed: ${reason.message}` : 'Backup import failed.');
    } finally {
      setBusy(false);
    }
  };

  return <div className="backup-panel">
    <div className="backup-explanation"><ShieldCheck size={18} /><p><b>Local backup only.</b> This JSON file contains your records and preferences. It is not uploaded or synchronized. Import adds records and skips matching IDs; it never replaces existing records.</p></div>
    <div className="backup-actions">
      <button className="button secondary" type="button" onClick={() => { setError(''); setConfirmExport(true); }}><Download size={15} /> Export JSON backup</button>
      <label className="button secondary backup-file-button"><FileUp size={15} /> Review backup file<input type="file" accept="application/json,.json" onChange={(event) => void prepareImport(event)} /></label>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p className="inline-notice" role="status">{message}</p>}
    <Modal title="Export local backup?" open={confirmExport} onClose={() => setConfirmExport(false)}>
      <div className="form-stack">
        <p>The app will download a JSON file containing projects; tasks and subtasks with descriptions, dates and tags; habits, dated check-ins and schedule history; routines and their habit memberships; focus sessions; preferences; and dashboard layouts. The file stays on your device unless you choose to move it.</p>
        <div className="dialog-actions"><button className="button secondary" type="button" onClick={() => setConfirmExport(false)}>Cancel</button><button className="button primary" type="button" disabled={busy} onClick={() => void exportBackup()}>{busy ? 'Preparing…' : 'Download backup'}</button></div>
      </div>
    </Modal>
    <Modal title="Review local backup import" open={!!pending} onClose={() => setPending(null)}>
      {pending && <div className="form-stack">
        <p>File: <b>{pending.fileName}</b>. The file structure and records passed validation. Existing records will not be overwritten.</p>
        <ImportCountTable title="Will be added" counts={pending.preview.added} />
        <ImportCountTable title="Will be skipped: duplicate IDs" counts={pending.preview.skippedDuplicates} />
        <ImportCountTable title="Will be skipped: missing linked records" counts={pending.preview.skippedReferences} />
        <ImportCountTable title="Will be skipped: conflicting active focus sessions" counts={pending.preview.skippedConflicts} />
        <div className="dialog-actions"><button className="button secondary" type="button" disabled={busy} onClick={() => setPending(null)}>Cancel</button><button className="button primary" type="button" disabled={busy} onClick={() => void importBackup()}>{busy ? 'Importing…' : `Import ${countTotal(pending.preview.added)} records`}</button></div>
      </div>}
    </Modal>
  </div>;
}

function ImportCountTable({ title, counts }: { title: string; counts: BackupCounts }) {
  return <div className="import-counts"><b>{title}</b><ul>{Object.entries(counts).filter(([, count]) => count > 0).map(([key, count]) => <li key={key}><span>{RECORD_LABELS[key as keyof BackupCounts]}</span><span>{count}</span></li>)}</ul>{countTotal(counts) === 0 && <small>None</small>}</div>;
}

function countTotal(counts: BackupCounts) {
  return Object.values(counts).reduce((total, count) => total + count, 0);
}
