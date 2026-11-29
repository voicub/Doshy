'use client';
import { PlayIcon, SparkleIcon } from '@phosphor-icons/react';
import { SCENE_ICON } from '@/features/scenes/presentation/scene-icons';
import { runScene } from '@/features/scenes/application/scenes-run.store';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import { cardEntities, nameOf } from '@/features/mobile/domain/mobile-view.utils';
import { runHaScene } from '@/features/mobile/application/mobile-actions.store';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty, Tile, Tiles } from '@/features/mobile/presentation/tile';
import ScenePosters, { type PosterItem } from './scene-posters';

/** Scenes: one tap runs it. Home Assistant's scenes and scripts, then the ones made in Doshy on the linked plan. The result shows in the toast at the bottom. */
export default function ScenesCard({ card }: CardProps) {
  const { home } = useMobile();
  const ha = cardEntities(card, home);
  const doshy = cardOption(card, 'doshyScenes') === false ? [] : (home.plan?.scenes ?? []);
  if (!ha.length && !doshy.length) return <Empty>No scenes found.</Empty>;
  const style = cardOption(card, 'variant');
  if (style === 'posters' || style === 'carousel') {
    const items: PosterItem[] = [
      ...ha.map((id) => ({
        key: id,
        name: nameOf(id, home.states),
        sub: 'Tap to run',
        icon: <SparkleIcon size={22} aria-hidden />,
        gone: !home.states[id],
        run: () => void runHaScene(id),
      })),
      ...doshy.map((s) => ({
        key: s.id,
        name: s.name,
        sub: `${s.steps.length} device${s.steps.length === 1 ? '' : 's'}`,
        icon: SCENE_ICON[s.icon],
        run: () => void runScene(s),
      })),
    ];
    return <ScenePosters items={items} carousel={style === 'carousel'} />;
  }
  return (
    <Tiles>
      {ha.map((id) => {
        const name = nameOf(id, home.states);
        return (
          <Tile
            key={id}
            icon={<SparkleIcon size={22} />}
            name={name}
            sub="Tap to run"
            label={`Run ${name}`}
            gone={!home.states[id]}
            onTap={() => void runHaScene(id)}
          />
        );
      })}
      {doshy.map((s) => (
        <Tile
          key={s.id}
          icon={SCENE_ICON[s.icon]}
          name={s.name}
          sub={`${s.steps.length} device${s.steps.length === 1 ? '' : 's'}`}
          label={`Run ${s.name}`}
          onTap={() => void runScene(s)}
        >
          <PlayIcon className="mv-corner" size={14} weight="fill" aria-hidden />
        </Tile>
      ))}
    </Tiles>
  );
}
