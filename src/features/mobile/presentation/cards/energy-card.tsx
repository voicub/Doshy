'use client';
import { formatCost, formatKwh, hasLiveSources } from '@/features/energy/domain/energy.utils';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import { useEnergyNow, useEnergySources } from '@/features/energy/application/use-energy';
import { useEnergyDay } from '@/features/energy/application/use-energy-day';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Tween } from '@/features/mobile/presentation/reveal';
import { Empty } from '@/features/mobile/presentation/tile';

/** "850 W", "1.25 kW". */
const watts = (w: number): string =>
  w >= 1000 ? `${(w / 1000).toFixed(w >= 10_000 ? 1 : 2)} kW` : `${Math.round(w)} W`;

/** What the house uses now (and today), from the sensors picked in Doshy's Energy panel. */
export default function EnergyCard({ card }: CardProps) {
  const { preview } = useMobile();
  const sources = useEnergySources();
  const now = useEnergyNow();
  const today = useEnergyDay(!preview && cardOption(card, 'today') === true);
  if (!hasLiveSources(sources))
    return (
      <Empty>
        Energy is not set up yet. Open Doshy on a computer, then Energy, and pick your sensors.
      </Empty>
    );
  const rows: [string, string][] = [];
  if (now.available.solar) rows.push(['Solar', watts(now.solarW)]);
  if (now.available.grid)
    rows.push([
      now.importW >= now.exportW ? 'From the grid' : 'To the grid',
      watts(Math.max(now.importW, now.exportW)),
    ]);
  if (now.available.battery)
    rows.push([
      'Battery',
      now.batteryChargeW > now.batteryDischargeW
        ? `charging ${watts(now.batteryChargeW)}`
        : `giving ${watts(now.batteryDischargeW)}`,
    ]);
  if (now.socPct !== undefined) rows.push(['Battery level', `${Math.round(now.socPct)}%`]);
  if (now.available.ev && now.evW > 0) rows.push(['Car charger', watts(now.evW)]);
  if (today.importKwh !== undefined) rows.push(['Bought today', formatKwh(today.importKwh)]);
  if (today.solarKwh !== undefined) rows.push(['Solar today', formatKwh(today.solarKwh)]);
  if (today.cost !== undefined) rows.push(['Cost today', formatCost(today.cost, now.currency)]);
  return (
    <div className="mv-energy">
      <p
        className="mv-big"
        aria-label={
          now.houseW === undefined ? 'House use unknown' : `The house uses ${watts(now.houseW)}`
        }
      >
        {now.houseW === undefined ? 'n/a' : <Tween value={now.houseW} format={watts} intro />}
        <small>the house uses now</small>
      </p>
      <dl className="mv-facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
