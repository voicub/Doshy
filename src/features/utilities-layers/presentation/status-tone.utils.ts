// Theme colours for the status dots of the panels (the 3D markers keep their literal data colours in water-markers.tsx and network-lines.tsx).
export const TONE = {
  good: 'var(--ok)',
  bad: 'var(--bad)',
  info: 'var(--info)',
  none: 'var(--text-dim)',
} as const;

export const valveTone = (s: 'open' | 'closed' | 'unknown') =>
  s === 'open' ? TONE.good : s === 'closed' ? TONE.bad : TONE.none;
export const onlineTone = (s: 'online' | 'offline' | 'unknown') =>
  s === 'online' ? TONE.good : s === 'offline' ? TONE.bad : TONE.none;
export const wetTone = (s: 'wet' | 'dry' | 'unknown') =>
  s === 'wet' ? TONE.bad : s === 'dry' ? TONE.info : TONE.none;
