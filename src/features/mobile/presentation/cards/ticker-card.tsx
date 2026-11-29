'use client';
import { CheckCircleIcon, NotePencilIcon, SirenIcon, WarningIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useInbox } from '@/features/alerts/application/inbox.store';
import { useAnomaly } from '@/features/anomaly/application/anomaly.store';
import { visible } from '@/features/anomaly/domain/anomaly-prefs.utils';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  agoWords,
  homeAlerts,
  tickerItems,
  type TickerItem,
} from '@/features/mobile/domain/mobile-ticker.utils';
import { useNowTick } from '@/features/mobile/application/use-now-tick';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { useMotionLevel } from '@/features/mobile/presentation/motion.context';
import './mobile-ticker.css';

const POLL_MS = 60_000;
const ROTATE_MS = 5000;

const GLYPH: Record<TickerItem['source'], ReactNode> = {
  alert: <SirenIcon size={18} weight="fill" aria-hidden />,
  anomaly: <WarningIcon size={18} weight="fill" aria-hidden />,
  note: <NotePencilIcon size={18} weight="fill" aria-hidden />,
};

function Row({
  item,
  now,
  onOpen,
}: {
  item: TickerItem;
  now: number;
  onOpen?: (entity: string) => void;
}) {
  const { preview } = useMobile();
  // an alert that already says how long ('open for 2 h') needs no second clock
  const ago = /\bfor \d/.test(item.text) ? '' : agoWords(item.since, now);
  const body = (
    <>
      <span className="mvtick-ico" aria-hidden>
        {GLYPH[item.source]}
      </span>
      <span className="mvtick-txt">
        <b>{item.title}</b>
        <small>{ago ? `${item.text} · ${ago}` : item.text}</small>
      </span>
    </>
  );
  const entity = item.entity;
  return entity && onOpen ? (
    <button
      type="button"
      className="mvtick-row"
      data-sev={item.severity}
      disabled={preview}
      aria-label={`${item.title}. ${item.text}. Open details`}
      onClick={() => onOpen(entity)}
    >
      {body}
    </button>
  ) : (
    <div
      className="mvtick-row"
      data-sev={item.severity}
      role="group"
      aria-label={`${item.title}. ${item.text}`}
    >
      {body}
    </div>
  );
}

/** One line that changes every few seconds (it stays on the most serious one while nothing may move), with the count of the others. */
function Line({
  items,
  now,
  onOpen,
  moving,
}: {
  items: TickerItem[];
  now: number;
  onOpen: (e: string) => void;
  moving: boolean;
}) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!moving || items.length < 2) return;
    const t = setInterval(() => setI((n) => n + 1), ROTATE_MS);
    return () => clearInterval(t);
  }, [moving, items.length]);
  const at = moving ? i % items.length : 0;
  return (
    <div className="mvtick-line">
      <div key={items[at].id} className="mvtick-swap">
        <Row item={items[at]} now={now} onOpen={onOpen} />
      </div>
      {items.length > 1 && (
        <small className="mvtick-count">
          {moving ? `${at + 1} of ${items.length}` : `+${items.length - 1} more`}
        </small>
      )}
    </div>
  );
}

/** Everything as one line that scrolls by (only where full motion is allowed; elsewhere the one-line view). */
function Marquee({ items, now }: { items: TickerItem[]; now: number }) {
  return (
    <div className="mvtick-marquee" role="group" aria-label="Alerts and notices">
      <div className="mvtick-belt">
        {[0, 1].map((copy) => (
          <div key={copy} className="mvtick-run" aria-hidden={copy === 1 ? true : undefined}>
            {items.map((x) => (
              <span key={x.id} className="mvtick-chip" data-sev={x.severity}>
                <i aria-hidden />
                <b>{x.title}</b> {x.text}
                {agoWords(x.since, now) ? ` · ${agoWords(x.since, now)}` : ''}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** What needs attention: the home's alerts (leaks, smoke, doors left open), Home Assistant's notifications and the unusual readings, most serious first. */
export default function TickerCard({ card }: CardProps) {
  const { home, preview, openDevice } = useMobile();
  const now = useNowTick();
  const level = useMotionLevel();
  const want = {
    alerts: cardOption(card, 'alerts') !== false,
    notes: cardOption(card, 'notes') !== false,
    anomalies: cardOption(card, 'anomalies') !== false,
  };
  const max = Math.max(1, Math.min(20, Number(cardOption(card, 'max')) || 5));
  const notes = useInbox((s) => s.notifications);
  const raw = useAnomaly((s) => s.raw);
  const prefs = useAnomaly((s) => s.prefs);
  useEffect(() => {
    if (preview || !want.notes) return;
    void useInbox.getState().refresh();
    const t = setInterval(() => void useInbox.getState().refresh(), POLL_MS);
    return () => clearInterval(t);
  }, [preview, want.notes]);
  const alerts = useMemo(
    () => (want.alerts ? homeAlerts(home.plan, home.states, now) : []),
    [want.alerts, home.plan, home.states, now],
  );
  const anomalies = useMemo(
    () => (want.anomalies ? visible(prefs, raw, now) : []),
    [want.anomalies, prefs, raw, now],
  );
  const items = tickerItems({ alerts, notes: preview ? [] : notes, anomalies, want, max });
  if (!want.alerts && !want.notes && !want.anomalies)
    return <p className="mv-empty">Switch on at least one source in this card's settings.</p>;
  if (!items.length)
    return (
      <p className="mvtick-calm" role="status">
        <CheckCircleIcon size={20} weight="fill" aria-hidden />
        All quiet. Nothing needs your attention.
      </p>
    );
  const style = cardOption(card, 'variant');
  if (style === 'marquee' && level === 'full') return <Marquee items={items} now={now} />;
  if (style === 'line' || style === 'marquee')
    return <Line items={items} now={now} onOpen={openDevice} moving={level !== 'off'} />;
  return (
    <ul className="mvtick-list" aria-label="Alerts and notices">
      {items.map((x) => (
        <li key={x.id}>
          <Row item={x} now={now} onOpen={openDevice} />
        </li>
      ))}
    </ul>
  );
}
