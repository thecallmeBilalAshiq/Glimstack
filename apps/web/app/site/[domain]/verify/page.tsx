// /site/[domain]/verify: owner verification by DNS TXT (PLAN §25, GS-31). No account: get a token, add
// `glimstack-verify=<token>` as a TXT record at the domain, and this browser sees critical details while it stays.
import { normalizeTarget } from '@glimstack/url-safety';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { db } from '../../../../lib/db.ts';
import { COOKIE, ownerState, PREFIX } from '../../../../lib/owner.ts';
import { GetToken } from './get-token.tsx';

type Props = { params: Promise<{ domain: string }> };

export const metadata: Metadata = { title: 'Verify site ownership', robots: { index: false } };

export default async function VerifyPage({ params }: Props) {
  const { domain } = await params;
  const target = normalizeTarget(domain);
  if (!target.ok) notFound();
  const hostname = target.hostname;
  if (hostname !== domain) redirect(`/site/${hostname}/verify`);

  const token = (await cookies()).get(COOKIE)?.value;
  const state = await ownerState(db(), hostname, token);
  const report = `/site/${hostname}`;
  return (
    <>
      <h1>Verify that you own {hostname}</h1>
      <p>
        Critical security issues, such as leaked secret keys, are shown only to the site's owner.
        You prove ownership with a DNS record; there is no account.
      </p>
      {state === 'verified' && (
        <p role="status">
          Verified. <a href={report}>Open the report</a> to see the critical details. They stay
          visible in this browser while the TXT record exists.
        </p>
      )}
      {state === 'pending' && (
        <>
          <p>Add this TXT record at {hostname} in your DNS settings:</p>
          <p>
            <code>
              {PREFIX}
              {token}
            </code>
          </p>
          <p className="muted">
            We keep only a hash of this token, so copy it now. It works in this browser for 24 hours
            until the record is found, then for as long as the record exists.
          </p>
          <p role="status">
            The record isn't visible yet. DNS changes can take a few minutes.{' '}
            <a href={`/site/${hostname}/verify`}>Check again</a>
          </p>
          <GetToken domain={hostname} label="Start over with a new token" />
        </>
      )}
      {state === 'none' && <GetToken domain={hostname} label="Get a token" />}
      <p>
        <a href={report}>Back to the report</a>
      </p>
    </>
  );
}
