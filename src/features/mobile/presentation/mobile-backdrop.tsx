'use client';
import { useMemo, type CSSProperties, type Ref } from 'react';
import {
  backdropBlobs,
  backdropCount,
  starfield,
} from '@/features/mobile/domain/mobile-backdrop.utils';
import type { ResolvedLook } from '@/features/mobile/domain/mobile-look-resolve.utils';
import './mobile-backdrop.css';

const RIBBONS = [0, 1, 2];
const css = (v: Record<string, string | number>) => v as CSSProperties;

/**
 * The living page behind a dashboard (docs/mobile.md, "Look"): a still gradient of the look's colours with the look's `background.kind` on top: drifting mesh blobs, aurora ribbons,
 * a perspective grid, film noise, a starfield, a sky that follows the weather and the time of day, or a photo. CSS and SVG only; only transform and opacity move
 * (mobile-backdrop.css), and only at Balanced and up with a look speed above 0. Eco, Light and reduced motion draw one still picture. `ref` is for the parallax that
 * MobileApp drives. Decorative: hidden from assistive technology.
 */
export default function MobileBackdrop({
  look,
  ref,
}: {
  look: ResolvedLook;
  ref?: Ref<HTMLDivElement>;
}) {
  const { kind, seed } = look.background;
  const { tier } = look;
  const blobs = useMemo(
    () =>
      kind === 'mesh' || kind === 'weather'
        ? backdropBlobs(seed, backdropCount('blobs', tier))
        : [],
    [kind, seed, tier],
  );
  const stars = useMemo(
    () => (kind === 'stars' ? starfield(seed, backdropCount('stars', tier)) : []),
    [kind, seed, tier],
  );
  return (
    <div className="mvb" ref={ref} data-kind={kind} aria-hidden>
      <div className="mvb-in">
        {blobs.map((b, i) => (
          <i
            key={i}
            className="mvb-blob"
            data-tone={b.tone}
            style={css({
              '--x': `${b.x}%`,
              '--y': `${b.y}%`,
              '--s': `${b.size}%`,
              '--dx': `${b.dx}%`,
              '--dy': `${b.dy}%`,
              '--pace': b.pace,
              '--delay': `${b.delay}s`,
            })}
          />
        ))}
        {kind === 'aurora' &&
          RIBBONS.map((i) => <i key={i} className="mvb-rib" style={css({ '--i': i })} />)}
        {kind === 'grid' && (
          <>
            <i className="mvb-horizon" />
            <i className="mvb-floor" />
          </>
        )}
        {kind === 'stars' && (
          <svg className="mvb-stars" viewBox="0 0 100 100" preserveAspectRatio="none">
            {[0, 1, 2].map((g) => (
              <g key={g} className="mvb-twinkle" data-g={g}>
                {stars
                  .filter((s) => s.g === g)
                  .map((s, i) => (
                    <circle key={i} cx={s.x} cy={s.y} r={s.r / 4} opacity={s.o} />
                  ))}
              </g>
            ))}
          </svg>
        )}
        {kind === 'photo' && <i className="mvb-photo" />}
        {kind === 'weather' && <i className="mvb-fall" />}
      </div>
      <i className="mvb-tint" />
      <i className="mvb-grain" />
    </div>
  );
}
