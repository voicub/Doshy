import type { ElementType, ReactNode } from 'react';

/**
 * The small-capitals label above a title or a group (`.eyebrow`, src/app/refined.css). In Atelier it is the UI sans, engraved and spaced; in the older themes the monospace capitals they always had.
 * `id` lets a section point `aria-labelledby` at it. `accent` is for the one label in view that names the current thing.
 */
export default function Eyebrow({
  children,
  as: Tag = 'span',
  accent = false,
  id,
  className = '',
}: {
  children: ReactNode;
  as?: ElementType;
  accent?: boolean;
  id?: string;
  className?: string;
}) {
  return (
    <Tag id={id} className={`eyebrow${accent ? ' is-accent' : ''} ${className}`.trim()}>
      {children}
    </Tag>
  );
}
