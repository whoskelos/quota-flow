-- Permite a la app saber si la cuenta que ha iniciado sesión puede usarla.
-- `budget_members` no es accesible desde la API, así que se expone solo esta consulta:
-- devuelve true/false para el propio usuario y no revela nada de otras cuentas.
-- Es `security invoker` (sin privilegios extra) y solo la puede ejecutar `authenticated`.
create function public.is_budget_member()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.is_budget_member();
$$;
revoke all on function public.is_budget_member() from public, anon, authenticated;
grant execute on function public.is_budget_member() to authenticated;
