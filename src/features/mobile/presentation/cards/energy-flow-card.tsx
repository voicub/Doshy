'use client';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import Sparkline from '@/core/components/ui/sparkline';
import { useSeries } from '@/features/live/application/use-series';
import { energyNow, formatCost, hasLiveSources } from '@/features/energy/domain/energy.utils';
import { evCar } from '@/features/energy/domain/energy-layout.utils';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  breakdown,
  dayBars,
  energyModel,
  energySummary,
  type EnergyNode,
} from '@/features/mobile/domain/mobile-energy.utils';
import { smartEnergySources } from '@/features/mobile/domain/mobile-smart.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useEnergyNow, useEnergySources } from '@/features/energy/application/use-energy';
import { useEnergyDay } from '@/features/energy/application/use-energy-day';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { useMotionLevel } from '@/features/mobile/presentation/motion.context';
import { Empty } from '@/features/mobile/presentation/tile';
import { DayBars, SupplyUse } from './energy-flow-bars';
import EnergyFlowDiagram from './energy-flow-diagram';
import EnergyOrbit from './energy-orbit';
import './mobile-energy.css';
import './mobile-energy-orbit.css';

/** Card widths: under NARROW_PX the diagram's labels would collide, so the card shows the bars instead; from WIDE_PX (a tablet, the 800x480 display) the diagram stretches sideways. */
const NARROW_PX = 280;
const WIDE_PX = 560;
const HISTORY_HOURS = 24;

type Band = 'narrow' | 'tall' | 'wide';
const bandOf = (px: number): Band => (px < NARROW_PX ? 'narrow' : px >= WIDE_PX ? 'wide' : 'tall');

/** The card's own width band (not the screen's: a half-width card on a desktop is narrow). Re-renders only when the band changes. */
function useBand(ref: RefObject<HTMLElement | null>): Band {
  const [band, setBand] = useState<Band>('tall');
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBand(bandOf(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return band;
}

/** What a tapped node shows: its last 24 hours and a way to the device card. */
function Detail({
  node,
  onClose,
  onDevice,
}: {
  node: EnergyNode;
  onClose: () => void;
  onDevice: () => void;
}) {
  const line = useSeries(node.entity ? [node.entity] : [], HISTORY_HOURS)[node.entity ?? ''];
  return (
    <div className="mef-detail" style={{ '--fc': node.color } as React.CSSProperties}>
      <p>
        <b>{node.label}</b>{' '}
        <span>
          {node.ok
            ? `${node.value}, ${node.words}${node.level === undefined ? '' : `, ${node.level}%`}`
            : 'not readable'}
        </span>
      </p>
      {line ? (
        <Sparkline line={line} width={280} height={56} className="mef-spark" />
      ) : (
        <p className="mef-quiet">No history for this sensor yet.</p>
      )}
      <small>Last 24 hours</small>
      <div className="mef-detail-btns">
        <button type="button" className="mv-btn" onClick={onDevice}>
          Open details
        </button>
        <button type="button" className="mv-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

/** The live power flow between solar, grid, battery, home and car, with today's totals. Reads only (docs/mobile.md). */
export default function EnergyFlowCard({ card }: CardProps) {
  const { home, preview, openDevice, go } = useMobile();
  const saved = useEnergySources();
  const states = useStore((s) => s.states);
  // nothing picked in the Energy panel: draw the home's whole-house power meter as the grid instead of a how-to (docs/mobile.md)
  const sources = useMemo(() => smartEnergySources(states, saved), [states, saved]);
  const auto = sources !== saved;
  const savedNow = useEnergyNow();
  const now = useMemo(
    () => (auto ? energyNow(sources, states) : savedNow),
    [auto, sources, states, savedNow],
  );
  const level = useMotionLevel();
  const root = useRef<HTMLDivElement>(null);
  const band = useBand(root);
  const [open, setOpen] = useState<string | null>(null);
  const showToday = cardOption(card, 'today') === true;
  const day = useEnergyDay(!preview && showToday, sources);
  const tracker = home.plan ? evCar(home.plan)?.entity : undefined;
  const model = useMemo(
    () => energyModel(sources, now, states, tracker),
    [sources, now, states, tracker],
  );
  if (!hasLiveSources(sources)) {
    return (
      <>
        <Empty>
          Energy is not set up yet. In the 3D home, open Energy from the mode bar or Tools, then Find them for me to
          pick your solar, grid and battery sensors. They show here as soon as they are picked.
        </Empty>
        <button type="button" className="mv-btn mef-setup" onClick={() => go('home')}>
          Open the 3D home
        </button>
      </>
    );
  }
  const summary = energySummary(model);
  const bars = dayBars(day);
  const picked = model.nodes.find((n) => n.id === open);
  const facts: [string, string][] = [];
  if (model.sufficiency !== undefined && (sources.solar || sources.battery))
    facts.push(['Self-sufficient', `${model.sufficiency}%`]);
  if (now.selfConsumptionPct !== undefined)
    facts.push(['Solar used at home', `${Math.round(now.selfConsumptionPct)}%`]);
  if (now.importW > 15 && now.costPerHour !== undefined)
    facts.push(['Costs now', formatCost(now.costPerHour, now.currency, '/h')]);
  if (now.pricePerKwh !== undefined)
    facts.push(['Price', formatCost(now.pricePerKwh, now.currency, '/kWh')]);
  return (
    <div className="mef" ref={root} data-mlevel={level}>
      {cardOption(card, 'variant') === 'bars' || band === 'narrow' ? (
        <>
          <p className="mv-big" aria-label={summary}>
            {model.nodes.find((n) => n.id === 'home')?.value}
            <small>the home uses now</small>
          </p>
          <SupplyUse {...breakdown(now)} />
        </>
      ) : (
        <>
          {cardOption(card, 'variant') === 'orbit' ? (
            <EnergyOrbit
              model={model}
              level={level}
              summary={summary}
              selected={open}
              onOpen={preview ? undefined : (n) => setOpen(open === n.id ? null : n.id)}
            />
          ) : (
            <EnergyFlowDiagram
              model={model}
              wide={band === 'wide'}
              level={level}
              summary={summary}
              selected={open}
              onOpen={preview ? undefined : (n) => setOpen(open === n.id ? null : n.id)}
            />
          )}
          {picked && (
            <Detail
              node={picked}
              onClose={() => setOpen(null)}
              onDevice={() => picked.entity && openDevice(picked.entity)}
            />
          )}
        </>
      )}
      {facts.length > 0 && (
        <dl className="mv-facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {showToday && (
        <DayBars
          bars={bars}
          cost={day.cost !== undefined ? formatCost(day.cost, now.currency) : undefined}
        />
      )}
      {auto && (
        <p className="mv-auto">
          Auto: your house power meter. Pick your own sensors in Energy, in the 3D home.
        </p>
      )}
    </div>
  );
}
