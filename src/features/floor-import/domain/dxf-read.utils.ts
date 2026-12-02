// Reads the text of an ASCII DXF into raw entities, blocks, hidden layers and the unit: group-code/value line pairs, no geometry yet. Pure, linear in the file size, never throws.
import type { Pt } from '@/features/plans/domain/plan.model';
import type { LengthUnit } from '@/features/floor-import/domain/floor-import.model';
import { unitOfInsunits } from '@/features/floor-import/domain/import-units.utils';

export type Pair = readonly [number, string];
export type Ent = { type: string; layer: string; d: Pair[]; verts: Pair[][] };
export type Block = { base: Pt; ents: Ent[] };

export function num(d: readonly Pair[], code: number, fallback = 0): number {
  for (const [c, v] of d)
    if (c === code) {
      const n = Number(v);
      return Number.isFinite(n) ? n : fallback;
    }
  return fallback;
}

export function str(d: readonly Pair[], code: number): string {
  for (const [c, v] of d) if (c === code) return v;
  return '';
}

export type Parsed = {
  unit: LengthUnit | null;
  hidden: Set<string>;
  blocks: Map<string, Block>;
  ents: Ent[];
};

export function readDxf(text: string): Parsed | null {
  const lines = text.split(/\r?\n/);
  const hidden = new Set<string>();
  const blocks = new Map<string, Block>();
  const ents: Ent[] = [];
  let insunits = 0;
  let sawSection = false;
  let section = '';
  let pendingSection = false;
  let hdrVar = '';
  let cur: { type: string; d: Pair[] } | null = null;
  let block: Block | null = null;
  let poly: Ent | null = null;

  const finish = () => {
    const rec = cur;
    cur = null;
    if (!rec) return;
    if (section === 'TABLES') {
      if (rec.type === 'LAYER') {
        const colour = num(rec.d, 62);
        if (colour < 0 || (num(rec.d, 70) & 1) === 1) hidden.add(str(rec.d, 2));
      }
      return;
    }
    if (section === 'BLOCKS' && rec.type === 'BLOCK') {
      block = { base: { x: num(rec.d, 10), y: num(rec.d, 20) }, ents: [] };
      blocks.set(str(rec.d, 2), block);
      return;
    }
    if (rec.type === 'ENDBLK') {
      block = null;
      return;
    }
    if (section !== 'ENTITIES' && !(section === 'BLOCKS' && block)) return;
    if (rec.type === 'SEQEND') {
      poly = null;
      return;
    }
    if (rec.type === 'VERTEX') {
      poly?.verts.push(rec.d);
      return;
    }
    poly = null;
    if (num(rec.d, 67) === 1) return;
    const ent: Ent = { type: rec.type, layer: str(rec.d, 8) || '0', d: rec.d, verts: [] };
    (section === 'BLOCKS' && block ? block.ents : ents).push(ent);
    if (rec.type === 'POLYLINE') poly = ent;
  };

  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number.parseInt(lines[i].trim(), 10);
    const val = lines[i + 1].trim();
    if (!Number.isInteger(code)) continue;
    if (code === 0) {
      finish();
      if (val === 'EOF') break;
      if (val === 'SECTION') {
        pendingSection = true;
        sawSection = true;
      } else if (val === 'ENDSEC') section = '';
      else cur = { type: val, d: [] };
      continue;
    }
    if (pendingSection && code === 2) {
      section = val;
      pendingSection = false;
    } else if (section === 'HEADER') {
      if (code === 9) hdrVar = val;
      else if (hdrVar === '$INSUNITS' && code === 70) {
        insunits = Number.parseInt(val, 10) || 0;
        hdrVar = '';
      }
    } else cur?.d.push([code, val]);
  }
  finish();
  return sawSection ? { unit: unitOfInsunits(insunits), hidden, blocks, ents } : null;
}
