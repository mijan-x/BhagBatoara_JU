-- What a signed-in browser may read. It still cannot write anything.
--
-- The checks live in functions that skip Row Level Security. If the policies
-- looked at `cases` and `heirs` directly, they would call each other forever.
-- The `private` schema is not reachable through the Supabase API.

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.is_case_member(p_case_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cases c where c.id = p_case_id and c.mediator_id = auth.uid()
  ) or exists (
    select 1 from public.heirs h where h.case_id = p_case_id and h.user_id = auth.uid()
  );
$$;

create function private.can_read_proposal(p_proposal_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.proposals p join public.rounds r on r.id = p.round_id
    where p.id = p_proposal_id and private.is_case_member(r.case_id)
  );
$$;

create function private.is_own_heir(p_heir_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.heirs h where h.id = p_heir_id and h.user_id = auth.uid()
  );
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

create policy "Members read their case" on public.cases
  for select to authenticated using (private.is_case_member(id));
create policy "Members read heirs" on public.heirs
  for select to authenticated using (private.is_case_member(case_id));
create policy "Members read property" on public.assets
  for select to authenticated using (private.is_case_member(case_id));
create policy "Members read rounds" on public.rounds
  for select to authenticated using (private.is_case_member(case_id));
create policy "Members read history" on public.events
  for select to authenticated using (private.is_case_member(case_id));
create policy "Members read options" on public.proposals
  for select to authenticated using (private.can_read_proposal(id));
create policy "Members read who gets what" on public.allocations
  for select to authenticated using (private.can_read_proposal(proposal_id));
create policy "Members read cash" on public.transfers
  for select to authenticated using (private.can_read_proposal(proposal_id));
create policy "Members read votes" on public.votes
  for select to authenticated using (private.can_read_proposal(proposal_id));

-- PRIVATE. Only the heir who entered the value. Not the mediator, not other heirs.
create policy "Heirs read only their own values" on public.valuations
  for select to authenticated using (private.is_own_heir(heir_id));

grant select on
  public.cases, public.heirs, public.assets, public.rounds, public.events,
  public.allocations, public.transfers, public.votes, public.valuations
  to authenticated;
-- Every column except `input_hash`, so browsers must name the columns they want.
grant select (id, round_id, type, total_cash, explanation_bn)
  on public.proposals to authenticated;
-- `invites` gets no grant and no policy. Only the server reads it.

-- Live updates follow the same read rules. Never add `valuations` here.
alter publication supabase_realtime add table public.rounds, public.votes;
