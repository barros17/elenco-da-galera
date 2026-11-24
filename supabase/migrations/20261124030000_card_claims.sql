-- Reivindicação de carta: quem entra na seção pode dizer "essa carta sou eu" para uma
-- carta criada pelo admin sem dono. O admin aprova e a carta passa a ser do usuário.

create table public.card_claims (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections (id) on delete cascade,
  player_id uuid not null references public.section_players (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELED')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz
);

create unique index card_claims_one_pending_per_user_idx
  on public.card_claims (section_id, user_id) where status = 'PENDING';
create unique index card_claims_one_pending_per_card_idx
  on public.card_claims (player_id) where status = 'PENDING';

alter table public.card_claims enable row level security;
revoke all on public.card_claims from public, anon, authenticated;
grant select on public.card_claims to authenticated;

create policy "Users and admins can view card claims"
  on public.card_claims for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_section_admin(section_id)));

-- Guard: user_id só muda de nulo para um usuário dentro de review_card_claim, e
-- is_monthly só é definido pelo admin (set_player_monthly), inclusive na criação da carta.
create or replace function public.section_players_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.is_monthly and coalesce(current_setting('app.player_monthly', true), '') <> 'on' then
      raise exception 'Somente o administrador pode marcar mensalistas.';
    end if;
    return new;
  end if;
  if new.section_id <> old.section_id then
    raise exception 'Não é possível mover a carta para outra seção ou participante.';
  end if;
  if new.user_id is distinct from old.user_id
     and not (
       old.user_id is null and new.user_id is not null
       and coalesce(current_setting('app.card_claim', true), '') = 'on'
     ) then
    raise exception 'Não é possível mover a carta para outra seção ou participante.';
  end if;
  if new.is_monthly is distinct from old.is_monthly
     and coalesce(current_setting('app.player_monthly', true), '') <> 'on' then
    raise exception 'Somente o administrador pode marcar mensalistas.';
  end if;
  return new;
end;
$$;

create trigger section_players_guard_insert
  before insert on public.section_players
  for each row execute function public.section_players_guard();

create or replace function public.list_unclaimed_section_cards(p_section_id uuid)
returns table (id uuid, name text, "position" text, overall integer, photo_url text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_section_member(p_section_id) then
    raise exception 'Você não participa desta seção.' using errcode = '42501';
  end if;
  return query
    select sp.id, sp.name, sp.position, sp.overall, sp.photo_url
    from public.section_players sp
    where sp.section_id = p_section_id and sp.user_id is null
    order by sp.name;
end;
$$;
revoke all on function public.list_unclaimed_section_cards(uuid) from public, anon;
grant execute on function public.list_unclaimed_section_cards(uuid) to authenticated;

create or replace function public.claim_section_card(p_player_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_section uuid;
  v_owner uuid;
  v_claim uuid;
begin
  select section_id, user_id into v_section, v_owner from public.section_players where id = p_player_id;
  if not found then raise exception 'Carta não encontrada.'; end if;
  if auth.uid() is null or not public.is_section_member(v_section) then
    raise exception 'Você não participa desta seção.' using errcode = '42501';
  end if;
  if v_owner is not null then
    raise exception 'Esta carta já pertence a outro participante.';
  end if;
  if exists (select 1 from public.section_players where section_id = v_section and user_id = auth.uid()) then
    raise exception 'Você já tem uma carta nesta seção.';
  end if;
  if exists (select 1 from public.card_claims where player_id = p_player_id and status = 'PENDING') then
    raise exception 'Esta carta já tem um pedido aguardando o admin.';
  end if;
  if exists (select 1 from public.card_claims where section_id = v_section and user_id = auth.uid() and status = 'PENDING') then
    raise exception 'Você já tem um pedido aguardando o admin.';
  end if;
  insert into public.card_claims (section_id, player_id, user_id)
  values (v_section, p_player_id, auth.uid())
  returning id into v_claim;
  return v_claim;
end;
$$;
revoke all on function public.claim_section_card(uuid) from public, anon;
grant execute on function public.claim_section_card(uuid) to authenticated;

create or replace function public.cancel_card_claim(p_claim_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.card_claims
  set status = 'CANCELED', reviewed_at = now()
  where id = p_claim_id and user_id = auth.uid() and status = 'PENDING';
  if not found then raise exception 'Pedido não encontrado.'; end if;
end;
$$;
revoke all on function public.cancel_card_claim(uuid) from public, anon;
grant execute on function public.cancel_card_claim(uuid) to authenticated;

create or replace function public.review_card_claim(p_claim_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_claim public.card_claims%rowtype;
begin
  select * into v_claim from public.card_claims where id = p_claim_id;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if auth.uid() is null or not public.is_section_admin(v_claim.section_id) then
    raise exception 'Somente o administrador pode aprovar pedidos de carta.' using errcode = '42501';
  end if;
  if v_claim.status <> 'PENDING' then raise exception 'Este pedido já foi respondido.'; end if;

  if not coalesce(p_approve, false) then
    update public.card_claims set status = 'REJECTED', reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_claim_id;
    return;
  end if;

  if not exists (select 1 from public.section_members
                     where section_id = v_claim.section_id and user_id = v_claim.user_id) then
    raise exception 'O participante saiu da seção.';
  end if;
  if exists (select 1 from public.section_players
             where section_id = v_claim.section_id and user_id = v_claim.user_id) then
    raise exception 'O participante já tem uma carta nesta seção.';
  end if;
  if exists (select 1 from public.section_players where id = v_claim.player_id and user_id is not null) then
    raise exception 'Esta carta já pertence a outro participante.';
  end if;

  perform set_config('app.card_claim', 'on', true);
  update public.section_players set user_id = v_claim.user_id where id = v_claim.player_id;
  perform set_config('app.card_claim', '', true);

  update public.card_claims set status = 'APPROVED', reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_claim_id;
  update public.card_claims set status = 'REJECTED', reviewed_by = auth.uid(), reviewed_at = now()
  where player_id = v_claim.player_id and status = 'PENDING';
end;
$$;
revoke all on function public.review_card_claim(uuid, boolean) from public, anon;
grant execute on function public.review_card_claim(uuid, boolean) to authenticated;

-- Pedidos pendentes da seção com o nome da conta de quem pediu (o membro ainda não tem carta).
create or replace function public.list_section_card_claims(p_section_id uuid)
returns table (
  id uuid,
  player_id uuid,
  user_id uuid,
  created_at timestamptz,
  requester_name text,
  player_name text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_section_admin(p_section_id) then
    raise exception 'Somente o administrador pode ver os pedidos de carta.' using errcode = '42501';
  end if;
  return query
    select c.id, c.player_id, c.user_id, c.created_at,
      coalesce(
        nullif(u.raw_user_meta_data ->> 'full_name', ''),
        nullif(u.raw_user_meta_data ->> 'name', ''),
        u.email,
        'Participante'
      )::text,
      sp.name
    from public.card_claims c
    join auth.users u on u.id = c.user_id
    join public.section_players sp on sp.id = c.player_id
    where c.section_id = p_section_id and c.status = 'PENDING'
    order by c.created_at;
end;
$$;
revoke all on function public.list_section_card_claims(uuid) from public, anon;
grant execute on function public.list_section_card_claims(uuid) to authenticated;
