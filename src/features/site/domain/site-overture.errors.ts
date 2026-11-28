import { SiteError } from '@/features/site/domain/site.errors';

/** A failure of the Overture Maps source with a sentence fit to show (the status says whose fault: 502 upstream, 429 too often). */
export class OvertureError extends SiteError {}
