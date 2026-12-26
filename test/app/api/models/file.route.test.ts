import { beforeEach, describe, expect, it } from 'vitest';
import { POST } from '@/app/api/models/file/route';
import { validateGlb } from '@/features/models/domain/glb.utils';
import { MAX_LOCAL_BYTES } from '@/features/models/domain/model-file.utils';
import { FakeModelSource } from '@test/features/models/data/model-source.fake';
import { glb } from '@test/features/models/domain/model-files.fixture';
import { dracoWebpGlb, IKEA_EXTENSIONS } from '@test/features/models/domain/model-draco.fixture';
import { CROSS_SITE, routeRequest, useRouteDatabase } from '@test/app/api/route.harness';
import { bindLibrary } from './models-route.harness';

// There is no X-Housey-Test case: this route never touches the database, so it has no per-test scope to honour.

const QUERY =
  'name=Oak%20table&author=Ana&authorUrl=&sourceUrl=&license=other&licenseLabel=My%20own%20file&confirmed=1';
const OCTET = { 'content-type': 'application/octet-stream' };

const upload = (
  body: BodyInit | null = glb() as Uint8Array<ArrayBuffer>,
  query = QUERY,
  headers: Record<string, string> = OCTET,
) => POST(routeRequest(`/api/models/file?${query}`, { method: 'POST', body, headers }));

describe('POST /api/models/file', () => {
  useRouteDatabase();
  beforeEach(() => {
    bindLibrary([new FakeModelSource('polyhaven')]);
  });

  it('replies the cleaned glb with the attribution and report in x-housey-model', async () => {
    const res = await upload();

    expect(res.status).toBe(200);
    expect(validateGlb(new Uint8Array(await res.arrayBuffer())).json.meshes).toHaveLength(1);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const meta = JSON.parse(
      Buffer.from(res.headers.get('x-housey-model') ?? '', 'base64').toString('utf8'),
    );
    expect(meta).toMatchObject({
      attribution: { source: 'file', name: 'Oak table', author: 'Ana', license: 'other' },
      report: { triangles: 1 },
    });
  });

  it('takes an IKEA style model (Draco geometry, WebP picture, both required) and replies it with the extensions kept for the browser to decode', async () => {
    const res = await upload(dracoWebpGlb() as Uint8Array<ArrayBuffer>);

    expect(res.status).toBe(200);
    const { json } = validateGlb(new Uint8Array(await res.arrayBuffer()));
    expect(json.extensionsRequired).toEqual(IKEA_EXTENSIONS);
  });

  it('refuses KTX2 pictures with 422 and the sentence that says what to export instead', async () => {
    const res = await upload(
      glb({ extensionsRequired: ['KHR_texture_basisu'] }) as Uint8Array<ArrayBuffer>,
    );

    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toContain('KTX2 texture compression');
  });

  it('keeps Romanian letters and brackets of a file name, in the query and in the base64 header', async () => {
    const name = 'EKET Corp cu 2 uși şi 1 poliță - alb (20333951)';
    const query = `name=${encodeURIComponent(name)}&license=other&licenseLabel=My%20own%20file&confirmed=1`;

    const res = await upload(glb() as Uint8Array<ArrayBuffer>, query);

    expect(res.status).toBe(200);
    const meta = JSON.parse(
      Buffer.from(res.headers.get('x-housey-model') ?? '', 'base64').toString('utf8'),
    );
    expect(meta.attribution.name).toBe(name);
    expect(res.headers.get('x-housey-model')).toMatch(/^[A-Za-z0-9+/=]+$/); // a header value must be plain ASCII
  });

  it.each(['application/json', 'text/plain'])('refuses %s with 415', async (type) => {
    const res = await upload('{}', QUERY, { 'content-type': type });

    expect(res.status).toBe(415);
  });

  it('refuses a body announced over 100 MiB with 413', async () => {
    const res = await upload(glb() as Uint8Array<ArrayBuffer>, QUERY, {
      ...OCTET,
      'content-length': String(MAX_LOCAL_BYTES + 1),
    });

    expect(res.status).toBe(413);
  });

  it('refuses a credit that is not confirmed with 400 bad_request before reading the body', async () => {
    const unreadable = new ReadableStream<Uint8Array>({
      pull() {
        throw new Error('the body must not be read');
      },
    });

    const res = await POST(
      new Request(
        `http://doshy.local/api/models/file?${QUERY.replace('confirmed=1', 'confirmed=0')}`,
        {
          method: 'POST',
          body: unreadable,
          headers: OCTET,
          duplex: 'half',
        } as RequestInit,
      ),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('bad_request');
  });

  it('refuses a missing name with 400 bad_request', async () => {
    const res = await upload(
      glb() as Uint8Array<ArrayBuffer>,
      QUERY.replace('name=Oak%20table', 'name='),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('bad_request');
  });

  it('refuses a body that is not a model with 422 invalid_model', async () => {
    const res = await upload('<html>not a model</html>');

    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe('invalid_model');
  });

  it('answers 429 once the 12 uploads of the minute were made', async () => {
    for (let i = 0; i < 12; i++) expect((await upload()).status).toBe(200);

    const res = await upload();

    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe('rate_limited');
  });

  it('refuses a request from another site with 403', async () => {
    const res = await upload(glb() as Uint8Array<ArrayBuffer>, QUERY, { ...OCTET, ...CROSS_SITE });

    expect(res.status).toBe(403);
  });
});
