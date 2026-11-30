// Acceso a Supabase. Se carga con import() dinámico desde app.js.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export let sb = null;

export function iniciar(url, key) {
  sb = createClient(url, key);
  return sb;
}

const ok = ({ data, error }) => {
  if (error) throw error;
  return data;
};

export const sesion = async () => (await sb.auth.getSession()).data.session;
export const entrar = async (email, password) => ok(await sb.auth.signInWithPassword({ email, password }));
export const registrar = async (email, password) =>
  ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }));
export const salir = () => sb.auth.signOut();

export const cargarConfig = async () => ok(await sb.from('boda_config').select('*').maybeSingle());
export const iniciarBoda = async () => ok(await sb.rpc('boda_iniciar'));
export const unirse = async (codigo) => ok(await sb.rpc('boda_unirse', { p_codigo: codigo }));
export const editarConfig = async (c) => ok(await sb.from('boda_config').update(c).eq('id', 1));

export async function cargarTodo() {
  const [t, i, m, g, p, c] = await Promise.all([
    sb.from('boda_tareas').select('*').order('created_at'),
    sb.from('boda_invitados').select('*').order('numero', { nullsFirst: false }).order('created_at'),
    sb.from('boda_mesas').select('*').order('orden').order('created_at'),
    sb.from('boda_gastos_cat').select('*').order('orden').order('created_at'),
    sb.from('boda_pagos').select('*').order('fecha', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('boda_cobros').select('*').order('fecha', { ascending: false }).order('created_at', { ascending: false }),
  ]);
  return { tareas: ok(t), invitados: ok(i), mesas: ok(m), gastos: ok(g), pagos: ok(p), cobros: ok(c) };
}

export const crear = async (tabla, fila) => ok(await sb.from(tabla).insert(fila).select().single());

export async function crearVarios(tabla, filas) {
  const out = [];
  for (let i = 0; i < filas.length; i += 200) {
    out.push(...ok(await sb.from(tabla).insert(filas.slice(i, i + 200), { defaultToNull: false }).select()));
  }
  return out;
}

export const editar = async (tabla, id, c) => ok(await sb.from(tabla).update(c).eq('id', id));

export async function editarVarios(tabla, ids, c) {
  for (let i = 0; i < ids.length; i += 50) {
    ok(await sb.from(tabla).update(c).in('id', ids.slice(i, i + 50)));
  }
}

export const borrar = async (tabla, id) => ok(await sb.from(tabla).delete().eq('id', id));
export const vaciar = async (tabla) => ok(await sb.from(tabla).delete().not('id', 'is', null));

export function suscribir(cb) {
  let canal = sb.channel('boda-cambios');
  for (const tabla of ['boda_tareas', 'boda_invitados', 'boda_mesas', 'boda_gastos_cat', 'boda_pagos', 'boda_cobros']) {
    canal = canal.on('postgres_changes', { event: '*', schema: 'public', table: tabla }, cb);
  }
  canal.subscribe();
  return () => sb.removeChannel(canal);
}
