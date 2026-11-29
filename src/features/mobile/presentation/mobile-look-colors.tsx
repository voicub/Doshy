'use client';
import { CheckCircleIcon, WarningIcon, WrenchIcon } from '@phosphor-icons/react';
import { toHex } from '@/core/lib/theme-color.utils';
import type { LookPalette } from '@/features/mobile/domain/mobile-look.model';
import { contrastReport, inkFor, rgbOf } from '@/features/mobile/domain/mobile-look-contrast.utils';
import { fixLookContrast } from '@/features/mobile/domain/mobile-look-make.utils';
import { lookPreset } from '@/features/mobile/domain/mobile-look-presets.utils';
import type { LookCtl } from '@/features/mobile/application/use-look-ctl';
import MobileColorField from './mobile-color-field';

const FIELDS: readonly { key: keyof LookPalette; label: string }[] = [
  { key: 'accent', label: 'Accent colour' },
  { key: 'accent2', label: 'Second accent' },
  { key: 'text', label: 'Text colour' },
  { key: 'bg1', label: 'Page colour, top' },
  { key: 'bg2', label: 'Page colour, middle' },
  { key: 'bg3', label: 'Page colour, bottom' },
];

/**
 * The colours of the look: accent, second accent, text and the three stops of the page background, each with the preset's own colours as quick swatches. Every change is
 * checked for readability (WCAG AA) and a problem is said in plain words with a one-tap "Fix contrast". The text on accent buttons follows the accent by itself.
 */
export default function MobileLookColors({ ctl }: { ctl: LookCtl }) {
  const palette = ctl.spec.palette;
  const swatches = [...new Set(Object.values(lookPreset(ctl.spec.preset).spec.palette))];
  const failing = contrastReport(ctl.spec).filter((c) => !c.ok);
  const set = (key: keyof LookPalette, hex: string) =>
    ctl.part(
      'palette',
      key === 'accent' ? { accent: hex, ink: toHex(inkFor(rgbOf(hex))) } : { [key]: hex },
    );
  return (
    <div className="mc-settings ml-colors">
      {ctl.spec.inheritTheme && (
        <small className="field-note">
          Classic takes its colours from the app theme. Picking a colour here replaces the theme
          colour for this dashboard.
        </small>
      )}
      {FIELDS.map((f) => (
        <MobileColorField
          key={f.key}
          label={f.label}
          value={palette[f.key]}
          swatches={swatches}
          onChange={(hex) => set(f.key, hex)}
        />
      ))}
      {failing.length === 0 ? (
        <p className="ml-ok" role="status">
          <CheckCircleIcon size={16} aria-hidden /> Easy to read: text and accents pass the
          accessibility contrast checks.
        </p>
      ) : (
        <div className="ml-warn" role="alert">
          <p>
            <WarningIcon size={16} aria-hidden /> Some of this is hard to read:
          </p>
          <ul>
            {failing.map((c) => (
              <li key={c.id}>
                {c.label}: {c.ratio} to 1 (needs {c.min} to 1)
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn primary"
            onClick={() => ctl.set(fixLookContrast(ctl.look ?? { preset: ctl.spec.preset }))}
          >
            <WrenchIcon size={14} aria-hidden />
            Fix contrast
          </button>
        </div>
      )}
    </div>
  );
}
