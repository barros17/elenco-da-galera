-- Corrige as policies de escrita do bucket player-photos.
--
-- Em 20261106070000 o segundo UUID da regex de insert/update/delete tinha só
-- quatro grupos (8-4-4-12), então nenhum caminho real
-- {section_id}/{player_id}.{ext} casava e o upload da foto da carta era
-- sempre negado pela RLS. A policy de select e src/lib/player-photo-utils.ts
-- já usavam o UUID completo; aqui as três policies de escrita passam a usar
-- o mesmo padrão.

drop policy if exists "Players and admins can upload player photos" on storage.objects;
create policy "Players and admins can upload player photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'player-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
    and exists (
      select 1
      from public.section_players sp
      where sp.id::text = split_part(split_part(name, '/', 2), '.', 1)
        and sp.section_id::text = split_part(name, '/', 1)
        and (
          sp.user_id = (select auth.uid())
          or (select public.is_section_admin(sp.section_id))
        )
    )
  );

drop policy if exists "Players and admins can replace player photos" on storage.objects;
create policy "Players and admins can replace player photos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'player-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
    and exists (
      select 1
      from public.section_players sp
      where sp.id::text = split_part(split_part(name, '/', 2), '.', 1)
        and sp.section_id::text = split_part(name, '/', 1)
        and (
          sp.user_id = (select auth.uid())
          or (select public.is_section_admin(sp.section_id))
        )
    )
  )
  with check (
    bucket_id = 'player-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
    and exists (
      select 1
      from public.section_players sp
      where sp.id::text = split_part(split_part(name, '/', 2), '.', 1)
        and sp.section_id::text = split_part(name, '/', 1)
        and (
          sp.user_id = (select auth.uid())
          or (select public.is_section_admin(sp.section_id))
        )
    )
  );

drop policy if exists "Players and admins can delete player photos" on storage.objects;
create policy "Players and admins can delete player photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'player-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
    and exists (
      select 1
      from public.section_players sp
      where sp.id::text = split_part(split_part(name, '/', 2), '.', 1)
        and sp.section_id::text = split_part(name, '/', 1)
        and (
          sp.user_id = (select auth.uid())
          or (select public.is_section_admin(sp.section_id))
        )
    )
  );
