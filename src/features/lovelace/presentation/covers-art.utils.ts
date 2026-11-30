import {
  coverShapes,
  OPENING,
  type CoverKind,
  type Shape,
} from '@/features/lovelace/domain/lovelace-media-covers.utils';

// The picture of a cover as SVG markup: the view behind it, the covering layer (from `coverShapes`) and the frame. Colours come from CSS variables the card sets on the picture
// (`--cv-fabric`, `--cv-sky`, `--cv-frame`), so the same markup serves every look. Redrawn while a drag runs. No DOM.

/** The colour of the covering layer when the element style says nothing. */
export const FABRIC: Record<CoverKind, string> = {
  blind: '#ece5d3',
  shutter: '#8fa0b6',
  shade: '#f2eee3',
  curtain: '#b86b82',
  garage: '#d4dae3',
  awning: '#e5574f',
  gate: '#4d586b',
};

const num = (n: number): string => String(Math.round(n * 100) / 100);

function shape(s: Shape): string {
  if (s.k === 'line')
    return `<line class="${s.cls}" x1="${num(s.x1)}" y1="${num(s.y1)}" x2="${num(s.x2)}" y2="${num(s.y2)}"/>`;
  return `<rect class="${s.cls}" x="${num(s.x)}" y="${num(s.y)}" width="${num(s.w)}" height="${num(s.h)}"${s.r ? ` rx="${num(s.r)}"` : ''}/>`;
}

const DEFS =
  '<defs><linearGradient id="cv-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc4ff"/><stop offset="1" stop-color="#ffe3b0"/></linearGradient><linearGradient id="cv-int" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a303b"/><stop offset="1" stop-color="#11141a"/></linearGradient></defs>';

/** The inside of the picture svg for a cover that is `open` (0..1) with an optional `tilt` (0..1). */
export function coverArt(kind: CoverKind, open: number, tilt: number | null): string {
  const { x, y, w, h } = OPENING;
  const garage = kind === 'garage';
  const sky = `<rect class="cv-sky${garage ? ' int' : ''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>`;
  const sun =
    garage || kind === 'gate' ? '' : '<circle cx="72" cy="30" r="7" fill="#fff6c9" opacity=".85"/>';
  const hills = garage
    ? ''
    : `<path d="M10 90V66c14-10 26-8 40 0s28 8 40-4v28z" fill="#5fae7a" opacity=".55"/>`;
  const layer = coverShapes(kind, open, tilt).map(shape).join('');
  return `${DEFS}${sky}${sun}${hills}<g class="cv-layer">${layer}</g><rect class="cv-frame" x="${x - 2}" y="${y - 2}" width="${w + 4}" height="${h + 4}" rx="4"/>`;
}

/** The whole picture element's svg. */
export const coverSvg = (kind: CoverKind, open: number, tilt: number | null): string =>
  `<svg class="cv-svg ${kind}" viewBox="0 0 100 100" aria-hidden="true">${coverArt(kind, open, tilt)}</svg>`;
