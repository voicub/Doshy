import type { Header } from './everything-file.utils';

/** A picked "everything" file after it was checked: nothing is changed until the user says yes. */
export type Opened = { ok: true; header: Header; db: Blob } | { ok: false; error: string };
