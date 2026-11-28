'use client';
import { use, useRef } from 'react';
import type { MobileTab } from '@/features/mobile/domain/mobile-dashboard.model';
import { embedAllowed, embedOf } from '@/features/mobile/domain/mobile-tabs.utils';
import MobileScope, { EmbedChain } from '@/features/mobile/presentation/mobile-scope';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { tabIcon } from '@/features/mobile/domain/mobile-tab-icons.utils';
import TabGrid from '@/features/mobile/presentation/tab-grid';
import { Empty } from '@/features/mobile/presentation/tile';
import { useBoxWidth } from '@/features/mobile/application/use-box-width';
import { useMobileDashboard } from '@/features/mobile/application/use-mobile-dashboard';

/** Narrower than this (a small card in the host), the embedded grid has one column. */
const NARROW_PX = 420;

function Sections({
  tabs,
  only,
  columns,
  preview,
}: {
  tabs: MobileTab[];
  only: string;
  columns: number;
  preview: boolean;
}) {
  const one = tabs.find((t) => t.id === only);
  const list = one ? [one] : tabs;
  return list.map((t) => {
    const Glyph = tabIcon(t.icon);
    return (
      <section key={t.id} className="mv-embed-tab" aria-label={t.name}>
        {list.length > 1 && (
          <h3 className="mv-embed-h">
            <Glyph size={16} weight="fill" aria-hidden />
            {t.name}
          </h3>
        )}
        <TabGrid tab={t} columns={columns} preview={preview} />
      </section>
    );
  });
}

function Embedded({ id, tab, chain }: { id: number; tab: string; chain: readonly number[] }) {
  const { preview } = useMobile();
  const { loaded } = useMobileDashboard(id);
  const root = useRef<HTMLDivElement>(null);
  const width = useBoxWidth(root);
  const dashboard =
    loaded.status === 'ready'
      ? loaded.dashboard
      : loaded.status === 'error'
        ? loaded.dashboard
        : null;
  const columns = width > 0 && width < NARROW_PX ? 1 : (dashboard?.columns ?? 1);
  return (
    <div ref={root} className="mv-embed">
      {loaded.status === 'missing' && <Empty>This dashboard is gone.</Empty>}
      {!dashboard && loaded.status !== 'missing' && (
        <Empty>{loaded.status === 'loading' ? 'Loading...' : "Can't reach Doshy."}</Empty>
      )}
      {dashboard && (
        <MobileScope dashboard={dashboard} preview={preview} embedChain={chain}>
          <Sections tabs={dashboard.tabs} only={tab} columns={columns} preview={preview} />
        </MobileScope>
      )}
    </div>
  );
}

/** Another mobile dashboard drawn inside this card: one of its tabs, or all of them one after the other. It never draws itself or goes more than two embeds deep. */
export default function EmbedCard({ card }: CardProps) {
  const chain = use(EmbedChain);
  const target = embedOf(card);
  if (!target) return <Empty>Pick a dashboard to show here.</Empty>;
  if (!embedAllowed(chain, target.id))
    return (
      <Empty>
        This dashboard can't be shown here: it would show itself, or sit too many levels deep.
      </Empty>
    );
  return <Embedded id={target.id} tab={target.tab} chain={chain} />;
}
