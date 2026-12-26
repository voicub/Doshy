// The stylesheet of doshy-hero. Animations sit under [data-dc-anim='1'] so Eco and reduced motion draw still.

import type { DayPart } from '@/features/lovelace/domain/lovelace-misc-clock.utils';

export const AVATAR_PX = 64;

export const TONE_COLOR = { safe: '#3ecf8e', warn: '#ffb020', alert: '#ff5a5f', idle: '' } as const;
export const SKY: Record<DayPart, string> = {
  morning:
    'radial-gradient(60% 90% at 88% 0%, rgb(255 214 140 / .55), transparent 70%), linear-gradient(135deg, rgb(255 160 100 / .36), rgb(255 110 160 / .16) 62%, transparent)',
  afternoon:
    'radial-gradient(55% 80% at 90% 0%, rgb(255 244 190 / .5), transparent 70%), linear-gradient(135deg, rgb(70 160 255 / .36), rgb(120 220 255 / .14) 65%, transparent)',
  evening:
    'radial-gradient(60% 90% at 85% 100%, rgb(255 140 90 / .5), transparent 70%), linear-gradient(135deg, rgb(255 110 90 / .34), rgb(140 80 200 / .3) 70%, transparent)',
  night:
    'radial-gradient(40% 60% at 88% 8%, rgb(200 220 255 / .35), transparent 70%), linear-gradient(135deg, rgb(40 60 170 / .46), rgb(10 18 60 / .4))',
};

export const HERO_CSS = `
.h-bg { position: absolute; inset: 0; z-index: 0; border-radius: inherit; pointer-events: none; }
.h-bg img { width: 100%; height: 100%; object-fit: cover; opacity: .55; }
.h-bg.stars::after { content: ''; position: absolute; inset: 0; background: radial-gradient(1.2px 1.2px at 12% 24%, #fff, transparent), radial-gradient(1px 1px at 38% 66%, #fff, transparent), radial-gradient(1.4px 1.4px at 62% 18%, #fff, transparent), radial-gradient(1px 1px at 80% 44%, #fff, transparent), radial-gradient(1px 1px at 92% 78%, #fff, transparent), radial-gradient(1.2px 1.2px at 24% 86%, #fff, transparent); opacity: .7; }
[data-dc-anim='1'] .h-bg.stars::after { animation: h-twinkle 5s ease-in-out infinite alternate; }
@keyframes h-twinkle { to { opacity: .3; } }
.h-top, .h-sub { flex: none; }
.h-top { position: relative; z-index: 1; display: flex; align-items: center; gap: 16px; min-width: 0; }
.h-avatar { flex: none; width: var(--h-av, ${AVATAR_PX}px); height: var(--h-av, ${AVATAR_PX}px); border-radius: 50%; background: rgb(var(--ml-text-rgb) / .12); border: 2px solid rgb(var(--ml-accent-rgb) / .6); display: flex; align-items: center; justify-content: center; overflow: hidden; font-weight: 750; font-size: 1.6em; color: var(--dc-accent-text); }
.h-avatar img { width: 100%; height: 100%; object-fit: cover; }
.h-title { min-width: 0; flex: 1; line-height: 1.05; font-weight: 750; letter-spacing: -.02em; }
.h-greet { opacity: .92; overflow-wrap: anywhere; }
.h-name { color: var(--dc-accent-text); overflow-wrap: anywhere; }
.h-sub { position: relative; z-index: 1; opacity: .82; font-size: 1.02em; }
.h-chips { position: relative; z-index: 1; display: flex; flex-wrap: wrap; align-content: flex-start; gap: 8px; flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.h-chip { --h-c: var(--dc-accent); gap: 7px; padding: 6px 12px 6px 8px; backdrop-filter: none; }
.h-chip .dc-icon { --dc-size: 18px; color: color-mix(in srgb, var(--h-c) 70%, var(--ml-text)); }
.h-chip.lit { border-color: color-mix(in srgb, var(--h-c) 55%, transparent); background: color-mix(in srgb, var(--h-c) 16%, rgb(var(--ml-text-rgb) / .05)); }
.h-chip b { font-weight: 700; font-variant-numeric: tabular-nums; }
.h-chip[data-act] { cursor: pointer; }
[data-dc-anim='1'] .h-chip { transition: background .3s, border-color .3s, transform .15s; }
.h-chip:active { transform: scale(.95); }
[data-dc-anim='1'] .h-chip.alert .dc-icon { animation: h-pulse 1.4s ease-in-out infinite; }
@keyframes h-pulse { 50% { transform: scale(1.25); } }
`;
