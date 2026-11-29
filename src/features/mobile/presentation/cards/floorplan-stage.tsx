'use client';
import type { CSSProperties } from 'react';
import { useFloorplanView } from '@/features/mobile/application/use-floorplan-view';
import {
  VIEW_H,
  VIEW_W,
  type Box,
  type Dot,
  type Glow,
} from '@/features/mobile/domain/mobile-floorplan.utils';
import { useMobile } from '@/features/mobile/presentation/mobile-card.context';
import { useMotionLevel } from '@/features/mobile/presentation/motion.context';
import type { Room } from '@/features/plans/domain/plan.model';
import { DeviceDot, RoomChip, ZoomButtons } from './floorplan-parts';

/** A room as the stage draws it: how it glows and the readings on its chip. */
export type RoomView = { room: Room; glow: Glow | null; reading?: string };

/** The paths of one floor (path data, built once per floor) and its device dots. */
export type Scene = {
  walls: string;
  fences: string;
  doors: string;
  windows: string;
  items: string;
  dots: Dot[];
};

export type StageOptions = { labels: boolean; readings: boolean; devices: boolean };

type Props = {
  box: Box;
  scene: Scene;
  /** big rooms first, so an alcove is drawn (and tapped) over its host */
  rooms: RoomView[];
  options: StageOptions;
  selected: string | null;
  onSelect: (id: string) => void;
};

/** A room has to be this wide on screen (viewport units) before its readings, then its name, fit in it. */
const READING_MIN = 60;
const NAME_MIN = 30;

/** The pan and zoom viewport: one SVG whose single group is moved by transform (see useFloorplanView). */
export default function FloorplanStage({ box, scene, rooms, options, selected, onSelect }: Props) {
  const { home, preview, planId, go, openDevice } = useMobile();
  const level = useMotionLevel();
  const f = useFloorplanView(box, level !== 'off');
  const { view } = f;
  const open = (id: string) => (planId !== null && !preview ? () => go(`room:${id}`) : undefined);
  return (
    <div
      className="mvf-stage"
      role="group"
      aria-label="Floor plan. Zoom with the plus and minus keys, move with the arrow keys once zoomed in."
      tabIndex={0}
      onKeyDown={f.onKeyDown}
    >
      <svg
        ref={f.svg}
        className="mvf-svg"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        data-zoomed={f.zoomed ? '1' : undefined}
        style={{ '--k': view.k } as CSSProperties}
        {...f.bind}
      >
        <g ref={f.group} transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {rooms.map(({ room: r, glow }) => (
            <g key={r.id} className="mvf-room" data-sel={selected === r.id ? '1' : undefined}>
              <rect
                className="mvf-floor"
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx={0.18}
                onClick={() => onSelect(r.id)}
              />
              <rect
                className="mvf-glow"
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx={0.18}
                data-on={glow ? '1' : undefined}
                style={
                  glow ? ({ '--gl': glow.rgb, '--lv': glow.level } as CSSProperties) : undefined
                }
              />
            </g>
          ))}
          {scene.items && <path className="mvf-items" d={scene.items} />}
          {scene.fences && <path className="mvf-fence" d={scene.fences} />}
          {scene.walls && <path className="mvf-wall" d={scene.walls} />}
          {scene.windows && <path className="mvf-window" d={scene.windows} />}
          {scene.doors && <path className="mvf-door" d={scene.doors} />}
          {rooms.map(({ room: r, reading }) => {
            const wide = r.w * view.k;
            const name = options.labels && wide >= NAME_MIN ? r.name : undefined;
            const read = options.readings && wide >= READING_MIN ? reading : undefined;
            if (r.parent || (!name && !read)) return null;
            return (
              <RoomChip
                key={r.id}
                x={r.x + r.w / 2}
                y={r.y + r.h / 2}
                room={r.name}
                name={name}
                reading={read}
                onOpen={open(r.id)}
              />
            );
          })}
          {options.devices &&
            scene.dots.map((d) =>
              home.states[d.entity] ? (
                <DeviceDot
                  key={d.id}
                  dot={d}
                  st={home.states[d.entity]}
                  live={!preview}
                  openDevice={openDevice}
                />
              ) : null,
            )}
        </g>
      </svg>
      <ZoomButtons zoomed={f.zoomed} onIn={f.zoomIn} onOut={f.zoomOut} onFit={f.reset} />
    </div>
  );
}
