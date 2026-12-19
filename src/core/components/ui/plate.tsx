import type { ElementType, HTMLAttributes, ReactNode } from 'react';

/**
 * A panel surface (`.plate`, src/app/refined.css): matte, a hairline, the lit top edge and a soft contact shadow.
 * `ticks` adds the quiet corner marks of an instrument plate; `raised` lifts it one step; `float` makes it glass (blur and translucency, solid on Eco): only for a plate over the 3D picture.
 * It carries no padding or layout of its own: the caller decides what goes inside.
 */
export default function Plate({
  as: Tag = 'div',
  ticks = false,
  raised = false,
  float = false,
  className = '',
  children,
  ...rest
}: {
  as?: ElementType;
  ticks?: boolean;
  raised?: boolean;
  float?: boolean;
  className?: string;
  children?: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, 'className' | 'children'>) {
  const cls = ['plate', raised && 'is-raised', float && 'is-float', ticks && 'has-ticks', className]
    .filter(Boolean)
    .join(' ');
  return (
    <Tag className={cls} {...rest}>
      {children}
    </Tag>
  );
}
