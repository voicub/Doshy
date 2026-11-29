'use client';
import { MinusIcon, PlusIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { snapTarget } from '@/features/appliances/domain/climate.utils';
import { dialAngle, dialFraction, dialOffset } from '@/features/mobile/domain/mobile-dial.utils';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  cardEntities,
  isGone,
  readingText,
  shortNumber,
  stateWords,
} from '@/features/mobile/domain/mobile-view.utils';
import { sendTarget } from '@/features/mobile/application/mobile-actions.store';
import { useTween } from '@/features/mobile/presentation/motion.context';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty } from '@/features/mobile/presentation/tile';
import ThermostatRing from './climate-ring';

const SEND_MS = 700;

const ACTION_WORDS: Record<string, string> = {
  heating: 'Heating',
  cooling: 'Cooling',
  idle: 'Idle',
  off: 'Off',
  drying: 'Drying',
  fan: 'Fan',
};

type Limits = { min: number; max: number };

/** The target as an arc (it glides when the target moves) and the room's temperature as a dot on the same scale. The number inside is the target. */
function Dial({
  target,
  current,
  limits,
  action,
  unit,
}: {
  target: number;
  current: number | undefined;
  limits: Limits;
  action: string | undefined;
  unit: string;
}) {
  const arc = useTween(dialFraction(target, limits.min, limits.max));
  const dot = useTween(current === undefined ? 0 : dialFraction(current, limits.min, limits.max));
  return (
    <div className="mv-dial" data-action={action}>
      <svg viewBox="0 0 80 80" aria-hidden>
        <circle
          className="mv-dial-track"
          cx="40"
          cy="40"
          r="34"
          pathLength="100"
          strokeDasharray="75 100"
          transform="rotate(135 40 40)"
        />
        <circle
          className="mv-dial-fill"
          cx="40"
          cy="40"
          r="34"
          pathLength="100"
          strokeDasharray="75 100"
          strokeDashoffset={dialOffset(arc)}
          transform="rotate(135 40 40)"
        />
        {current !== undefined && (
          <circle
            className="mv-dial-dot"
            cx="74"
            cy="40"
            r="4"
            style={{ transform: `rotate(${dialAngle(dot)}deg)` }}
          />
        )}
      </svg>
      <output className="mv-target" aria-live="polite">
        {shortNumber(target)}
        {unit.startsWith('°') ? unit : ` ${unit}`}
      </output>
    </div>
  );
}

/** One thermostat: what it measures, the target with - and +. Presses add up; one request goes out when they stop. */
function Thermostat({ id, st, dial }: { id: string; st: HAState | undefined; dial: boolean }) {
  const { preview, openDevice } = useMobile();
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const a = st?.attributes;
  const name = st?.attributes.friendly_name ?? id;
  const gone = isGone(st);
  const target = draft ?? a?.temperature;
  const step = a?.target_temp_step ?? 0.5;
  const unit = a?.temperature_unit ?? '°C';
  const limits = { min: a?.min_temp ?? 7, max: a?.max_temp ?? 35 };
  const press = (by: number) => {
    if (preview || typeof target !== 'number') return;
    const next = snapTarget(target + by, step, limits.min, limits.max);
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => void sendTarget(id, next).then(() => setDraft(null)),
      SEND_MS,
    );
  };
  const action = a?.hvac_action
    ? (ACTION_WORDS[a.hvac_action] ?? a.hvac_action)
    : st?.state === 'off'
      ? 'Off'
      : '';
  return (
    <div
      className="mv-tile mv-clim"
      data-gone={gone ? '1' : undefined}
      data-on={st?.state !== 'off' && !gone ? '1' : undefined}
    >
      <button
        type="button"
        className="mv-main"
        disabled={preview || gone}
        aria-label={`${name}, ${gone ? stateWords(st) : `${readingText(st) ?? 'no reading'}, ${action || st?.state}`}. Open details`}
        onClick={() => openDevice(id)}
      >
        <span className="mv-ico" aria-hidden>
          <DeviceGlyph entity={id} size={22} />
        </span>
        <span className="mv-txt">
          <b>{name}</b>
          <small>
            {gone
              ? stateWords(st)
              : `${readingText(st) ?? 'no reading'}${action ? ` · ${action}` : ''}`}
          </small>
        </span>
      </button>
      {!gone && typeof target === 'number' && (
        <div className="mv-step" role="group" aria-label={`Target temperature of ${name}`}>
          <button
            type="button"
            className="mv-btn"
            aria-label="Lower the target"
            disabled={preview}
            onClick={() => press(-step)}
          >
            <MinusIcon size={18} weight="bold" />
          </button>
          {dial ? (
            <Dial
              target={target}
              current={a?.current_temperature}
              limits={limits}
              action={a?.hvac_action}
              unit={unit}
            />
          ) : (
            <output className="mv-target" aria-live="polite">
              {shortNumber(target)}
              {unit.startsWith('°') ? unit : ` ${unit}`}
            </output>
          )}
          <button
            type="button"
            className="mv-btn"
            aria-label="Raise the target"
            disabled={preview}
            onClick={() => press(step)}
          >
            <PlusIcon size={18} weight="bold" />
          </button>
        </div>
      )}
    </div>
  );
}

/** Thermostats: now and target, as a dial or compactly. Opens the full thermostat (modes, presets) from the name. */
export default function ClimateCard({ card }: CardProps) {
  const { home } = useMobile();
  const ids = cardEntities(card, home);
  const dial = cardOption(card, 'variant') !== 'compact';
  const ring = cardOption(card, 'variant') === 'ring';
  if (!ids.length) return <Empty>No thermostat found.</Empty>;
  return (
    <div className="mv-tiles" data-n="1">
      {ids.map((id) =>
        ring ? (
          <ThermostatRing key={id} id={id} st={home.states[id]} />
        ) : (
          <Thermostat key={id} id={id} st={home.states[id]} dial={dial} />
        ),
      )}
    </div>
  );
}
