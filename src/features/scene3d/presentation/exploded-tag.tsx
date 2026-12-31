'use client';
import { useMemo } from 'react';
import { useExploded } from '@/core/lib/exploded.store';
import { parseEmbed } from '@/core/utils/embed.utils';
import { useVp } from '@/core/hooks/use-vp';
import { planBounds } from '@/features/plans/domain/geometry.utils';
import { useStore } from '@/features/plans/application/plans.store';
import SceneHtml from './scene-html';
import './exploded-tag.css';

/** Beyond the building's right-hand corner on screen (the isometric camera's right is +x, -z) by this much (m), so the tag never sits on a wall. */
const OUT = 0.9;

function TagButton({ label, focusKey }: { label: string; focusKey: string }) {
  const on = useExploded((s) => s.focus === focusKey);
  return (
    <button
      type="button"
      className={`exploded-tag ${on ? 'on' : ''}`}
      aria-pressed={on}
      title={on ? 'Show everything again' : `Show only ${label.toLowerCase()}`}
      onClick={() => useExploded.getState().setFocus(focusKey)}
    >
      {label}
    </button>
  );
}

/**
 * A floating label of the exploded view, pinned to a point inside the layer or storey it names (so it rises with it). A tap on it focuses that part (the rest is hidden), a second tap
 * shows everything again. `y` is the height above the layer's floor. The compact layouts have no tags (they would be cut off at the screen's edge and cover the house): the bar's chips focus instead.
 */
export default function ExplodedTag({
  label,
  focusKey,
  y,
}: {
  label: string;
  focusKey: string;
  y: number;
}) {
  const compact = useVp().vp !== 'regular';
  const viewOnly = (() => {
    const e = parseEmbed(location.search);
    return e.embed && !e.interactive; // a card that is only looked at: a label must not catch the touch that scrolls the page
  })();
  const plan = useStore((s) => s.plan);
  const at = useMemo(() => {
    const b = planBounds(plan);
    return b ? ([b.x1 + OUT, y, b.y0 - OUT] as [number, number, number]) : null;
    // the walls and rooms decide the corner; a moved sofa must not recompute it
  }, [plan.walls, plan.rooms, y]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!at || compact || viewOnly) return null;
  return (
    <SceneHtml position={at}>
      <TagButton label={label} focusKey={focusKey} />
    </SceneHtml>
  );
}
