"use client";
import { CameraIcon } from "@phosphor-icons/react";
import { useSnapshot } from "@/components/ui/CameraCard";
import { cardOption } from "@/lib/mobileCards";
import { cardEntities, nameOf } from "@/lib/mobileView";
import { useMobile, type CardProps } from "../mobileCtx";
import { Empty, Tiles } from "../Tile";

const SECOND = 1000;

/** One camera: the newest picture (asked for only while the page is visible), tap for the big one. */
function Snapshot({ id, name, every }: { id: string; name: string; every: number }) {
  const { openDevice } = useMobile();
  const { src, status } = useSnapshot(id, every);
  return (
    <button type="button" className="mv-cam" aria-label={`${name}. Open the camera`} onClick={() => openDevice(id)}>
      {src ? <img src={src} alt="" draggable={false} /> : <CameraIcon size={28} aria-hidden />}
      <span className="mv-cam-name">{name}{status === "error" && " (no picture)"}</span>
    </button>
  );
}

/** Cameras. In the configurator's preview a still placeholder stands in: no picture is fetched there. */
export default function CamerasCard({ card }: CardProps) {
  const { home, preview } = useMobile();
  const ids = cardEntities(card, home);
  const every = Math.max(10, Number(cardOption(card, "refresh")) || 30) * SECOND;
  if (!ids.length) return <Empty>No cameras found.</Empty>;
  return (
    <Tiles wide>
      {ids.map((id) => {
        const name = nameOf(id, home.states);
        return preview ? (
          <div key={id} className="mv-cam" role="group" aria-label={name}><CameraIcon size={28} aria-hidden /><span className="mv-cam-name">{name}</span></div>
        ) : (
          <Snapshot key={id} id={id} name={name} every={every} />
        );
      })}
    </Tiles>
  );
}
