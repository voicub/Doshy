'use client';
import {
  CheckCircleIcon,
  InfoIcon,
  WarningIcon,
  WarningOctagonIcon,
  XIcon,
} from '@phosphor-icons/react';
import type { ComponentType, ReactNode } from 'react';
import './notice.css';

export type NoticeSeverity = 'info' | 'success' | 'warning' | 'critical';
/** `icon`: shown beside the label, and alone on narrow screens (the label stays as the accessible name). */
export type NoticeAction = {
  label: string;
  onClick: () => void;
  icon?: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
};

const ICON = {
  info: InfoIcon,
  success: CheckCircleIcon,
  warning: WarningIcon,
  critical: WarningOctagonIcon,
} as const;

/** The small-capitals word above a row's title: the severity in words, so the colour and the icon are not the only signal. */
const KIND = { info: 'Notice', success: 'Done', warning: 'Warning', critical: 'Critical' } as const;

/** Critical notices interrupt a screen reader (`alert`); everything else waits its turn (`status`). Never both for one event. */
export const noticeRole = (severity: NoticeSeverity) =>
  severity === 'critical' ? 'alert' : 'status';

export type NoticeProps = {
  severity?: NoticeSeverity;
  /** One short line; the row stays at one line (44 px on touch) when there is no `children`. */
  title: string;
  /** Detail under the title. */
  children?: ReactNode;
  /** Inline buttons (Acknowledge, Snooze, Details): each is at least `--hit` tall. */
  actions?: readonly NoticeAction[];
  /** Adds the close button. */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** `banner` is the full-width strip (see Banner); `row` is a card in a tray or a panel. */
  layout?: 'row' | 'banner';
  className?: string;
  /** False for a row that is only listed (the expanded tray list): it is not announced again. */
  live?: boolean;
};

/**
 * The one alert surface: a severity icon (the shape says it as well as the colour), a title, optional text, inline actions and a dismiss button.
 * Phase 4 puts every banner, toast and chip into the tray as one of these; a notice is never shown twice. Docs: docs/design-system.md.
 */
export default function Notice({
  severity = 'info',
  title,
  children,
  actions,
  onDismiss,
  dismissLabel = 'Dismiss',
  layout = 'row',
  className = '',
  live = true,
}: NoticeProps) {
  const Icon = ICON[severity];
  return (
    <div
      className={`notice notice-${severity} notice-${layout} ${className}`.trim()}
      role={live ? noticeRole(severity) : undefined}
    >
      <Icon className="notice-icon" size={20} aria-hidden />
      <div className="notice-body">
        {layout === 'row' ? <span className="notice-kind">{KIND[severity]}</span> : null}
        <p className="notice-title">{title}</p>
        {children ? <p className="notice-text">{children}</p> : null}
      </div>
      {actions?.map((a) => (
        <button
          key={a.label}
          type="button"
          className={`notice-btn${a.icon ? ' notice-btn-icon' : ''}`}
          onClick={a.onClick}
        >
          {a.icon ? <a.icon size={18} aria-hidden /> : null}
          <span className="notice-btn-label">{a.label}</span>
        </button>
      ))}
      {onDismiss ? (
        <button type="button" className="notice-x" aria-label={dismissLabel} onClick={onDismiss}>
          <XIcon size={16} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
