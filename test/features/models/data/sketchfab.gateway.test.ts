import assert from 'node:assert/strict';
import { test } from 'vitest';
import { validateGlb } from '@/features/models/domain/glb.utils';
import { authOf, bytes, failOf, fake, FILES, glbFile, importFake, importModel, json, metaFor, searchModels, SIGNED, SIGNED_ZIP } from '@test/features/models/data/sketchfab.harness';
import { glb, gltfDoc, gltfZip, hit, LABEL, parts, uid, type Hit } from '@test/features/models/domain/model-files.fixture';

test('search merges the three licence queries, interleaved by rank then likes', async () => {
  const lists: Record<string, Hit[]> = {
    by: [hit(1, LABEL.by, { likeCount: 10 }), hit(2, LABEL.by, { likeCount: 3 })],
    'by-sa': [hit(3, LABEL['by-sa'], { likeCount: 20 })],
    cc0: [hit(4, LABEL.cc0, { likeCount: 5 }), hit(5, LABEL.cc0, { likeCount: 9 })],
  };
  const { f, calls } = fake((u) =>
    json({ cursors: { next: null }, results: lists[u.searchParams.get('license')!] }),
  );
  const page = await searchModels({ q: '  asx\n' }, { fetch: f, token: undefined });
  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map((c) => c.url.searchParams.get('license')).sort(), [
    'by',
    'by-sa',
    'cc0',
  ]);
  for (const c of calls) {
    const p = c.url.searchParams;
    assert.equal(c.url.origin + c.url.pathname, 'https://api.sketchfab.com/v3/search');
    assert.deepEqual(
      [
        p.get('q'),
        p.get('categories'),
        p.get('count'),
        p.get('max_face_count'),
        p.get('downloadable'),
        p.get('type'),
      ],
      ['asx', 'cars-vehicles', '24', '200000', 'true', 'models'],
    );
  }
  assert.ok(!('error' in page));
  assert.deepEqual(
    page.hits.map((h) => h.uid),
    [uid(3), uid(1), uid(4), uid(5), uid(2)],
  );
  assert.equal(page.next, null);
  assert.equal(page.canDownload, false);
  assert.equal(page.hits[0].likes, 20, 'likes are kept for ranking');
});

test('heavy raises the face limit and the cursor round trips', async () => {
  const { f, calls } = fake((u) => {
    const s = u.searchParams.get('license')!;
    return json({ cursors: { next: s === 'by-sa' ? null : `next-${s}` }, results: [] });
  });
  const first = await searchModels({ q: 'golf', heavy: true }, { fetch: f, token: 't' });
  assert.ok(!('error' in first));
  assert.equal(calls[0].url.searchParams.get('max_face_count'), '1000000');
  assert.equal(first.canDownload, true);
  assert.deepEqual(JSON.parse(Buffer.from(first.next!, 'base64url').toString()), {
    by: 'next-by',
    cc0: 'next-cc0',
  });

  calls.length = 0;
  const second = await searchModels({ q: 'golf', cursor: first.next! }, { fetch: f, token: 't' });
  assert.ok(!('error' in second));
  assert.deepEqual(
    calls.map((c) => [c.url.searchParams.get('license'), c.url.searchParams.get('cursor')]).sort(),
    [
      ['by', 'next-by'],
      ['cc0', 'next-cc0'],
    ],
  );

  const done = fake(() => json({ cursors: { next: null }, results: [] }));
  const last = await searchModels(
    { q: 'golf', cursor: first.next! },
    { fetch: done.f, token: undefined },
  );
  assert.ok(!('error' in last));
  assert.equal(last.next, null);
});

test('search rejects short queries and garbage cursors without calling upstream', async () => {
  const { f, calls } = fake(() => json({}));
  assert.equal(
    failOf(await searchModels({ q: 'a' }, { fetch: f, token: undefined })).error.code,
    'bad_request',
  );
  assert.equal(
    failOf(await searchModels({ q: '\u0000 \u0001' }, { fetch: f, token: undefined })).status,
    400,
  );
  assert.equal(
    failOf(await searchModels({ q: 'golf', cursor: '%%%' }, { fetch: f, token: undefined })).error
      .code,
    'bad_request',
  );
  assert.equal(calls.length, 0);
});

test('one failing licence query does not kill the others; all failing gives friendly errors', async () => {
  const some = fake((u) =>
    u.searchParams.get('license') === 'by'
      ? json({ detail: 'boom' }, 500)
      : json({ results: [hit(7, LABEL.cc0)] }),
  );
  const page = await searchModels({ q: 'mini' }, { fetch: some.f, token: undefined });
  assert.ok(!('error' in page));
  assert.deepEqual(
    page.hits.map((h) => h.uid),
    [uid(7)],
  );

  const throwing = fake(() => {
    throw new TypeError('fetch failed: secret-host');
  });
  const off = failOf(await searchModels({ q: 'mini' }, { fetch: throwing.f, token: 'sekret' }));
  assert.equal(off.error.code, 'offline');
  assert.equal(off.status, 502);
  assert.doesNotMatch(JSON.stringify(off), /secret/);

  const err = failOf(
    await searchModels(
      { q: 'mini' },
      { fetch: fake(() => json({ detail: 'x' }, 500)).f, token: undefined },
    ),
  );
  assert.equal(err.error.code, 'upstream');
  const busy = failOf(
    await searchModels({ q: 'mini' }, { fetch: fake(() => json({}, 429)).f, token: undefined }),
  );
  assert.equal(busy.error.code, 'rate_limited');
  assert.equal(busy.status, 429);
});

test('the category filter is on by default and only dropped on request', async () => {
  const { f, calls } = fake(() => json({ results: [] }));
  await searchModels({ q: 'asx' }, { fetch: f, token: undefined });
  assert.ok(calls.every((c) => c.url.searchParams.get('categories') === 'cars-vehicles'));
  calls.length = 0;
  await searchModels({ q: 'asx', anyCategory: true }, { fetch: f, token: undefined });
  assert.equal(calls.length, 3);
  assert.ok(
    calls.every((c) => !c.url.searchParams.has('categories') && c.url.searchParams.get('license')),
  );
});

test('token header is sent only when set and never echoed', async () => {
  const body = { results: [hit(1, LABEL.by)] };
  const withToken = fake(() => json(body));
  const page = await searchModels({ q: 'audi' }, { fetch: withToken.f, token: 'tok-123' });
  assert.ok(withToken.calls.every((c) => authOf(c) === 'Token tok-123'));
  assert.doesNotMatch(JSON.stringify(page), /tok-123/);
  const without = fake(() => json(body));
  await searchModels({ q: 'audi' }, { fetch: without.f, token: undefined });
  assert.ok(without.calls.every((c) => authOf(c) === undefined));
  await searchModels({ q: 'audi' }, { fetch: without.f, token: '' });
  assert.ok(without.calls.every((c) => authOf(c) === undefined));
});


test('import: bad uid and missing token', async () => {
  const { f, calls } = importFake({});
  assert.equal(
    failOf(await importModel('nope', { fetch: f, token: 't' })).error.code,
    'bad_request',
  );
  const r = failOf(await importModel(uid(9), { fetch: f, token: undefined }));
  assert.equal(r.status, 401);
  assert.equal(r.error.code, 'needs_token');
  assert.equal(calls.length, 0);
});

test('import: full flow, glb preferred over gltf, header decodes', async () => {
  const { f, calls } = importFake({
    download: { gltf: { url: SIGNED_ZIP, size: 10 }, glb: { url: SIGNED, size: 100 } },
    files: { ...FILES, [SIGNED_ZIP.split('?')[0]]: () => bytes(gltfZip()) },
  });
  const r = await importModel(uid(9), { fetch: f, token: 'tok-xyz' });
  assert.ok(!('error' in r));
  assert.ok(!calls.some((c) => c.url.pathname.endsWith('model.zip')));
  const meta = calls.filter((c) => c.url.hostname === 'api.sketchfab.com');
  assert.ok(meta.every((c) => authOf(c) === 'Token tok-xyz'));
  const signed = calls.find((c) => c.url.hostname.endsWith('amazonaws.com'))!;
  assert.equal(authOf(signed), undefined, 'the token is never sent to the signed url');
  assert.equal(signed.init?.redirect, 'error');
  const decoded = JSON.parse(Buffer.from(r.header, 'base64').toString('utf8'));
  assert.deepEqual(decoded, { attribution: r.attribution, report: r.report });
  assert.equal(r.attribution.license, 'by');
  assert.equal(r.attribution.name, 'Mitsubishi b ASX /b');
  assert.equal(r.attribution.author, 'Jane Doe');
  assert.equal(r.attribution.sourceUrl, `https://sketchfab.com/3d-models/asx-${uid(9)}`);
  assert.equal(r.attribution.licenseUrl, 'https://creativecommons.org/licenses/by/4.0/');
  assert.match(r.attribution.line, /Provided by Sketchfab\.$/);
  assert.deepEqual(r.report, { triangles: 1, materials: 1, textures: 0, bytes: r.glb.length });
  assert.equal(parts(r.glb).json.cameras, undefined);
  assert.ok(validateGlb(r.glb).json.meshes.length > 0);
  assert.doesNotMatch(r.header + JSON.stringify(r.attribution), /tok-xyz/);
});

test('import: gltf zip is converted when no glb is offered', async () => {
  const { f } = importFake({
    download: { gltf: { url: SIGNED_ZIP, size: 10 } },
    files: { [SIGNED_ZIP.split('?')[0]]: () => bytes(gltfZip()) },
  });
  const r = await importModel(uid(9), { fetch: f, token: 't' });
  assert.ok(!('error' in r));
  assert.deepEqual([r.report.triangles, r.report.materials, r.report.textures], [1, 1, 1]);
});

test('import: licence and download restrictions', async () => {
  const nc = failOf(
    await importModel(uid(9), {
      fetch: importFake({
        meta: metaFor({ license: { slug: 'by-nc', label: 'CC Attribution-NonCommercial' } }),
      }).f,
      token: 't',
    }),
  );
  assert.equal(nc.error.code, 'not_allowed');
  assert.equal(nc.status, 403);
  const label = failOf(
    await importModel(uid(9), {
      fetch: importFake({ meta: metaFor({ license: { label: 'Standard' } }) }).f,
      token: 't',
    }),
  );
  assert.equal(label.error.code, 'not_allowed');
  const byLabel = await importModel(uid(9), {
    fetch: importFake({
      meta: metaFor({ license: { label: 'CC Attribution-ShareAlike' } }),
      files: FILES,
    }).f,
    token: 't',
  });
  assert.ok(!('error' in byLabel));
  assert.equal(byLabel.attribution.license, 'by-sa');
  assert.equal(
    failOf(
      await importModel(uid(9), {
        fetch: importFake({ meta: metaFor({ isAgeRestricted: true }) }).f,
        token: 't',
      }),
    ).error.code,
    'not_allowed',
  );
  assert.equal(
    failOf(
      await importModel(uid(9), {
        fetch: importFake({ meta: metaFor({ isDownloadable: false }) }).f,
        token: 't',
      }),
    ).error.code,
    'not_allowed',
  );
  assert.equal(
    failOf(
      await importModel(uid(9), {
        fetch: importFake({ downloadStatus: 403, download: {} }).f,
        token: 't',
      }),
    ).error.code,
    'not_allowed',
  );
  assert.equal(
    failOf(
      await importModel(uid(9), {
        fetch: importFake({ downloadStatus: 404, download: {} }).f,
        token: 't',
      }),
    ).error.code,
    'not_allowed',
  );
  assert.equal(
    failOf(await importModel(uid(9), { fetch: importFake({ download: {} }).f, token: 't' })).error
      .code,
    'not_allowed',
  );
});

test('import: upstream status mapping', async () => {
  assert.equal(
    failOf(
      await importModel(uid(9), {
        fetch: importFake({ downloadStatus: 401, download: {} }).f,
        token: 'bad',
      }),
    ).error.code,
    'needs_token',
  );
  assert.equal(
    failOf(
      await importModel(uid(9), {
        fetch: importFake({ downloadStatus: 429, download: {} }).f,
        token: 't',
      }),
    ).status,
    429,
  );
  assert.equal(
    failOf(
      await importModel(uid(9), { fetch: importFake({ metaStatus: 500, meta: {} }).f, token: 't' }),
    ).error.code,
    'upstream',
  );
  const down = failOf(
    await importModel(uid(9), {
      fetch: (async () => {
        throw new TypeError('getaddrinfo ENOTFOUND tok-secret');
      }) as typeof fetch,
      token: 'tok-secret',
    }),
  );
  assert.equal(down.error.code, 'offline');
  assert.doesNotMatch(JSON.stringify(down), /tok-secret|ENOTFOUND/);
});

test('import: signed url host and scheme are checked (SSRF)', async () => {
  for (const url of [
    'https://evil.example.com/a.glb',
    'http://sketchfab-prod-media.s3.amazonaws.com/a.glb',
    'https://169.254.169.254/latest',
    'https://amazonaws.com.evil.com/a.glb',
    'https://localhost/a.glb',
    'https://user:pw@x.s3.amazonaws.com/a.glb',
    'https://x.s3.amazonaws.com:8443/a.glb',
    'not a url',
  ]) {
    const { f, calls } = importFake({ download: { glb: { url, size: 10 } } });
    const r = failOf(await importModel(uid(9), { fetch: f, token: 't' }));
    assert.equal(r.error.code, 'upstream', url);
    assert.equal(calls.length, 2, `${url} must not be fetched`);
  }
  for (const host of [
    'https://x.s3.amazonaws.com/a.glb',
    'https://media.sketchfab.com/a.glb',
    'https://x.skfb.ms/a.glb',
    'https://d1.cloudfront.net/a.glb',
  ]) {
    const { f } = importFake({
      download: { glb: { url: host, size: 10 } },
      files: { [host]: glbFile },
    });
    assert.ok(!('error' in (await importModel(uid(9), { fetch: f, token: 't' }))), host);
  }
});

test('import: size caps by content-length, declared size and streamed bytes', async () => {
  const huge = () => bytes(glb(), { 'content-length': String(70 * 1024 * 1024) });
  const a = failOf(
    await importModel(uid(9), {
      fetch: importFake({ files: { [SIGNED.split('?')[0]]: huge } }).f,
      token: 't',
    }),
  );
  assert.deepEqual([a.error.code, a.status], ['too_big', 413]);
  const b = failOf(
    await importModel(uid(9), {
      fetch: importFake({ download: { glb: { url: SIGNED, size: 70 * 1024 * 1024 } } }).f,
      token: 't',
    }),
  );
  assert.equal(b.error.code, 'too_big');
  let pulled = 0;
  const streamed = () => {
    const mb = new Uint8Array(1024 * 1024);
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        if (pulled >= 200) return c.close();
        pulled++;
        c.enqueue(mb);
      },
    });
    return new Response(body);
  };
  const c = failOf(
    await importModel(uid(9), {
      fetch: importFake({ files: { [SIGNED.split('?')[0]]: streamed } }).f,
      token: 't',
    }),
  );
  assert.equal(c.error.code, 'too_big');
  assert.ok(pulled < 100, 'the stream is cancelled soon after the cap');
});

test('import: broken or compressed models are invalid_model', async () => {
  const junk = failOf(
    await importModel(uid(9), {
      fetch: importFake({ files: { [SIGNED.split('?')[0]]: () => bytes(new Uint8Array(64)) } }).f,
      token: 't',
    }),
  );
  assert.deepEqual([junk.error.code, junk.status], ['invalid_model', 422]);
  const draco = failOf(
    await importModel(uid(9), {
      fetch: importFake({
        files: {
          [SIGNED.split('?')[0]]: () =>
            bytes(glb({ extensionsRequired: ['KHR_draco_mesh_compression'] })),
        },
      }).f,
      token: 't',
    }),
  );
  assert.equal(draco.error.code, 'invalid_model');
  const evilZip = failOf(
    await importModel(uid(9), {
      fetch: importFake({
        download: { gltf: { url: SIGNED_ZIP, size: 1 } },
        files: {
          [SIGNED_ZIP.split('?')[0]]: () =>
            bytes(
              gltfZip(gltfDoc({ buffers: [{ uri: 'http://evil.example/a.bin', byteLength: 36 }] })),
            ),
        },
      }).f,
      token: 't',
    }),
  );
  assert.equal(evilZip.error.code, 'invalid_model');
});
