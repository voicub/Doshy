import { getInjection } from '@/core/di/container.server';
import '@/features/mobile/domain/mobile.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * "Add to Home Screen" on `/m/<id>` installs THAT dashboard: its own name under the icon, and it opens on `/m/<id>` (not on the 3D home, which is what the site's
 * main manifest starts). Names only: nothing of the dashboard's cards. A dashboard that does not exist (yet) still installs, as "Doshy".
 */
export function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const dashboards = getInjection<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase);
  return http.handle(req, {}, async (scope) => {
    const raw = (await ctx.params).id;
    const id = /^[1-9]\d{0,9}$/.test(raw) ? Number(raw) : null;
    if (id === null) return Response.json({ error: 'Not a dashboard' }, { status: 404 });
    const name = dashboards.find(scope, id)?.name || 'Doshy';
    const body = {
      id: `/m/${id}`,
      name,
      short_name: name.slice(0, 12),
      description: 'A Doshy mobile dashboard.',
      start_url: `/m/${id}`,
      scope: '/',
      display: 'standalone',
      orientation: 'any',
      background_color: '#05070a',
      theme_color: '#05070a',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    };
    return new Response(JSON.stringify(body), {
      headers: { 'content-type': 'application/manifest+json', 'cache-control': 'no-store' },
    });
  });
}
