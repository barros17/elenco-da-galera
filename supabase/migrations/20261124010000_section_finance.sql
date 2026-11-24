-- Financeiro da seção: chave Pix, aluguel da quadra, mensalidade e valor avulso padrão.
-- Mensalistas por carta e jogos cobrados. Toda escrita sensível passa por RPC.

alter table public.sections
  add column pix_key text,
  add column pix_receiver_name text,
  add column pix_city text,
  add column court_rent_cents integer check (court_rent_cents >= 0),
  add column monthly_fee_cents integer check (monthly_fee_cents >= 0),
  add column default_game_fee_cents integer check (default_game_fee_cents >= 0);

alter table public.section_players
  add column is_monthly boolean not null default false;

alter table public.events
  add column is_charged boolean not null default false,
  add column game_fee_cents integer,
  add constraint events_charged_fee_check check (not is_charged or game_fee_cents > 0);

create or replace function public.is_valid_pix_key(p_key text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_key is not null and (
    p_key ~ '^\d{11}$'
    or p_key ~ '^\d{14}$'
    or (char_length(p_key) <= 77 and p_key ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
    or p_key ~ '^\+55\d{10,11}$'
    or p_key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  );
$$;
revoke all on function public.is_valid_pix_key(text) from public, anon;
grant execute on function public.is_valid_pix_key(text) to authenticated;

create or replace function public.update_section_finance(
  p_section_id uuid,
  p_pix_key text,
  p_pix_receiver_name text,
  p_pix_city text,
  p_court_rent_cents integer,
  p_monthly_fee_cents integer,
  p_default_game_fee_cents integer
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text := nullif(btrim(coalesce(p_pix_key, '')), '');
  v_name text := nullif(btrim(coalesce(p_pix_receiver_name, '')), '');
  v_city text := nullif(btrim(coalesce(p_pix_city, '')), '');
begin
  if auth.uid() is null or not public.is_section_admin(p_section_id) then
    raise exception 'Somente o administrador pode alterar o financeiro da seção.' using errcode = '42501';
  end if;
  if v_key is not null then
    if not public.is_valid_pix_key(v_key) then
      raise exception 'Chave Pix inválida. Use CPF, CNPJ, e-mail, telefone (+55...) ou chave aleatória.';
    end if;
    if v_name is null or char_length(v_name) > 25 then
      raise exception 'O nome do recebedor deve ter entre 1 e 25 caracteres.';
    end if;
    if v_city is null or char_length(v_city) > 15 then
      raise exception 'A cidade deve ter entre 1 e 15 caracteres.';
    end if;
  end if;
  if coalesce(p_court_rent_cents, 0) < 0 or coalesce(p_monthly_fee_cents, 0) < 0
     or coalesce(p_default_game_fee_cents, 0) < 0 then
    raise exception 'Os valores não podem ser negativos.';
  end if;
  update public.sections set
    pix_key = v_key,
    pix_receiver_name = v_name,
    pix_city = v_city,
    court_rent_cents = p_court_rent_cents,
    monthly_fee_cents = p_monthly_fee_cents,
    default_game_fee_cents = p_default_game_fee_cents
  where id = p_section_id;
end;
$$;
revoke all on function public.update_section_finance(uuid,text,text,text,integer,integer,integer) from public, anon;
grant execute on function public.update_section_finance(uuid,text,text,text,integer,integer,integer) to authenticated;

create or replace function public.get_section_finance(p_section_id uuid)
returns table (
  pix_key text,
  pix_receiver_name text,
  pix_city text,
  court_rent_cents integer,
  monthly_fee_cents integer,
  default_game_fee_cents integer
)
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
    select s.pix_key, s.pix_receiver_name, s.pix_city, s.court_rent_cents,
           s.monthly_fee_cents, s.default_game_fee_cents
    from public.sections s where s.id = p_section_id;
end;
$$;
revoke all on function public.get_section_finance(uuid) from public, anon;
grant execute on function public.get_section_finance(uuid) to authenticated;

-- is_monthly só muda pela RPC do admin (o membro pode editar a própria carta).
create or replace function public.section_players_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.section_id <> old.section_id or new.user_id is distinct from old.user_id then
    raise exception 'Não é possível mover a carta para outra seção ou participante.';
  end if;
  if new.is_monthly is distinct from old.is_monthly
     and coalesce(current_setting('app.player_monthly', true), '') <> 'on' then
    raise exception 'Somente o administrador pode marcar mensalistas.';
  end if;
  return new;
end;
$$;

create or replace function public.set_player_monthly(p_player_id uuid, p_is_monthly boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_section_id uuid;
begin
  select section_id into v_section_id from public.section_players where id = p_player_id;
  if not found then raise exception 'Jogador não encontrado.'; end if;
  if auth.uid() is null or not public.is_section_admin(v_section_id) then
    raise exception 'Somente o administrador pode marcar mensalistas.' using errcode = '42501';
  end if;
  perform set_config('app.player_monthly', 'on', true);
  update public.section_players set is_monthly = coalesce(p_is_monthly, false) where id = p_player_id;
  perform set_config('app.player_monthly', '', true);
end;
$$;
revoke all on function public.set_player_monthly(uuid, boolean) from public, anon;
grant execute on function public.set_player_monthly(uuid, boolean) to authenticated;

drop function if exists public.create_section_event(uuid,text,timestamptz,timestamptz,text,uuid,text,text,text,numeric,numeric);
drop function if exists public.update_section_event(uuid,text,timestamptz,timestamptz,text,uuid,text,text,text,numeric,numeric);

create or replace function public.create_section_event(
  p_section_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_modality text,
  p_game_style_id uuid default null,
  p_location_name text default null,
  p_location_address text default null,
  p_location_link text default null,
  p_location_lat numeric default null,
  p_location_lng numeric default null,
  p_is_charged boolean default false,
  p_game_fee_cents integer default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
  v_players integer;
  v_gk boolean;
  v_def integer;
  v_mid integer;
  v_atk integer;
  v_style_section uuid;
  v_location_name text := nullif(btrim(coalesce(p_location_name, '')), '');
  v_location_address text := nullif(btrim(coalesce(p_location_address, '')), '');
  v_location_link text := nullif(btrim(coalesce(p_location_link, '')), '');
begin
  if auth.uid() is null or not public.is_section_admin(p_section_id) then
    raise exception 'Somente o administrador pode criar jogos para a seção.' using errcode = '42501';
  end if;
  if coalesce(p_is_charged, false) and coalesce(p_game_fee_cents, 0) <= 0 then
    raise exception 'Informe o valor do jogo cobrado.';
  end if;
  perform public.validate_event_location(v_location_name, v_location_address, v_location_link, p_location_lat, p_location_lng);
  if p_modality = 'custom' then
    if p_game_style_id is null then raise exception 'Escolha um estilo personalizado para criar este jogo.'; end if;
    select section_id, players_per_team, has_goalkeeper, defenders, midfielders, attackers
      into v_style_section, v_players, v_gk, v_def, v_mid, v_atk
    from public.game_styles where id = p_game_style_id;
    if v_style_section is distinct from p_section_id then raise exception 'O estilo não pertence a esta seção.'; end if;
  elsif p_modality = 'futsal' then
    v_players := 5; v_gk := true; v_def := 1; v_mid := 2; v_atk := 1;
  elsif p_modality = 'fut7' then
    v_players := 7; v_gk := true; v_def := 2; v_mid := 3; v_atk := 1;
  elsif p_modality = 'campo11' then
    v_players := 11; v_gk := true; v_def := 4; v_mid := 3; v_atk := 3;
  else
    raise exception 'Modalidade de jogo inválida.';
  end if;
  insert into public.events(
    section_id,title,starts_at,ends_at,modality,game_style_id,players_per_team,has_goalkeeper,
    defenders,midfielders,attackers,location_name,location_address,location_link,location_lat,location_lng,created_by,is_charged,game_fee_cents
  ) values (
    p_section_id,btrim(p_title),p_starts_at,p_ends_at,p_modality,
    case when p_modality = 'custom' then p_game_style_id else null end,
    v_players,v_gk,v_def,v_mid,v_atk,coalesce(v_location_name, ''),v_location_address,v_location_link,p_location_lat,p_location_lng,auth.uid(),
    coalesce(p_is_charged,false),case when coalesce(p_is_charged,false) then p_game_fee_cents else null end
  ) returning id into v_event_id;
  insert into public.event_attendance(event_id,player_id)
  select v_event_id,id from public.section_players where section_id=p_section_id on conflict do nothing;
  return v_event_id;
end;
$$;
revoke all on function public.create_section_event(uuid,text,timestamptz,timestamptz,text,uuid,text,text,text,numeric,numeric,boolean,integer) from public, anon;
grant execute on function public.create_section_event(uuid,text,timestamptz,timestamptz,text,uuid,text,text,text,numeric,numeric,boolean,integer) to authenticated;

create or replace function public.update_section_event(
  p_event_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_modality text,
  p_game_style_id uuid default null,
  p_location_name text default null,
  p_location_address text default null,
  p_location_link text default null,
  p_location_lat numeric default null,
  p_location_lng numeric default null,
  p_is_charged boolean default false,
  p_game_fee_cents integer default null
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_section_id uuid;
  v_status text;
  v_players integer;
  v_gk boolean;
  v_def integer;
  v_mid integer;
  v_atk integer;
  v_style_section uuid;
  v_location_name text := nullif(btrim(coalesce(p_location_name, '')), '');
  v_location_address text := nullif(btrim(coalesce(p_location_address, '')), '');
  v_location_link text := nullif(btrim(coalesce(p_location_link, '')), '');
begin
  select section_id,status into v_section_id,v_status from public.events where id=p_event_id;
  if not found then raise exception 'Jogo não encontrado.'; end if;
  if auth.uid() is null or not public.is_section_admin(v_section_id) then
    raise exception 'Somente o administrador da seção pode editar este jogo.' using errcode = '42501';
  end if;
  if v_status = 'canceled' then raise exception 'O jogo está cancelado. Reative o jogo antes de editá-lo.'; end if;
  if coalesce(p_is_charged, false) and coalesce(p_game_fee_cents, 0) <= 0 then
    raise exception 'Informe o valor do jogo cobrado.';
  end if;
  perform public.validate_event_location(v_location_name, v_location_address, v_location_link, p_location_lat, p_location_lng);
  if p_modality = 'custom' then
    if p_game_style_id is null then raise exception 'Escolha um estilo personalizado para o jogo.'; end if;
    select section_id,players_per_team,has_goalkeeper,defenders,midfielders,attackers
      into v_style_section,v_players,v_gk,v_def,v_mid,v_atk from public.game_styles where id=p_game_style_id;
    if v_style_section is distinct from v_section_id then raise exception 'O estilo não pertence à seção deste jogo.'; end if;
  elsif p_modality = 'futsal' then v_players:=5;v_gk:=true;v_def:=1;v_mid:=2;v_atk:=1;
  elsif p_modality = 'fut7' then v_players:=7;v_gk:=true;v_def:=2;v_mid:=3;v_atk:=1;
  elsif p_modality = 'campo11' then v_players:=11;v_gk:=true;v_def:=4;v_mid:=3;v_atk:=3;
  else raise exception 'Modalidade de jogo inválida.';
  end if;
  update public.events set
    title=btrim(p_title),starts_at=p_starts_at,ends_at=p_ends_at,modality=p_modality,
    game_style_id=case when p_modality='custom' then p_game_style_id else null end,
    players_per_team=v_players,has_goalkeeper=v_gk,defenders=v_def,midfielders=v_mid,attackers=v_atk,
    location_name=coalesce(v_location_name,''),location_address=v_location_address,location_link=v_location_link,
    location_lat=p_location_lat,location_lng=p_location_lng,
    is_charged=coalesce(p_is_charged,false),
    game_fee_cents=case when coalesce(p_is_charged,false) then p_game_fee_cents else null end
  where id=p_event_id;
end;
$$;
revoke all on function public.update_section_event(uuid,text,timestamptz,timestamptz,text,uuid,text,text,text,numeric,numeric,boolean,integer) from public, anon;
grant execute on function public.update_section_event(uuid,text,timestamptz,timestamptz,text,uuid,text,text,text,numeric,numeric,boolean,integer) to authenticated;

