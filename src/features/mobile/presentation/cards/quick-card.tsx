'use client';
import { PlayIcon } from '@phosphor-icons/react';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';
import { SCENE_ICON } from '@/features/scenes/presentation/scene-icons';
import { runScene } from '@/features/scenes/application/scenes-run.store';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  actionOf,
  cardEntities,
  isGone,
  isLit,
  nameOf,
} from '@/features/mobile/domain/mobile-view.utils';
import { tapFor } from '@/features/mobile/application/tap-for.utils';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty, usePress } from '@/features/mobile/presentation/tile';
import type { ReactNode } from 'react';
import './mobile-quick.css';

function Quick({
  icon,
  name,
  label,
  lit,
  gone,
  labels,
  onTap,
  onLong,
}: {
  icon: ReactNode;
  name: string;
  label: string;
  lit?: boolean;
  gone?: boolean;
  labels: boolean;
  onTap: () => void;
  onLong?: () => void;
}) {
  const { preview } = useMobile();
  const press = usePress(preview ? undefined : onTap, preview ? undefined : onLong);
  return (
    <button
      type="button"
      className="mvq"
      data-on={lit ? '1' : undefined}
      disabled={preview || gone}
      aria-label={label}
      aria-pressed={lit === undefined ? undefined : lit}
      {...press}
    >
      <span className="mvq-ico" aria-hidden>
        {icon}
      </span>
      {labels && <span className="mvq-name">{name}</span>}
    </button>
  );
}

/**
 * Big one-tap buttons for anything you use daily: each does what the device is for (switch it, open or close it, run the scene or script, or open its card),
 * the same as a tile. Press and hold a button for its details. The scenes you made in Doshy can join them.
 */
export default function QuickCard({ card }: CardProps) {
  const { home, openDevice } = useMobile();
  const ids = cardEntities(card, home);
  const doshy = cardOption(card, 'doshyScenes') === true ? (home.plan?.scenes ?? []) : [];
  const labels = cardOption(card, 'labels') !== false;
  if (!ids.length && !doshy.length)
    return <Empty>Pick the devices and scenes to put on big buttons.</Empty>;
  return (
    <>
      <div
        className="mvq-grid"
        data-row={cardOption(card, 'variant') === 'row' ? '1' : undefined}
        data-noswipe={cardOption(card, 'variant') === 'row' ? '' : undefined}
      >
        {ids.map((id) => {
          const st = home.states[id];
          const tap = tapFor(id, st, openDevice);
          return (
            <Quick
              key={id}
              icon={
                actionOf(id) === 'scene' ? (
                  <PlayIcon size={28} weight="fill" />
                ) : (
                  <DeviceGlyph entity={id} size={28} />
                )
              }
              name={nameOf(id, home.states)}
              label={tap.label}
              lit={actionOf(id) === 'toggle' || actionOf(id) === 'cover' ? isLit(st) : undefined}
              gone={isGone(st)}
              labels={labels}
              onTap={tap.run}
              onLong={actionOf(id) === 'none' ? undefined : () => openDevice(id)}
            />
          );
        })}
        {doshy.map((s) => (
          <Quick
            key={s.id}
            icon={SCENE_ICON[s.icon]}
            name={s.name}
            label={`Run ${s.name}`}
            labels={labels}
            onTap={() => void runScene(s)}
          />
        ))}
      </div>
      <p className="mvq-hint">Press and hold a button for its details.</p>
    </>
  );
}
