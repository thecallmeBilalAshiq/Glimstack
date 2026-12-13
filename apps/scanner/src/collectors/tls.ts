// Section G: the site's TLS certificate. We connect to the address resolvePublic() vetted (never
// re-resolving, which would reopen DNS rebinding) and send the hostname as SNI.
import { connect, type PeerCertificate } from 'node:tls';

export type TlsInfo = {
  cert: Pick<PeerCertificate, 'subject' | 'issuer' | 'valid_from' | 'valid_to' | 'subjectaltname'>;
  protocol: string | null;
  authorized: boolean;
  authorizationError?: string;
};

/** Handshakes with `address` on port 443 as `hostname`. Accepts bad certificates so we can report them. */
export function fetchTls(
  hostname: string,
  address: string,
  signal: AbortSignal,
  port = 443,
): Promise<TlsInfo> {
  return new Promise((resolve, reject) => {
    // rejectUnauthorized: false is safe here: we only read the certificate and send no data.
    const socket = connect({
      host: address,
      port,
      servername: hostname,
      rejectUnauthorized: false,
    });
    signal.addEventListener('abort', () => socket.destroy(new Error('TLS handshake timed out')), {
      once: true,
    });
    socket.once('secureConnect', () => {
      const c = socket.getPeerCertificate();
      const info: TlsInfo = {
        cert: {
          subject: c.subject,
          issuer: c.issuer,
          valid_from: c.valid_from,
          valid_to: c.valid_to,
          subjectaltname: c.subjectaltname,
        },
        protocol: socket.getProtocol(),
        authorized: socket.authorized,
      };
      if (socket.authorizationError) info.authorizationError = String(socket.authorizationError);
      socket.end();
      resolve(info);
    });
    socket.once('error', reject);
  });
}

export type TlsSummary = {
  issuer: string | null;
  subject: string | null;
  validFrom: string;
  validTo: string;
  daysLeft: number;
  protocol: string | null;
  /** The chain verifies and the name matches. */
  valid: boolean;
  error?: string;
};

const DAY = 86_400_000;
/** Certificate name fields can repeat (several O= parts); the first is the one people know. */
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

export function summarizeTls(info: TlsInfo, now = new Date()): TlsSummary {
  const validTo = new Date(info.cert.valid_to);
  const s: TlsSummary = {
    issuer: first(info.cert.issuer?.O) ?? first(info.cert.issuer?.CN),
    subject: first(info.cert.subject?.CN),
    validFrom: new Date(info.cert.valid_from).toISOString(),
    validTo: validTo.toISOString(),
    daysLeft: Math.floor((validTo.getTime() - now.getTime()) / DAY),
    protocol: info.protocol,
    valid: info.authorized,
  };
  if (info.authorizationError) s.error = info.authorizationError;
  return s;
}
