import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  forwardedHost,
  ingressBase,
  rewriteHtml,
  rewriteLink,
  rewriteLocation,
  rewriteManifest,
  rewriteSetCookie,
} from './ingress-rewrite.mjs';

const BASE = '/api/hassio_ingress/Xs3V-abc_123';

test('ingressBase accepts the Supervisor path, nothing else', () => {
  assert.equal(ingressBase(undefined), '');
  assert.equal(ingressBase(''), '');
  assert.equal(ingressBase(BASE), BASE);
  assert.equal(ingressBase(`${BASE}/`), BASE);
  for (const bad of [
    '/',
    '/evil',
    '//evil.example/x',
    '/api/hassio_ingress/',
    '/api/hassio_ingress/a/b',
    '/api/hassio_ingress/a b',
    '/api/hassio_ingress/a"onload=x',
    '/api/hassio_ingress/<script>',
    'http://x/api/hassio_ingress/abc',
  ])
    assert.equal(ingressBase(bad), null, bad);
});

const PAGE = [
  '<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/>',
  '<link rel="preload" href="/_next/static/media/f.woff2" as="font" crossorigin="" type="font/woff2"/>',
  '<link rel="stylesheet" href="/_next/static/chunks/a.css" data-precedence="next"/>',
  '<script src="/_next/static/chunks/a.js" async=""></script>',
  '<link rel="manifest" href="/manifest.webmanifest"/><link rel="icon" href="/icon.svg" type="image/svg+xml"/>',
  '<link rel="canonical" href="https://other.example/page"/><img src="//cdn.example/x.png"/><img src="https://cdn.example/_next/x.png"/>',
  '</head><body><a class="btn" href="/">Home</a><a href="/m/3?embed=1">Three</a><a href="#top">Top</a><a href="mailto:a@b.c">Mail</a>',
  `<script>self.__next_f.push([1,"2:\\"/_next/static/chunks/a.js\\"\\n3:[\\"$\\",\\"link\\",\\"0\\",{\\"rel\\":\\"manifest\\",\\"href\\":\\"/manifest.webmanifest\\"}]\\n4:{\\"src\\":\\"//cdn.example/y.js\\",\\"href\\":\\"https://x.example/\\"}"])</script>`,
  '</body></html>',
].join('');

test('rewriteHtml puts the base on every root-relative URL a page names and the shim first in head', () => {
  const html = rewriteHtml(PAGE, BASE, 'SHIM($1,$&)');
  assert.ok(html.includes(`<head><script>SHIM($1,$&)</script><meta charSet="utf-8"/>`));
  for (const kept of [
    `href="${BASE}/_next/static/media/f.woff2"`,
    `href="${BASE}/_next/static/chunks/a.css"`,
    `src="${BASE}/_next/static/chunks/a.js"`,
    `href="${BASE}/manifest.webmanifest"`,
    `href="${BASE}/icon.svg"`,
    `<a class="btn" href="${BASE}/">`,
    `<a href="${BASE}/m/3?embed=1">`,
    // the inline flight data: same strings as the tags, so React finds what it expects
    `2:\\"${BASE}/_next/static/chunks/a.js\\"`,
    `\\"href\\":\\"${BASE}/manifest.webmanifest\\"`,
  ])
    assert.ok(html.includes(kept), kept);
});

test('rewriteHtml leaves other hosts, protocol-relative URLs, anchors and non-http schemes alone', () => {
  const html = rewriteHtml(PAGE, BASE, 'S');
  for (const kept of [
    'href="https://other.example/page"',
    'src="//cdn.example/x.png"',
    'src="https://cdn.example/_next/x.png"',
    'href="#top"',
    'href="mailto:a@b.c"',
    '\\"src\\":\\"//cdn.example/y.js\\"',
    '\\"href\\":\\"https://x.example/\\"',
  ])
    assert.ok(html.includes(kept), kept);
});

test('rewriteHtml never prefixes twice', () => {
  const once = rewriteHtml(PAGE, BASE, 'S');
  const twice = rewriteHtml(once, BASE, 'S');
  assert.equal(twice.replace('<script>S</script>', ''), once);
  assert.ok(!twice.includes(`${BASE}${BASE}`));
});

test('rewriteHtml without a head leaves a fragment without a script', () => {
  assert.equal(rewriteHtml('<a href="/x">x</a>', BASE, 'S'), `<a href="${BASE}/x">x</a>`);
});

test('rewriteLocation prefixes paths and own-host addresses only', () => {
  assert.equal(rewriteLocation('/m/1', BASE), `${BASE}/m/1`);
  assert.equal(rewriteLocation('/', BASE), `${BASE}/`);
  assert.equal(rewriteLocation(`${BASE}/m/1`, BASE), `${BASE}/m/1`);
  assert.equal(rewriteLocation('//evil.example/x', BASE), '//evil.example/x');
  assert.equal(rewriteLocation('?x=1', BASE), '?x=1');
  assert.equal(
    rewriteLocation('https://other.example/x', BASE, ['ha.example']),
    'https://other.example/x',
  );
  assert.equal(
    rewriteLocation('https://HA.example/x?y=1', BASE, ['ha.example']),
    `https://HA.example${BASE}/x?y=1`,
  );
  assert.equal(
    rewriteLocation('https://ha.example', BASE, ['ha.example']),
    `https://ha.example${BASE}/`,
  );
});

test('forwardedHost trusts Origin only when the browser says the request is same-origin', () => {
  const same = {
    'sec-fetch-site': 'same-origin',
    origin: 'https://ha.example:8123',
    'x-forwarded-host': 'proxy.internal',
  };
  assert.equal(forwardedHost(same), 'ha.example:8123');
  for (const site of ['cross-site', 'same-site', 'none', undefined])
    assert.equal(
      forwardedHost({ ...same, 'sec-fetch-site': site }),
      'proxy.internal',
      String(site),
    );
  assert.equal(forwardedHost({ ...same, origin: undefined }), 'proxy.internal');
  assert.equal(forwardedHost({ ...same, origin: 'null' }), 'proxy.internal');
  assert.equal(forwardedHost({ origin: 'https://evil.example' }), undefined);
});

test('rewriteLink prefixes the targets of preload hints', () => {
  const link =
    '</_next/static/media/a.woff2>; rel=preload; as="font"; crossorigin="", </_next/static/chunks/b.css>; rel=preload; as="style"';
  assert.equal(
    rewriteLink(link, BASE),
    `<${BASE}/_next/static/media/a.woff2>; rel=preload; as="font"; crossorigin="", <${BASE}/_next/static/chunks/b.css>; rel=preload; as="style"`,
  );
  assert.equal(
    rewriteLink('<https://cdn.example/x>; rel=preconnect', BASE),
    '<https://cdn.example/x>; rel=preconnect',
  );
  assert.equal(rewriteLink(`<${BASE}/x>; rel=preload`, BASE), `<${BASE}/x>; rel=preload`);
});

test('rewriteSetCookie moves the cookie path under the base', () => {
  assert.equal(
    rewriteSetCookie('g=1; Path=/api/guest/abc; HttpOnly; SameSite=Lax', BASE),
    `g=1; Path=${BASE}/api/guest/abc; HttpOnly; SameSite=Lax`,
  );
  assert.equal(rewriteSetCookie('a=b; path=/; Secure', BASE), `a=b; path=${BASE}/; Secure`);
  assert.equal(rewriteSetCookie('a=b; Secure', BASE), 'a=b; Secure');
  assert.equal(rewriteSetCookie(`a=b; Path=${BASE}/x`, BASE), `a=b; Path=${BASE}/x`);
});

test('rewriteManifest prefixes the start address, scope, id and icons', () => {
  const manifest = JSON.stringify({
    id: '/',
    start_url: '/m/3',
    scope: '/',
    name: 'Doshy',
    icons: [{ src: '/icon-192.png' }, { src: 'https://cdn.example/i.png' }],
    shortcuts: [{ url: '/m/4', icons: [{ src: '/s.png' }] }],
  });
  const out = JSON.parse(rewriteManifest(manifest, BASE));
  assert.equal(out.id, `${BASE}/`);
  assert.equal(out.start_url, `${BASE}/m/3`);
  assert.equal(out.scope, `${BASE}/`);
  assert.equal(out.name, 'Doshy');
  assert.equal(out.icons[0].src, `${BASE}/icon-192.png`);
  assert.equal(out.icons[1].src, 'https://cdn.example/i.png');
  assert.equal(out.shortcuts[0].url, `${BASE}/m/4`);
  assert.equal(out.shortcuts[0].icons[0].src, `${BASE}/s.png`);
});

test('rewriteManifest returns text that is not a manifest as it came', () => {
  assert.equal(rewriteManifest('not json', BASE), 'not json');
  assert.equal(rewriteManifest('null', BASE), 'null');
});
