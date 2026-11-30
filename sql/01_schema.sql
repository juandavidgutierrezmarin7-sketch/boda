-- ============================================================
--  ORGANIZACIÓN DE LA BODA · esquema de base de datos (Supabase)
--  Pégalo ENTERO en Supabase > SQL Editor > New query > Run.
--  Es seguro ejecutarlo en un proyecto donde ya tengas otras tablas:
--  todo lleva el prefijo "boda_" y no toca nada más.
-- ============================================================

-- ---------- Tablas ----------
create table if not exists public.boda_config (
  id int primary key default 1 check (id = 1),               -- una sola fila
  fecha_boda date not null default '2027-04-10',
  cubiertos_objetivo int not null default 384 check (cubiertos_objetivo >= 0),
  codigo text not null default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  created_at timestamptz not null default now()
);

create table if not exists public.boda_miembros (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.boda_mesas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 60),
  capacidad int not null default 10 check (capacidad between 1 and 40),
  capitan_id uuid,                                           -- FK se añade después
  orden int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.boda_invitados (
  id uuid primary key default gen_random_uuid(),
  numero int,
  nombre text not null check (char_length(nombre) between 1 and 120),
  grupo text not null default '' check (char_length(grupo) <= 60),
  asiste_ceremonia boolean not null default false,
  invitacion text not null default '' check (char_length(invitacion) <= 60),
  confirmado text not null default 'pendiente' check (confirmado in ('pendiente', 'si', 'no')),
  intolerancias text not null default '' check (char_length(intolerancias) <= 300),
  mesa_id uuid references public.boda_mesas (id) on delete set null,
  notas text not null default '' check (char_length(notas) <= 500),
  created_at timestamptz not null default now()
);

do $$
begin
  alter table public.boda_mesas
    add constraint boda_mesas_capitan_fk
    foreign key (capitan_id) references public.boda_invitados (id) on delete set null;
exception when duplicate_object then null;
end $$;

create table if not exists public.boda_tareas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) between 1 and 200),
  area text not null default 'Otros' check (char_length(area) <= 60),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'en_curso', 'hecho')),
  responsable_tipo text not null default 'nosotros' check (responsable_tipo in ('nosotros', 'delegada', 'sin_asignar')),
  responsable_nombre text not null default '' check (char_length(responsable_nombre) <= 60),
  prioridad text not null default 'media' check (prioridad in ('alta', 'media', 'baja')),
  fecha_limite date,
  notas text not null default '' check (char_length(notas) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists boda_invitados_mesa_idx on public.boda_invitados (mesa_id);

-- ---------- Funciones ----------
-- ¿El usuario que hace la petición es una de las dos personas de la boda?
create or replace function public.es_miembro_boda()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.boda_miembros where user_id = auth.uid());
$$;

-- La primera persona crea la boda (solo si todavía no existe ningún miembro).
create or replace function public.boda_iniciar()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codigo text;
begin
  if auth.uid() is null then
    raise exception 'No has iniciado sesión';
  end if;
  if exists (select 1 from public.boda_miembros) then
    raise exception 'La boda ya está creada. Pide el código de invitación a tu pareja.';
  end if;
  insert into public.boda_config (id) values (1) on conflict (id) do nothing;
  insert into public.boda_miembros (user_id) values (auth.uid());
  select codigo into v_codigo from public.boda_config where id = 1;
  return v_codigo;
end;
$$;

-- La segunda persona entra con el código (máximo dos personas).
create or replace function public.boda_unirse(p_codigo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'No has iniciado sesión';
  end if;
  if exists (select 1 from public.boda_miembros where user_id = auth.uid()) then
    return;
  end if;
  if (select count(*) from public.boda_miembros) >= 2 then
    raise exception 'Ya hay dos personas en esta boda';
  end if;
  if not exists (
    select 1 from public.boda_config
    where id = 1 and codigo = upper(trim(p_codigo))
  ) then
    raise exception 'Código incorrecto';
  end if;
  insert into public.boda_miembros (user_id) values (auth.uid());
end;
$$;

revoke all on function public.es_miembro_boda() from public, anon;
revoke all on function public.boda_iniciar() from public, anon;
revoke all on function public.boda_unirse(text) from public, anon;
grant execute on function public.es_miembro_boda() to authenticated;
grant execute on function public.boda_iniciar() to authenticated;
grant execute on function public.boda_unirse(text) to authenticated;

-- ---------- Seguridad (RLS): solo las dos personas de la boda ven y editan ----------
revoke all on public.boda_config, public.boda_miembros, public.boda_mesas,
              public.boda_invitados, public.boda_tareas from anon;

-- Permisos mínimos para quien ha iniciado sesión (las políticas RLS de abajo siguen filtrando por fila).
grant usage on schema public to authenticated;
grant select, update on public.boda_config to authenticated;
grant select on public.boda_miembros to authenticated;
grant select, insert, update, delete on public.boda_mesas, public.boda_invitados, public.boda_tareas to authenticated;

alter table public.boda_config enable row level security;
alter table public.boda_miembros enable row level security;
alter table public.boda_mesas enable row level security;
alter table public.boda_invitados enable row level security;
alter table public.boda_tareas enable row level security;

drop policy if exists boda_config_ver on public.boda_config;
drop policy if exists boda_config_editar on public.boda_config;
drop policy if exists boda_miembros_ver on public.boda_miembros;
drop policy if exists boda_mesas_todo on public.boda_mesas;
drop policy if exists boda_invitados_todo on public.boda_invitados;
drop policy if exists boda_tareas_todo on public.boda_tareas;

create policy boda_config_ver on public.boda_config
  for select to authenticated using (public.es_miembro_boda());
create policy boda_config_editar on public.boda_config
  for update to authenticated using (public.es_miembro_boda()) with check (public.es_miembro_boda());
create policy boda_miembros_ver on public.boda_miembros
  for select to authenticated using (public.es_miembro_boda());

create policy boda_mesas_todo on public.boda_mesas
  for all to authenticated using (public.es_miembro_boda()) with check (public.es_miembro_boda());
create policy boda_invitados_todo on public.boda_invitados
  for all to authenticated using (public.es_miembro_boda()) with check (public.es_miembro_boda());
create policy boda_tareas_todo on public.boda_tareas
  for all to authenticated using (public.es_miembro_boda()) with check (public.es_miembro_boda());

-- ---------- Cambios en vivo (Realtime) ----------
do $$
declare
  t text;
begin
  foreach t in array array['boda_tareas', 'boda_invitados', 'boda_mesas'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
