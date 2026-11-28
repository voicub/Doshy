import type { MdiIcon } from './mdi.utils';

/** What the /api/icons/* routes share: the request gate, the icons and the error reply. Routes stay thin. */
export interface IMdiIconsUseCase {
  /** The refusal to answer with, or null when the request may go on: guest-only copy (404), same origin, the `DOSHY_EXTERNAL_DATA` switch (403), rate limit (429). */
  gate(req: Request, env?: Readonly<Record<string, string | undefined>>): Response | null;
  /** A plain-sentence reply for whatever went wrong; only `MdiError` text reaches the browser. */
  failure(e: unknown): Response;
  get(names: readonly string[]): Promise<Record<string, MdiIcon>>;
  search(term: string, max: number): Promise<string[]>;
}
