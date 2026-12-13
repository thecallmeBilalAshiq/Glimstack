// Section E: who handles a domain's email, which services may send as it (SPF), and its DMARC policy.

/** MX host suffix → mailbox provider. Checked in order; first match wins. */
const MX_PROVIDERS: [string, string][] = [
  ['google.com', 'Google Workspace'],
  ['googlemail.com', 'Google Workspace'],
  ['outlook.com', 'Microsoft 365'],
  ['zoho.com', 'Zoho Mail'],
  ['zoho.eu', 'Zoho Mail'],
  ['protonmail.ch', 'Proton Mail'],
  ['messagingengine.com', 'Fastmail'],
  ['icloud.com', 'iCloud Mail'],
  ['mimecast.com', 'Mimecast'],
  ['pphosted.com', 'Proofpoint'],
  ['ppe-hosted.com', 'Proofpoint'],
  ['barracudanetworks.com', 'Barracuda'],
  ['amazonaws.com', 'Amazon SES'],
  ['secureserver.net', 'GoDaddy'],
  ['yandex.net', 'Yandex 360'],
];

/** SPF include suffix → sending service. */
const SPF_SERVICES: [string, string][] = [
  ['_spf.google.com', 'Google Workspace'],
  ['spf.protection.outlook.com', 'Microsoft 365'],
  ['sendgrid.net', 'SendGrid'],
  ['mailgun.org', 'Mailgun'],
  ['amazonses.com', 'Amazon SES'],
  ['servers.mcsv.net', 'Mailchimp'],
  ['spf.mandrillapp.com', 'Mailchimp Transactional'],
  ['mtasv.net', 'Postmark'],
  ['sparkpostmail.com', 'SparkPost'],
  ['mail.zendesk.com', 'Zendesk'],
  ['_spf.salesforce.com', 'Salesforce'],
  ['hubspotemail.net', 'HubSpot'],
  ['helpscoutemail.com', 'Help Scout'],
  ['freshdesk.com', 'Freshdesk'],
  ['zoho.com', 'Zoho Mail'],
  ['zoho.eu', 'Zoho Mail'],
  ['messagingengine.com', 'Fastmail'],
  ['protonmail.ch', 'Proton Mail'],
  ['mailjet.com', 'Mailjet'],
  ['sendinblue.com', 'Brevo'],
  ['brevo.com', 'Brevo'],
  ['klaviyo.com', 'Klaviyo'],
];

const bySuffix = (table: [string, string][], host: string) =>
  table.find(([suffix]) => host === suffix || host.endsWith(`.${suffix}`))?.[1];

export type EmailSetup = {
  provider: string | null;
  spf: { record: string; includes: { domain: string; service?: string }[]; all?: string } | null;
  /** Unique, in SPF order. */
  sendingServices: string[];
  dmarc: { record: string; policy: 'none' | 'quarantine' | 'reject' | null } | null;
  /** 'SPF' / 'DMARC' when DNS didn't answer that question: then null above means unknown, not missing. */
  unknown: ('SPF' | 'DMARC')[];
};

export function emailSetup(r: {
  mx: { exchange: string }[];
  txt: string[];
  dmarc: string[];
  unanswered?: string[];
}): EmailSetup {
  const missed = r.unanswered ?? [];
  const unknown: EmailSetup['unknown'] = [];
  if (missed.some((q) => q.startsWith('TXT ') && !q.startsWith('TXT _dmarc.'))) unknown.push('SPF');
  if (missed.some((q) => q.startsWith('TXT _dmarc.'))) unknown.push('DMARC');
  const provider = r.mx.map((m) => bySuffix(MX_PROVIDERS, m.exchange)).find(Boolean) ?? null;
  const spfRecord = r.txt.find((t) => /^v=spf1(\s|$)/i.test(t));
  let spf: EmailSetup['spf'] = null;
  if (spfRecord) {
    const terms = spfRecord.split(/\s+/);
    const includes = terms
      .filter((t) => /^[+~?-]?(include|redirect)[:=]/i.test(t))
      .map((t) => t.replace(/^[^:=]*[:=]/, '').toLowerCase())
      .map((domain) => {
        const service = bySuffix(SPF_SERVICES, domain);
        return service ? { domain, service } : { domain };
      });
    const all = terms.find((t) => /^[+~?-]?all$/i.test(t));
    spf = all ? { record: spfRecord, includes, all } : { record: spfRecord, includes };
  }
  const dmarcRecord = r.dmarc[0];
  const p = dmarcRecord?.match(/(?:^|;)\s*p\s*=\s*(none|quarantine|reject)\b/i)?.[1]?.toLowerCase();
  return {
    provider,
    spf,
    sendingServices: [
      ...new Set(spf?.includes.flatMap((i) => (i.service ? [i.service] : [])) ?? []),
    ],
    dmarc: dmarcRecord
      ? { record: dmarcRecord, policy: (p as 'none' | 'quarantine' | 'reject') ?? null }
      : null,
    unknown,
  };
}
