import type { Scene } from '@/features/lovelace/domain/lovelace-media-weather.utils';

// The pictures of the weather card as SVG markup: the orb scenes (sun, night, clouds, rain, snow, storm, fog, wind) and the small condition icons of the forecast. Animation is CSS
// (weather-styles.constants.ts) and runs only at the full tier; without it the same markup is a still picture. No DOM.

const STARS: readonly (readonly [number, number, number])[] = [
  [18, 22, 1.4],
  [34, 14, 1],
  [72, 18, 1.5],
  [82, 38, 1],
  [24, 48, 1.1],
  [66, 30, 1],
  [58, 12, 1.2],
  [12, 36, 1],
  [88, 22, 1],
];

const cloud = (x: number, y: number, s: number, cls: string, fill: string): string =>
  `<g class="${cls}"><g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><ellipse cx="0" cy="7" rx="23" ry="8.5"/><circle cx="-10" cy="3" r="9.5"/><circle cx="3" cy="-3" r="12.5"/><circle cx="15" cy="3" r="8.5"/></g></g>`;

/** Drops or flakes falling inside the orb: `n` of them spread over the width, each with its own start delay. */
function falling(kind: 'drop' | 'flake', n: number, color: string): string {
  return Array.from({ length: n }, (_, i) => {
    const x = 10 + ((i * 37) % 82);
    const y = 28 + ((i * 17) % 22);
    const d = ((i * 0.37) % 1.4).toFixed(2);
    return kind === 'drop'
      ? `<line class="drop" x1="${x}" y1="${y}" x2="${x - 2.2}" y2="${y + 7}" stroke="${color}" stroke-width="1.4" stroke-linecap="round" style="--d:${d}s"/>`
      : `<circle class="flake" cx="${x}" cy="${y}" r="${1.2 + (i % 3) * 0.55}" fill="${color}" style="--d:${(i * 0.53) % 3}s;--sw:${(i % 2 ? 1 : -1) * (3 + (i % 4))}px"/>`;
  }).join('');
}

const RAYS = Array.from(
  { length: 12 },
  (_, i) =>
    `<rect x="48.8" y="8" width="2.4" height="${i % 2 ? 9 : 14}" rx="1.2" transform="rotate(${i * 30} 50 50)"/>`,
).join('');

/** The inside of the orb for a scene (a 100 unit square, clipped to the circle by the card). */
export function orbArt(s: Scene): string {
  const heavy = s.intensity === 2;
  switch (s.kind) {
    case 'sun': {
      const cx = s.partly ? 40 : 50;
      const cy = s.partly ? 40 : 50;
      return `<g class="sun-rays" fill="#fff4c4" fill-opacity=".75" style="transform-origin:${cx}px ${cy}px"><g transform="translate(${cx - 50} ${cy - 50})">${RAYS}</g></g><circle class="sun-core" cx="${cx}" cy="${cy}" r="${s.partly ? 17 : 21}" fill="#fff8dc"/>${s.partly ? cloud(62, 66, 1.05, 'cl1', 'rgb(255 255 255 / .95)') : ''}`;
    }
    case 'night':
      return `${STARS.map(([x, y, r], i) => `<circle class="star" cx="${x}" cy="${y}" r="${r}" fill="#fff" style="--d:${(i * 0.7) % 3}s"/>`).join('')}<path d="M62 26a22 22 0 1 0 12 38 18 18 0 0 1-12-38z" fill="#f6f0d8"/>${s.partly ? cloud(60, 68, 1.05, 'cl1', 'rgb(190 200 235 / .9)') : ''}`;
    case 'clouds':
      return `${cloud(34, 40, 1.15, 'cl2', heavy ? 'rgb(120 134 154 / .9)' : 'rgb(255 255 255 / .55)')}${cloud(66, 56, 1.3, 'cl1', heavy ? 'rgb(150 164 184 / .95)' : 'rgb(255 255 255 / .9)')}${cloud(40, 74, 1.1, 'cl3', 'rgb(236 242 250 / .92)')}${s.windy ? '<g class="gusts" stroke="#fff" stroke-opacity=".7" stroke-width="1.5" stroke-linecap="round"><path class="gust" d="M12 30h26"/><path class="gust g2" d="M60 24h26"/><path class="gust g3" d="M20 86h30"/></g>' : ''}`;
    case 'rain':
      return `${cloud(36, 30, 1.2, 'cl2', 'rgb(70 90 120 / .95)')}${cloud(68, 38, 1.25, 'cl1', 'rgb(110 130 160 / .98)')}${falling('drop', heavy ? 20 : 11, '#cfe6ff')}`;
    case 'snow':
      return `${cloud(40, 30, 1.25, 'cl1', 'rgb(255 255 255 / .9)')}${cloud(70, 38, 1.1, 'cl2', 'rgb(235 245 255 / .75)')}${falling('flake', heavy ? 26 : 16, '#ffffff')}`;
    case 'storm':
      return `${cloud(34, 26, 1.25, 'cl2', 'rgb(40 34 74 / .95)')}${cloud(68, 34, 1.3, 'cl1', 'rgb(70 62 110 / .98)')}<polygon class="bolt" points="53,40 40,64 50,64 44,86 64,56 54,56 59,40" fill="#ffe27a"/>${falling('drop', heavy ? 14 : 6, '#b9c6ff')}`;
    case 'fog':
      return (
        [28, 42, 56, 70]
          .map(
            (y, i) =>
              `<rect class="fogband b${i % 3}" x="-10" y="${y}" width="120" height="8" rx="4" fill="#fff" fill-opacity="${0.5 - i * 0.07}"/>`,
          )
          .join('') + (s.partly ? '' : cloud(50, 26, 1.1, 'cl3', 'rgb(255 255 255 / .6)'))
      );
  }
}

/** A round orb: the scene's gradient, the art, a soft highlight. `size` is CSS (`150px`); the card places text on top of it. */
export function orbHtml(s: Scene, cls = '', style = ''): string {
  const [a, b, c] = s.palette;
  return `<div class="wx-orb k-${s.kind}${s.intensity === 2 ? ' heavy' : ''} ${cls}" style="--g1:${a};--g2:${b};--g3:${c};${style}"><svg class="wx-art" viewBox="0 0 100 100" aria-hidden="true">${orbArt(s)}</svg></div>`;
}

const ICON_CLOUD = (fill: string, dx = 0, dy = 0): string =>
  `<path d="M7.2 19a4.3 4.3 0 0 1-.7-8.55A5.7 5.7 0 0 1 17.4 9.4 4.8 4.8 0 0 1 17 19z" transform="translate(${dx} ${dy})" fill="${fill}" stroke="rgb(50 70 100 / .38)" stroke-width=".7" stroke-linejoin="round"/>`;
const SUN_RAYS =
  '<path d="M12 2.2v2.1M12 19.7v2.1M2.2 12h2.1M19.7 12h2.1M5.1 5.1l1.5 1.5M17.4 17.4l1.5 1.5M5.1 18.9l1.5-1.5M17.4 6.6l1.5-1.5" stroke="#ffc83d" stroke-width="1.9" stroke-linecap="round"/>';

/** The small colour icon of a scene for the forecast (24 unit box). */
export function weatherIcon(s: Scene, cls = 'wx-ic'): string {
  let body: string;
  switch (s.kind) {
    case 'sun':
      body = s.partly
        ? `<g transform="translate(-3.5 -3.5) scale(.8)"><circle cx="12" cy="12" r="4.4" fill="#ffc83d"/>${SUN_RAYS}</g>${ICON_CLOUD('#cfd8e3', 1.2, 1.2)}`
        : `<circle cx="12" cy="12" r="4.6" fill="#ffc83d"/>${SUN_RAYS}`;
      break;
    case 'night':
      body = `<path d="M15.2 3.6a8.6 8.6 0 1 0 5.2 13.4 7 7 0 0 1-5.2-13.4z" fill="#d6dcff" stroke="rgb(50 70 130 / .45)" stroke-width=".7" stroke-linejoin="round"/>${s.partly ? ICON_CLOUD('#aab6d4', 1.5, 2) : ''}`;
      break;
    case 'clouds':
      body = ICON_CLOUD('#b4c0cf', 0, -0.5) + ICON_CLOUD('#dfe6ee', -1.4, 1.4);
      break;
    case 'rain':
      body = `${ICON_CLOUD('#9aaabd', 0, -2.4)}<path d="M8.5 17.6l-1 2.4M12.5 17.6l-1 2.4M16.5 17.6l-1 2.4" stroke="#4aa3ff" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
    case 'snow':
      body = `${ICON_CLOUD('#aebdd0', 0, -2.4)}<g fill="#8fc7ff"><circle cx="8" cy="18.6" r="1.3"/><circle cx="12" cy="20.4" r="1.3"/><circle cx="16" cy="18.6" r="1.3"/></g>`;
      break;
    case 'storm':
      body = `${ICON_CLOUD('#7f7da0', 0, -2.4)}<path d="M12.6 14l-3 5h2.4l-1 3.6 4-5.4h-2.4l1-3.2z" fill="#ffd166"/>`;
      break;
    case 'fog':
      body =
        '<path d="M4 9h16M6 13h14M4 17h12" stroke="#9fadbd" stroke-width="2" stroke-linecap="round" fill="none"/>';
      break;
  }
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

/** A wind compass: a ring, four ticks, N, and an arrow that points where the wind blows to (`bearing` is where it comes from). */
export function compassHtml(bearing: number | null, speedText: string, cls = 'wx-compass'): string {
  const ticks = [0, 90, 180, 270]
    .map(
      (a) =>
        `<path d="M50 6v8" transform="rotate(${a} 50 50)" stroke="currentColor" stroke-opacity="${a === 0 ? 0.95 : 0.4}" stroke-width="${a === 0 ? 3 : 2}" stroke-linecap="round"/>`,
    )
    .join('');
  const minor = Array.from({ length: 12 }, (_, i) =>
    i % 3
      ? `<path d="M50 6v4" transform="rotate(${i * 30} 50 50)" stroke="currentColor" stroke-opacity=".22" stroke-width="1.4" stroke-linecap="round"/>`
      : '',
  ).join('');
  const arrow =
    bearing === null
      ? ''
      : `<g class="wx-arrow" style="transform:rotate(${Math.round(bearing + 180)}deg);transform-origin:50px 50px"><path d="M50 20 59 58 50 51 41 58z" fill="var(--wx-arrow, var(--dc-accent))"/></g>`;
  return `<svg class="${cls}" viewBox="0 0 100 100" role="img" aria-label="Wind ${speedText}"><circle cx="50" cy="50" r="42" fill="rgb(var(--ml-text-rgb) / .06)" stroke="currentColor" stroke-opacity=".2" stroke-width="1.6"/>${minor}${ticks}<text x="50" y="35" text-anchor="middle" font-size="14" font-weight="700" style="opacity:.9">N</text>${arrow}<circle cx="50" cy="50" r="3" fill="currentColor" fill-opacity=".7"/></svg>`;
}
