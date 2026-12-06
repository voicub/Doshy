'use client';
import { useState } from 'react';
import { setLayout, useDisplay } from '@/core/lib/display.store';
import {
  appliedScale,
  scaleOf,
  UI_SIZE_LABEL,
  UI_SIZES,
  type UiSize,
} from '@/core/lib/display.utils';
import type { LayoutChoice } from '@/core/lib/viewport.utils';
import { useTheme } from '@/core/lib/theme.store';
import Segmented from '@/core/components/ui/segmented';
import ThemePicker from '@/core/components/ui/theme-picker';
import AlertSettings from '@/features/alerts/presentation/alert-settings';
import PressureSettings from '@/features/appliances/presentation/pressure-settings';
import { readLayoutChoice } from './viewport-class';
import SettingsBlock from './settings-block';

const LAYOUTS: readonly LayoutChoice[] = ['auto', 'compact', 'regular'];
const LAYOUT_LABEL: Record<LayoutChoice, string> = {
  auto: 'Auto',
  compact: 'Compact',
  regular: 'Full',
};

/** Appearance: the theme (with the colour-blind status colours and the accent) and the layout. */
export function AppearanceSettings() {
  const [layout, setLayoutState] = useState<LayoutChoice>(readLayoutChoice);
  return (
    <>
      <ThemePicker />
      <SettingsBlock title="Layout">
        <Segmented
          label="Layout"
          value={layout}
          options={LAYOUTS}
          format={(o) => LAYOUT_LABEL[o]}
          onChange={(c) => {
            setLayout(c);
            setLayoutState(c);
          }}
        />
        <p className="hint">
          Auto follows the screen size. Compact is for small touch screens, Full is for a computer.
        </p>
      </SettingsBlock>
    </>
  );
}

/** Accessibility: bigger text and buttons, calmer camera, and where the other helps are (High contrast, colour-blind colours, Eco). */
export function AccessibilitySettings() {
  const s = useDisplay();
  const scale = appliedScale(s.size, innerWidth, innerHeight);
  return (
    <>
      <SettingsBlock title="Text and button size">
        <Segmented<UiSize>
          label="Interface size"
          value={s.size}
          options={UI_SIZES}
          format={(o) => UI_SIZE_LABEL[o]}
          onChange={s.setSize}
        />
        <p className="hint">
          {scale === scaleOf(s.size)
            ? 'Bigger or smaller buttons and text. The 3D view stays as it is.'
            : `This screen is too small for that size, so it stops at x${scale}.`}
        </p>
      </SettingsBlock>
      <SettingsBlock title="Camera turns to face the room">
        <Segmented
          label="Turn the view to face the room"
          value={s.faceRoom ? 'on' : 'off'}
          options={['off', 'on'] as const}
          format={(o) => (o === 'on' ? 'On' : 'Off')}
          onChange={(o) => s.setFaceRoom(o === 'on')}
        />
        <p className="hint">
          Entering a room swings the camera to the side that shows it best. Off: it only centres and
          zooms.
        </p>
      </SettingsBlock>
      <SettingsBlock title="More help">
        <p className="hint">
          Easier to see: the High contrast theme (black, white and yellow with thick lines) and the
          Red-green and Blue-yellow safe status colours, both in Appearance.
        </p>
        <button
          type="button"
          className="btn"
          onClick={() => useTheme.getState().set({ theme: 'contrast' })}
        >
          Use High contrast
        </button>
        <p className="hint">
          Less movement: Doshy follows your device&apos;s reduce motion setting, and the Eco quality
          in Graphics also stops all animation.
        </p>
      </SettingsBlock>
    </>
  );
}

/** Notifications: how Doshy shows an alert, and the sound. */
export function NotificationSettings() {
  return <AlertSettings />;
}

/** Units: air pressure and the barometer. */
export function UnitSettings() {
  return <PressureSettings />;
}
