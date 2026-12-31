'use client';
import { XIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import MobileConfigEditor from './mobile-config-editor';
import MobileConfigList from './mobile-config-list';
import MobileNewForm from './mobile-new.form';
import { isTypingTarget } from '@/core/utils/is-typing-target.utils';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import { retainMobileDashboards } from '@/features/mobile/application/mobile-dashboards.store';
import type { MobileConfigIntent } from '@/features/mobile/application/mobile-config-ui.store';
import MonoLabel from '@/core/components/ui/mono-label';
import '@/core/components/ui/plan-cards.css';
import './mobile-config.css';
import './mobile-studio.css';

type View = { v: 'list' } | { v: 'new' } | { v: 'edit'; id: number };

const startView = (intent: MobileConfigIntent): View =>
  intent.do === 'edit'
    ? { v: 'edit', id: intent.id }
    : intent.do === 'new'
      ? { v: 'new' }
      : { v: 'list' };

/**
 * The mobile-dashboard configurator, a full-screen overlay: the list of dashboards, the new-dashboard form, and the editor. Opened with `useMobileConfigUi.show()`
 * (the Tools sheet, the plan manager, the command palette, and the viewer's pencil).
 */
export default function MobileConfig({
  intent,
  onClose,
}: {
  intent: MobileConfigIntent;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>(() => startView(intent));
  useRestoreFocus();
  useEffect(() => retainMobileDashboards(), []); // the store lives while the configurator is open: the list, the draft and the save timer go with it
  // the editor reached from the viewer has no list to go back to until the user asks for it: Back always shows the list
  if (view.v === 'edit')
    return (
      <MobileConfigEditor
        key={view.id}
        id={view.id}
        onBack={() => setView({ v: 'list' })}
        onClose={onClose}
      />
    );
  return (
    <div
      className="mc"
      role="dialog"
      aria-label="Mobile dashboards"
      onKeyDown={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation();
        if (e.key === 'Escape' && !isTypingTarget(e.target)) {
          e.stopPropagation();
          if (view.v === 'new') setView({ v: 'list' });
          else onClose();
        }
      }}
    >
      <header className="mc-bar">
        <MonoLabel>Mobile dashboards</MonoLabel>
        <span className="mc-title" />
        <button
          type="button"
          className="icon-btn mc-x"
          aria-label="Close mobile dashboards"
          onClick={onClose}
        >
          <XIcon size={18} />
        </button>
      </header>
      <div className="mc-list-body">
        {view.v === 'new' ? (
          <MobileNewForm
            onCreated={(id) => setView({ v: 'edit', id })}
            onCancel={() => setView({ v: 'list' })}
          />
        ) : (
          <MobileConfigList
            onEdit={(id) => setView({ v: 'edit', id })}
            onNew={() => setView({ v: 'new' })}
          />
        )}
      </div>
    </div>
  );
}
