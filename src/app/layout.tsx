import type { Metadata, Viewport } from 'next';
import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import localFont from 'next/font/local';
import './theme-tokens.css';
import './design-tokens.css';
import './theme-legacy.css';
import './theme-wall.css';
import './layers.css';
import './globals.css';
import './refined.css';
import './theme-light.css';
// The glance strip chips (.t-*) and device-card (.dc*) rules sit at the same specificity as rules in the inbox, laundry, curtain and compact-chrome sheets that restyle them, so these two must load before every component sheet (the .t-btn / .t-inbox gap, .lc, .dc / .wc gap, ...). Importing them from their components would put them after those sheets.
import './_shell/glance-strip.css';
import '@/features/devices/presentation/device-card.css';
import './kiosk.css';
import './embed.css';
import { THEME_BOOT_SCRIPT } from '@/core/lib/theme.utils';
import EmbedClass from '@/features/wall-display/presentation/embed-class';
import KioskTouch from '@/features/wall-display/presentation/kiosk-touch';
import LiteClass from '@/core/components/ui/lite-class';
import Screensaver from '@/features/wall-display/presentation/screensaver';
import ViewportClass from './_shell/viewport-class';
import WallDisplay from './_shell/wall-display';
import ThemeClass from './_shell/theme-class';

// The display serif (titles, big numerals, the wordmark): one subset variable file, 400 to 600 (public/fonts/LICENSES.md). Geist stays the UI and data face.
// `swap` with a size-matched serif fallback, so the first paint is never blocked and nothing jumps when it arrives; next/font preloads it and the offline worker caches it with the other /_next/static files.
const display = localFont({
  src: '../../public/fonts/newsreader-subset.woff2',
  weight: '400 600',
  variable: '--font-newsreader',
  display: 'swap',
  fallback: ['Iowan Old Style', 'Palatino Linotype', 'Georgia', 'serif'],
  adjustFontFallback: 'Times New Roman',
});

export const metadata: Metadata = {
  title: 'Doshy',
  applicationName: 'Doshy',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: { capable: true, title: 'Doshy', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
  other: { 'apple-mobile-web-app-capable': 'yes' }, // older iPhones only read this one (Next writes the newer mobile-web-app-capable)
};

// viewport-fit=cover lets the HUD use env(safe-area-inset-*) on notched tablets/phones; pinch-zoom stays available to the canvases only (the HUD has touch-action: pan-x pan-y, see src/app/kiosk.css).
// interactiveWidget: the on-screen keyboard shrinks the page (instead of covering it), so a focused field is never hidden behind it.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#15130f',
  interactiveWidget: 'resizes-content',
};

// The inline script applies this device's theme (src/core/lib/theme.utils.ts) before the first paint, so a reload never flashes the wrong colours; `suppressHydrationWarning` because it changes <html> before React looks.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} ${display.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <ThemeClass />
        <ViewportClass />
        <EmbedClass />
        <KioskTouch />
        <LiteClass />
        {children}
        <WallDisplay />
        <Screensaver />
      </body>
    </html>
  );
}
