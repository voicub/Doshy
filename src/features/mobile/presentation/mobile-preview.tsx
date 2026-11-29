'use client';
import { DesktopIcon, DeviceMobileIcon, DeviceTabletIcon } from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { MobileDashboard } from '@/features/mobile/domain/mobile-dashboard.model';
import { PlanGlyph } from '@/features/plans/presentation/plan-glyph';

// The same body the phone shows (tab bar, active tab or side-by-side columns), so the preview cannot drift from the real thing. Loaded here, not at the top, so the list view never downloads it.
const MobileGrid = dynamic(() => import('./mobile-grid'), {
  ssr: false,
  loading: () => (
    <p className="hint mc-loading" role="status">
      Loading the preview...
    </p>
  ),
});

/** The screens the preview can pretend to be: its width decides the viewer's own breakpoints (a wide one shows side-by-side tabs), its height only the frame. */
const SCREENS = [
  { id: 'phone', label: 'Phone', w: 390, h: 800, Icon: DeviceMobileIcon },
  { id: 'tablet', label: 'Tablet', w: 820, h: 640, Icon: DeviceTabletIcon },
  { id: 'wide', label: 'Wide', w: 1280, h: 720, Icon: DesktopIcon },
] as const;
type ScreenId = (typeof SCREENS)[number]['id'];

/** Room the frame has: the pane around it (kept in step as it resizes) minus the size switch and the note under the frame. The frame is scaled down to fit, never up. */
const CHROME_H = 120;
function useRoom(): [RefObject<HTMLDivElement | null>, { w: number; h: number }] {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const pane = ref.current?.parentElement;
    if (!pane) return;
    const ro = new ResizeObserver(([e]) =>
      setRoom({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }),
    );
    ro.observe(pane);
    return () => ro.disconnect();
  }, []);
  return [ref, room];
}

/** The draft in a device frame. Nothing in it can write to Home Assistant (`preview`); tapping a card selects it for editing, and the open tab follows the editor's tab bar. */
export default function MobilePreview({
  dashboard,
  tabId,
  onTab,
  onCardTap,
}: {
  dashboard: MobileDashboard;
  tabId: string;
  onTab: (id: string) => void;
  onCardTap: (cardId: string) => void;
}) {
  const [screen, setScreen] = useState<ScreenId>('phone');
  const [ref, room] = useRoom();
  const s = SCREENS.find((x) => x.id === screen) ?? SCREENS[0];
  const k = room.w > 0 ? Math.max(0.2, Math.min(1, room.w / s.w, (room.h - CHROME_H) / s.h)) : 1;
  return (
    <div className="mc-phone-wrap" ref={ref}>
      <div className="mc-seg mc-screens" role="radiogroup" aria-label="Preview size">
        {SCREENS.map(({ id, label, w, Icon }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={screen === id}
            title={`${label} (${w} px wide)`}
            onClick={() => setScreen(id)}
          >
            <Icon size={16} aria-hidden />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="mc-frame" style={{ width: s.w * k, height: s.h * k }} data-screen={screen}>
        <div
          className="mc-screen"
          style={{
            width: s.w,
            height: s.h,
            transform: k < 1 ? `scale(${k})` : undefined,
            maxHeight: 'none',
          }}
        >
          <div className="mc-phone-head">
            <PlanGlyph icon={dashboard.icon} color="" size={16} />
            <b>{dashboard.name}</b>
          </div>
          <div className="mc-phone-body">
            <MobileGrid
              dashboard={dashboard}
              preview
              tab={tabId}
              onTab={onTab}
              onCardTap={onCardTap}
            />
          </div>
        </div>
      </div>
      <p className="hint mc-phone-note">
        Live preview. Tap a card to edit it. Nothing here switches anything on.
      </p>
    </div>
  );
}
