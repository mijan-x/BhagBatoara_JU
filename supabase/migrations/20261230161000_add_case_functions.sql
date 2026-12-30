-- Changes that must happen completely or not at all. Only the server can call
-- these, after it has checked who the user is.
--
-- Error codes PT400, PT403, PT404 and PT409 become the matching HTTP status.

create function public.create_case(p_mediator_id uuid, p_title text, p_heirs jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_case_id uuid;
  v_heir_id uuid;
  v_heir_ids jsonb := '[]';
  v_heir jsonb;
  v_position integer;
begin
  insert into public.cases (title, mediator_id)
  values (btrim(p_title), p_mediator_id) returning id into v_case_id;

  for v_heir, v_position in
    select value, ordinality from jsonb_array_elements(p_heirs) with ordinality
  loop
    insert into public.heirs (case_id, display_name, relation, position)
    values (v_case_id, btrim(v_heir ->> 'display_name'),
            (v_heir ->> 'relation')::public.heir_relation, v_position)
    returning id into v_heir_id;
    insert into public.invites (heir_id, token_hash)
    values (v_heir_id, v_heir ->> 'token_hash');
    v_heir_ids := v_heir_ids || to_jsonb(v_heir_id);
  end loop;

  insert into public.events (case_id, actor_id, action)
  values (v_case_id, p_mediator_id, 'case_created');
  return jsonb_build_object('case_id', v_case_id, 'heir_ids', v_heir_ids);
end;
$$;

create function public.accept_invite(p_token_hash text, p_user_id uuid)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_invite public.invites;
  v_heir public.heirs;
begin
  select * into v_invite from public.invites where token_hash = p_token_hash for update;
  if not found then raise exception 'invite not found' using errcode = 'PT404'; end if;
  select * into v_heir from public.heirs where id = v_invite.heir_id for update;

  -- The same person opening the link again simply returns to the case.
  if v_heir.user_id = p_user_id then return v_heir.case_id; end if;
  if v_invite.used_at is not null or v_heir.user_id is not null then
    raise exception 'invite already used' using errcode = 'PT409';
  end if;
  if exists (select 1 from public.cases
             where id = v_heir.case_id and mediator_id = p_user_id) then
    raise exception 'mediator cannot be an heir' using errcode = 'PT403';
  end if;
  if exists (select 1 from public.heirs
             where case_id = v_heir.case_id and user_id = p_user_id) then
    raise exception 'already an heir in this case' using errcode = 'PT409';
  end if;

  update public.heirs set user_id = p_user_id where id = v_heir.id;
  update public.invites set used_at = now() where heir_id = v_heir.id;
  insert into public.events (case_id, actor_id, action)
  values (v_heir.case_id, p_user_id, 'invite_accepted');
  return v_heir.case_id;
end;
$$;

-- Starts round one. Later rounds are opened by `cast_vote` after an objection.
create function public.start_first_round(p_case_id uuid, p_user_id uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_status public.case_status;
  v_heir record;
  v_num numeric := 0;
  v_den numeric := 1;
  v_round_id uuid;
begin
  select status into v_status from public.cases where id = p_case_id for update;
  if not found then raise exception 'case not found' using errcode = 'PT404'; end if;
  if v_status <> 'draft' then
    raise exception 'case already started' using errcode = 'PT409';
  end if;

  if exists (select 1 from public.heirs
             where case_id = p_case_id and share_confirmed_at is null)
    or not exists (select 1 from public.assets where case_id = p_case_id)
    or exists (select 1 from public.assets where case_id = p_case_id and not confirmed) then
    raise exception 'shares or property not confirmed' using errcode = 'PT409';
  end if;

  -- Add the fractions exactly. They must make one whole.
  for v_heir in select share_num, share_den from public.heirs where case_id = p_case_id loop
    v_num := v_num * v_heir.share_den + v_heir.share_num * v_den;
    v_den := v_den * v_heir.share_den;
  end loop;
  if v_num <> v_den then
    raise exception 'shares do not add up to one' using errcode = 'PT409';
  end if;

  insert into public.rounds (case_id, number) values (p_case_id, 1) returning id into v_round_id;
  update public.cases set status = 'active' where id = p_case_id;
  insert into public.events (case_id, actor_id, action)
  values (p_case_id, p_user_id, 'round_started');
  return jsonb_build_object('round_id', v_round_id, 'number', 1);
end;
$$;

-- Holding the round row stops the solver from locking it halfway through a save.
create function public.save_valuations(p_round_id uuid, p_heir_id uuid, p_values jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_round public.rounds;
  v_saved integer;
  v_total integer;
begin
  select * into v_round from public.rounds where id = p_round_id for share;
  if not found then raise exception 'round not found' using errcode = 'PT404'; end if;
  if v_round.status <> 'open' then
    raise exception 'round is not open' using errcode = 'PT409';
  end if;
  if not exists (select 1 from public.heirs
                 where id = p_heir_id and case_id = v_round.case_id) then
    raise exception 'not an heir in this case' using errcode = 'PT403';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_values) v
    where not exists (select 1 from public.assets a
                      where a.id = (v ->> 'asset_id')::uuid and a.case_id = v_round.case_id)
  ) then
    raise exception 'item is not in this case' using errcode = 'PT400';
  end if;

  insert into public.valuations (round_id, heir_id, asset_id, amount)
  select p_round_id, p_heir_id, (v ->> 'asset_id')::uuid, (v ->> 'amount')::bigint
  from jsonb_array_elements(p_values) v
  on conflict (round_id, heir_id, asset_id) do update set amount = excluded.amount;

  select count(*) into v_saved from public.valuations
  where round_id = p_round_id and heir_id = p_heir_id;
  select count(*) into v_total from public.assets where case_id = v_round.case_id;
  return jsonb_build_object('saved_count', v_saved, 'total_count', v_total);
end;
$$;

create function public.put_to_vote(p_round_id uuid, p_proposal_id uuid, p_user_id uuid)
returns void language plpgsql set search_path = '' as $$
declare
  v_round public.rounds;
begin
  select * into v_round from public.rounds where id = p_round_id for update;
  if not found or not exists (select 1 from public.proposals
                              where id = p_proposal_id and round_id = p_round_id) then
    raise exception 'option not found in this round' using errcode = 'PT404';
  end if;
  if v_round.status <> 'locked' then
    raise exception 'round is not ready for a vote' using errcode = 'PT409';
  end if;
  update public.rounds set status = 'voting', voting_proposal_id = p_proposal_id
  where id = p_round_id;
  insert into public.events (case_id, actor_id, action)
  values (v_round.case_id, p_user_id, 'voting_started');
end;
$$;

-- Holding the round row makes votes that arrive together run one after another.
create function public.cast_vote(
  p_proposal_id uuid, p_heir_id uuid, p_decision public.vote_decision, p_reason text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_round public.rounds;
  v_user_id uuid;
  v_next_round_id uuid;
begin
  select r.* into v_round
  from public.rounds r join public.proposals p on p.round_id = r.id
  where p.id = p_proposal_id for update of r;
  if not found then raise exception 'option not found' using errcode = 'PT404'; end if;

  select user_id into v_user_id from public.heirs
  where id = p_heir_id and case_id = v_round.case_id;
  if not found then
    raise exception 'not an heir in this case' using errcode = 'PT403';
  end if;
  if v_round.status <> 'voting' or v_round.voting_proposal_id <> p_proposal_id then
    raise exception 'voting is closed' using errcode = 'PT409';
  end if;
  if exists (select 1 from public.votes
             where proposal_id = p_proposal_id and heir_id = p_heir_id) then
    raise exception 'already voted' using errcode = 'PT409';
  end if;

  insert into public.votes (proposal_id, heir_id, decision, reason)
  values (p_proposal_id, p_heir_id, p_decision,
          case when p_decision = 'object' then nullif(btrim(p_reason), '') end);

  if p_decision = 'object' then
    update public.rounds set status = 'objected' where id = v_round.id;
    insert into public.rounds (case_id, number)
    values (v_round.case_id, v_round.number + 1) returning id into v_next_round_id;
    insert into public.events (case_id, actor_id, action) values
      (v_round.case_id, v_user_id, 'vote_objected'),
      (v_round.case_id, v_user_id, 'round_started');
    return jsonb_build_object('round_status', 'objected', 'next_round_id', v_next_round_id);
  end if;

  insert into public.events (case_id, actor_id, action)
  values (v_round.case_id, v_user_id, 'vote_accepted');
  if exists (
    select 1 from public.heirs h where h.case_id = v_round.case_id and not exists (
      select 1 from public.votes v where v.proposal_id = p_proposal_id and v.heir_id = h.id)
  ) then
    return jsonb_build_object('round_status', 'voting', 'next_round_id', null);
  end if;

  update public.rounds set status = 'accepted' where id = v_round.id;
  update public.cases set status = 'agreed' where id = v_round.case_id;
  insert into public.events (case_id, actor_id, action)
  values (v_round.case_id, v_user_id, 'case_agreed');
  return jsonb_build_object('round_status', 'accepted', 'next_round_id', null);
end;
$$;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.create_case(uuid, text, jsonb),
  public.accept_invite(text, uuid),
  public.start_first_round(uuid, uuid),
  public.save_valuations(uuid, uuid, jsonb),
  public.put_to_vote(uuid, uuid, uuid),
  public.cast_vote(uuid, uuid, public.vote_decision, text)
  to service_role;
