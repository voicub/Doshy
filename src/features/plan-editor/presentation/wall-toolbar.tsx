'use client';
import { useMemo } from 'react';
import { FENCE_STYLES } from '@/features/garden/domain/fences.utils';
import { WALLS } from '@/features/polyhaven/domain/materials.utils';
import { swatchUrl } from '@/features/garden/domain/textures.utils';
import type { WallStyle } from '@/features/plans/domain/plan.model';
import { useWallUi } from '@/features/plan-editor/application/wall-ui.store';
import './wall-toolbar.css';

const CHOICES: WallStyle[] = ['plaster', ...FENCE_STYLES];

function Swatch({ id }: { id: WallStyle }) {
  const url = useMemo(() => (typeof document === 'undefined' ? '' : swatchUrl(id)), [id]);
  return (
    <i
      className="wt-pic"
      style={{ backgroundColor: WALLS[id].color, backgroundImage: url ? `url(${url})` : undefined }}
      aria-hidden
    />
  );
}

/** What the next wall is made of: a house wall, or a fence, garden wall or hedge. Shown above the mode bar while the Wall tool is active. */
export default function WallToolbar() {
  const chosen = useWallUi((s) => s.style);
  const choose = useWallUi((s) => s.setStyle);
  return (
    <aside className="wall-toolbar hud brackets" aria-label="What to draw">
      <div className="wt-gallery" role="group" aria-label="Wall or fence">
        {CHOICES.map((id) => (
          <button
            key={id}
            type="button"
            className="wt-choice"
            aria-pressed={id === chosen}
            title={id === 'plaster' ? 'House wall' : WALLS[id].label}
            onClick={() => choose(id)}
          >
            <Swatch id={id} />
            <span>{id === 'plaster' ? 'Wall' : WALLS[id].label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
