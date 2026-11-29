'use client';
import { CheckIcon, PlayIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { posterColors, snapIndex } from '@/features/mobile/domain/mobile-poster.utils';
import { useMobile } from '@/features/mobile/presentation/mobile-card.context';
import './mobile-poster.css';

const DONE_MS = 1600;

export type PosterItem = {
  key: string;
  name: string;
  sub: string;
  icon: ReactNode;
  gone?: boolean;
  run: () => void;
};

function Poster({ item }: { item: PosterItem }) {
  const { preview } = useMobile();
  const [done, setDone] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const c = posterColors(item.name);
  return (
    <button
      type="button"
      className="mvposter"
      data-done={done ? '1' : undefined}
      disabled={preview || item.gone}
      aria-label={`Run ${item.name}`}
      style={{ '--p-from': c.from, '--p-to': c.to } as CSSProperties}
      onClick={() => {
        item.run();
        setDone(true);
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setDone(false), DONE_MS);
      }}
    >
      <span className="mvposter-ico" aria-hidden>
        {done ? <CheckIcon size={22} weight="bold" /> : item.icon}
      </span>
      <span className="mvposter-txt">
        <b>{item.name}</b>
        <small>{done ? 'Running' : item.sub}</small>
      </span>
      <PlayIcon className="mvposter-play" size={16} weight="fill" aria-hidden />
    </button>
  );
}

/** The scenes as big gradient posters, in a grid or one row you swipe through (scroll snapping, so it is native and cheap) with dots that say where you are. */
export default function ScenePosters({
  items,
  carousel,
}: {
  items: PosterItem[];
  carousel: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  if (!carousel)
    return (
      <div className="mvposter-grid">
        {items.map((i) => (
          <Poster key={i.key} item={i} />
        ))}
      </div>
    );
  const go = (i: number) => {
    const el = track.current;
    const first = el?.firstElementChild;
    if (el && first instanceof HTMLElement)
      el.scrollTo({ left: i * (first.offsetWidth + 10), behavior: 'smooth' });
  };
  return (
    <div className="mvposter-car" role="group" aria-roledescription="carousel" aria-label="Scenes">
      <div
        ref={track}
        className="mvposter-track"
        data-noswipe
        onScroll={(e) => {
          const el = e.currentTarget;
          const first = el.firstElementChild;
          if (first instanceof HTMLElement)
            setAt(snapIndex(el.scrollLeft, first.offsetWidth, 10, items.length));
        }}
      >
        {items.map((i) => (
          <Poster key={i.key} item={i} />
        ))}
      </div>
      {items.length > 1 && (
        <div className="mv-dots">
          {items.map((i, n) => (
            <button
              key={i.key}
              type="button"
              aria-label={`Show scene ${n + 1} of ${items.length}`}
              aria-current={n === at ? 'true' : undefined}
              onClick={() => go(n)}
            >
              <i />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
