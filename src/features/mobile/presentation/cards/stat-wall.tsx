'use client';
import type { CSSProperties } from 'react';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { fitScale } from '@/features/mobile/domain/mobile-statwall.utils';
import { decimalsOf } from '@/features/mobile/domain/mobile-motion.utils';
import { unitOf } from '@/features/mobile/domain/mobile-history-data.utils';
import {
  domainOf,
  isGone,
  isLit,
  nameOf,
  readNumber,
  shortNumber,
  stateWords,
} from '@/features/mobile/domain/mobile-view.utils';
import Sparkline from '@/features/mobile/presentation/charts/sparkline';
import { Tween } from '@/features/mobile/presentation/reveal';
import './mobile-statwall.css';

type Line = { t: number[]; v: number[] };

/** The reading as text and its number if it has one: numbers count up, words (Open, Closed, On, Off) show as they are. */
function Reading({ st, id }: { st?: HAState; id: string }) {
  const n = isGone(st) || domainOf(id) === 'binary_sensor' ? null : readNumber(st);
  if (n === null) {
    return (
      <span className="mvwall-word">
        {domainOf(id) === 'binary_sensor' && !isGone(st) && (
          <i className="mvwall-dot" aria-hidden />
        )}
        {stateWords(st)}
      </span>
    );
  }
  const unit = unitOf(st);
  return (
    <>
      <Tween value={n} intro format={(x) => x.toFixed(decimalsOf(Number(shortNumber(n) ?? 0)))} />
      {unit && <span className="mvwall-unit">{unit}</span>}
    </>
  );
}

/** Text the cell's number is sized by (its final words, so a count-up does not jitter the size). */
const sizeText = (st: HAState | undefined, id: string): string => {
  const n = isGone(st) || domainOf(id) === 'binary_sensor' ? null : readNumber(st);
  return n === null ? stateWords(st) : `${shortNumber(n) ?? ''}${unitOf(st) ?? ''}`;
};

/** Number wall: a grid of big readings, 2 columns on a phone and up to 4 on a wide card, each with its name and (when asked) a tiny trend. */
export default function StatWall({
  ids,
  states,
  lines,
  trend,
  preview,
  onOpen,
}: {
  ids: string[];
  states: Readonly<Record<string, HAState>>;
  lines: Record<string, Line>;
  trend: boolean;
  preview: boolean;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="mvwall">
      <div className="mvwall-grid" role="list">
        {ids.map((id) => {
          const st = states[id];
          const name = nameOf(id, states);
          const line = trend ? lines[id] : undefined;
          return (
            <button
              key={id}
              type="button"
              role="listitem"
              className="mvwall-cell"
              data-on={domainOf(id) === 'binary_sensor' ? isLit(st) : undefined}
              data-gone={isGone(st)}
              style={{ '--fit': fitScale(sizeText(st, id)) } as CSSProperties}
              disabled={preview}
              aria-label={`${name}: ${stateWords(st)}. Open details`}
              onClick={() => onOpen(id)}
            >
              <span className="mvwall-val">
                <Reading st={st} id={id} />
              </span>
              <span className="mvwall-name">{name}</span>
              {line && <Sparkline t={line.t} v={line.v} height={22} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
