import './boot-splash.css';

/**
 * What the page shows while the dashboard's code downloads and starts: part of the server's HTML, so the first paint is the shape of the screen to come (the strip on top, the rooms
 * rail at the left, the mode bar at the bottom) around the brand mark, and not a blank page (docs/performance-load.md, docs/ux-states-audit.md). No script, no data: the shapes
 * are CSS only and sit where the real strip, rail and bar will be, so nothing jumps when the dashboard arrives. Once the dashboard is up, `SplashHold` (splash-hold.tsx) mounts the same
 * markup again and keeps it until the plan's models are in place; `leaving` starts its fade.
 */
export default function BootSplash({ leaving }: { leaving?: boolean }) {
  return (
    <div
      className="boot"
      role="status"
      aria-label="Loading Doshy"
      data-leaving={leaving || undefined}
    >
      <div className="boot-strip" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="boot-rail" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="boot-bar" aria-hidden>
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <span className="boot-ring" aria-hidden />
      <span className="boot-word">DOSHY</span>
    </div>
  );
}
