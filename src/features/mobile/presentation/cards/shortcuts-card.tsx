'use client';
import { HouseIcon, MapPinAreaIcon, SquaresFourIcon, type Icon } from '@phosphor-icons/react';
import { PlanGlyph } from '@/features/plans/presentation/plan-glyph';
import { parseShortcut } from '@/features/mobile/domain/mobile-cards.utils';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty, Tile, Tiles } from '@/features/mobile/presentation/tile';
import { useMobileList } from '@/features/mobile/application/use-mobile-list';

type Link = { token: string; name: string; sub: string; Glyph: Icon | null; icon?: string };

/** Buttons that open the 3D home, one room of it, the map, or another mobile dashboard. */
export default function ShortcutsCard({ card }: CardProps) {
  const { home, go } = useMobile();
  const dashboards = useMobileList();
  const links = (card.roomIds ?? []).flatMap((token): Link[] => {
    const s = parseShortcut(token);
    if (!s) return [];
    if (s.to === 'home') return [{ token, name: '3D home', sub: 'Open', Glyph: HouseIcon }];
    if (s.to === 'map')
      return [{ token, name: 'Map', sub: 'Zones and people', Glyph: MapPinAreaIcon }];
    if (s.to === 'room')
      return [
        {
          token,
          name: home.plan?.rooms.find((r) => r.id === s.id)?.name ?? 'Room',
          sub: 'In 3D',
          Glyph: HouseIcon,
        },
      ];
    const d = dashboards.find((x) => x.id === s.id);
    return [
      {
        token,
        name: d?.name ?? 'Dashboard',
        sub: 'Mobile dashboard',
        Glyph: d ? null : SquaresFourIcon,
        icon: d?.icon,
      },
    ];
  });
  if (!links.length) return <Empty>Pick where the buttons should go.</Empty>;
  return (
    <Tiles>
      {links.map((l) => (
        <Tile
          key={l.token}
          icon={
            l.Glyph ? (
              <l.Glyph size={22} />
            ) : (
              <PlanGlyph icon={l.icon ?? 'house'} color="" size={22} />
            )
          }
          name={l.name}
          sub={l.sub}
          label={`Open ${l.name}`}
          onTap={() => go(l.token)}
        />
      ))}
    </Tiles>
  );
}
