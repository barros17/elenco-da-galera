begin;

do $$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  outsider_id uuid := gen_random_uuid();
  v_section_id uuid;
  v_outsider_section uuid;
  v_member_player uuid;
begin
  insert into auth.users (id, aud, role, email, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  values
    (admin_id, 'authenticated', 'authenticated', admin_id::text || '@finance-test.invalid', now(), now(), '{}', '{}'),
    (member_id, 'authenticated', 'authenticated', member_id::text || '@finance-test.invalid', now(), now(), '{}', '{}'),
    (outsider_id, 'authenticated', 'authenticated', outsider_id::text || '@finance-test.invalid', now(), now(), '{}', '{}');

  insert into public.sections (name, created_by) values ('Seção financeira', admin_id) returning id into v_section_id;
  insert into public.section_members (section_id, user_id) values (v_section_id, admin_id), (v_section_id, member_id);
  insert into public.sections (name, created_by) values ('Outra seção', outsider_id) returning id into v_outsider_section;
  insert into public.section_members (section_id, user_id) values (v_outsider_section, outsider_id);

  insert into public.section_players (section_id, user_id, name, position, skills, created_by)
  values (v_section_id, member_id, 'Membro', 'ATA', '{}', member_id)
  returning id into v_member_player;

  perform set_config('test_finance.admin_id', admin_id::text, true);
  perform set_config('test_finance.member_id', member_id::text, true);
  perform set_config('test_finance.outsider_id', outsider_id::text, true);
  perform set_config('test_finance.section_id', v_section_id::text, true);
  perform set_config('test_finance.member_player', v_member_player::text, true);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  v_section uuid := current_setting('test_finance.section_id')::uuid;
  v_player uuid := current_setting('test_finance.member_player')::uuid;
  v_failed boolean;
  v_row record;
  v_event uuid;
begin
  -- Membro comum não altera o financeiro
  perform set_config('request.jwt.claim.sub', current_setting('test_finance.member_id'), true);
  v_failed := false;
  begin
    perform public.update_section_finance(v_section, '+5511999998888', 'Admin', 'Sao Paulo', 30000, 8000, 2000);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria alterar o financeiro.'; end if;

  -- Membro não marca mensalista
  v_failed := false;
  begin
    perform public.set_player_monthly(v_player, true);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria marcar mensalista.'; end if;

  -- Membro não altera is_monthly direto na própria carta
  v_failed := false;
  begin
    update public.section_players set is_monthly = true where id = v_player;
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria alterar is_monthly direto.'; end if;

  -- Membro não cria carta já como mensalista
  delete from public.section_players where id = v_player;
  v_failed := false;
  begin
    insert into public.section_players (section_id, user_id, name, position, skills, created_by, is_monthly)
    values (v_section, current_setting('test_finance.member_id')::uuid, 'Membro', 'ATA', '{}',
            current_setting('test_finance.member_id')::uuid, true);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria criar carta como mensalista.'; end if;
  insert into public.section_players (section_id, user_id, name, position, skills, created_by)
  values (v_section, current_setting('test_finance.member_id')::uuid, 'Membro', 'ATA', '{}',
          current_setting('test_finance.member_id')::uuid)
  returning id into v_player;

  -- Admin com chave inválida
  perform set_config('request.jwt.claim.sub', current_setting('test_finance.admin_id'), true);
  v_failed := false;
  begin
    perform public.update_section_finance(v_section, '123', 'Admin', 'Sao Paulo', 30000, 8000, 2000);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Chave Pix inválida deveria ser recusada.'; end if;

  -- Valor negativo
  v_failed := false;
  begin
    perform public.update_section_finance(v_section, '+5511999998888', 'Admin', 'Sao Paulo', -1, 8000, 2000);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Valor negativo deveria ser recusado.'; end if;

  -- Admin com dados válidos
  perform public.update_section_finance(v_section, '+5511999998888', 'Admin', 'Sao Paulo', 30000, 8000, 2000);
  select * into v_row from public.get_section_finance(v_section);
  if v_row.pix_key <> '+5511999998888' or v_row.court_rent_cents <> 30000
     or v_row.monthly_fee_cents <> 8000 or v_row.default_game_fee_cents <> 2000
     or v_row.pix_receiver_name <> 'Admin' or v_row.pix_city <> 'Sao Paulo' then
    raise exception 'Financeiro salvo incorretamente: %', row_to_json(v_row);
  end if;

  -- Admin marca mensalista
  perform public.set_player_monthly(v_player, true);
  if not (select is_monthly from public.section_players where id = v_player) then
    raise exception 'Mensalista não foi marcado.';
  end if;

  -- Jogo cobrado sem valor é recusado
  v_failed := false;
  begin
    perform public.create_section_event(v_section, 'Jogo', now() + interval '1 day', now() + interval '1 day 1 hour',
      'futsal', null, null, null, null, null, null, true, null);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Jogo cobrado sem valor deveria ser recusado.'; end if;

  v_event := public.create_section_event(v_section, 'Jogo', now() + interval '1 day', now() + interval '1 day 1 hour',
    'futsal', null, null, null, null, null, null, true, 1500);
  if not exists (select 1 from public.events where id = v_event and is_charged and game_fee_cents = 1500) then
    raise exception 'Jogo cobrado não foi salvo.';
  end if;

  perform public.update_section_event(v_event, 'Jogo', now() + interval '1 day', now() + interval '1 day 1 hour',
    'futsal', null, null, null, null, null, null, false, null);
  if not exists (select 1 from public.events where id = v_event and not is_charged) then
    raise exception 'Cobrança do jogo não foi desligada.';
  end if;

  -- Não-membro não lê o financeiro
  perform set_config('request.jwt.claim.sub', current_setting('test_finance.outsider_id'), true);
  v_failed := false;
  begin
    perform * from public.get_section_finance(v_section);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Não-membro não deveria ler o financeiro.'; end if;
end;
$$;

rollback;
