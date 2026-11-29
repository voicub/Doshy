import { readCapped } from '@/core/utils/read-capped.utils';

const MAX_BYTES = 2_000_000;

/** The body of a source's answer as text. Throws "Source unavailable" (not ok, no body) or "Source response too large" (over 2 MB). */
export async function sourceText(response: Response): Promise<string> {
  if (!response.ok || !response.body) throw new Error('Source unavailable');
  const bytes = await readCapped(response.body, MAX_BYTES);
  if (!bytes) throw new Error('Source response too large');
  return new TextDecoder().decode(bytes);
}
