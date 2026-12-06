import type { ReactNode } from 'react';

/** One setting of the Settings list: a small mono title, the control, and the short plain-language help (`.hint`) the caller puts under it. */
export default function SettingsBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="disp-sec">
      <h3 className="label disp-h">{title}</h3>
      {children}
    </section>
  );
}
