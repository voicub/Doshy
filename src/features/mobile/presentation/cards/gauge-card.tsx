'use client';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import { isZoneSet } from '@/core/utils/chart-colors.utils';
import { unitOf } from '@/features/mobile/domain/mobile-history-data.utils';
import {
  autoCard,
  cardEntities,
  isGone,
  nameOf,
  readNumber,
} from '@/features/mobile/domain/mobile-view.utils';
import Gauge, { type GaugeStyle } from '@/features/mobile/presentation/charts/gauge';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { AutoNote, Empty } from '@/features/mobile/presentation/tile';

const LOOKS: readonly GaugeStyle[] = ['arc', 'ring', 'bar'];

/** The Gauge card: one number on a dial between the lowest and highest value the owner set; zones colour low, fine and high. Tap opens the device. */
export default function GaugeCard({ card: own }: CardProps) {
  const { home, preview, openDevice } = useMobile();
  const { card, auto } = autoCard(own, home);
  const id = cardEntities(card, home)[0];
  if (!id) return <Empty>Pick the sensor to show on the dial.</Empty>;
  const st = home.states[id];
  const min = Number(cardOption(card, 'min'));
  const max = Number(cardOption(card, 'max'));
  const lo = Number(cardOption(card, 'lo'));
  const hi = Number(cardOption(card, 'hi'));
  const zones = cardOption(card, 'zones');
  const look = LOOKS.find((l) => l === cardOption(card, 'style')) ?? 'arc';
  const name = nameOf(id, home.states);
  return (
    <>
      <button
        type="button"
        className="mvgauge-hit"
        disabled={preview}
        aria-label={`${name}. Open details`}
        onClick={() => openDevice(id)}
      >
        <Gauge
          value={isGone(st) ? null : readNumber(st)}
          min={min}
          max={max}
          unit={unitOf(st)}
          name={name}
          look={look}
          zones={isZoneSet(zones) ? zones : 'none'}
          lo={Math.min(lo, hi)}
          hi={Math.max(lo, hi)}
          showName={!card.title}
        />
      </button>
      {auto && <AutoNote />}
    </>
  );
}
