-- Corrige as policies do bucket player-photos (leitura e escrita).
--
-- Dentro do "exists (select ... from public.section_players sp ...)" o nome de
-- coluna "name" sem qualificação era resolvido como section_players.name (o
-- nome do jogador), e na policy de leitura como sections.name, e não como
-- storage.objects.name (o caminho do arquivo). Assim nenhum caminho
-- {section_id}/{player_id}.{ext} casava e a RLS negava ler e enviar fotos de
-- carta. Aqui todas as referências ao caminho usam objects.name.

drop policy if exists "Section members can read player photos" on storage.objects;
create policy "Section members can read player photos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'player-photos'
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
    and exists (
      select 1
      from public.sections s
      where s.id::text = split_part(objects.name, '/', 1)
        and (select public.is_section_member(s.id))
    )
  );

drop policy if exists "Players and admins can upload player photos" on storage.objects;
create policy "Players and admins can upload player photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'player-photos'
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
    and exists (
      select 1
      from public.section_players sp
      where sp.id::text = split_part(split_part(objects.name, '/', 2), '.', 1)
        and sp.section_id::text = split_part(objects.name, '/', 1)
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
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
    and exists (
      select 1
      from public.section_players sp
      where sp.id::text = split_part(split_part(objects.name, '/', 2), '.', 1)
        and sp.section_id::text = split_part(objects.name, '/', 1)
        and (
          sp.user_id = (select auth.uid())
          or (select public.is_section_admin(sp.section_id))
        )
    )
  )
  with check (
    bucket_id = 'player-photos'
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
    and exists (
      select 1
      from public.section_players sp
      where sp.id::text = split_part(split_part(objects.name, '/', 2), '.', 1)
        and sp.section_id::text = split_part(objects.name, '/', 1)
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
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
    and exists (
      select 1
      from public.section_players sp
      where sp.id::text = split_part(split_part(objects.name, '/', 2), '.', 1)
        and sp.section_id::text = split_part(objects.name, '/', 1)
        and (
          sp.user_id = (select auth.uid())
          or (select public.is_section_admin(sp.section_id))
        )
    )
  );
