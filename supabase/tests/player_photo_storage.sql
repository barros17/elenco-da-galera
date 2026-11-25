begin;

do $$
declare
  admin_id uuid := gen_random_uuid();
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  v_section uuid;
  v_owned uuid;
begin
  insert into auth.users (id, aud, role, email, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select id, 'authenticated', 'authenticated', id::text || '@photo-test.invalid', now(), now(), '{}', '{}'
  from unnest(array[admin_id, owner_id, other_id]) as id;

  insert into public.sections (name, created_by) values ('Seção fotos', admin_id) returning id into v_section;
  insert into public.section_members (section_id, user_id)
  values (v_section, admin_id), (v_section, owner_id), (v_section, other_id);

  insert into public.section_players (section_id, user_id, name, position, skills, created_by)
  values (v_section, owner_id, 'Dono', 'ATA', '{}', owner_id) returning id into v_owned;

  perform set_config('t.admin', admin_id::text, true);
  perform set_config('t.owner', owner_id::text, true);
  perform set_config('t.other', other_id::text, true);
  perform set_config('t.path', v_section::text || '/' || v_owned::text || '.png', true);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  v_path text := current_setting('t.path');
  v_failed boolean;
  v_count integer;
begin
  -- Caminho real {section_id}/{player_id}.png usa dois UUIDs completos.
  if v_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$' then
    raise exception 'Caminho de teste fora do formato esperado: %', v_path;
  end if;

  -- Outro membro não envia foto para carta alheia.
  perform set_config('request.jwt.claim.sub', current_setting('t.other'), true);
  v_failed := false;
  begin
    insert into storage.objects (bucket_id, name) values ('player-photos', v_path);
  exception when undefined_table or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Membro não deveria enviar foto para carta alheia.'; end if;

  -- Dono da carta envia a própria foto.
  perform set_config('request.jwt.claim.sub', current_setting('t.owner'), true);
  insert into storage.objects (bucket_id, name) values ('player-photos', v_path);

  select count(*) into v_count from storage.objects where bucket_id = 'player-photos' and name = v_path;
  if v_count <> 1 then raise exception 'Dono deveria ver a foto enviada, viu %', v_count; end if;

  -- Dono substitui a foto (upsert do client).
  update storage.objects set metadata = '{"replaced":true}'::jsonb
  where bucket_id = 'player-photos' and name = v_path;
  get diagnostics v_count = row_count;
  if v_count <> 1 then raise exception 'Dono deveria substituir a própria foto.'; end if;

  -- Outro membro não apaga a foto do dono.
  perform set_config('request.jwt.claim.sub', current_setting('t.other'), true);
  delete from storage.objects where bucket_id = 'player-photos' and name = v_path;
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'Membro não deveria apagar foto alheia.'; end if;

  -- Admin da seção apaga a foto.
  perform set_config('request.jwt.claim.sub', current_setting('t.admin'), true);
  delete from storage.objects where bucket_id = 'player-photos' and name = v_path;
  get diagnostics v_count = row_count;
  if v_count <> 1 then raise exception 'Admin deveria apagar a foto da carta.'; end if;
end;
$$;

rollback;
