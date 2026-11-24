begin;

do $$
declare
  admin_id uuid := gen_random_uuid();
  newbie_id uuid := gen_random_uuid();
  second_id uuid := gen_random_uuid();
  owner_id uuid := gen_random_uuid();
  v_section uuid;
  v_unclaimed uuid;
  v_owned uuid;
  v_event uuid;
begin
  insert into auth.users (id, aud, role, email, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select id, 'authenticated', 'authenticated', id::text || '@claims-test.invalid', now(), now(), '{}', '{}'
  from unnest(array[admin_id, newbie_id, second_id, owner_id]) as id;
  update auth.users set raw_user_meta_data = '{"full_name":"Novato Silva"}' where id = newbie_id;

  insert into public.sections (name, created_by) values ('Seção cartas', admin_id) returning id into v_section;
  insert into public.section_members (section_id, user_id)
  values (v_section, admin_id), (v_section, newbie_id), (v_section, second_id), (v_section, owner_id);

  insert into public.section_players (section_id, user_id, name, position, skills, created_by)
  values (v_section, null, 'Pedro', 'ATA', '{}', admin_id) returning id into v_unclaimed;
  insert into public.section_players (section_id, user_id, name, position, skills, created_by)
  values (v_section, owner_id, 'Dono', 'ATA', '{}', owner_id) returning id into v_owned;

  insert into public.events (section_id, title, starts_at, ends_at, modality, players_per_team, has_goalkeeper,
    defenders, midfielders, attackers, created_by)
  values (v_section, 'Jogo', now() + interval '1 day', now() + interval '1 day 1 hour', 'futsal', 5, true, 1, 2, 1, admin_id)
  returning id into v_event;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  insert into public.event_attendance (event_id, player_id, status) values (v_event, v_unclaimed, 'CONFIRMED');

  perform set_config('t.admin', admin_id::text, true);
  perform set_config('t.newbie', newbie_id::text, true);
  perform set_config('t.second', second_id::text, true);
  perform set_config('t.owner', owner_id::text, true);
  perform set_config('t.section', v_section::text, true);
  perform set_config('t.unclaimed', v_unclaimed::text, true);
  perform set_config('t.owned', v_owned::text, true);
  perform set_config('t.event', v_event::text, true);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  v_section uuid := current_setting('t.section')::uuid;
  v_unclaimed uuid := current_setting('t.unclaimed')::uuid;
  v_owned uuid := current_setting('t.owned')::uuid;
  v_claim uuid;
  v_second_claim uuid;
  v_failed boolean;
  v_count integer;
begin
  perform set_config('request.jwt.claim.sub', current_setting('t.newbie'), true);

  -- Lista de cartas sem dono
  select count(*) into v_count from public.list_unclaimed_section_cards(v_section) where id = v_unclaimed;
  if v_count <> 1 then raise exception 'Carta sem dono deveria aparecer na lista.'; end if;
  select count(*) into v_count from public.list_unclaimed_section_cards(v_section) where id = v_owned;
  if v_count <> 0 then raise exception 'Carta com dono não deveria aparecer na lista.'; end if;

  -- Não reivindica carta com dono
  v_failed := false;
  begin
    perform public.claim_section_card(v_owned);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Não deveria reivindicar carta com dono.'; end if;

  -- Não muda user_id direto (guard) — nem o admin
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  v_failed := false;
  begin
    update public.section_players set user_id = current_setting('t.newbie')::uuid where id = v_unclaimed;
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Guard deveria impedir troca direta de user_id.'; end if;

  -- Quem já tem carta não reivindica
  perform set_config('request.jwt.claim.sub', current_setting('t.owner'), true);
  v_failed := false;
  begin
    perform public.claim_section_card(v_unclaimed);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Quem já tem carta não deveria reivindicar.'; end if;

  -- Dois pedidos: novato e segundo
  perform set_config('request.jwt.claim.sub', current_setting('t.newbie'), true);
  v_claim := public.claim_section_card(v_unclaimed);
  perform set_config('request.jwt.claim.sub', current_setting('t.second'), true);
  v_failed := false;
  begin
    v_second_claim := public.claim_section_card(v_unclaimed);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Só um pedido pendente por carta.'; end if;

  v_failed := false;
  begin
    perform * from public.list_section_card_claims(v_section);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria listar pedidos da seção.'; end if;

  -- Segundo não vê o pedido do novato
  select count(*) into v_count from public.card_claims where id = v_claim;
  if v_count <> 0 then raise exception 'Pedido alheio não deveria ser visível.'; end if;

  -- Novato não aprova o próprio pedido
  perform set_config('request.jwt.claim.sub', current_setting('t.newbie'), true);
  v_failed := false;
  begin
    perform public.review_card_claim(v_claim, true);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria aprovar pedido.'; end if;

  -- Cancelar e pedir de novo
  perform public.cancel_card_claim(v_claim);
  if (select status from public.card_claims where id = v_claim) <> 'CANCELED' then
    raise exception 'Pedido deveria estar cancelado.';
  end if;
  v_claim := public.claim_section_card(v_unclaimed);

  -- Admin vê e aprova
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  select count(*) into v_count from public.list_section_card_claims(v_section)
  where id = v_claim and requester_name = 'Novato Silva' and player_name = 'Pedro';
  if v_count <> 1 then raise exception 'Admin deveria ver o nome de quem pediu.'; end if;
  select count(*) into v_count from public.card_claims where section_id = v_section and status = 'PENDING';
  if v_count <> 1 then raise exception 'Admin deveria ver 1 pedido pendente, viu %', v_count; end if;
  perform public.review_card_claim(v_claim, true);

  if (select user_id from public.section_players where id = v_unclaimed) <> current_setting('t.newbie')::uuid then
    raise exception 'Carta deveria pertencer ao novato após aprovação.';
  end if;
  if (select status from public.card_claims where id = v_claim) <> 'APPROVED' then
    raise exception 'Pedido deveria estar aprovado.';
  end if;
  if not exists (select 1 from public.event_attendance where player_id = v_unclaimed and status = 'CONFIRMED') then
    raise exception 'Presença da carta deveria continuar ligada.';
  end if;

  -- Carta agora tem dono: segundo não consegue pedir
  perform set_config('request.jwt.claim.sub', current_setting('t.second'), true);
  v_failed := false;
  begin
    perform public.claim_section_card(v_unclaimed);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Carta já reivindicada não deveria aceitar pedidos.'; end if;
end;
$$;

rollback;
