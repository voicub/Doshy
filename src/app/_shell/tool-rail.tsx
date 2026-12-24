'use client';
import { useEffect, useRef, useState } from 'react';
import { useVp } from '@/core/hooks/use-vp';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { useFlowUi } from '@/features/plan-editor/application/flow-ui.store';
import { useMultiSel } from '@/features/plan-editor/application/multi-select.store';
import {
  PLAN_MENU,
  RAIL_GROUPS,
  railMode,
  type RailState,
} from '@/features/plan-editor/application/rail-groups.utils';
import { useEditorInsets } from '@/features/plan-editor/application/use-editor-insets';
import { useStore } from '@/features/plans/application/plans.store';
import { toolById } from '@/features/tools/application/tool-registry.store';
import type { ToolDef } from '@/features/tools/application/tool.model';
import { HistoryButtons, PlanMenuButton, RailGroupButton } from './rail-buttons';
import { FlyoutRow, RailFlyout } from './rail-flyout';
import RailContext from './rail-context';
import { useToolHost } from './tool-shell.context';
import { useOnePanelRules, useRovingRail, useToolsHeight } from './use-rail-effects';
import './tool-rail.css';
import './compact-editors.css';

type Props = {
  /** Whether any left-hand panel (entities, building, ...) is open, and how to close all of them. */
  left: boolean;
  onCloseLeft: () => void;
  /** Open the entity browser; with an entity id it shows that device. */
  onBrowse: (query?: string) => void;
};

type Opened = { id: string; button: HTMLElement } | null;

const registered = (ids: readonly string[]) =>
  ids.map((id) => toolById(id)).filter((t): t is ToolDef => !!t);

/**
 * The editing tool rail of Plan, Furniture and Link mode: one button per group of tools (Plan: Select, Build, Surfaces, Measure, Systems and the Plan menu), a flyout for the
 * groups that hold several tools, undo and redo on the layouts whose mode bar does not carry them. A column at the left on every layout except a portrait phone, where it is
 * a strip above the mode bar. The groups name registry tools (`rail-groups.utils.ts`), so the Tools sheet, the palette and the hotkeys keep working untouched.
 * On a touch or compact screen the context bar (`rail-context.tsx`) adds the hint, Done, Place and the quick buttons.
 */
export default function ToolRail({ left, onCloseLeft, onBrowse }: Props) {
  const { vp, orient, coarse } = useVp();
  const { shell } = useToolHost();
  const view = useStore((s) => s.view);
  const tool = useStore((s) => s.tool);
  const passThrough = useEditUi((s) => s.passThrough);
  const several = useMultiSel((s) => s.adding);
  const flow = useFlowUi((s) => s.on);
  const inspectorOpen = useEditUi((s) => s.inspectorOpen);
  const [opened, setOpened] = useState<Opened>(null);
  const ref = useRef<HTMLDivElement>(null);
  const mode = railMode(view);
  const compact = vp !== 'regular';
  const strip = compact && orient === 'portrait'; // a portrait phone has no room for a column
  const catalog = shell.isOpen('catalog');
  const browser = shell.isOpen('browser');
  const roving = useRovingRail(ref);

  useToolsHeight(ref, !!mode, strip);
  useOnePanelRules({ on: !!mode && compact, catalog, left, onCloseLeft });
  useEditorInsets(ref, !!mode, !compact);
  useEffect(() => setOpened(null), [view, strip]);
  useEffect(() => {
    if (!opened) return;
    const away = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest('.tr-flyout, .tool-rail'))
        setOpened(null);
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [opened]);

  if (!mode) return null;
  const state: RailState = { tool, passThrough, catalog, browser, flow, several };
  const open = (id: string, button: HTMLElement) =>
    setOpened((o) => (o?.id === id ? null : { id, button }));
  const close = () => setOpened(null);
  // a row that ran its tool hands focus back to the group button, so a panel the tool opens has an opener to return to
  const done = () => {
    opened?.button.focus();
    close();
  };
  const group = opened ? RAIL_GROUPS[mode].find((g) => g.id === opened.id) : undefined;

  return (
    <>
      <div
        ref={ref}
        className={`tool-rail hud ${strip ? 'strip' : 'column'}`}
        role="toolbar"
        aria-label="Editing tools"
        aria-orientation={strip ? 'horizontal' : 'vertical'}
        data-mode={mode}
        {...roving}
      >
        {RAIL_GROUPS[mode].map((g) => (
          <RailGroupButton
            key={g.id}
            group={g}
            mode={mode}
            state={state}
            opened={opened?.id === g.id}
            onOpen={open}
          />
        ))}
        {mode === 'plan' && <PlanMenuButton opened={opened?.id === 'menu'} onOpen={open} />}
        {compact && (
          <>
            <i className="tr-sep" aria-hidden />
            <HistoryButtons />
          </>
        )}
      </div>
      {opened && group && (
        <RailFlyout anchor={opened.button} vertical={!strip} label={group.label} onClose={close}>
          {registered(group.items.map((i) => i.id)).map((t) => (
            <FlyoutRow key={t.id} tool={t} onDone={done} />
          ))}
        </RailFlyout>
      )}
      {opened?.id === 'menu' && (
        <RailFlyout anchor={opened.button} vertical={!strip} label="Plan menu" onClose={close}>
          {PLAN_MENU.map((section, n) => (
            <div key={n} className="tr-section" role="group">
              {registered(section).map((t) => (
                <FlyoutRow key={t.id} tool={t} onDone={done} />
              ))}
            </div>
          ))}
        </RailFlyout>
      )}
      {(compact || coarse) && (
        <RailContext
          compact={compact}
          onEdit={() => {
            onCloseLeft();
            useEditUi.getState().set({ inspectorOpen: !inspectorOpen });
          }}
          onJump={onBrowse}
        />
      )}
    </>
  );
}
