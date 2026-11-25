begin;

do $$
declare
  me_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, aud, role, email, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select id, 'authenticated', 'authenticated', id::text || '@profiles-test.invalid', now(), now(), '{}', '{}'
  from unnest(array[me_id, other_id]) as id;
  insert into public.profiles (user_id, avatar_path)
  values (other_id, 'avatars/' || other_id::text || '/' || gen_random_uuid()::text || '.png');
  perform set_config('t.me', me_id::text, true);
  perform set_config('t.other', other_id::text, true);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  v_me uuid := current_setting('t.me')::uuid;
  v_other uuid := current_setting('t.other')::uuid;
  v_failed boolean;
  v_count integer;
begin
  perform set_config('request.jwt.claim.sub', v_me::text, true);

  -- Cria e lê o próprio perfil
  insert into public.profiles (user_id, avatar_path)
  values (v_me, 'avatars/' || v_me::text || '/' || gen_random_uuid()::text || '.jpg');
  select count(*) into v_count from public.profiles;
  if v_count <> 1 then raise exception 'Deveria ver só o próprio perfil, viu %', v_count; end if;

  -- Não cria perfil de outra pessoa
  v_failed := false;
  begin
    insert into public.profiles (user_id) values (gen_random_uuid());
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Não deveria criar perfil alheio.'; end if;

  -- Não altera perfil de outra pessoa (RLS filtra a linha)
  update public.profiles set avatar_path = null where user_id = v_other;
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'Não deveria alterar perfil alheio.'; end if;

  -- Caminho precisa ser da própria pasta
  v_failed := false;
  begin
    update public.profiles
    set avatar_path = 'avatars/' || v_other::text || '/' || gen_random_uuid()::text || '.png'
    where user_id = v_me;
  exception when undefined_function or undefined_column then raise; when others then v_failed := true;
  end;
  if not v_failed then raise exception 'Caminho do avatar deveria ser da própria pasta.'; end if;

  -- Remove a foto
  update public.profiles set avatar_path = null where user_id = v_me;
  if (select avatar_path from public.profiles where user_id = v_me) is not null then
    raise exception 'Remover foto não funcionou.';
  end if;
end;
$$;

rollback;
