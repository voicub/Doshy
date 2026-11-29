import { injectable } from 'inversify';
import { getInjection } from '@/core/di/container';
import '@/features/plans/domain/plans.module';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { BACKUP_URL, importBackup } from '@/core/services/db/db-resources.utils';
import { TRANSFER_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import type { Opened } from '@/features/devices/domain/everything.model';
import type { IEverythingRepository } from '@/features/devices/domain/everything.repository.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import type { IPlanSync } from '@/features/plans/domain/plan-sync.service.interface';
import { DEVICE_KEYS, MAX_HEADER, MAGIC, encodeHead, fileName, parseHead } from '@/features/devices/domain/everything-file.utils';

const read = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

const planSync = () => getInjection<IPlanSync>(PLANS_TYPES.PlanSync);

@injectable()
export class EverythingHttpRepository implements IEverythingRepository {
  async buildEverything(): Promise<{ blob: Blob; name: string }> {
    await planSync()
      .flushNow()
      .catch(() => undefined); // what is still waiting in this browser goes to the server first
    let res: Response;
    try {
      res = await fetch(BACKUP_URL, { cache: 'no-store', signal: within(TRANSFER_TIMEOUT_MS) });
    } catch {
      throw new NetError();
    }
    if (!res.ok)
      throw new ApiError(502, 'backup_failed', 'The server could not make the backup. Try again in a moment.');
    const db = await res.blob();
    const device = Object.fromEntries(DEVICE_KEYS.map((k) => [k, read(k)]));
    const head = encodeHead(Date.now(), db.size, device);
    return { blob: new Blob([head as BlobPart, db], { type: 'application/octet-stream' }), name: fileName() };
  }

  download(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async openEverything(file: File): Promise<Opened> {
    const head = new Uint8Array(await file.slice(0, MAGIC.length + 4 + MAX_HEADER).arrayBuffer());
    const p = parseHead(head, file.size);
    return p.ok ? { ok: true, header: p.header, db: file.slice(p.dbStart) } : p;
  }

  async importEverything(o: Extract<Opened, { ok: true }>): Promise<void> {
    await importBackup(o.db);
    for (const [k, v] of Object.entries(o.header.device)) {
      try {
        localStorage.setItem(k, v);
      } catch {
        /* private mode: the settings of this device just stay as they are */
      }
    }
    planSync().discardLocalAndReload();
  }
}
