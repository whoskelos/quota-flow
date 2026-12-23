-- Presupuestos de quota-flow: tablas, permisos, RLS y guardas.
-- No toca las tablas ni funciones de reseñas (reviews, review_submission_attempts, submit_review).
--
-- Principios (documentación oficial de Supabase, "Row Level Security" y "Securing your API"):
--   * RLS activada en toda tabla de `public`, y permisos revocados antes de conceder.
--   * Solo el rol `authenticated`, y solo si el usuario está en `budget_members`.
--     `authenticated` por sí solo no basta: cualquier cuenta del proyecto lo es.
--   * Una política por operación, siempre con `to authenticated` y `(select ...)` alrededor
--     de las funciones auxiliares.
--   * Las funciones `security definer` viven en el esquema `private` (no expuesto en la API)
--     y fijan `search_path = ''`.

-- ---------------------------------------------------------------------------
-- Esquema privado (no está en "Exposed schemas" de la API)
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Quién puede usar la app
-- ---------------------------------------------------------------------------
create table public.budget_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.budget_members is
  'Usuarios autorizados a usar quota-flow. Sin acceso desde la API: solo se gestiona con SQL.';

alter table public.budget_members enable row level security;
-- Sin permisos ni políticas para anon/authenticated: invisible desde la API.
revoke all on table public.budget_members from public, anon, authenticated;

create function private.is_budget_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.budget_members
    where user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_budget_member() from public, anon, authenticated;
grant execute on function private.is_budget_member() to authenticated;

-- ---------------------------------------------------------------------------
-- Presupuestos
-- ---------------------------------------------------------------------------
create table public.budgets (
  -- El id lo genera el navegador (crypto.randomUUID): subir dos veces es idempotente.
  id uuid primary key,
  status text not null check (status in ('draft', 'generated')),
  data jsonb not null check (
    jsonb_typeof(data) = 'object' and pg_column_size(data) < 1048576
  ),
  generated_at timestamptz,
  -- Las fechas las pone el cliente (puede haber guardado sin conexión).
  created_at timestamptz not null,
  updated_at timestamptz not null,
  -- Borrado lógico: el cliente no puede borrar filas, solo marcarlas.
  deleted_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users (id),
  constraint budgets_generated_at_matches_status check (
    (status = 'generated') = (generated_at is not null)
  )
);
comment on table public.budgets is
  'Presupuestos de quota-flow (borradores y generados). Acceso solo para miembros de budget_members.';

create index budgets_updated_at_idx on public.budgets (updated_at desc)
  where deleted_at is null;
create index budgets_created_by_idx on public.budgets (created_by);

alter table public.budgets enable row level security;

-- Permisos mínimos. Sin `delete`: se borra con `deleted_at`.
-- `created_by` no se concede en el insert (lo rellena el valor por defecto).
revoke all on table public.budgets from public, anon, authenticated;
grant select on table public.budgets to authenticated;
grant insert (id, status, data, generated_at, created_at, updated_at, deleted_at)
  on table public.budgets to authenticated;
-- `id` y `created_at` aparecen porque un upsert los reescribe; el trigger impide cambiarlos.
grant update (id, status, data, generated_at, created_at, updated_at, deleted_at)
  on table public.budgets to authenticated;

create policy budgets_select on public.budgets
  for select to authenticated
  using ((select private.is_budget_member()));

create policy budgets_insert on public.budgets
  for insert to authenticated
  with check (
    (select private.is_budget_member())
    and created_by = (select auth.uid())
  );

create policy budgets_update on public.budgets
  for update to authenticated
  using ((select private.is_budget_member()))
  with check ((select private.is_budget_member()));

-- ---------------------------------------------------------------------------
-- Reglas de negocio en la base de datos
-- ---------------------------------------------------------------------------
create function private.budgets_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Una escritura más antigua que lo guardado (p. ej. un borrador offline) se ignora.
  if new.updated_at < old.updated_at then
    return null;
  end if;
  if new.id <> old.id
     or new.created_at <> old.created_at
     or new.created_by <> old.created_by then
    raise exception 'id, created_at y created_by no se pueden modificar'
      using errcode = 'check_violation';
  end if;
  if old.status = 'generated' and new.status = 'draft' then
    raise exception 'Un presupuesto generado no vuelve a borrador'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.budgets_guard() from public, anon, authenticated;

create trigger budgets_guard
  before update on public.budgets
  for each row execute function private.budgets_guard();

-- ---------------------------------------------------------------------------
-- Alta del usuario autorizado (se hace a mano, una vez, con su email):
--   insert into public.budget_members (user_id)
--   select id from auth.users where email = '<email>';
-- ---------------------------------------------------------------------------
