-- Tables for Bhag-Batoara.
--
-- Row Level Security is on for every table and no policy exists yet, so
-- browsers can read nothing. A later migration adds the read rules.
-- All writes come from server routes that use the secret key (service_role).

create type public.case_status as enum ('draft', 'active', 'agreed', 'stopped');
create type public.heir_relation as enum ('wife', 'husband', 'son', 'daughter', 'other');
create type public.asset_type as enum
  ('homestead', 'plot', 'agricultural', 'pond', 'flat', 'shop', 'other');
create type public.asset_source as enum ('typed', 'ai_draft');
create type public.round_status as enum ('open', 'locked', 'voting', 'accepted', 'objected');
create type public.proposal_type as enum ('highest_value', 'least_cash');
create type public.vote_decision as enum ('accept', 'object');

create table public.cases (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  mediator_id uuid not null references auth.users (id) on delete restrict,
  status public.case_status not null default 'draft',
  precheck_passed_at timestamptz
);
create index cases_mediator_id_idx on public.cases (mediator_id);

-- `position` limits a case to five heirs and fixes the order used for ties.
create table public.heirs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  relation public.heir_relation not null,
  position smallint not null check (position between 1 and 5),
  share_num integer check (share_num > 0),
  share_den integer check (share_den > 0),
  share_confirmed_at timestamptz,
  unique (case_id, position),
  unique (case_id, user_id),
  constraint heirs_share_complete check ((share_num is null) = (share_den is null)),
  constraint heirs_share_at_most_one check (share_num <= share_den),
  constraint heirs_confirm_needs_share check (share_confirmed_at is null or share_num is not null)
);
create index heirs_user_id_idx on public.heirs (user_id);

-- Only a hash of the invite token is stored. Browsers never read this table.
create table public.invites (
  heir_id uuid primary key references public.heirs (id) on delete cascade,
  token_hash text not null unique,
  used_at timestamptz
);

-- `position` limits a case to eight items and fixes the order used for ties.
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  type public.asset_type not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  dag_no text check (char_length(dag_no) <= 60),
  area_decimal numeric(12, 4) check (area_decimal > 0),
  photo_path text,
  source public.asset_source not null default 'typed',
  confirmed boolean not null default false,
  position smallint not null check (position between 1 and 8),
  unique (case_id, position)
);

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  number integer not null check (number > 0),
  status public.round_status not null default 'open',
  voting_proposal_id uuid,
  unique (case_id, number)
);
-- A case can have only one round in progress.
create unique index rounds_one_in_progress_idx on public.rounds (case_id)
  where status in ('open', 'locked', 'voting');

-- PRIVATE. Whole taka. The upper limit keeps totals exact in JavaScript.
create table public.valuations (
  round_id uuid not null references public.rounds (id) on delete cascade,
  heir_id uuid not null references public.heirs (id) on delete cascade,
  asset_id uuid not null references public.assets (id) on delete cascade,
  amount bigint not null check (amount between 0 and 1000000000000),
  primary key (round_id, heir_id, asset_id)
);
create index valuations_heir_id_idx on public.valuations (heir_id);
create index valuations_asset_id_idx on public.valuations (asset_id);

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  type public.proposal_type not null,
  total_cash bigint not null check (total_cash >= 0),
  input_hash text not null,
  explanation_bn text,
  unique (round_id, type),
  unique (id, round_id)
);

-- The option being voted on must belong to the same round.
alter table public.rounds
  add constraint rounds_voting_proposal_fkey
  foreign key (voting_proposal_id, id) references public.proposals (id, round_id),
  add constraint rounds_vote_needs_proposal
  check (status not in ('voting', 'accepted', 'objected') or voting_proposal_id is not null);

create table public.allocations (
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  asset_id uuid not null references public.assets (id) on delete cascade,
  heir_id uuid not null references public.heirs (id) on delete cascade,
  primary key (proposal_id, asset_id)
);
create index allocations_asset_id_idx on public.allocations (asset_id);
create index allocations_heir_id_idx on public.allocations (heir_id);

-- Positive means the heir receives cash. Negative means the heir pays.
create table public.transfers (
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  heir_id uuid not null references public.heirs (id) on delete cascade,
  amount bigint not null,
  primary key (proposal_id, heir_id)
);
create index transfers_heir_id_idx on public.transfers (heir_id);

create table public.votes (
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  heir_id uuid not null references public.heirs (id) on delete cascade,
  decision public.vote_decision not null,
  reason text check (char_length(reason) <= 500),
  primary key (proposal_id, heir_id)
);
create index votes_heir_id_idx on public.votes (heir_id);

-- History that is only added to. Never put amounts in `action`.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  created_at timestamptz not null default now()
);
create index events_case_id_created_at_idx on public.events (case_id, created_at);
create index events_actor_id_idx on public.events (actor_id);

alter table public.cases enable row level security;
alter table public.heirs enable row level security;
alter table public.invites enable row level security;
alter table public.assets enable row level security;
alter table public.rounds enable row level security;
alter table public.valuations enable row level security;
alter table public.proposals enable row level security;
alter table public.allocations enable row level security;
alter table public.transfers enable row level security;
alter table public.votes enable row level security;
alter table public.events enable row level security;

-- Supabase may grant new tables to browser roles by default. Remove that, then
-- give access only to the server.
revoke all on all tables in schema public from anon, authenticated, service_role;
grant select, insert, update, delete on
  public.cases, public.heirs, public.invites, public.assets, public.rounds,
  public.valuations, public.proposals, public.allocations, public.transfers,
  public.votes
  to service_role;
grant select, insert on public.events to service_role;

-- The same rule for tables and functions added later: nothing is open unless a
-- migration grants it.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;
alter default privileges for role postgres
  revoke execute on functions from public;
