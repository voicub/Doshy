import type { Opened } from '@/features/devices/domain/everything.model';

/** Everything of this app in one file: the server database plus this device's settings (the Data panel and the command palette). Browser side. */
export interface IEverythingRepository {
  /** Waits for pending saves to reach the server, downloads the database backup and adds this device's settings in front of it. */
  buildEverything(): Promise<{ blob: Blob; name: string }>;
  /** Saves the blob like a download. */
  download(blob: Blob, name: string): void;
  /** Checks a picked file without changing anything. */
  openEverything(file: File): Promise<Opened>;
  /** Replaces everything with the file: the server database (it checks it and keeps a safety copy), then this device's settings, then a reload. */
  importEverything(o: Extract<Opened, { ok: true }>): Promise<void>;
}
