import assert from 'node:assert/strict';
import { ModelLibraryUseCase } from '@/features/models/data/model-library.usecase';
import { ModelSourceRegistry } from '@/features/models/data/model-source.registry';
import { SketchfabGateway } from '@/features/models/data/sketchfab.gateway';
import { SketchfabSource } from '@/features/models/data/sources/sketchfab.source';
import type {
  AutoMeta,
  AutoOk,
  AutoOptions,
  Failure,
} from '@/features/models/domain/model-library.model';
import { glb, hit, LABEL, uid, type Hit } from '@test/features/models/domain/model-files.fixture';

/** The network and token the gateway works with in a test. */
export type Deps = { fetch: typeof fetch; token: string | undefined };

export const gatewayOn = (deps: Deps) => new SketchfabGateway(deps);
export const libraryOn = (deps: Deps) => {
  const gateway = gatewayOn(deps);
  return new ModelLibraryUseCase(gateway, new ModelSourceRegistry([new SketchfabSource(gateway)]));
};

export const searchModels = (p: Parameters<SketchfabGateway['search']>[0], deps: Deps) =>
  gatewayOn(deps).search(p);
export const importModel = (id: string, deps: Deps) => gatewayOn(deps).download(id);
export const autoImport = (carId: string, deps: Deps, opts: AutoOptions = {}) =>
  libraryOn(deps).auto({ carId, ...opts });
export const autoCandidates = (carId: string, deps: Deps, opts: AutoOptions = {}) =>
  libraryOn(deps).candidates(carId, opts);

export type Call = { url: URL; init: RequestInit | undefined };
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
export const bytes = (u8: Uint8Array, headers?: Record<string, string>) =>
  new Response(new Blob([u8 as Uint8Array<ArrayBuffer>]), { headers });

/** Fake fetch: handler gets the URL and returns a Response (or throws). */
export function fake(handler: (url: URL, init?: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const f = (async (input: unknown, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    return handler(url, init);
  }) as typeof fetch;
  return { f, calls };
}
export const authOf = (c: Call) => (c.init?.headers as Record<string, string> | undefined)?.Authorization;
export const failOf = (r: unknown): Failure => {
  assert.ok(r && typeof r === 'object' && 'error' in r, 'expected a failure');
  return r as Failure;
};


export const SIGNED = 'https://sketchfab-prod-media.s3.amazonaws.com/archives/model.glb?sig=abc';
export const SIGNED_ZIP = 'https://sketchfab-prod-media.s3.amazonaws.com/archives/model.zip?sig=abc';
export const metaFor = (over: Hit = {}) => ({
  uid: uid(9),
  name: 'Mitsubishi <b>ASX</b>\n',
  viewerUrl: `https://sketchfab.com/3d-models/asx-${uid(9)}`,
  isDownloadable: true,
  isAgeRestricted: false,
  license: { slug: 'by', label: 'CC Attribution' },
  user: { username: 'jane', displayName: 'Jane Doe', profileUrl: 'https://sketchfab.com/jane' },
  ...over,
});

export type Routes = {
  meta?: unknown;
  metaStatus?: number;
  download?: unknown;
  downloadStatus?: number;
  files?: Record<string, () => Response>;
};
export function importFake(r: Routes) {
  return fake((u) => {
    if (u.hostname === 'api.sketchfab.com') {
      if (u.pathname === `/v3/models/${uid(9)}`)
        return json(r.meta ?? metaFor(), r.metaStatus ?? 200);
      if (u.pathname === `/v3/models/${uid(9)}/download`)
        return json(r.download ?? { glb: { url: SIGNED, size: 100 } }, r.downloadStatus ?? 200);
    }
    const file = r.files?.[u.origin + u.pathname];
    if (file) return file();
    return new Response('nope', { status: 404 });
  });
}
export const glbFile = () => bytes(glb(), { 'content-length': String(glb().length) });
export const FILES = { [SIGNED.split('?')[0]]: glbFile };

export const ASX_ID = 'car_mitsubishi_asx_2016';
export const asxHits = (count: number, over: Hit = {}) =>
  Array.from({ length: count }, (_, i) =>
    hit(100 + i, LABEL.by, {
      name: `Mitsubishi ASX ${i}`,
      likeCount: 50 - i * 5,
      faceCount: 30000,
      ...over,
    }),
  );

/** Fake Sketchfab: search returns `hits` under the "by" licence; per-uid `status` makes the model's metadata call fail. */
export function autoFake(o: { hits?: Hit[]; status?: Record<string, number> } = {}) {
  const hits = o.hits ?? asxHits(8);
  return fake((u) => {
    if (u.pathname === '/v3/search') {
      const max = Number(u.searchParams.get('max_face_count'));
      return json({
        cursors: { next: null },
        results:
          u.searchParams.get('license') === 'by'
            ? hits.filter((h) => (h.faceCount as number) <= max)
            : [],
      });
    }
    const m = /^\/v3\/models\/([a-f0-9]{32})(\/download)?$/.exec(u.pathname);
    if (m) {
      const st = o.status?.[m[1]];
      if (st) return json({ detail: 'x' }, st);
      return json(
        m[2]
          ? { glb: { url: `https://x.s3.amazonaws.com/${m[1]}.glb`, size: 100 } }
          : metaFor({ uid: m[1] }),
      );
    }
    if (u.hostname.endsWith('amazonaws.com')) return bytes(glb());
    return new Response('nope', { status: 404 });
  });
}
export const importsOf = (calls: Call[]) =>
  calls
    .filter((c) => /^\/v3\/models\/[a-f0-9]{32}$/.test(c.url.pathname))
    .map((c) => c.url.pathname.slice(11));
export const metaOf = (header: string): AutoMeta =>
  JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
export const okAuto = (r: unknown) => {
  assert.ok(r && typeof r === 'object' && !('error' in r), JSON.stringify(r));
  return r as AutoOk;
};

