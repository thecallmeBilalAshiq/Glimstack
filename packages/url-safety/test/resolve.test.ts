import { describe, expect, it } from 'vitest';
import { isPublicAddress, resolvePublic } from '../src/index.ts';

describe('isPublicAddress', () => {
  it.each([
    '127.0.0.1',
    '10.0.0.1',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '240.0.0.1',
    '::',
    '::1',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:10.0.0.1',
    '::ffff:127.0.0.1',
    '::7f00:1', // IPv4-compatible IPv6 for 127.0.0.1
    '::a00:1',
    'not-an-ip',
  ])('rejects %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });

  it.each(['93.184.215.14', '8.8.8.8', '2606:4700:4700::1111', '::ffff:8.8.8.8'])(
    'accepts %s',
    (ip) => {
      expect(isPublicAddress(ip)).toBe(true);
    },
  );
});

describe('resolvePublic', () => {
  const dns = (map: Record<string, string[]>) => async (host: string) => map[host] ?? [];

  it('rejects localtest.me when DNS points it at 127.0.0.1', async () => {
    const resolve = dns({ 'localtest.me': ['127.0.0.1'] });
    await expect(resolvePublic('localtest.me', { resolve })).rejects.toMatchObject({
      code: 'private_address',
    });
  });

  it('rejects when any one of several addresses is private', async () => {
    const resolve = dns({ 'mixed.example': ['93.184.215.14', '10.0.0.1'] });
    await expect(resolvePublic('mixed.example', { resolve })).rejects.toMatchObject({
      code: 'private_address',
    });
  });

  it('rejects an IPv4-mapped private address in AAAA', async () => {
    const resolve = dns({ 'mapped.example': ['::ffff:10.0.0.1'] });
    await expect(resolvePublic('mapped.example', { resolve })).rejects.toMatchObject({
      code: 'private_address',
    });
  });

  it('rejects when nothing resolves or DNS fails', async () => {
    await expect(resolvePublic('none.example', { resolve: dns({}) })).rejects.toMatchObject({
      code: 'dns_failed',
    });
    const broken = async () => {
      throw new Error('ENOTFOUND');
    };
    await expect(resolvePublic('x.example', { resolve: broken })).rejects.toMatchObject({
      code: 'dns_failed',
    });
  });

  it('returns every address to pin when all are public', async () => {
    const resolve = dns({
      'ok.example': ['93.184.215.14', '2606:2800:21f:cb07:6820:80da:af6b:8b2c'],
    });
    await expect(resolvePublic('ok.example', { resolve })).resolves.toEqual([
      '93.184.215.14',
      '2606:2800:21f:cb07:6820:80da:af6b:8b2c',
    ]);
  });
});
