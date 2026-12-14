// /site/[domain]/verify: owner verification by DNS TXT (PLAN §25, GS-31). No account: get a token, add
// `glimstack-verify=<token>` as a TXT record at the domain, and this browser sees critical details while it stays.
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { db } from '../../../../lib/db.ts';
import { COOKIE, ownerState, PREFIX } from '../../../../lib/owner.ts';
import { hostOf } from '../../../../lib/site.ts';
import { Icon, PageHead } from '../../../ui.tsx';
import { GetToken } from './get-token.tsx';

type Props = { params: Promise<{ domain: string }> };

export const metadata: Metadata = { title: 'Verify site ownership', robots: { index: false } };

export default async function VerifyPage({ params }: Props) {
  const { domain } = await params;
  const hostname = hostOf(domain);
  if (!hostname) notFound();
  if (hostname !== domain) redirect(`/site/${hostname}/verify`);

  const token = (await cookies()).get(COOKIE)?.value;
  const state = await ownerState(db(), hostname, token);
  const report = `/site/${hostname}`;
  return (
    <div className="wrap page narrow">
      <PageHead
        eyebrow="Owner verification"
        title={<span className="host">{hostname}</span>}
        lead="Critical security issues, such as leaked secret keys, are shown only to the site's owner. You prove ownership with a DNS record; there is no account."
      />
      <section className="card verify-card" aria-labelledby="verify-title">
        <h2 id="verify-title">Verify that you own {hostname}</h2>
        {state === 'verified' && (
          <p role="status" className="note note-good">
            Verified. <a href={report}>Open the report</a> to see the critical details. They stay
            visible in this browser while the TXT record exists.
          </p>
        )}
        {state === 'pending' && (
          <>
            <p>Add this TXT record at {hostname} in your DNS settings:</p>
            <code className="token">
              {PREFIX}
              {token}
            </code>
            <p className="muted">
              We keep only a hash of this token, so copy it now. It works in this browser for 24
              hours until the record is found, then for as long as the record exists.
            </p>
            <p role="status" className="note">
              The record isn't visible yet. DNS changes can take a few minutes.{' '}
              <a href={`/site/${hostname}/verify`}>Check again</a>
            </p>
            <GetToken domain={hostname} label="Start over with a new token" />
          </>
        )}
        {state === 'none' && (
          <>
            <p className="muted">
              Get a token, add it as a TXT record at the domain, then come back to this page.
            </p>
            <GetToken domain={hostname} label="Get a token" />
          </>
        )}
      </section>
      <a href={report} className="back-link">
        <Icon name="arrow" size={16} />
        Back to the report
      </a>
    </div>
  );
}
