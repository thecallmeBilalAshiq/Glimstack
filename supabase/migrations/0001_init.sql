-- GS-12: the three tables from PLAN §10. There are no accounts, so the browser never queries these.
-- RLS is on with no policies: only server code holding the service key can read or write (CLAUDE.md).

create table domains (
  id          bigint generated always as identity primary key,
  hostname    text not null unique,            -- lowercase, punycode
  created_at  timestamptz not null default now()
);

create table scans (
  id                   uuid primary key default gen_random_uuid(),
  domain_id            bigint not null references domains(id),
  ip_hash              text not null,              -- salted hash, for the daily limit only
  status               text not null default 'queued'
                       check (status in ('queued','running','done','failed')),
  attempts             smallint not null default 0,
  error                text,
  report               jsonb,                      -- the full A–Z report
  engine_version       text,
  fingerprints_version text,
  created_at           timestamptz not null default now(),
  started_at           timestamptz,
  finished_at          timestamptz
);
create index scans_queued_idx on scans (created_at) where status = 'queued';
create index scans_domain_finished_idx on scans (domain_id, finished_at desc);
create index scans_ip_hash_idx on scans (ip_hash, created_at);

-- Current stack per domain. Powers stack history and "sites using X".
create table domain_technologies (
  domain_id     bigint not null references domains(id),
  technology    text not null,                 -- fingerprint slug
  version       text,
  first_seen    timestamptz not null,
  last_seen     timestamptz not null,
  removed_at    timestamptz,                   -- set when a rescan no longer finds it
  primary key (domain_id, technology)
);
create index domain_technologies_live_idx on domain_technologies (technology) where removed_at is null;

alter table domains enable row level security;
alter table scans enable row level security;
alter table domain_technologies enable row level security;
