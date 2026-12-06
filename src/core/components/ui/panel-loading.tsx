import MonoLabel from './mono-label';
import Skeleton from './skeleton';
import './panel-loading.css';

/**
 * What a lazily loaded panel shows in its place while its code downloads: a panel frame with the title and a Skeleton, in the spot the real panel will take
 * (`side`), so nothing jumps when it arrives. On compact screens the `sheet` class gives it the sheet's place. Used by `lazyPanel` (src/app/_shell/lazy-panels.tsx).
 */
export default function PanelLoading({
  title,
  side = 'left',
}: {
  title: string;
  side?: 'left' | 'right';
}) {
  return (
    <aside className="hud brackets sheet panel-loading" data-side={side} aria-busy="true">
      <header className="hud-head">
        <MonoLabel>{title}</MonoLabel>
      </header>
      <Skeleton label={`Loading ${title.toLowerCase()}`} lines={5} />
    </aside>
  );
}
