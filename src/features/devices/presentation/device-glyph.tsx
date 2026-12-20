'use client';
import type { ReactNode } from 'react';
import { markerIconId } from '@/features/devices/domain/device-icons.utils';
import { useItemClass } from '@/features/devices/application/use-item-class';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { iconComponent } from './device-icon-components.utils';
import { domainIcon } from '@/features/devices/domain/domain-icon.utils';
import MdiGlyph from '@/features/mdi-icons/presentation/mdi-glyph';
import { useItemIcon } from '@/features/mdi-icons/application/use-item-icon';

/** The same manual/HA/default choice on markers, cards, room rows and scene devices. */
export default function DeviceGlyph({
  item,
  itemId,
  entity,
  fallback,
  size = 16,
  className,
}: {
  item?: Pick<Item, 'entity' | 'params'> & { kind?: string };
  itemId?: string;
  entity?: string;
  fallback?: ReactNode;
  size?: number;
  className?: string;
}) {
  const linked = useStore((s) =>
    itemId
      ? s.plan.items.find((i) => i.id === itemId)
      : entity
        ? s.plan.items.find((i) => i.entity === entity)
        : undefined,
  );
  const device = item ?? (linked ? { ...linked, entity: entity ?? linked.entity } : { entity });
  const mdi = useItemIcon(device);
  const cls = useItemClass({
    entity: device.entity,
    kind: 'kind' in device ? device.kind : undefined,
  });
  const Own = iconComponent(markerIconId(device.params, cls));
  const Default = domainIcon(device.entity?.split('.')[0]);
  return (
    <span
      className={className}
      aria-hidden
      style={{ display: 'inline-flex', verticalAlign: 'middle', flexShrink: 0 }}
    >
      {Own ? (
        <Own size={size} />
      ) : mdi ? (
        <MdiGlyph icon={mdi} size={size} />
      ) : (
        (fallback ?? <Default size={size} />)
      )}
    </span>
  );
}
