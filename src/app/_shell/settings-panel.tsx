'use client';
import {
  BellIcon,
  CaretLeftIcon,
  CaretRightIcon,
  DatabaseIcon,
  EyeIcon,
  MonitorIcon,
  PaletteIcon,
  PlugsConnectedIcon,
  RulerIcon,
  SlidersHorizontalIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState, type ComponentType } from 'react';
import { setLayout, useDisplay } from '@/core/lib/display.store';
import {
  SECTION_HINT,
  SECTION_LABEL,
  SETTINGS_SECTIONS,
  type SettingsSection,
} from '@/core/lib/settings-ui.utils';
import useFocusTrap from '@/core/hooks/use-focus-trap';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import Eyebrow from '@/core/components/ui/eyebrow';
import DataSettings from './data-settings';
import GraphicsSettings from './graphics-settings';
import {
  AccessibilitySettings,
  AppearanceSettings,
  NotificationSettings,
  UnitSettings,
} from './settings-basics';
import { ConnectionSettings } from './settings-connection';
import { ScreenSettings } from './settings-screen';
import './settings-panel.css';

const ICON: Record<SettingsSection, ComponentType<{ size?: number }>> = {
  appearance: PaletteIcon,
  accessibility: EyeIcon,
  graphics: SlidersHorizontalIcon,
  screen: MonitorIcon,
  notifications: BellIcon,
  connection: PlugsConnectedIcon,
  units: RulerIcon,
  data: DatabaseIcon,
};

/**
 * Settings: one list of sections (Appearance, Accessibility, Graphics, Wall display and Pi, Notifications, Home Assistant, Units, Data and backups). Two panes when there is room
 * (the list, then the section); on a small screen the list first and the section after a tap, with a Back button. Everything applies at once and is saved on this device.
 * `section` opens it on that section (a deep link from the Tools sheet, the palette or a hint). A modal dialog: Tab stays inside, Esc and a tap outside close it.
 */
export default function SettingsPanel({
  section,
  onClose,
  onHomes,
}: {
  section: SettingsSection | null;
  onClose: () => void;
  /** Open the Homes manager (the plan manager's homes view); the settings close first. */
  onHomes: () => void;
}) {
  const [picked, setPicked] = useState<SettingsSection | null>(section);
  const [round, setRound] = useState(0); // a reset remounts the body so every control reads the defaults again
  const reset = useDisplay((s) => s.reset);
  const root = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const active = picked ?? SETTINGS_SECTIONS[0];

  useRestoreFocus();
  useFocusTrap(root);
  useEffect(() => {
    const first = section ? '.set-body h2' : '.set-nav button';
    root.current?.querySelector<HTMLElement>(first)?.focus();
  }, [section]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pick = (id: SettingsSection) => {
    setPicked(id);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('.set-body h2')?.focus());
  };
  const toHomes = () => {
    onClose();
    onHomes();
  };

  return (
    <div
      className="set-scrim"
      role="presentation"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="hud brackets set"
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-view={picked ? 'section' : 'list'}
      >
        <header className="hud-head set-head">
          {picked && (
            <button
              type="button"
              className="icon-btn set-back"
              aria-label="Back to the settings list"
              onClick={() => setPicked(null)}
            >
              <CaretLeftIcon size={16} />
            </button>
          )}
          <div className="set-heading">
            <Eyebrow>Preferences</Eyebrow>
            <span id={titleId} className="hud-name set-name">
              Settings
            </span>
          </div>
          <button type="button" className="icon-btn" aria-label="Close settings" onClick={onClose}>
            <XIcon size={14} />
          </button>
        </header>
        <div className="set-main">
          <nav className="set-nav" aria-label="Settings sections">
            <ul>
              {SETTINGS_SECTIONS.map((id) => {
                const Icon = ICON[id];
                return (
                  <li key={id}>
                    <button
                      type="button"
                      className="set-row"
                      aria-current={id === active ? 'page' : undefined}
                      onClick={() => pick(id)}
                    >
                      <Icon size={20} />
                      <span className="set-row-text">
                        <span className="set-row-name">{SECTION_LABEL[id]}</span>
                        <span className="set-row-hint">{SECTION_HINT[id]}</span>
                      </span>
                      <CaretRightIcon size={14} className="set-row-go" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="set-body" key={`${active}:${round}`}>
            <h2 className="set-title" tabIndex={-1}>
              {SECTION_LABEL[active]}
            </h2>
            {active === 'appearance' && <AppearanceSettings />}
            {active === 'accessibility' && <AccessibilitySettings />}
            {active === 'graphics' && <GraphicsSettings />}
            {active === 'screen' && (
              <ScreenSettings onClose={onClose} onGraphics={() => pick('graphics')} />
            )}
            {active === 'notifications' && <NotificationSettings />}
            {active === 'connection' && <ConnectionSettings onClose={onClose} onHomes={toHomes} />}
            {active === 'units' && <UnitSettings />}
            {active === 'data' && <DataSettings onHomes={toHomes} />}
          </div>
        </div>
        <footer className="set-foot">
          <button
            type="button"
            className="btn"
            onClick={() => {
              reset();
              setLayout('auto');
              setRound((n) => n + 1);
            }}
          >
            Reset display settings
          </button>
          <p className="hint">
            Puts layout, text size, screen and unit choices back to normal. Your theme, plans and
            data stay as they are.
          </p>
        </footer>
      </div>
    </div>
  );
}
