import './boot-splash.css';

/** What the page shows while the dashboard's code downloads and starts: part of the server's HTML, so the first paint is the brand and not a blank screen (docs/performance-load.md). */
export default function BootSplash() {
  return (
    <div className="boot" role="status" aria-label="Loading Doshy">
      <span className="boot-ring" aria-hidden />
      <span className="boot-word">DOSHY</span>
    </div>
  );
}
