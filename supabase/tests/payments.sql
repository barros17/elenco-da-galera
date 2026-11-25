begin;

do $$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  monthly_id uuid := gen_random_uuid();
  v_section uuid;
  v_member_player uuid;
  v_other_player uuid;
  v_monthly_player uuid;
  v_event uuid;
begin
  insert into auth.users (id, aud, role, email, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select id, 'authenticated', 'authenticated', id::text || '@payments-test.invalid', now(), now(), '{}', '{}'
  from unnest(array[admin_id, member_id, other_id, monthly_id]) as id;

  insert into public.sections (name, created_by) values ('Seção pagamentos', admin_id) returning id into v_section;
  insert into public.section_members (section_id, user_id)
  values (v_section, admin_id), (v_section, member_id), (v_section, other_id), (v_section, monthly_id);

  insert into public.section_players (section_id, user_id, name, position, skills, created_by)
  values (v_section, member_id, 'Avulso', 'ATA', '{}', member_id) returning id into v_member_player;
  insert into public.section_players (section_id, user_id, name, position, skills, created_by)
  values (v_section, other_id, 'Outro', 'ATA', '{}', other_id) returning id into v_other_player;
  insert into public.section_players (section_id, user_id, name, position, skills, created_by)
  values (v_section, monthly_id, 'Mensalista', 'ATA', '{}', monthly_id) returning id into v_monthly_player;

  perform set_config('t.admin', admin_id::text, true);
  perform set_config('t.member', member_id::text, true);
  perform set_config('t.other', other_id::text, true);
  perform set_config('t.monthly', monthly_id::text, true);
  perform set_config('t.section', v_section::text, true);
  perform set_config('t.member_player', v_member_player::text, true);
  perform set_config('t.other_player', v_other_player::text, true);
  perform set_config('t.monthly_player', v_monthly_player::text, true);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  v_section uuid := current_setting('t.section')::uuid;
  v_member_player uuid := current_setting('t.member_player')::uuid;
  v_other_player uuid := current_setting('t.other_player')::uuid;
  v_monthly_player uuid := current_setting('t.monthly_player')::uuid;
  v_event uuid;
  v_free_event uuid;
  v_payment uuid;
  v_other_payment uuid;
  v_monthly_payment uuid;
  v_failed boolean;
  v_count integer;
  v_eligible uuid[];
  v_summary record;
  v_month date := date_trunc('month', (now() + interval '1 day') at time zone 'America/Sao_Paulo')::date;

begin
  -- Admin configura e cria jogo cobrado e jogo grátis
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  perform public.update_section_finance(v_section, '+5511999998888', 'Admin', 'Sao Paulo', 30000, 8000, 1500);
  perform public.set_player_monthly(v_monthly_player, true);
  v_event := public.create_section_event(v_section, 'Cobrado', now() + interval '1 day', now() + interval '1 day 1 hour',
    'futsal', null, null, null, null, null, null, true, 1500);
  v_free_event := public.create_section_event(v_section, 'Grátis', now() + interval '1 day', now() + interval '1 day 1 hour',
    'futsal', null, null, null, null, null, null, false, null);

  -- Nada é cobrado antes de confirmar
  if exists (select 1 from public.payments where event_id = v_event) then
    raise exception 'Não deveria haver cobrança antes de confirmar.';
  end if;

  -- Jogadores confirmam
  perform set_config('request.jwt.claim.sub', current_setting('t.member'), true);
  update public.event_attendance set status = 'CONFIRMED' where event_id = v_event and player_id = v_member_player;
  update public.event_attendance set status = 'CONFIRMED' where event_id = v_free_event and player_id = v_member_player;
  perform set_config('request.jwt.claim.sub', current_setting('t.other'), true);
  update public.event_attendance set status = 'CONFIRMED' where event_id = v_event and player_id = v_other_player;
  perform set_config('request.jwt.claim.sub', current_setting('t.monthly'), true);
  update public.event_attendance set status = 'CONFIRMED' where event_id = v_event and player_id = v_monthly_player;

  select id into v_payment from public.payments
  where event_id = v_event and player_id = v_member_player and kind = 'game' and status = 'PENDING' and amount_cents = 1500;
  if v_payment is null then raise exception 'Confirmar em jogo cobrado deveria criar cobrança PENDING de 1500.'; end if;
  select id into v_other_payment from public.payments where event_id = v_event and player_id = v_other_player;
  if exists (select 1 from public.payments where event_id = v_free_event) then
    raise exception 'Jogo grátis não deveria gerar cobrança.';
  end if;
  if exists (select 1 from public.payments where player_id = v_monthly_player and kind = 'game') then
    raise exception 'Mensalista não deveria receber cobrança de jogo.';
  end if;

  -- Jogo grátis: todos os confirmados são elegíveis
  select array_agg(x) into v_eligible from public.get_event_draw_eligible(v_free_event) as x;
  if not (v_member_player = any(v_eligible)) then raise exception 'Jogo grátis deveria liberar confirmados.'; end if;

  -- Jogador não altera pagamento direto
  perform set_config('request.jwt.claim.sub', current_setting('t.member'), true);
  v_failed := false;
  begin
    update public.payments set status = 'PAID' where id = v_payment;
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Jogador não deveria alterar pagamento direto.'; end if;

  -- Outro jogador não pede validação pela cobrança alheia
  perform set_config('request.jwt.claim.sub', current_setting('t.other'), true);
  v_failed := false;
  begin
    perform public.request_payment_validation(v_payment);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Só o dono deveria pedir validação.'; end if;

  -- Dono pede validação
  perform set_config('request.jwt.claim.sub', current_setting('t.member'), true);
  perform public.request_payment_validation(v_payment);
  if (select status from public.payments where id = v_payment) <> 'REQUESTED' then
    raise exception 'Pedido de validação não registrado.';
  end if;

  -- Outro jogador não desfaz o pedido alheio
  perform set_config('request.jwt.claim.sub', current_setting('t.other'), true);
  v_failed := false;
  begin
    perform public.cancel_payment_request(v_payment);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Só o dono deveria desfazer o pedido.'; end if;

  -- Dono desfaz o "Já paguei" e pede de novo
  perform set_config('request.jwt.claim.sub', current_setting('t.member'), true);
  perform public.cancel_payment_request(v_payment);
  if (select status || '|' || coalesce(requested_at::text, 'null') from public.payments where id = v_payment) <> 'PENDING|null' then
    raise exception 'Desfazer pedido deveria voltar para PENDING sem requested_at.';
  end if;
  v_failed := false;
  begin
    perform public.cancel_payment_request(v_payment);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Cobrança pendente não deveria ser desfeita.'; end if;
  perform public.request_payment_validation(v_payment);

  -- Membro não revisa
  v_failed := false;
  begin
    perform public.review_payment(v_payment, true, null);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria revisar pagamento.'; end if;

  -- Admin recusa com motivo
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  perform public.review_payment(v_payment, false, 'Não caiu');
  if (select status || '|' || rejection_reason from public.payments where id = v_payment) <> 'PENDING|Não caiu' then
    raise exception 'Recusa não registrada corretamente.';
  end if;

  -- Pede de novo, admin aprova
  perform set_config('request.jwt.claim.sub', current_setting('t.member'), true);
  perform public.request_payment_validation(v_payment);
  if (select rejection_reason from public.payments where id = v_payment) is not null then
    raise exception 'Novo pedido deveria limpar o motivo da recusa.';
  end if;
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  perform public.review_payment(v_payment, true, null);
  if (select status from public.payments where id = v_payment) <> 'PAID' then
    raise exception 'Aprovação não registrada.';
  end if;

  -- Jogador não desfaz cobrança já validada pelo admin
  perform set_config('request.jwt.claim.sub', current_setting('t.member'), true);
  v_failed := false;
  begin
    perform public.cancel_payment_request(v_payment);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Jogador não deveria desfazer cobrança paga.'; end if;
  if (select status from public.payments where id = v_payment) <> 'PAID' then
    raise exception 'Cobrança paga não deveria mudar.';
  end if;
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);

  -- Elegíveis: só o pago (mensalista ainda sem mensalidade, outro sem pagar)
  select coalesce(array_agg(x), '{}') into v_eligible from public.get_event_draw_eligible(v_event) as x;
  if v_eligible <> array[v_member_player] then
    raise exception 'Elegíveis incorretos: %', v_eligible;
  end if;
  select count(*) into v_count from public.event_draw_eligible where event_id = v_event;
  if v_count <> 1 then raise exception 'View de elegíveis deveria ter 1 linha, tem %', v_count; end if;

  -- Review Focus 4: mudar valor só altera PENDING
  perform public.update_section_event(v_event, 'Cobrado', now() + interval '1 day', now() + interval '1 day 1 hour',
    'futsal', null, null, null, null, null, null, true, 2000);
  if (select amount_cents from public.payments where id = v_payment) <> 1500 then
    raise exception 'Cobrança paga não deveria mudar de valor.';
  end if;
  if (select amount_cents from public.payments where id = v_other_payment) <> 2000 then
    raise exception 'Cobrança pendente deveria ir para 2000.';
  end if;

  -- Mensalidade
  v_count := public.generate_monthly_payments(v_section, v_month);
  if v_count <> 1 then raise exception 'Deveria gerar 1 mensalidade, gerou %', v_count; end if;
  v_count := public.generate_monthly_payments(v_section, v_month);
  if v_count <> 0 then raise exception 'Segunda geração deveria criar 0, criou %', v_count; end if;
  select id into v_monthly_payment from public.payments
  where player_id = v_monthly_player and kind = 'monthly' and reference_month = v_month and amount_cents = 8000;
  if v_monthly_payment is null then raise exception 'Mensalidade não criada com 8000.'; end if;
  perform public.admin_set_payment_status(v_monthly_payment, 'PAID');
  select coalesce(array_agg(x), '{}') into v_eligible from public.get_event_draw_eligible(v_event) as x;
  if not (v_monthly_player = any(v_eligible)) then
    raise exception 'Mensalista com mensalidade paga deveria ser elegível.';
  end if;

  -- Resumo do mês: 1500 (jogo pago) + 8000 (mensalidade)
  select * into v_summary from public.get_month_summary(v_section, v_month);
  if v_summary.paid_cents <> 9500 or v_summary.pending_count <> 1 or v_summary.court_rent_cents <> 30000 then
    raise exception 'Resumo incorreto: %', row_to_json(v_summary);
  end if;

  -- Review Focus 5: mensalista vira avulso → cobrança de jogo criada
  perform public.set_player_monthly(v_monthly_player, false);
  if not exists (select 1 from public.payments where player_id = v_monthly_player and kind = 'game'
                 and event_id = v_event and status = 'PENDING' and amount_cents = 2000) then
    raise exception 'Ex-mensalista confirmado deveria receber cobrança do jogo.';
  end if;
  perform public.set_player_monthly(v_monthly_player, true);
  if exists (select 1 from public.payments where player_id = v_monthly_player and kind = 'game' and status = 'PENDING') then
    raise exception 'Virar mensalista deveria remover a cobrança pendente de jogo.';
  end if;

  -- Jogo que já começou (ainda scheduled): tirar mensalista cria a cobrança
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  v_free_event := public.create_section_event(v_section, 'Começou', now() - interval '30 minutes',
    now() + interval '30 minutes', 'futsal', null, null, null, null, null, null, true, 1500);
  update public.event_attendance set status = 'CONFIRMED'
  where event_id = v_free_event and player_id = v_monthly_player;
  perform public.set_player_monthly(v_monthly_player, false);
  if not exists (select 1 from public.payments where event_id = v_free_event
                 and player_id = v_monthly_player and status = 'PENDING') then
    raise exception 'Jogo já iniciado deveria receber a cobrança do ex-mensalista.';
  end if;
  perform public.set_player_monthly(v_monthly_player, true);

  -- Review Focus 3: REQUESTED e desconfirma → cobrança mantida, fora dos elegíveis
  perform set_config('request.jwt.claim.sub', current_setting('t.other'), true);
  perform public.request_payment_validation(v_other_payment);
  update public.event_attendance set status = 'DECLINED' where event_id = v_event and player_id = v_other_player;
  if (select status from public.payments where id = v_other_payment) <> 'REQUESTED' then
    raise exception 'Cobrança REQUESTED deveria continuar após desconfirmar.';
  end if;
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  perform public.review_payment(v_other_payment, true, null);
  select coalesce(array_agg(x), '{}') into v_eligible from public.get_event_draw_eligible(v_event) as x;
  if v_other_player = any(v_eligible) then
    raise exception 'Quem desconfirmou não deveria ser elegível.';
  end if;

  -- Desconfirmar com PENDING apaga a cobrança
  perform set_config('request.jwt.claim.sub', current_setting('t.other'), true);
  update public.event_attendance set status = 'CONFIRMED' where event_id = v_event and player_id = v_other_player;
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  perform public.admin_set_payment_status(v_other_payment, 'PENDING');
  perform set_config('request.jwt.claim.sub', current_setting('t.other'), true);
  update public.event_attendance set status = 'DECLINED' where event_id = v_event and player_id = v_other_player;
  if exists (select 1 from public.payments where id = v_other_payment) then
    raise exception 'Cobrança PENDING deveria ser apagada ao desconfirmar.';
  end if;

  -- Liberar (WAIVED) torna elegível
  update public.event_attendance set status = 'CONFIRMED' where event_id = v_event and player_id = v_other_player;
  select id into v_other_payment from public.payments where event_id = v_event and player_id = v_other_player;
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  perform public.admin_set_payment_status(v_other_payment, 'WAIVED');
  select coalesce(array_agg(x), '{}') into v_eligible from public.get_event_draw_eligible(v_event) as x;
  if not (v_other_player = any(v_eligible)) then raise exception 'Liberado deveria ser elegível.'; end if;

  -- Desligar cobrança: apaga PENDING/REQUESTED, mantém PAID/WAIVED
  perform public.update_section_event(v_event, 'Cobrado', now() + interval '1 day', now() + interval '1 day 1 hour',
    'futsal', null, null, null, null, null, null, false, null);
  if not exists (select 1 from public.payments where id = v_payment and status = 'PAID') then
    raise exception 'Cobrança paga deveria ser mantida ao desligar a cobrança.';
  end if;
  if exists (select 1 from public.payments where event_id = v_event and status in ('PENDING', 'REQUESTED')) then
    raise exception 'Cobranças abertas deveriam ser apagadas ao desligar a cobrança.';
  end if;

  -- Membro não gera mensalidade nem lê resumo
  perform set_config('request.jwt.claim.sub', current_setting('t.member'), true);
  v_failed := false;
  begin
    perform public.generate_monthly_payments(v_section, v_month);
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria gerar mensalidades.'; end if;
  v_failed := false;
  begin
    perform public.admin_set_payment_status(v_payment, 'WAIVED');
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria mudar status.'; end if;

  -- Membro lê a lista de pagamentos da seção
  select count(*) into v_count from public.payments where section_id = v_section;
  if v_count = 0 then raise exception 'Membro deveria ler os pagamentos da seção.'; end if;
end;
$$;

rollback;
