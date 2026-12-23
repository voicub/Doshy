'use client';
import { markerIconId } from '@/features/devices/domain/device-icons.utils';
import { classifyState } from '@/features/devices/domain/entity-class.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { iconComponent } from '@/features/devices/presentation/device-icon-components.utils';
import { domainIcon } from '@/features/devices/domain/domain-icon.utils';
import MdiGlyph from '@/features/mdi-icons/presentation/mdi-glyph';
import { useItemIcon } from '@/features/mdi-icons/application/use-item-icon';
import { isMounted } from '@/features/racks/domain/rack-consumers.utils';

/** Device pins use nested SVG, not HTML, so plan exports and zooming preserve the drawing. */
function Pin({ item, px }: { item: Item; px: number }) {
  const mdi = useItemIcon(item);
  const cls = useStore((s) =>
    item.entity ? classifyState(item.entity, s.states[item.entity], item.kind).cls : undefined,
  );
  const Icon =
    iconComponent(markerIconId(item.params, cls)) ?? domainIcon(item.entity?.split('.')[0]);
  const select = () => useStore.getState().select({ type: 'item', id: item.id });
  const s = 18 * px;
  return (
    <g
      transform={`translate(${item.x} ${item.y})`}
      data-device-pin={item.id}
      role="button"
      tabIndex={0}
      aria-label={`Select device ${item.entity}`}
      style={{ cursor: 'pointer', color: 'var(--text)' }}
      onPointerDown={(e) => {
        e.stopPropagation();
        select();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select();
        }
      }}
    >
      <title>{item.entity}</title>
      <circle r={14 * px} fill="var(--panel)" stroke="var(--accent)" strokeWidth={px} />
      <svg
        x={-s / 2}
        y={-s / 2}
        width={s}
        height={s}
        viewBox="0 0 256 256"
        pointerEvents="none"
        aria-hidden
      >
        {mdi ? <MdiGlyph icon={mdi} size={256} /> : <Icon size={256} />}
      </svg>
    </g>
  );
}

export default function DevicePins({ items, px }: { items: readonly Item[]; px: number }) {
  return items
    .filter((item) => item.entity && !isMounted(item)) // a rack's equipment is told in the rack panel, not as 30 pins on one spot
    .map((item) => <Pin key={item.id} item={item} px={px} />);
}
