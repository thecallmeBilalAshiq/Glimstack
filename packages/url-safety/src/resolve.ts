// Why: layer 2 of the SSRF guard (PLAN §9). A public-looking name can still point at 127.0.0.1 or
// 169.254.169.254, so every address it resolves to must be public unicast before we connect.
import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import { SafeFetchError } from './errors.ts';

/** Returns every A and AAAA address for a hostname. Injectable so tests never touch real DNS. */
export type Resolver = (hostname: string) => Promise<string[]>;

export const systemResolver: Resolver = async (hostname) =>
  (await lookup(hostname, { all: true })).map((entry) => entry.address);

/** True only for public unicast. process() unwraps IPv4-mapped IPv6 (::ffff:10.0.0.1 → 10.0.0.1). */
export function isPublicAddress(ip: string): boolean {
  try {
    const addr = ipaddr.process(ip);
    // ipaddr.js calls IPv4-compatible IPv6 (::/96, e.g. ::7f00:1 = 127.0.0.1) unicast; never route there.
    if (addr.kind() === 'ipv6' && addr.match(ipaddr.parseCIDR('::/96'))) return false;
    return addr.range() === 'unicast';
  } catch {
    return false;
  }
}

export interface ResolveOptions {
  resolve?: Resolver;
  /** Tests only: widens which addresses pass. Production code never sets this. */
  allowAddress?: (ip: string) => boolean;
}

/** Resolves a hostname and returns the addresses to pin, or throws if any of them is not public. */
export async function resolvePublic(
  hostname: string,
  { resolve = systemResolver, allowAddress = isPublicAddress }: ResolveOptions = {},
): Promise<string[]> {
  let addresses: string[];
  try {
    addresses = await resolve(hostname);
  } catch (cause) {
    throw new SafeFetchError('dns_failed', `Could not resolve ${hostname}.`, { cause });
  }
  if (addresses.length === 0) {
    throw new SafeFetchError('dns_failed', `${hostname} has no addresses.`);
  }
  // Reject when ANY address is private: an attacker controls which one the client would pick.
  // The message leaves out the address so internal IPs never reach the user.
  if (!addresses.every(allowAddress)) {
    throw new SafeFetchError('private_address', `${hostname} points to a non-public address.`);
  }
  return addresses;
}
