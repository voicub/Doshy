'use client';
import EmptyState from '@/core/components/ui/empty-state';
import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import MonoLabel from '@/core/components/ui/mono-label';
import { useToolPins, usePinIds } from '@/features/tools/application/tool-pins.store';
import { useToolRegistry } from '@/features/tools/application/tool-registry.store';
import { runTool } from '@/features/tools/application/run-tool.utils';
import { MAX_PINS } from '@/features/tools/application/tool-pins.utils';
import {
  groupTools,
  nextFocus,
  searchTools,
  visible,
  type NavKey,
} from '@/features/tools/application/tool-select.utils';
import { GROUP_LABEL, type ToolDef } from '@/features/tools/application/tool.model';
import { useToolHost } from './tool-shell.context';
import { ToolTile } from './tool-tile';
import { useToolEnv } from './use-tool-env';

const NAV_KEYS: readonly string[] = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
];

/** A heading and its tiles. */
function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="ts-sec" aria-label={title}>
      <div className="ts-head">
        <MonoLabel>{title}</MonoLabel>
        {count && <MonoLabel className="ts-count">{count}</MonoLabel>}
      </div>
      <div className="ts-grid">{children}</div>
    </section>
  );
}

/**
 * The body of the Tools sheet: a search box (the same words the command palette finds), the pinned tools, then every tool of the mode in labelled groups.
 * Arrow keys move between tiles (Down from the search box enters the grid, Up from the first row returns); Enter in the search box runs the first match.
 */
export function ToolsGrid({ onDone }: { onDone: () => void }) {
  const env = useToolEnv();
  const { shell } = useToolHost();
  const all = useToolRegistry((s) => s.tools);
  const pinIds = usePinIds(env.compact);
  const [q, setQ] = useState('');
  const [pinMode, setPinMode] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pin = (id: string) => useToolPins.getState().toggle(id, pinIds);

  const found = useMemo(() => searchTools(all, q, env), [all, q, env]);
  const pinned = pinIds.flatMap((id) => all.find((t) => t.id === id && visible(t, env)) ?? []);
  // a pinned tool sits in the Pinned row only: pinning moves it up, unpinning sends it back to its group
  const groups = groupTools(
    all.filter((t) => !pinned.includes(t)),
    env,
  );

  const tile = (t: ToolDef) => (
    <ToolTile
      key={t.id}
      tool={t}
      pinned={pinIds.includes(t.id)}
      pinMode={pinMode}
      onPin={() => pin(t.id)}
      onDone={onDone}
    />
  );

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!NAV_KEYS.includes(e.key)) return;
    const tiles = [
      ...(root.current?.querySelectorAll<HTMLElement>('.ts-tile:not(:disabled)') ?? []),
    ];
    if (e.target === input.current) {
      if (e.key !== 'ArrowDown' || !tiles[0]) return;
      e.preventDefault();
      tiles[0].focus();
      return;
    }
    const at = tiles.findIndex((t) => t === e.target);
    if (at < 0) return;
    e.preventDefault();
    const to = nextFocus(
      tiles.map((t) => t.getBoundingClientRect()),
      at,
      e.key as NavKey,
    );
    if (to === at && e.key === 'ArrowUp') input.current?.focus();
    else tiles[to]?.focus();
  };

  return (
    // the key handler only moves focus between the tiles inside; each tile is a button of its own
    <div ref={root} className="ts-body" onKeyDown={onKey}>
      <div className="ts-tools">
        <label className="ts-search">
          <MagnifyingGlassIcon size={20} aria-hidden />
          <input
            ref={input}
            type="search"
            value={q}
            placeholder="Search tools and settings"
            aria-label="Search tools and settings"
            autoComplete="off"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !found[0]) return;
              e.preventDefault();
              runTool(found[0], shell, 'toggle');
              onDone();
            }}
          />
        </label>
        <button
          type="button"
          className={`ts-chip${pinMode ? ' on' : ''}`}
          title="A right click or a long press on a tool also pins it"
          onClick={() => setPinMode((p) => !p)}
        >
          {pinMode ? 'Done pinning' : 'Edit pins'}
        </button>
      </div>
      <p className="ts-note" role="status">
        {pinMode
          ? 'Tap a tool to pin it to the bar or unpin it.'
          : q.trim() &&
            `${found.length} ${found.length === 1 ? 'tool' : 'tools'} found. Enter opens the first.`}
      </p>
      {q.trim() ? (
        found.length ? (
          <div className="ts-grid">{found.map(tile)}</div>
        ) : (
          <EmptyState
            title={`No tool matches "${q.trim()}"`}
            text="Try another word. The command palette also finds rooms and devices."
          />
        )
      ) : (
        <>
          {(pinned.length > 0 || pinMode) && (
            <Section title="Pinned" count={`${pinIds.length}/${MAX_PINS}`}>
              {pinned.length ? (
                pinned.map(tile)
              ) : (
                <p className="ts-empty">Nothing pinned in this mode.</p>
              )}
            </Section>
          )}
          {groups.map((g) => (
            <Section key={g.group} title={GROUP_LABEL[g.group]}>
              {g.tools.map(tile)}
            </Section>
          ))}
        </>
      )}
    </div>
  );
}
