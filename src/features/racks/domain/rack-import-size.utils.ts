// Picks the exact catalog kind inside a family from the words of a device (ports, bays, height). Used by the rows of rack-import-table.constants.ts. Pure; the text is lower case words.
import type { RackWidth } from './rack.model';

export type Sized = Partial<{
  kind: string;
  u: number;
  width: RackWidth;
  face: 'front' | 'rear';
  noun: string;
}>;

const first = (text: string, re: RegExp): number | undefined => {
  const m = re.exec(text);
  return m ? Number(m[1]) : undefined;
};

/** A switch by the 8, 16, 24 or 48 in its name, else by its highest port number (`ports 26` is a 24 port switch with two uplinks); PoE when it says so. */
export const switchSize = (text: string): Sized => {
  const counted = first(text, /\bports (\d{1,2})\b/) ?? 0;
  const fromCount = counted > 28 ? 48 : counted > 16 ? 24 : counted > 8 ? 16 : counted > 0 ? 8 : 24;
  const ports = first(text, /\b(8|16|24|48)\b/) ?? fromCount;
  const poe = /\bpoe\b/.test(text);
  const n = ports >= 48 ? 48 : ports >= 24 ? 24 : ports >= 16 ? 16 : 8;
  return {
    kind: `rg_switch_${n}${poe ? '_poe' : ''}`,
    noun: `${n} port ${poe ? 'PoE ' : ''}switch`,
  };
};

/** A NAS: 4U with 24 bays from thirteen bays or a stated 3U and more, 2U with 12 bays from nine, else 2U with 8. */
export const nasSize = (text: string): Sized => {
  const bays = first(text, /\b(\d{1,2}) ?bays?\b/) ?? 0;
  const u = first(text, /\b(\d)u\b/) ?? 0;
  if (bays >= 13 || u >= 3) return { kind: 'rg_nas_4u_24bay', u: 4, noun: 'NAS' };
  return bays >= 9
    ? { kind: 'rg_nas_2u_12bay', u: 2, noun: 'NAS' }
    : { kind: 'rg_nas_2u_8bay', u: 2, noun: 'NAS' };
};

/** A server: the 1U to 4U in its name, else 2U. */
export const serverSize = (text: string): Sized => {
  const u = first(text, /\b([1-4])u\b/) ?? 2;
  return { kind: `rg_server_${u}u`, u, noun: 'server' };
};

export const upsSize = (text: string): Sized =>
  /\b(3000|3kva|3kv|2200|3u)\b/.test(text)
    ? { kind: 'rg_ups_3u', u: 3, noun: 'UPS' }
    : { kind: 'rg_ups_2u', u: 2, noun: 'UPS' };

/** A PDU: 1U, or the vertical 0U one at the rear when it says so. */
export const pduSize = (text: string): Sized =>
  /\b(vertical|0u|zero u)\b/.test(text)
    ? { kind: 'rg_pdu_0u_12', u: 0, face: 'rear', noun: 'vertical PDU' }
    : { kind: 'rg_pdu_1u_8', u: 1, noun: 'PDU' };
