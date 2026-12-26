import { describe, expect, it } from 'vitest';
import {
  hostAllowed,
  isPublicAddress,
  parseSafeUrl,
} from '@/features/models/domain/safe-url.utils';

describe('isPublicAddress: IPv4', () => {
  it.each([
    '8.8.8.8',
    '1.1.1.1',
    '93.184.216.34',
    '172.15.255.255',
    '172.32.0.0',
    '100.63.255.255',
    '100.128.0.1',
    '198.17.0.1',
    '198.20.0.1',
  ])('%s is public', (ip) => expect(isPublicAddress(ip)).toBe(true));

  it.each([
    '0.0.0.0',
    '0.1.2.3',
    '10.0.0.1',
    '10.255.255.255',
    '100.64.0.1',
    '100.127.255.255',
    '127.0.0.1',
    '127.255.255.254',
    '169.254.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.0.0.1',
    '192.0.2.5',
    '192.168.1.1',
    '198.18.0.1',
    '198.19.255.255',
    '198.51.100.7',
    '203.0.113.9',
    '224.0.0.1',
    '239.255.255.255',
    '240.0.0.1',
    '255.255.255.255',
  ])('%s is blocked', (ip) => expect(isPublicAddress(ip)).toBe(false));

  it.each([
    '2130706433',
    '0x7f000001',
    '017700000001',
    '127.1',
    '0177.0.0.1',
    '0x7f.1',
    '167772161',
    '2852039166',
  ])('the spelling %s of a private address is refused', (ip) =>
    expect(isPublicAddress(ip)).toBe(false),
  );

  it.each([
    '',
    'example.com',
    'localhost',
    '1.2.3.4.5',
    '8.8.8.8/8',
    'a@8.8.8.8',
    '8.8.8.8:80',
    'fe80::1%eth0',
    '999.1.1.1',
  ])('%j is not an address, so not public', (ip) => expect(isPublicAddress(ip)).toBe(false));
});

describe('isPublicAddress: IPv6', () => {
  it.each([
    '2606:4700:4700::1111',
    '2001:4860:4860::8888',
    '[2606:4700:4700::1111]',
    '2a00:1450:4001:81b::200e',
  ])('%s is public', (ip) => expect(isPublicAddress(ip)).toBe(true));

  it.each([
    '::',
    '::1',
    '[::1]',
    '0:0:0:0:0:0:0:1',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'febf::1',
    'ff02::1',
    '2001:db8::1',
    '2001:0:4136:e378:8000:63bf:3fff:fdd2',
    '3fff::1',
    '100::1',
    '::7f00:1',
  ])('%s is blocked', (ip) => expect(isPublicAddress(ip)).toBe(false));

  it('checks the IPv4 inside a mapped address', () => {
    expect(isPublicAddress('::ffff:127.0.0.1')).toBe(false);
    expect(isPublicAddress('::ffff:7f00:1')).toBe(false);
    expect(isPublicAddress('::ffff:169.254.169.254')).toBe(false);
    expect(isPublicAddress('::ffff:10.1.2.3')).toBe(false);
    expect(isPublicAddress('::ffff:8.8.8.8')).toBe(true);
    expect(isPublicAddress('::ffff:0808:0808')).toBe(true);
  });

  it('checks the IPv4 inside a NAT64 address, and refuses the local use range', () => {
    expect(isPublicAddress('64:ff9b::7f00:1')).toBe(false);
    expect(isPublicAddress('64:ff9b::127.0.0.1')).toBe(false);
    expect(isPublicAddress('64:ff9b::a9fe:a9fe')).toBe(false);
    expect(isPublicAddress('64:ff9b::808:808')).toBe(true);
    expect(isPublicAddress('64:ff9b:1::808:808')).toBe(false);
  });

  it('checks the IPv4 inside a 6to4 address', () => {
    expect(isPublicAddress('2002:7f00:1::')).toBe(false);
    expect(isPublicAddress('2002:0808:0808::1')).toBe(true);
  });
});

describe('parseSafeUrl', () => {
  it('accepts a plain https address', () => {
    expect(parseSafeUrl('https://example.com/a/b.glb?x=1')?.href).toBe(
      'https://example.com/a/b.glb?x=1',
    );
    expect(parseSafeUrl('https://example.com:443/a')?.href).toBe('https://example.com/a');
    expect(parseSafeUrl('https://8.8.8.8/a')?.hostname).toBe('8.8.8.8');
    expect(parseSafeUrl('https://[2606:4700:4700::1111]/a')).not.toBeNull();
  });

  it.each([
    'http://example.com/a',
    'ftp://example.com/a',
    'file:///etc/passwd',
    'javascript:alert(1)',
    '//example.com/a',
    'example.com',
    '',
    'https://user@example.com/',
    'https://user:pw@example.com/',
    'https://:pw@example.com/',
    'https://example.com:8443/',
    'https://example.com:80/',
    'https://localhost/',
    'https://app.localhost/',
    'https://intranet/',
    'https://127.0.0.1/',
    'https://2130706433/',
    'https://0x7f000001/',
    'https://017700000001/',
    'https://127.1/',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.5/',
    'https://[::1]/',
    'https://[::ffff:127.0.0.1]/',
    'https://[fe80::1]/',
    'https://[64:ff9b::7f00:1]/',
    'https://example.com/a\nb',
    'https://example.com/a\u0000b',
    `https://example.com/${'a'.repeat(2000)}`,
  ])('refuses %j', (raw) => expect(parseSafeUrl(raw)).toBeNull());

  it('accepts a long address up to the limit', () => {
    const raw = `https://example.com/${'a'.repeat(1900)}`;
    expect(parseSafeUrl(raw)).not.toBeNull();
  });

  it('refuses a value that is not a string', () => {
    expect(parseSafeUrl(undefined as unknown as string)).toBeNull();
  });
});

describe('hostAllowed', () => {
  const hosts = ['example.com', '*.cdn.example.org'];

  it('matches an exact name in any case, with or without a trailing dot', () => {
    expect(hostAllowed('example.com', hosts)).toBe(true);
    expect(hostAllowed('EXAMPLE.com', hosts)).toBe(true);
    expect(hostAllowed('example.com.', hosts)).toBe(true);
  });

  it('matches subdomains of a *.suffix entry, not the bare suffix', () => {
    expect(hostAllowed('a.cdn.example.org', hosts)).toBe(true);
    expect(hostAllowed('a.b.CDN.example.org', hosts)).toBe(true);
    expect(hostAllowed('cdn.example.org', hosts)).toBe(false);
    expect(hostAllowed('xcdn.example.org', hosts)).toBe(false);
  });

  it('never matches look-alikes', () => {
    expect(hostAllowed('evilexample.com', hosts)).toBe(false);
    expect(hostAllowed('example.com.evil.net', hosts)).toBe(false);
    expect(hostAllowed('www.example.com', hosts)).toBe(false);
    expect(hostAllowed('example.com@evil.net', hosts)).toBe(false);
    expect(hostAllowed('a.cdn.example.org.evil.net', hosts)).toBe(false);
    expect(hostAllowed('', hosts)).toBe(false);
    expect(hostAllowed('example.com', [])).toBe(false);
    expect(hostAllowed('anything.com', ['*.'])).toBe(false);
  });
});
