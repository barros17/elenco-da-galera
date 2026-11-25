-- Jogador desfaz o "Já paguei": a cobrança volta de REQUESTED para PENDING.
-- Só o dono da carta e só enquanto aguarda validação; cobrança já validada (PAID)
-- só o admin reabre, por admin_set_payment_status.

create or replace function public.cancel_payment_request(p_payment_id uuid)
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
  where p.id = p_payment_id
  for update of p;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if auth.uid() is null or v_owner is distinct from auth.uid() then
    raise exception 'Você só pode desfazer pedidos das suas cobranças.' using errcode = '42501';
  end if;
  if v_status <> 'REQUESTED' then
    raise exception 'Esta cobrança não está aguardando validação.';
  end if;
  update public.payments
  set status = 'PENDING', requested_at = null
  where id = p_payment_id;
end;
$$;
revoke all on function public.cancel_payment_request(uuid) from public, anon;
grant execute on function public.cancel_payment_request(uuid) to authenticated;
