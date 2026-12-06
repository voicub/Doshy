'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { expiryOf, pickTray } from '@/core/utils/notice-queue.utils';
import AlertEngine from '@/features/alerts/presentation/alert-engine';
import { runTool } from '@/features/tools/application/run-tool.utils';
import { toolById } from '@/features/tools/application/tool-registry.store';
import NoticesTrayView from './notices-tray-view';
import { useToolHost } from './tool-shell.context';
import { useTrayNotices } from './use-tray-notices';
import './notices-tray.css';

/** Tells the page how tall the tray is (`--alert-h`, and `data-alert` on <html>) so the compact bars that sit just under the top strip move down with it. Rules in notices-tray.css. */
function useTrayHeight(box: RefObject<HTMLDivElement | null>, shown: boolean) {
  useEffect(() => {
    const el = box.current;
    if (!el || !shown) return undefined;
    const root = document.documentElement;
    const size = () => root.style.setProperty('--alert-h', `${el.offsetHeight + 8}px`);
    root.setAttribute('data-alert', '1');
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    return () => {
      watch.disconnect();
      root.removeAttribute('data-alert');
      root.style.removeProperty('--alert-h');
    };
  }, [box, shown]);
}

/**
 * The Notices tray, the one place the screen says something: alerts, the connection, scene and toggle results, plan and sync messages, updates, the graphics change, the
 * quiet status of the house and the first run checklist. One row is shown (critical first, then answers to what the person just did, warnings, the rest); the others wait behind
 * the count chip. A calm notice takes itself down after its `ttl` while it is the row and nobody is pointing at the tray. Docs: docs/notices.md.
 */
export default function NoticesTray({ onGraphics }: { onGraphics: () => void }) {
  const { shell } = useToolHost();
  const openTool = useCallback(
    (id: string) => {
      const tool = toolById(id);
      if (tool) runTool(tool, shell, 'open');
    },
    [shell],
  );
  const notices = useTrayNotices(openTool, onGraphics);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [listOpen, setListOpen] = useState(false);
  const [held, setHeld] = useState(false); // a pointer or the focus is on the tray: nothing expires under it
  const { top, rest } = useMemo(() => pickTray(notices, hidden), [notices, hidden]);
  const box = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);

  const dismissOf = useCallback((n: TrayNotice) => {
    if (n.onDismiss) return n.onDismiss;
    return n.quiet ? () => setHidden((h) => new Set(h).add(n.id)) : undefined;
  }, []);

  const topId = top?.id;
  const ttl = expiryOf(top);
  const expire = top ? (dismissOf(top) ?? (() => setHidden((h) => new Set(h).add(top.id)))) : null;
  const expireRef = useRef(expire);
  expireRef.current = expire; // the timer below restarts for a new row or when the tray is released, not on every render
  useEffect(() => {
    if (topId === undefined || ttl === null || held) return undefined;
    const t = setTimeout(() => expireRef.current?.(), ttl);
    return () => clearTimeout(t);
  }, [topId, ttl, held]);

  const open = listOpen && rest.length > 0;
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: PointerEvent) => {
      if (!section.current?.contains(e.target as Node)) setListOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const any = top !== null || rest.length > 0;
  useTrayHeight(box, top !== null || open);
  return (
    <>
      <AlertEngine />
      {any && (
        <section
          ref={section}
          className="ntr"
          aria-label="Notices"
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || !open) return;
            e.preventDefault(); // the panel stack leaves a key that was already used alone
            setListOpen(false);
          }}
        >
          <NoticesTrayView
            ref={box}
            top={top}
            rest={rest}
            listOpen={open}
            onToggleList={() => setListOpen((o) => !o)}
            dismissOf={dismissOf}
          />
        </section>
      )}
    </>
  );
}
