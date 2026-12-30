-- 1. Shares and property cannot change once round one exists.
--
-- Taking the case row first makes a change and `start_first_round` wait for
-- each other, so neither can slip in halfway through the other.

create function private.refuse_change_after_round_one() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_case_id uuid := case when tg_op = 'DELETE' then old.case_id else new.case_id end;
begin
  perform 1 from public.cases where id = v_case_id for share;
  -- No case row means that the whole case is being deleted.
  if found and exists (select 1 from public.rounds where case_id = v_case_id) then
    raise exception 'round one has started' using errcode = 'PT409';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function private.refuse_change_after_round_one() from public;

create trigger assets_fixed_after_round_one
  before insert or update or delete on public.assets
  for each row execute function private.refuse_change_after_round_one();
create trigger heirs_fixed_after_round_one
  before insert or delete on public.heirs
  for each row execute function private.refuse_change_after_round_one();
-- An heir may still join or confirm later. Only what the solver uses is fixed.
create trigger shares_fixed_after_round_one
  before update on public.heirs for each row
  when ((old.case_id, old.position, old.share_num, old.share_den)
    is distinct from (new.case_id, new.position, new.share_num, new.share_den))
  execute function private.refuse_change_after_round_one();

-- 2. Locks the round and saves both options together, or does nothing.
--
-- p_values: every value the solver used, [{ heir_id, asset_id, amount }].
--   If a value has changed since then, nothing is saved and the answer is 409.
-- p_options: [{ type, total_cash, allocation: { asset: heir }, cash: { heir: amount } }]

create function public.save_options(
  p_round_id uuid, p_user_id uuid, p_input_hash text, p_values jsonb, p_options jsonb)
returns uuid[] language plpgsql set search_path = '' as $$
declare
  v_round public.rounds;
  v_heirs integer;
  v_assets integer;
  v_option jsonb;
  v_proposal_id uuid;
  v_ids uuid[] := '{}';
begin
  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then raise exception 'round not found' using errcode = 'PT404'; end if;
  if v_round.status <> 'open' then
    raise exception 'round is not open' using errcode = 'PT409';
  end if;

  select count(*) into v_heirs from public.heirs where case_id = v_round.case_id;
  select count(*) into v_assets from public.assets where case_id = v_round.case_id;
  if jsonb_array_length(p_values) <> v_heirs * v_assets
    or (select count(*) from public.valuations where round_id = p_round_id) <> v_heirs * v_assets
    or exists (
      select 1 from public.valuations v where v.round_id = p_round_id and not exists (
        select 1 from jsonb_array_elements(p_values) used
        where (used ->> 'heir_id')::uuid = v.heir_id
          and (used ->> 'asset_id')::uuid = v.asset_id
          and (used ->> 'amount')::bigint = v.amount)
    ) then
    raise exception 'values are missing or have changed' using errcode = 'PT409';
  end if;
  if jsonb_array_length(p_options) <> 2 then
    raise exception 'two options are needed' using errcode = 'PT400';
  end if;

  for v_option in select value from jsonb_array_elements(p_options) loop
    if (select count(*) from jsonb_object_keys(v_option -> 'allocation')) <> v_assets
      or (select count(*) from jsonb_object_keys(v_option -> 'cash')) <> v_heirs
      or (select sum(value::bigint) from jsonb_each_text(v_option -> 'cash')) <> 0
      or exists (select 1 from jsonb_each_text(v_option -> 'allocation') a
                 where not exists (select 1 from public.assets
                                   where id = a.key::uuid and case_id = v_round.case_id)
                    or not exists (select 1 from public.heirs
                                   where id = a.value::uuid and case_id = v_round.case_id))
      or exists (select 1 from jsonb_object_keys(v_option -> 'cash') k
                 where not exists (select 1 from public.heirs
                                   where id = k::uuid and case_id = v_round.case_id)) then
      raise exception 'option does not fit this case' using errcode = 'PT400';
    end if;

    insert into public.proposals (round_id, type, total_cash, input_hash)
    values (p_round_id, (v_option ->> 'type')::public.proposal_type,
            (v_option ->> 'total_cash')::bigint, p_input_hash)
    returning id into v_proposal_id;
    insert into public.allocations (proposal_id, asset_id, heir_id)
    select v_proposal_id, key::uuid, value::uuid from jsonb_each_text(v_option -> 'allocation');
    insert into public.transfers (proposal_id, heir_id, amount)
    select v_proposal_id, key::uuid, value::bigint from jsonb_each_text(v_option -> 'cash');
    v_ids := v_ids || v_proposal_id;
  end loop;

  update public.rounds set status = 'locked' where id = p_round_id;
  insert into public.events (case_id, actor_id, action)
  values (v_round.case_id, p_user_id, 'options_ready');
  return v_ids;
end;
$$;

-- 3. Counts requests to the Gemini routes, so one person cannot use up the
-- free limit. Returns false when this user has made too many in the last hour.

create table private.request_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);
create index request_log_user_action_idx on private.request_log (user_id, action, created_at);
alter table private.request_log enable row level security;

create function public.take_request(p_user_id uuid, p_action text, p_hourly_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  -- Requests from one user are counted one after another.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_action, 0));
  delete from private.request_log
  where user_id = p_user_id and created_at < now() - interval '1 hour';
  if (select count(*) from private.request_log
      where user_id = p_user_id and action = p_action) >= p_hourly_limit then
    return false;
  end if;
  insert into private.request_log (user_id, action) values (p_user_id, p_action);
  return true;
end;
$$;

revoke all on function
  public.save_options(uuid, uuid, text, jsonb, jsonb),
  public.take_request(uuid, text, integer)
  from public, anon, authenticated;
grant execute on function
  public.save_options(uuid, uuid, text, jsonb, jsonb),
  public.take_request(uuid, text, integer)
  to service_role;
