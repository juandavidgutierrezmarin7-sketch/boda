-- ============================================================
--  AMPLIACIÓN: campos de tu Excel (menú, necesidades, delegaciones, teléfonos…)
--  Ejecútalo UNA VEZ después de 01_schema.sql (SQL Editor > New query > Run).
--  Se puede repetir sin problema.
-- ============================================================

-- ---------- Invitados ----------
-- "Asiste a la ceremonia" pasa de sí/no a tres valores: Si / No / No sé
do $$
begin
  if (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'boda_invitados' and column_name = 'asiste_ceremonia') = 'boolean' then
    alter table public.boda_invitados alter column asiste_ceremonia drop default;
    alter table public.boda_invitados alter column asiste_ceremonia type text
      using (case when asiste_ceremonia then 'Si' else 'No sé' end);
  end if;
end $$;

alter table public.boda_invitados alter column asiste_ceremonia set default 'No sé';

do $$
begin
  alter table public.boda_invitados
    add constraint boda_inv_ceremonia_chk check (asiste_ceremonia in ('Si', 'No', 'No sé'));
exception when duplicate_object then null;
end $$;

alter table public.boda_invitados
  add column if not exists menu text not null default 'Adulto' check (char_length(menu) <= 30),
  add column if not exists puede_pagar text not null default '' check (char_length(puede_pagar) <= 20),
  add column if not exists prioridad text not null default '' check (char_length(prioridad) <= 20),
  add column if not exists necesidad_especial text not null default '' check (char_length(necesidad_especial) <= 200),
  add column if not exists pref_mesa text not null default '' check (char_length(pref_mesa) <= 300),
  add column if not exists detalle_para text not null default '' check (char_length(detalle_para) <= 30),
  add column if not exists detalle_personalizado text not null default '' check (char_length(detalle_personalizado) <= 300),
  add column if not exists detalle_listo text not null default '' check (char_length(detalle_listo) <= 30);

-- ---------- Tareas ----------
alter table public.boda_tareas
  add column if not exists fase text not null default '' check (char_length(fase) <= 60),
  add column if not exists categoria text not null default '' check (char_length(categoria) <= 60),
  add column if not exists detalle text not null default '' check (char_length(detalle) <= 500),
  add column if not exists suplente text not null default '' check (char_length(suplente) <= 60),
  add column if not exists telefono text not null default '' check (char_length(telefono) <= 30),
  add column if not exists cuando text not null default '' check (char_length(cuando) <= 100),
  add column if not exists lectura text not null default '' check (char_length(lectura) <= 200),
  add column if not exists avisado boolean not null default false;
