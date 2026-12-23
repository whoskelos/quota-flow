-- Presupuestos borrados: ni el contenido ni la fila se conservan para siempre.
--
-- 1) Las filas ya marcadas como borradas (de antes de que la app vaciara su contenido)
--    pierden los datos. No se tocan los presupuestos que no están borrados.
update public.budgets set data = '{}' where deleted_at is not null and data <> '{}';

-- 2) Cada día se eliminan del todo las filas borradas hace más de 30 días.
--    Una fila borrada se conserva ese tiempo para que un dispositivo que estuvo sin
--    conexión no la reviva al volver; pasado el plazo, ya no hace falta.
--    Las funciones de este esquema no son accesibles desde la API.
create function private.purge_deleted_budgets()
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.budgets where deleted_at < now() - interval '30 days';
$$;
revoke all on function private.purge_deleted_budgets() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule(
  'purge-deleted-budgets',
  '15 3 * * *',
  $$select private.purge_deleted_budgets()$$
);
