import type { ReactNode } from 'react';

/** Uppercase micro-label: Geist Mono, wide tracking. `id` lets a panel point `aria-labelledby` at its title. */
export default function MonoLabel({
  children,
  className = '',
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <span id={id} className={`label ${className}`}>
      {children}
    </span>
  );
}
