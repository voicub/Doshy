import { isRecord } from '@/core/utils/guards.utils';
import { badRequest } from '@/core/services/db/validate.utils';
import { STAGE_ID_RE } from './backup.constants';
import { BACKUP_PARTS, type BackupPart, type ImportMode } from './backup.model';

/** `?include=plans,pieces,...`: at least one part, each a known one, in the order of `BACKUP_PARTS`. */
export function parseInclude(raw: string | null): BackupPart[] {
  const asked = (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!asked.length) throw badRequest('Choose what to include.');
  const unknown = asked.find((a) => !BACKUP_PARTS.some((p) => p === a));
  if (unknown) throw badRequest(`"${unknown.slice(0, 20)}" is not something a backup holds.`);
  return BACKUP_PARTS.filter((p) => asked.includes(p));
}

/** Body of `?step=apply`: `{ stageId, mode }`. */
export function parseApplyBody(body: unknown): { stageId: string; mode: ImportMode } {
  if (!isRecord(body) || typeof body.stageId !== 'string' || !STAGE_ID_RE.test(body.stageId))
    throw badRequest('Say which uploaded bundle to use.');
  if (body.mode !== 'add' && body.mode !== 'replace') throw badRequest('Choose add or replace.');
  return { stageId: body.stageId, mode: body.mode };
}

/** Body of `?step=discard`: `{ stageId }`. */
export function parseDiscardBody(body: unknown): string {
  if (!isRecord(body) || typeof body.stageId !== 'string' || !STAGE_ID_RE.test(body.stageId))
    throw badRequest('Say which uploaded bundle to discard.');
  return body.stageId;
}

const two = (n: number) => String(n).padStart(2, '0');

/** `doshy-backup-YYYYMMDD-HHMM.zip` in the server's local time. */
export function backupFileName(at: Date): string {
  return `doshy-backup-${at.getFullYear()}${two(at.getMonth() + 1)}${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}.zip`;
}
