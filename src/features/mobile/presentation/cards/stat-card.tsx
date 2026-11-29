'use client';
import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from '@phosphor-icons/react';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import { signed, unitOf, valueHoursAgo } from '@/features/mobile/domain/mobile-history-data.utils';
import {
  autoCard,
  cardEntities,
  isGone,
  nameOf,
  readNumber,
  shortNumber,
} from '@/features/mobile/domain/mobile-view.utils';
import { decimalsOf } from '@/features/mobile/domain/mobile-motion.utils';
import Sparkline from '@/features/mobile/presentation/charts/sparkline';
import { Tween } from '@/features/mobile/presentation/reveal';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { AutoNote, Empty } from '@/features/mobile/presentation/tile';
import { useHistorySeries } from '@/features/mobile/application/use-history-series';
import './mobile-statwall.css';

const DAY_H = 24;

/** The Stat card: one number, large; how it changed since the same time yesterday; a tiny trend. Tap opens the device. */
export default function StatCard({ card: own }: CardProps) {
  const { home, preview, openDevice } = useMobile();
  const { card, auto } = autoCard(own, home);
  const id = cardEntities(card, home)[0];
  const wantDelta = cardOption(card, 'delta') !== false;
  const wantSpark = cardOption(card, 'spark') !== false;
  const picked = cardOption(card, 'variant');
  const variant = picked === 'huge' || picked === 'backdrop' ? picked : 'number';
  const { history } = useHistorySeries(id ? [id] : [], '24h', !!id && (wantDelta || wantSpark));
  if (!id) return <Empty>Pick the sensor to show as a big number.</Empty>;
  const st = home.states[id];
  const value = isGone(st) ? null : readNumber(st);
  const unit = unitOf(st);
  const name = nameOf(id, home.states);
  const series = history?.series[0];
  const before = series && history ? valueHoursAgo(series, history.to, DAY_H) : undefined;
  const change = value !== null && before !== undefined ? value - before : undefined;
  const dir = change === undefined || Math.abs(change) < 1e-9 ? 0 : change > 0 ? 1 : -1;
  const digits = decimalsOf(Number(shortNumber(value) ?? 0));
  const Arrow = dir > 0 ? ArrowUpIcon : dir < 0 ? ArrowDownIcon : MinusIcon;
  return (
    <>
      <button
        type="button"
        className="mvstat mvgauge-hit"
        data-variant={variant}
        disabled={preview}
        aria-label={`${name}: ${value === null ? 'no reading' : `${shortNumber(value)} ${unit}`}${change !== undefined ? `, ${signed(change)} ${unit} since yesterday` : ''}. Open details`}
        onClick={() => openDevice(id)}
      >
        {variant === 'backdrop' && wantSpark && series && (
          <span className="mvstat-back" aria-hidden>
            <Sparkline t={series.t} v={series.v} height={120} />
          </span>
        )}
        {!card.title && <p className="mvstat-name">{name}</p>}
        <div className="mvstat-num">
          {value === null ? '-' : <Tween value={value} intro format={(n) => n.toFixed(digits)} />}
          {value !== null && unit && <span className="mvstat-unit">{unit}</span>}
        </div>
        {wantDelta && change !== undefined && (
          <p className="mvstat-delta">
            <Arrow size={14} weight="bold" aria-hidden />
            {signed(change)}
            {unit ? ` ${unit}` : ''} <span>since yesterday</span>
          </p>
        )}
        {wantSpark && variant !== 'backdrop' && series && (
          <Sparkline t={series.t} v={series.v} height={variant === 'huge' ? 44 : 32} />
        )}
      </button>
      {auto && <AutoNote />}
    </>
  );
}
