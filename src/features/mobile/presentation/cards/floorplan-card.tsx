'use client';
import { useMemo, useState } from 'react';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  defaultLevel,
  dotsOf,
  floorBounds,
  floorLevels,
  floorOf,
  itemsPath,
  roomGlow,
  segsPath,
  wallLines,
} from '@/features/mobile/domain/mobile-floorplan.utils';
import { readingText } from '@/features/mobile/domain/mobile-view.utils';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty } from '@/features/mobile/presentation/tile';
import { roomLightEntities } from '@/features/plans/domain/rooms.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import FloorplanStage, { type RoomView, type Scene } from './floorplan-stage';
import { LevelPills } from './floorplan-parts';
import './floorplan-card.css';

/** The linked plan seen from above: rooms that glow with their lights, live readings, tappable device dots, pinch and drag to zoom (src/features/mobile/application/use-floorplan-view.ts). */
export default function FloorplanCard({ card }: CardProps) {
  const { home } = useMobile();
  if (!home.plan)
    return <Empty>Link a plan in the dashboard settings to see your floor plan.</Empty>;
  if (!home.plan.rooms.length)
    return (
      <Empty>
        The linked plan has no rooms yet. Draw some in the plan editor to see them here.
      </Empty>
    );
  return <Floor card={card} plan={home.plan} />;
}

function Floor({ card, plan }: CardProps & { plan: Plan }) {
  const { home } = useMobile();
  const [picked, setPicked] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const levels = floorLevels(plan);
  const levelId = picked && levels.some((l) => l.id === picked) ? picked : defaultLevel(plan);
  const floor = useMemo(() => floorOf(plan, levelId), [plan, levelId]);
  const box = useMemo(() => floorBounds(floor), [floor]);
  const scene = useMemo<Scene>(() => {
    const { pieces, gaps } = wallLines(floor.walls, floor.openings);
    const gapPath = (type: string) =>
      segsPath(gaps.filter((g) => g.type === type).map((g) => [g.a, g.b]));
    return {
      walls: segsPath(pieces),
      fences: segsPath(floor.fences.map((w) => [w.a, w.b])),
      doors: gapPath('door'),
      windows: gapPath('window'),
      items: itemsPath(floor.items, floor.rooms),
      dots: dotsOf(floor.items, floor.rooms),
    };
  }, [floor]);
  const lights = useMemo(
    () => new Map(floor.rooms.map((r) => [r.id, roomLightEntities(plan, r, home.states)])),
    [plan, floor, home.states],
  );
  if (!box)
    return (
      <Empty>
        This floor has no rooms yet. Pick another floor or draw some in the plan editor.
      </Empty>
    );

  const rooms: RoomView[] = [...floor.rooms]
    .sort((a, b) => b.w * b.h - a.w * a.h)
    .map((room) => {
      const own = lights.get(room.parent ?? room.id) ?? lights.get(room.id) ?? [];
      const read = (id?: string) => readingText(id ? home.states[id] : undefined);
      return {
        room,
        glow: cardOption(card, 'glow') === false ? null : roomGlow(own, home.states),
        reading:
          [read(room.tempEntity), read(room.humidityEntity)].filter(Boolean).join(' · ') ||
          undefined,
      };
    });
  const sel = rooms.find((r) => r.room.id === selected);
  const on = sel
    ? (lights.get(sel.room.id) ?? []).filter((id) => home.states[id]?.state === 'on').length
    : 0;
  const total = sel ? (lights.get(sel.room.id) ?? []).length : 0;

  return (
    <div className="mvf">
      {levels.length > 1 && (
        <LevelPills
          levels={levels}
          active={levelId}
          onPick={(id) => {
            setPicked(id);
            setSelected(null);
          }}
        />
      )}
      <FloorplanStage
        key={`${levelId}:${box.x},${box.y},${box.w},${box.h}`}
        box={box}
        scene={scene}
        rooms={rooms}
        options={{
          labels: cardOption(card, 'labels') !== false,
          readings: cardOption(card, 'readings') !== false,
          devices: cardOption(card, 'devices') !== false,
        }}
        selected={selected}
        onSelect={(id) => setSelected((cur) => (cur === id ? null : id))}
      />
      {sel && (
        <p className="mvf-caption" aria-live="polite">
          <b>{sel.room.name}</b>
          {sel.reading ? ` ${sel.reading}` : ' No readings'}
          {total > 0 && `. ${on} of ${total} ${total === 1 ? 'light' : 'lights'} on`}
        </p>
      )}
    </div>
  );
}
