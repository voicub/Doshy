'use client';
import { CameraIcon } from '@phosphor-icons/react';
import { useRef, useState, type ReactNode } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import type { ICameraSnapshotsService } from '@/features/devices/domain/camera-snapshots.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import { cardEntities, nameOf } from '@/features/mobile/domain/mobile-view.utils';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty, Tiles } from '@/features/mobile/presentation/tile';

const SECOND = 1000;

let snapshotService: ICameraSnapshotsService | undefined;
const snapshotsOf = () =>
  (snapshotService ??= getInjection<ICameraSnapshotsService>(DEVICES_TYPES.CameraSnapshotsService));

/** One camera: the newest picture (asked for only while the page is visible), tap for the big one. The picture fades in when it has arrived. */
function Snapshot({ id, name, every }: { id: string; name: string; every: number }) {
  const { openDevice } = useMobile();
  const { src, status } = snapshotsOf().useSnapshot(id, every);
  const [loaded, setLoaded] = useState(false);
  return (
    <button
      type="button"
      className="mv-cam"
      aria-label={`${name}. Open the camera`}
      onClick={() => openDevice(id)}
    >
      {src ? (
        <img
          src={src}
          alt=""
          draggable={false}
          data-loaded={loaded ? '1' : undefined}
          onLoad={() => setLoaded(true)}
        />
      ) : (
        <CameraIcon size={28} aria-hidden />
      )}
      <span className="mv-cam-name">
        {name}
        {status === 'error' && ' (no picture)'}
      </span>
    </button>
  );
}

const Placeholder = ({ name }: { name: string }) => (
  <div className="mv-cam" role="group" aria-label={name}>
    <CameraIcon size={28} aria-hidden />
    <span className="mv-cam-name">{name}</span>
  </div>
);

/** One camera at a time, swiped sideways (scroll snapping, so it is native and cheap), with dots that say which one. `data-noswipe` keeps the tab swipe out of it. */
function Carousel({ children, count }: { children: ReactNode; count: number }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = (i: number) =>
    track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: 'smooth' });
  return (
    <div className="mv-carousel" role="group" aria-roledescription="carousel" aria-label="Cameras">
      <div
        ref={track}
        className="mv-slides"
        data-noswipe
        onScroll={(e) => {
          const w = e.currentTarget.clientWidth;
          if (w) setAt(Math.round(e.currentTarget.scrollLeft / w));
        }}
      >
        {children}
      </div>
      {count > 1 && (
        <div className="mv-dots">
          {Array.from({ length: count }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Show camera ${i + 1} of ${count}`}
              aria-current={i === at ? 'true' : undefined}
              onClick={() => go(i)}
            >
              <i />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Cameras, as a grid or swiped one by one. In the configurator's preview a still placeholder stands in: no picture is fetched there. */
export default function CamerasCard({ card }: CardProps) {
  const { home, preview } = useMobile();
  const ids = cardEntities(card, home);
  const every = Math.max(10, Number(cardOption(card, 'refresh')) || 30) * SECOND;
  if (!ids.length) return <Empty>No cameras found.</Empty>;
  const cams = ids.map((id) => {
    const name = nameOf(id, home.states);
    return preview ? (
      <Placeholder key={id} name={name} />
    ) : (
      <Snapshot key={id} id={id} name={name} every={every} />
    );
  });
  return cardOption(card, 'variant') === 'carousel' ? (
    <Carousel count={ids.length}>{cams}</Carousel>
  ) : (
    <Tiles wide>{cams}</Tiles>
  );
}
