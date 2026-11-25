-- Foto de perfil da conta (avatar do header). Não altera a foto da carta.
-- O arquivo fica no bucket privado player-photos, em avatars/{user_id}/{uuid}.png|jpg,
-- e só o dono lê e escreve.

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  avatar_path text,
  updated_at timestamptz not null default now(),
  constraint profiles_avatar_path_format check (
    avatar_path is null
    or avatar_path ~ (
      '^avatars/' || user_id::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g)$'
    )
  )
);

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon;
grant select, insert, update, delete on public.profiles to authenticated;

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users create own profile" on public.profiles;
create policy "Users create own profile"
  on public.profiles for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users delete own profile" on public.profiles;
create policy "Users delete own profile"
  on public.profiles for delete
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.profiles_touch_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.profiles_touch_updated_at();

-- Storage: avatars/{user_id}/{uuid}.png|jpg, só do dono -----------------------------------

drop policy if exists "Users read own avatar" on storage.objects;
create policy "Users read own avatar"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'player-photos'
    and name ~ '^avatars/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g)$'
    and split_part(name, '/', 2) = (select auth.uid())::text
  );

drop policy if exists "Users upload own avatar" on storage.objects;
create policy "Users upload own avatar"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'player-photos'
    and name ~ '^avatars/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g)$'
    and split_part(name, '/', 2) = (select auth.uid())::text
  );

drop policy if exists "Users replace own avatar" on storage.objects;
create policy "Users replace own avatar"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'player-photos'
    and name ~ '^avatars/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g)$'
    and split_part(name, '/', 2) = (select auth.uid())::text
  )
  with check (
    bucket_id = 'player-photos'
    and name ~ '^avatars/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g)$'
    and split_part(name, '/', 2) = (select auth.uid())::text
  );

drop policy if exists "Users delete own avatar" on storage.objects;
create policy "Users delete own avatar"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'player-photos'
    and name ~ '^avatars/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g)$'
    and split_part(name, '/', 2) = (select auth.uid())::text
  );
