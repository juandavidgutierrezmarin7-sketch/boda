-- ============================================================
--  AMPLIACIÓN 3: bloques de tareas, notas de dieta y gastos de la boda
--  Ejecútalo UNA VEZ después de 01 y 02 (SQL Editor > New query > Run).
--  Solo AÑADE cosas: no borra ni cambia tus datos. Se puede repetir sin problema.
-- ============================================================

-- ---------- Tareas: bloque (Ceremonia / Convite / Viaje de novios / General) ----------
alter table public.boda_tareas
  add column if not exists bloque text not null default 'general'
  check (bloque in ('ceremonia', 'convite', 'viaje', 'general'));

-- Reparto inicial de las tareas que ya tienes (solo toca las que aún están en «general»).
update public.boda_tareas set bloque = case
  when titulo ~* 'viaje|luna de miel|vuelos?' then 'viaje'
  when area = 'Luna de miel' then 'viaje'
  when area = 'Misa' then 'ceremonia'
  when area in ('Convite y días clave', 'Convite') then 'convite'
  when area = 'Checklist' and titulo ~* 'misa y delegaciones|responsables' then 'general'
  when area = 'Checklist' and titulo ~* 'ceremonia|iglesia|misa|p[aá]rroco|arras|lecturas?|coro' then 'ceremonia'
  when area = 'Checklist' and titulo ~* 'men[uú]|catering|mesas?|sal[oó]n|m[uú]sica|\ydj\y|animaci[oó]n|chuches|dulces|barra|playlist|discursos|minutas|dietas' then 'convite'
  else 'general' end
where bloque = 'general';

-- ---------- Invitados: notas de dieta (columna del Excel) ----------
alter table public.boda_invitados
  add column if not exists notas_dieta text not null default '' check (char_length(notas_dieta) <= 300);

-- ---------- Precio del cubierto ----------
alter table public.boda_config
  add column if not exists precio_cubierto numeric(8, 2) not null default 80 check (precio_cubierto > 0);

-- ---------- Gastos ----------
create table if not exists public.boda_gastos_cat (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 60),
  previsto numeric(10, 2) not null default 0 check (previsto >= 0),
  orden int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.boda_pagos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default current_date,
  categoria_id uuid references public.boda_gastos_cat (id) on delete set null,
  concepto text not null default '' check (char_length(concepto) <= 200),
  importe numeric(10, 2) not null check (importe >= 0),
  notas text not null default '' check (char_length(notas) <= 500),
  created_at timestamptz not null default now()
);

create table if not exists public.boda_cobros (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default current_date,
  importe numeric(10, 2) not null check (importe > 0),
  metodo text not null default 'Transferencia' check (char_length(metodo) <= 30),
  notas text not null default '' check (char_length(notas) <= 300),
  created_at timestamptz not null default now()
);

create index if not exists boda_pagos_cat_idx on public.boda_pagos (categoria_id);

-- ---------- Seguridad: igual que el resto (solo las dos personas de la boda) ----------
revoke all on public.boda_gastos_cat, public.boda_pagos, public.boda_cobros from anon;
grant select, insert, update, delete on public.boda_gastos_cat, public.boda_pagos, public.boda_cobros to authenticated;

alter table public.boda_gastos_cat enable row level security;
alter table public.boda_pagos enable row level security;
alter table public.boda_cobros enable row level security;

drop policy if exists boda_gastos_cat_todo on public.boda_gastos_cat;
drop policy if exists boda_pagos_todo on public.boda_pagos;
drop policy if exists boda_cobros_todo on public.boda_cobros;

create policy boda_gastos_cat_todo on public.boda_gastos_cat
  for all to authenticated using (public.es_miembro_boda()) with check (public.es_miembro_boda());
create policy boda_pagos_todo on public.boda_pagos
  for all to authenticated using (public.es_miembro_boda()) with check (public.es_miembro_boda());
create policy boda_cobros_todo on public.boda_cobros
  for all to authenticated using (public.es_miembro_boda()) with check (public.es_miembro_boda());

-- ---------- Cambios en vivo ----------
do $$
declare
  t text;
begin
  foreach t in array array['boda_gastos_cat', 'boda_pagos', 'boda_cobros'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
