-- A função de trigger de public.profiles (20261124050000) ficou com EXECUTE
-- para PUBLIC. Nenhuma função do schema public pode ser executável por
-- PUBLIC ou anon (ver 20261106050000_secure_event_read_access.sql); o
-- trigger continua funcionando, porque não depende desse privilégio.

revoke all on function public.profiles_touch_updated_at() from public, anon;
