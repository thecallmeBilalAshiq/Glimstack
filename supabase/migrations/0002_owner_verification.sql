-- GS-31: owner verification by DNS TXT (PLAN §25). No accounts: whoever holds a token whose
-- `glimstack-verify=<token>` record is live at the domain sees its critical security details.
-- Only the token's SHA-256 is stored. RLS on, no policies, like every table (CLAUDE.md).

create table domain_verifications (
  id          bigint generated always as identity primary key,
  domain_id   bigint not null references domains(id),
  token_hash  text not null unique,              -- SHA-256 hex of the token; the token itself is never stored
  ip_hash     text not null,                     -- salted, for the token rate limit only (like scans.ip_hash)
  created_at  timestamptz not null default now(),
  verified_at timestamptz                        -- first time the TXT record was seen
);
create index domain_verifications_ip_hash_idx on domain_verifications (ip_hash, created_at);

alter table domain_verifications enable row level security;
