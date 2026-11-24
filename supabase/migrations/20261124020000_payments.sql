-- Pagamentos: cobrança por jogo (avulsos) e mensalidade (mensalistas), com validação em
-- duas etapas (jogador pede, admin aceita/recusa). Só quem está pago entra no sorteio de
-- jogos cobrados. Toda escrita passa por RPC ou trigger.

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections (id) on delete cascade,
  player_id uuid not null references public.section_players (id) on delete cascade,
  kind text not null check (kind in ('game', 'monthly')),
  event_id uuid references public.events (id) on delete cascade,
  reference_month date,
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'PENDING' check (status in ('PENDING', 'REQUESTED', 'PAID', 'WAIVED')),
  requested_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 140),
  created_at timestamptz not null default now(),
  constraint payments_kind_reference_check check (
    (kind = 'game' and event_id is not null and reference_month is null)
    or (kind = 'monthly' and event_id is null and reference_month is not null
        and reference_month = date_trunc('month', reference_month)::date)
  )
);

create unique index payments_game_unique_idx on public.payments (event_id, player_id) where kind = 'game';
create unique index payments_monthly_unique_idx on public.payments (player_id, reference_month) where kind = 'monthly';
create index payments_section_status_idx on public.payments (section_id, status);

alter table public.payments enable row level security;
revoke all on public.payments from public, anon, authenticated;
grant select on public.payments to authenticated;

create policy "Section members can view payments"
  on public.payments for select
  to authenticated
  using ((select public.is_section_member(section_id)));

-- Mês de referência de um jogo (fuso do Brasil).
create or replace function public.payment_month_of(p_at timestamptz)
returns date
language sql
immutable
set search_path = public, pg_temp
as $$
  select date_trunc('month', p_at at time zone 'America/Sao_Paulo')::date;
$$;
revoke all on function public.payment_month_of(timestamptz) from public, anon;
grant execute on function public.payment_month_of(timestamptz) to authenticated;

-- Regra única de pagamento para o sorteio (roda com as permissões de quem chama).
create or replace function public.player_paid_for_event(p_event_id uuid, p_player_id uuid)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select case
    when not e.is_charged then true
    else exists (
      select 1 from public.payments p
      where p.kind = 'game' and p.event_id = e.id and p.player_id = p_player_id
        and p.status in ('PAID', 'WAIVED')
    ) or exists (
      select 1
      from public.section_players sp
      join public.payments p on p.player_id = sp.id
      where sp.id = p_player_id and sp.is_monthly
        and p.kind = 'monthly' and p.reference_month = public.payment_month_of(e.starts_at)
        and p.status in ('PAID', 'WAIVED')
    )
  end
  from public.events e
  where e.id = p_event_id;
$$;
revoke all on function public.player_paid_for_event(uuid, uuid) from public, anon;
grant execute on function public.player_paid_for_event(uuid, uuid) to authenticated;

-- Reconcilia as cobranças de jogo de um evento com a lista de confirmados.
create or replace function public.sync_event_game_payments(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.events%rowtype;
begin
  select * into v_event from public.events where id = p_event_id;
  if not found then return; end if;

  if v_event.status <> 'scheduled' or not v_event.is_charged then
    delete from public.payments
    where event_id = p_event_id and kind = 'game' and status in ('PENDING', 'REQUESTED');
    return;
  end if;

  delete from public.payments p
  where p.event_id = p_event_id and p.kind = 'game' and p.status = 'PENDING'
    and not exists (
      select 1
      from public.event_attendance ea
      join public.section_players sp on sp.id = ea.player_id
      where ea.event_id = p_event_id and ea.player_id = p.player_id
        and ea.status = 'CONFIRMED' and not sp.is_monthly
    );

  insert into public.payments (section_id, player_id, kind, event_id, amount_cents)
  select v_event.section_id, ea.player_id, 'game', p_event_id, v_event.game_fee_cents
  from public.event_attendance ea
  join public.section_players sp on sp.id = ea.player_id
  where ea.event_id = p_event_id and ea.status = 'CONFIRMED' and not sp.is_monthly
  on conflict (event_id, player_id) where kind = 'game' do nothing;

  update public.payments
  set amount_cents = v_event.game_fee_cents
  where event_id = p_event_id and kind = 'game' and status = 'PENDING'
    and amount_cents <> v_event.game_fee_cents;
end;
$$;
revoke all on function public.sync_event_game_payments(uuid) from public, anon, authenticated;

create or replace function public.event_attendance_sync_payments()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;
  perform public.sync_event_game_payments(coalesce(new.event_id, old.event_id));
  return null;
end;
$$;
revoke all on function public.event_attendance_sync_payments() from public, anon, authenticated;

create trigger event_attendance_sync_payments
  after insert or update or delete on public.event_attendance
  for each row execute function public.event_attendance_sync_payments();

create or replace function public.events_sync_payments()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.sync_event_game_payments(new.id);
  return null;
end;
$$;
revoke all on function public.events_sync_payments() from public, anon, authenticated;

create trigger events_sync_payments
  after update of is_charged, game_fee_cents, status on public.events
  for each row execute function public.events_sync_payments();

create or replace function public.section_players_sync_payments()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
begin
  if new.is_monthly is not distinct from old.is_monthly then return null; end if;
  for v_event_id in
    select ea.event_id
    from public.event_attendance ea
    join public.events e on e.id = ea.event_id
    where ea.player_id = new.id and e.status = 'scheduled' and e.starts_at >= now()
  loop
    perform public.sync_event_game_payments(v_event_id);
  end loop;
  return null;
end;
$$;
revoke all on function public.section_players_sync_payments() from public, anon, authenticated;

create trigger section_players_sync_payments
  after update of is_monthly on public.section_players
  for each row execute function public.section_players_sync_payments();

-- RPCs --------------------------------------------------------------------------------

create or replace function public.request_payment_validation(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text;
  v_owner uuid;
begin
  select p.status, sp.user_id into v_status, v_owner
  from public.payments p join public.section_players sp on sp.id = p.player_id
  where p.id = p_payment_id;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if auth.uid() is null or v_owner is distinct from auth.uid() then
    raise exception 'Você só pode pedir validação das suas cobranças.' using errcode = '42501';
  end if;
  if v_status <> 'PENDING' then
    raise exception 'Esta cobrança não está pendente.';
  end if;
  update public.payments
  set status = 'REQUESTED', requested_at = now(), rejection_reason = null
  where id = p_payment_id;
end;
$$;
revoke all on function public.request_payment_validation(uuid) from public, anon;
grant execute on function public.request_payment_validation(uuid) to authenticated;

create or replace function public.review_payment(p_payment_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_section uuid;
  v_status text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select section_id, status into v_section, v_status from public.payments where id = p_payment_id;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if auth.uid() is null or not public.is_section_admin(v_section) then
    raise exception 'Somente o administrador pode validar pagamentos.' using errcode = '42501';
  end if;
  if v_status <> 'REQUESTED' then
    raise exception 'Esta cobrança não está aguardando validação.';
  end if;
  if v_reason is not null and char_length(v_reason) > 140 then
    raise exception 'O motivo deve ter até 140 caracteres.';
  end if;
  if coalesce(p_approve, false) then
    update public.payments
    set status = 'PAID', reviewed_at = now(), reviewed_by = auth.uid(), rejection_reason = null
    where id = p_payment_id;
  else
    update public.payments
    set status = 'PENDING', reviewed_at = now(), reviewed_by = auth.uid(), rejection_reason = v_reason
    where id = p_payment_id;
  end if;
end;
$$;
revoke all on function public.review_payment(uuid, boolean, text) from public, anon;
grant execute on function public.review_payment(uuid, boolean, text) to authenticated;

create or replace function public.admin_set_payment_status(p_payment_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_section uuid;
begin
  select section_id into v_section from public.payments where id = p_payment_id;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if auth.uid() is null or not public.is_section_admin(v_section) then
    raise exception 'Somente o administrador pode alterar pagamentos.' using errcode = '42501';
  end if;
  if p_status not in ('PAID', 'WAIVED', 'PENDING') then
    raise exception 'Status de pagamento inválido.';
  end if;
  update public.payments
  set status = p_status,
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      rejection_reason = null,
      requested_at = case when p_status = 'PENDING' then null else requested_at end
  where id = p_payment_id;
end;
$$;
revoke all on function public.admin_set_payment_status(uuid, text) from public, anon;
grant execute on function public.admin_set_payment_status(uuid, text) to authenticated;

create or replace function public.generate_monthly_payments(p_section_id uuid, p_month date)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_fee integer;
  v_month date := date_trunc('month', p_month)::date;
  v_count integer;
begin
  if auth.uid() is null or not public.is_section_admin(p_section_id) then
    raise exception 'Somente o administrador pode gerar mensalidades.' using errcode = '42501';
  end if;
  if p_month is null then raise exception 'Informe o mês.'; end if;
  select monthly_fee_cents into v_fee from public.sections where id = p_section_id;
  if coalesce(v_fee, 0) <= 0 then
    raise exception 'Configure o valor da mensalidade antes de gerar as cobranças.';
  end if;
  insert into public.payments (section_id, player_id, kind, reference_month, amount_cents)
  select p_section_id, sp.id, 'monthly', v_month, v_fee
  from public.section_players sp
  where sp.section_id = p_section_id and sp.is_monthly
  on conflict (player_id, reference_month) where kind = 'monthly' do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.generate_monthly_payments(uuid, date) from public, anon;
grant execute on function public.generate_monthly_payments(uuid, date) to authenticated;

create or replace function public.get_event_draw_eligible(p_event_id uuid)
returns setof uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_section uuid;
begin
  select section_id into v_section from public.events where id = p_event_id;
  if not found then raise exception 'Jogo não encontrado.'; end if;
  if auth.uid() is null or not public.is_section_member(v_section) then
    raise exception 'Você não participa desta seção.' using errcode = '42501';
  end if;
  return query
    select ea.player_id
    from public.event_attendance ea
    where ea.event_id = p_event_id and ea.status = 'CONFIRMED'
      and public.player_paid_for_event(p_event_id, ea.player_id)
    order by ea.waitlist_position asc nulls last, ea.responded_at asc nulls last, ea.id;
end;
$$;
revoke all on function public.get_event_draw_eligible(uuid) from public, anon;
grant execute on function public.get_event_draw_eligible(uuid) to authenticated;

drop view if exists public.event_draw_eligible;
create view public.event_draw_eligible with (security_invoker = true) as
select ea.event_id, ea.player_id, ea.status, ea.waitlist_position, ea.responded_at
from public.event_attendance ea
where ea.status = 'CONFIRMED'
  and public.player_paid_for_event(ea.event_id, ea.player_id);
revoke all on public.event_draw_eligible from public, anon;
grant select on public.event_draw_eligible to authenticated;

create or replace function public.get_month_summary(p_section_id uuid, p_month date)
returns table (
  paid_cents bigint,
  waived_count integer,
  pending_count integer,
  requested_count integer,
  court_rent_cents integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
begin
  if auth.uid() is null or not public.is_section_admin(p_section_id) then
    raise exception 'Somente o administrador pode ver o resumo financeiro.' using errcode = '42501';
  end if;
  return query
    with month_payments as (
      select p.*
      from public.payments p
      left join public.events e on e.id = p.event_id
      where p.section_id = p_section_id
        and (
          (p.kind = 'monthly' and p.reference_month = v_month)
          or (p.kind = 'game' and public.payment_month_of(e.starts_at) = v_month)
        )
    )
    select
      coalesce(sum(mp.amount_cents) filter (where mp.status = 'PAID'), 0)::bigint,
      (count(*) filter (where mp.status = 'WAIVED'))::integer,
      (count(*) filter (where mp.status = 'PENDING'))::integer,
      (count(*) filter (where mp.status = 'REQUESTED'))::integer,
      (select s.court_rent_cents from public.sections s where s.id = p_section_id)
    from month_payments mp;
end;
$$;
revoke all on function public.get_month_summary(uuid, date) from public, anon;
grant execute on function public.get_month_summary(uuid, date) to authenticated;
