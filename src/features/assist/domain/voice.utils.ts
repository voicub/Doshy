import { isRecord } from '@/core/utils/guards.utils';

/** What a speech recogniser's `result` event holds, as one text and whether every part is final. Null when it is not an event of that shape. */
export function transcript(e: unknown): { text: string; final: boolean } | null {
  const list = isRecord(e) ? e.results : null;
  if (!list || typeof list !== 'object' || !('length' in list) || typeof list.length !== 'number')
    return null;
  let text = '';
  let final = true;
  for (let i = 0; i < list.length; i++) {
    const r: unknown = Reflect.get(list, i);
    const alt: unknown = r && typeof r === 'object' ? Reflect.get(r, 0) : null;
    if (isRecord(alt) && typeof alt.transcript === 'string') text += alt.transcript;
    if (isRecord(r) && r.isFinal === false) final = false;
  }
  return { text: text.trim(), final };
}

/** A plain reason for a recogniser's `error` event; nothing for the ordinary ends (no speech, stopped). */
export function voiceProblem(e: unknown): string | undefined {
  const code = isRecord(e) && typeof e.error === 'string' ? e.error : '';
  if (code === 'not-allowed') return 'The microphone is blocked for this page.';
  if (code === 'language-not-supported')
    return 'This browser has no offline speech for your language, so the microphone stays off.';
  return code === 'no-speech' || code === 'aborted' ? undefined : 'The microphone did not work.';
}
