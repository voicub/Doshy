'use client';
import { MinusIcon, PlusIcon, CornersOutIcon } from '@phosphor-icons/react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  clampZoom,
  formatDistance,
  metresPerPixel,
  pan,
  pinch,
  scaleBar,
  unproject,
  visibleTiles,
  zoomAbout,
  type Geo,
  type MapPos,
  type Px,
  type Size,
} from '@/features/map/domain/map-view.utils';
import type { TileLayer } from '@/features/site/domain/site-tiles.utils';

/** What a layer drawn on the map needs to place itself and to turn a pointer position into a place. */
export type MapCtx = { pos: MapPos; size: Size; geoAt: (clientX: number, clientY: number) => Geo };

type Props = {
  pos: MapPos;
  onPos: (pos: MapPos) => void;
  layer: TileLayer;
  maxZoom: number;
  credit: string;
  /** A tap or click on the bare map (not on a zone or person). */
  onTap: (g: Geo) => void;
  onFit: () => void;
  /** The map's size in pixels, whenever it changes (the screen needs it to fit places). */
  onSize: (size: Size) => void;
  /** The cursor and the hint change while a place is being chosen. */
  picking: boolean;
  children: (ctx: MapCtx) => ReactNode;
};

const TAP_PX = 8;
const TAP_MS = 600;
const KEY_PAN_PX = 80;
const TILE_MARGIN_PX = 128;
const SCALE_MAX_PX = 110;

const tileUrl = (layer: TileLayer, z: number, x: number, y: number) =>
  `/api/site/tile/${z}/${x}/${y}?layer=${layer}`;

/**
 * The slippy map: picture tiles placed by src/features/map/domain/map-view.utils.ts, dragged and zoomed with pointer events (one finger or the mouse pans, two fingers pinch, the wheel zooms about the
 * pointer, arrow keys and +/- work too). No map library. What goes on top (zones, people) is drawn by `children`, which get the position and size.
 */
export default function MapView({
  pos,
  onPos,
  layer,
  maxZoom,
  credit,
  onTap,
  onFit,
  onSize,
  picking,
  children,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const live = useRef({ pos, size, maxZoom });
  live.current = { pos, size, maxZoom }; // handlers read the newest values without being rebuilt on every move
  const pointers = useRef(new Map<number, Px>());
  const gesture = useRef({ moved: 0, at: 0, tapOk: false });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const next = { w: el.clientWidth, h: el.clientHeight };
      setSize(next);
      onSize(next);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [onSize]);

  const local = useCallback((clientX: number, clientY: number): Px => {
    const r = root.current?.getBoundingClientRect();
    return { x: clientX - (r?.left ?? 0), y: clientY - (r?.top ?? 0) };
  }, []);
  const geoAt = useCallback(
    (clientX: number, clientY: number): Geo =>
      unproject(live.current.pos, live.current.size, local(clientX, clientY)),
    [local],
  );
  const move = useCallback(
    (next: MapPos) => {
      live.current.pos = next; // the next event of the same gesture may arrive before React has rendered this one
      onPos(next);
    },
    [onPos],
  );

  // the wheel must be able to cancel the page's own scrolling, which React's onWheel (a passive listener) cannot
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const { pos: p, size: s, maxZoom: mz } = live.current;
      const step = Math.max(-1, Math.min(1, -e.deltaY / (e.ctrlKey ? 60 : 240)));
      move(zoomAbout(p, s, local(e.clientX, e.clientY), p.zoom + step, mz));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [local, move]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e.clientX, e.clientY));
    gesture.current = { moved: 0, at: Date.now(), tapOk: pointers.current.size === 1 };
  };
  const moveTo = (e: PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const now = local(e.clientX, e.clientY);
    const { pos: p, size: s, maxZoom: mz } = live.current;
    const others = [...pointers.current.entries()]
      .filter(([id]) => id !== e.pointerId)
      .map(([, v]) => v);
    pointers.current.set(e.pointerId, now);
    gesture.current.moved += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
    if (others.length === 1) move(pinch(p, s, [prev, others[0]], [now, others[0]], mz));
    else if (others.length === 0 && gesture.current.moved > 2)
      move(pan(p, s, now.x - prev.x, now.y - prev.y, mz));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (g.tapOk && g.moved < TAP_PX && Date.now() - g.at < TAP_MS && e.type === 'pointerup')
      onTap(geoAt(e.clientX, e.clientY));
    g.tapOk = false;
  };

  const zoomBy = (dz: number) =>
    move(zoomAbout(pos, size, { x: size.w / 2, y: size.h / 2 }, pos.zoom + dz, maxZoom));
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [KEY_PAN_PX, 0],
      ArrowRight: [-KEY_PAN_PX, 0],
      ArrowUp: [0, KEY_PAN_PX],
      ArrowDown: [0, -KEY_PAN_PX],
    };
    const a = arrows[e.key];
    if (a) move(pan(pos, size, a[0], a[1], maxZoom));
    else if (e.key === '+' || e.key === '=') zoomBy(1);
    else if (e.key === '-' || e.key === '_') zoomBy(-1);
    else return;
    e.preventDefault();
  };

  const tiles = useMemo(
    () => (size.w ? visibleTiles(pos, size, maxZoom, TILE_MARGIN_PX) : []),
    [pos, size, maxZoom],
  );
  const bar = useMemo(
    () => scaleBar(metresPerPixel(pos.lat, pos.zoom), SCALE_MAX_PX),
    [pos.lat, pos.zoom],
  );
  const ctx = useMemo<MapCtx>(() => ({ pos, size, geoAt }), [pos, size, geoAt]);
  const atMax = pos.zoom >= maxZoom - 1e-6;
  const atMin = pos.zoom <= clampZoom(-Infinity, size, maxZoom) + 1e-6;

  return (
    <div className={`map-view ${picking ? 'picking' : ''}`} data-layer={layer}>
      <div
        ref={root}
        className="map-surface"
        tabIndex={0}
        role="application"
        aria-label="Map. Drag to move, scroll or pinch to zoom, arrow keys to move, plus and minus to zoom."
        onKeyDown={key}
        onPointerDown={down}
        onPointerMove={moveTo}
        onPointerUp={up}
        onPointerCancel={up}
        onDoubleClick={(e) =>
          move(zoomAbout(pos, size, local(e.clientX, e.clientY), pos.zoom + 1, maxZoom))
        }
      >
        <div className="map-tiles" aria-hidden>
          {tiles.map((t) => {
            const left = Math.round(t.left);
            const top = Math.round(t.top);
            // edges snapped to whole pixels and 1 px overlapped, so no hairline shows between neighbours at any zoom
            return (
              <img
                key={`${layer}/${t.key}`}
                className="map-tile"
                src={tileUrl(layer, t.z, t.x, t.y)}
                alt=""
                draggable={false}
                style={{
                  left,
                  top,
                  width: Math.round(t.left + t.size) - left + 1,
                  height: Math.round(t.top + t.size) - top + 1,
                }}
                onLoad={(e) => (e.currentTarget.dataset.ready = '1')}
              />
            );
          })}
        </div>
        {size.w > 0 && children(ctx)}
      </div>
      <div className="map-controls" role="group" aria-label="Map controls">
        <button
          type="button"
          className="map-btn"
          aria-label="Zoom in"
          disabled={atMax}
          onClick={() => zoomBy(1)}
        >
          <PlusIcon size={18} />
        </button>
        <button
          type="button"
          className="map-btn"
          aria-label="Zoom out"
          disabled={atMin}
          onClick={() => zoomBy(-1)}
        >
          <MinusIcon size={18} />
        </button>
        <button
          type="button"
          className="map-btn"
          aria-label="Show everything"
          title="Show everything"
          onClick={onFit}
        >
          <CornersOutIcon size={18} />
        </button>
      </div>
      <div className="map-scale" aria-hidden>
        <i style={{ width: bar.px }} />
        {formatDistance(bar.metres)}
      </div>
      <p className="map-credit">
        {/OpenStreetMap/.test(credit) ? (
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
          >
            {credit}
          </a>
        ) : (
          credit
        )}
      </p>
    </div>
  );
}
