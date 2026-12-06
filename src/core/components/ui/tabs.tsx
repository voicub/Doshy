'use client';
import { useRef, type KeyboardEvent } from 'react';
import './tabs.css';

export type TabDef<T extends string> = { id: T; label: string };

/** The ids a tab and its panel point at each other with: `aria-controls` on the tab, `aria-labelledby` on the panel. */
export const tabId = (base: string, id: string) => `${base}-tab-${id}`;
export const tabPanelId = (base: string, id: string) => `${base}-panel-${id}`;

/**
 * 2 to 5 tabs of a sheet or a panel (the Layers sheet: Overlay, Time, Events). The selected tab is the one tab stop; Left and Right (Home and End) move and select, as a tab list does.
 * `base` ties the tabs to their panels: give the panel `id={tabPanelId(base, tab)}`, `role="tabpanel"` and `aria-labelledby={tabId(base, tab)}`.
 */
export default function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  base,
  className = '',
}: {
  tabs: readonly TabDef<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  base: string;
  className?: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next =
      e.key === 'ArrowRight'
        ? (i + 1) % tabs.length
        : e.key === 'ArrowLeft'
          ? (i - 1 + tabs.length) % tabs.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? tabs.length - 1
              : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(tabs[next].id);
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };
  return (
    <div
      ref={list}
      className={`tabs ${className}`}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={tabId(base, t.id)}
          aria-selected={t.id === value}
          aria-controls={tabPanelId(base, t.id)}
          tabIndex={t.id === value ? 0 : -1}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
