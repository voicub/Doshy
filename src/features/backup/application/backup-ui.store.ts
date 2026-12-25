import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/backup/domain/backup.module';
import type { IBackupClient } from '@/features/backup/domain/backup.http.repository.interface';
import {
  BACKUP_PARTS,
  type BackupEstimate,
  type BackupPart,
  type BackupPreview,
  type BackupResult,
  type ImportMode,
} from '@/features/backup/domain/backup.model';
import { BACKUP_TYPES } from '@/features/backup/domain/backup.types';

export type BackupTab = 'export' | 'import';
export type ImportStep = 'idle' | 'uploading' | 'preview' | 'applying' | 'done' | 'error';

type BackupUi = {
  open: boolean;
  tab: BackupTab;
  /** the parts the zip will hold, in the order of BACKUP_PARTS */
  parts: readonly BackupPart[];
  estimate: BackupEstimate | null;
  estimating: boolean;
  estimateError: string | null;
  step: ImportStep;
  mode: ImportMode;
  preview: BackupPreview | null;
  result: BackupResult | null;
  /** why the last upload or apply failed (an apply failure keeps `preview`, so the person can try again) */
  error: string | null;
  show: (tab?: BackupTab) => void;
  close: () => void;
  setTab: (tab: BackupTab) => void;
  loadEstimate: () => Promise<void>;
  /** the address of the download link for the chosen parts */
  exportHref: (parts: readonly BackupPart[]) => string;
  togglePart: (part: BackupPart) => void;
  choose: (file: File) => Promise<void>;
  setMode: (mode: ImportMode) => void;
  apply: () => Promise<void>;
  reset: () => void;
};

// resolved on first use: the container must not be touched while this module loads
const client = () => getInjection<IBackupClient>(BACKUP_TYPES.Client);
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const forget = (stageId: string) => {
  void Promise.resolve()
    .then(() => client().discard(stageId))
    .catch(() => undefined); // best effort: a staged bundle also expires on its own
};

/** Bumped by close() and reset(): an upload that finishes after that belongs to nobody and is discarded. */
let run = 0;

const FRESH_IMPORT = {
  step: 'idle',
  mode: 'add',
  preview: null,
  result: null,
  error: null,
} as const;

/** The Backup dialog: whether it is open, the export choices and the import steps (docs/backup.md). */
export const useBackupUi = create<BackupUi>()((set, get) => ({
  open: false,
  tab: 'export',
  parts: BACKUP_PARTS,
  estimate: null,
  estimating: false,
  estimateError: null,
  ...FRESH_IMPORT,

  show: (tab = 'export') => set({ open: true, tab }),

  close: () => {
    const { preview, step } = get();
    if (preview && step !== 'done') forget(preview.stageId);
    run += 1;
    set({ open: false, ...FRESH_IMPORT });
  },
  exportHref: (parts) => client().exportUrl(parts),

  setTab: (tab) => set({ tab }),

  loadEstimate: async () => {
    set({ estimating: true, estimateError: null });
    try {
      set({ estimate: await client().estimate(), estimating: false });
    } catch (e) {
      set({ estimating: false, estimateError: message(e) });
    }
  },

  togglePart: (part) =>
    set((s) => {
      const on = s.parts.includes(part);
      return { parts: BACKUP_PARTS.filter((p) => (p === part ? !on : s.parts.includes(p))) };
    }),

  choose: async (file) => {
    const { preview } = get();
    if (preview) forget(preview.stageId);
    const mine = ++run;
    set({ ...FRESH_IMPORT, step: 'uploading' });
    try {
      const staged = await client().preview(file);
      if (mine !== run) return forget(staged.stageId);
      set({ step: 'preview', preview: staged });
    } catch (e) {
      if (mine === run) set({ step: 'error', error: message(e) });
    }
  },

  setMode: (mode) => set({ mode }),

  apply: async () => {
    const { preview, mode } = get();
    if (!preview || preview.blockers.length) return;
    const mine = run;
    set({ step: 'applying', error: null });
    try {
      const result = await client().apply(preview.stageId, mode);
      if (mine === run) set({ step: 'done', result });
    } catch (e) {
      if (mine === run) set({ step: 'error', error: message(e) });
    }
  },

  reset: () => {
    const { preview, step } = get();
    if (preview && step !== 'done') forget(preview.stageId);
    run += 1;
    set({ ...FRESH_IMPORT });
  },
}));
