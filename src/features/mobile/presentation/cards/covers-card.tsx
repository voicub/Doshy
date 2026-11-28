'use client';
import { ArrowDownIcon, ArrowUpIcon, StopIcon } from '@phosphor-icons/react';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  cardEntities,
  coverCan,
  isGone,
  isLit,
  nameOf,
  stateWords,
} from '@/features/mobile/domain/mobile-view.utils';
import { coverDo, setCoverPosition } from '@/features/mobile/application/mobile-actions.store';
import { useTween } from '@/features/mobile/presentation/motion.context';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty, Slider } from '@/features/mobile/presentation/tile';

/** One blind: its state, where it is (a slider you can drag, or a bar), and the buttons it really has. The position glides between the readings while it moves. */
function Cover({ id, sliders }: { id: string; sliders: boolean }) {
  const { home, preview, openDevice } = useMobile();
  const st = home.states[id];
  const name = nameOf(id, home.states);
  const gone = isGone(st);
  const can = coverCan(st);
  const reading = st?.attributes.current_position;
  const position = typeof reading === 'number' ? reading : null;
  const shown = useTween(position ?? 0);
  const moving = st?.state === 'opening' || st?.state === 'closing';
  return (
    <div
      className="mv-tile mv-cover"
      data-on={isLit(st) ? '1' : undefined}
      data-gone={gone ? '1' : undefined}
    >
      <button
        type="button"
        className="mv-main"
        disabled={preview || gone}
        aria-label={`${name}, ${stateWords(st)}. Open details`}
        onClick={() => openDevice(id)}
      >
        <span className="mv-ico" aria-hidden>
          <DeviceGlyph entity={id} size={22} />
        </span>
        <span className="mv-txt">
          <b>{name}</b>
          <small>{stateWords(st)}</small>
        </span>
      </button>
      {position !== null &&
        !gone &&
        (sliders ? (
          <Slider
            min={0}
            value={Math.round(shown)}
            label={`Position of ${name}, 0 is closed and 100 is open`}
            onCommit={(v) => setCoverPosition(id, v)}
          />
        ) : (
          <div
            className="mv-prog"
            data-moving={moving ? '1' : undefined}
            role="img"
            aria-label={`${Math.round(position)}% open`}
          >
            <i style={{ transform: `scaleX(${Math.min(1, Math.max(0, shown / 100))})` }} />
          </div>
        ))}
      {!gone && (
        <div className="mv-btns" role="group" aria-label={`Move ${name}`}>
          {can.open && (
            <button
              type="button"
              className="mv-btn"
              aria-label={`Open ${name}`}
              disabled={preview}
              onClick={() => coverDo(id, 'open_cover')}
            >
              <ArrowUpIcon size={18} weight="bold" />
            </button>
          )}
          {can.stop && (
            <button
              type="button"
              className="mv-btn"
              aria-label={`Stop ${name}`}
              disabled={preview}
              onClick={() => coverDo(id, 'stop_cover')}
            >
              <StopIcon size={18} weight="fill" />
            </button>
          )}
          {can.close && (
            <button
              type="button"
              className="mv-btn"
              aria-label={`Close ${name}`}
              disabled={preview}
              onClick={() => coverDo(id, 'close_cover')}
            >
              <ArrowDownIcon size={18} weight="bold" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Blinds, curtains and garage doors: open, stop, close, and (Sliders style) drag to any position. A button the cover does not have is left out. */
export default function CoversCard({ card }: CardProps) {
  const { home } = useMobile();
  const ids = cardEntities(card, home);
  const sliders = cardOption(card, 'variant') !== 'buttons';
  if (!ids.length) return <Empty>No blinds or doors found.</Empty>;
  return (
    <div className="mv-tiles" data-n="1">
      {ids.map((id) => (
        <Cover key={id} id={id} sliders={sliders} />
      ))}
    </div>
  );
}
