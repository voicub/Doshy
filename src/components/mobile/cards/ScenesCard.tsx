"use client";
import { PlayIcon, SparkleIcon } from "@phosphor-icons/react";
import { SCENE_ICON } from "@/components/ui/sceneIcons";
import { runScene } from "@/components/ui/scenesRun";
import { cardOption } from "@/lib/mobileCards";
import { cardEntities, nameOf } from "@/lib/mobileView";
import { runHaScene } from "@/components/mobile/mobileActions";
import { useMobile, type CardProps } from "@/components/mobile/mobileCtx";
import { Empty, Tile, Tiles } from "@/components/mobile/Tile";

/** Scenes: one tap runs it. Home Assistant's scenes and scripts, then the ones made in Doshy on the linked plan. The result shows in the toast at the bottom. */
export default function ScenesCard({ card }: CardProps) {
  const { home } = useMobile();
  const ha = cardEntities(card, home);
  const doshy = cardOption(card, "doshyScenes") === false ? [] : (home.plan?.scenes ?? []);
  if (!ha.length && !doshy.length) return <Empty>No scenes found.</Empty>;
  return (
    <Tiles>
      {ha.map((id) => {
        const name = nameOf(id, home.states);
        return <Tile key={id} icon={<SparkleIcon size={22} />} name={name} sub="Tap to run" label={`Run ${name}`} gone={!home.states[id]} onTap={() => void runHaScene(id)} />;
      })}
      {doshy.map((s) => (
        <Tile key={s.id} icon={SCENE_ICON[s.icon]} name={s.name} sub={`${s.steps.length} device${s.steps.length === 1 ? "" : "s"}`} label={`Run ${s.name}`} onTap={() => void runScene(s)}>
          <PlayIcon className="mv-corner" size={14} weight="fill" aria-hidden />
        </Tile>
      ))}
    </Tiles>
  );
}
