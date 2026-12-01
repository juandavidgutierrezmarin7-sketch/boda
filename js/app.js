import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { h, modal, campo, toast, descargar } from './ui.js';
import * as vResumen from './views/resumen.js';
import * as vTareas from './views/tareas.js';
import * as vInvitados from './views/invitados.js';
import * as vMesas from './views/mesas.js';
import { pie, fotoNovios } from './tema.js';
import * as vGastos from './views/gastos.js';
import { TAREAS_EJEMPLO } from './seed.js';
import { preparar, exportar } from './importar.js';

const VISTAS = {
  resumen: ['📋', 'Resumen', vResumen],
  tareas: ['✅', 'Tareas', vTareas],
  invitados: ['👥', 'Invitados', vInvitados],
  mesas: ['🪑', 'Mesas', vMesas],
  gastos: ['💶', 'Gastos', vGastos],
};
const TABLAS = {
  tareas: 'boda_tareas', invitados: 'boda_invitados', mesas: 'boda_mesas',
  gastos: 'boda_gastos_cat', pagos: 'boda_pagos', cobros: 'boda_cobros',
};

const state = { user: null, config: null, tareas: [], invitados: [], mesas: [], gastos: [], pagos: [], cobros: [] };
const app = document.getElementById('app');
let db = null;
let main = null;
let nav = null;
let quitarRealtime = null;
let temporizador = null;

// ---------- Utilidades ----------
const mensaje = (e) => (e && e.message ? e.message : String(e));
const pantalla = (...hijos) => app.replaceChildren(h('div', { class: 'pantalla-centro tema-isla' }, fotoNovios('foto-login'), ...hijos));

function ruta() {
  const k = location.hash.replace(/^#\/?/, '') || 'resumen';
  return VISTAS[k] ? k : 'resumen';
}

function pintarVista() {
  if (!main) return;
  const k = ruta();
  main.replaceChildren(VISTAS[k][2].render(ctx));
  if (nav) for (const a of nav.querySelectorAll('a')) a.classList.toggle('on', a.dataset.v === k);
}

async function fallo(e) {
  toast(mensaje(e), 'error');
  try {
    Object.assign(state, await db.cargarTodo());
  } catch (_) { /* sin conexión */ }
  pintarVista();
}

// ---------- Acciones (cambian el estado local al instante y luego guardan) ----------
const A = {
  async crear(k, fila) {
    try {
      const r = await db.crear(TABLAS[k], fila);
      state[k].push(r);
      pintarVista();
      return r;
    } catch (e) { await fallo(e); return null; }
  },
  async crearVarios(k, filas) {
    try {
      state[k].push(...(await db.crearVarios(TABLAS[k], filas)));
      pintarVista();
    } catch (e) { await fallo(e); }
  },
  async editar(k, id, cambios, silencioso = false) {
    const x = state[k].find((y) => y.id === id);
    if (!x) return;
    const antes = { ...x };
    Object.assign(x, cambios);
    if (!silencioso) pintarVista();
    try {
      await db.editar(TABLAS[k], id, cambios);
    } catch (e) {
      Object.assign(x, antes);
      await fallo(e);
    }
  },
  async borrar(k, id) {
    const antes = state[k];
    state[k] = antes.filter((y) => y.id !== id);
    if (k === 'mesas') state.invitados.forEach((i) => { if (i.mesa_id === id) i.mesa_id = null; });
    if (k === 'invitados') state.mesas.forEach((m) => { if (m.capitan_id === id) m.capitan_id = null; });
    if (k === 'gastos') state.pagos.forEach((p) => { if (p.categoria_id === id) p.categoria_id = null; });
    pintarVista();
    try {
      await db.borrar(TABLAS[k], id);
    } catch (e) {
      state[k] = antes;
      await fallo(e);
    }
  },
  async mover(id, mesaId) {
    const inv = state.invitados.find((i) => i.id === id);
    if (!inv || inv.mesa_id === mesaId) return;
    const eraCapitan = state.mesas.find((m) => m.capitan_id === id && m.id !== mesaId);
    if (eraCapitan) eraCapitan.capitan_id = null;
    await A.editar('invitados', id, { mesa_id: mesaId });
    if (eraCapitan) await A.editar('mesas', eraCapitan.id, { capitan_id: null }, true);
  },
  async repartir(asignaciones) {
    const porMesa = new Map();
    for (const a of asignaciones) {
      const inv = state.invitados.find((i) => i.id === a.id);
      if (inv) inv.mesa_id = a.mesa_id;
      if (!porMesa.has(a.mesa_id)) porMesa.set(a.mesa_id, []);
      porMesa.get(a.mesa_id).push(a.id);
    }
    pintarVista();
    try {
      for (const [mesaId, ids] of porMesa) await db.editarVarios('boda_invitados', ids, { mesa_id: mesaId });
      toast(`${asignaciones.length} invitados sentados`);
    } catch (e) { await fallo(e); }
  },
  async vaciarMesas() {
    const ids = state.invitados.filter((i) => i.mesa_id).map((i) => i.id);
    if (!ids.length) return;
    state.invitados.forEach((i) => { i.mesa_id = null; });
    state.mesas.forEach((m) => { m.capitan_id = null; });
    pintarVista();
    try {
      await db.editarVarios('boda_invitados', ids, { mesa_id: null });
      await db.editarVarios('boda_mesas', state.mesas.map((m) => m.id), { capitan_id: null });
    } catch (e) { await fallo(e); }
  },
  async crearMesas(n, capacidad) {
    const base = state.mesas.length;
    const orden = state.mesas.reduce((m, x) => Math.max(m, x.orden), 0);
    const filas = Array.from({ length: n }, (_, i) => ({ nombre: `Mesa ${base + i + 1}`, capacidad, orden: orden + i + 1 }));
    await A.crearVarios('mesas', filas);
  },
  async importarTodo(datos, reemplazar) {
    const p = preparar(datos);
    const hay = { personas: p.mesas.length + p.invitados.length > 0, tareas: p.tareas.length > 0, gastos: p.gastos.length + p.pagos.length + p.cobros.length > 0 };
    try {
      if (reemplazar) {
        // Solo se vacía lo que el archivo trae: así importar solo gastos no toca invitados ni tareas.
        if (hay.personas) { await db.vaciar('boda_invitados'); await db.vaciar('boda_mesas'); }
        if (hay.tareas) await db.vaciar('boda_tareas');
        if (hay.gastos) { await db.vaciar('boda_pagos'); await db.vaciar('boda_cobros'); await db.vaciar('boda_gastos_cat'); }
      }
      await db.crearVarios('boda_mesas', p.mesas);
      await db.crearVarios('boda_invitados', p.invitados);
      for (let i = 0; i < p.capitanes.length; i += 10) {
        await Promise.all(p.capitanes.slice(i, i + 10).map((c) => db.editar('boda_mesas', c.mesa, { capitan_id: c.capitan })));
      }
      await db.crearVarios('boda_tareas', p.tareas);
      await db.crearVarios('boda_gastos_cat', p.gastos);
      await db.crearVarios('boda_pagos', p.pagos);
      await db.crearVarios('boda_cobros', p.cobros);
      Object.assign(state, await db.cargarTodo());
      pintarVista();
      toast(`Importado: ${p.mesas.length} mesas, ${p.invitados.length} invitados, ${p.tareas.length} tareas, ${p.gastos.length} categorías de gasto, ${p.pagos.length} pagos, ${p.cobros.length} cobros`);
    } catch (e) { await fallo(e); }
  },
  async configurar(cambios) {
    const antes = { ...state.config };
    Object.assign(state.config, cambios);
    pintarVista();
    try {
      await db.editarConfig(cambios);
    } catch (e) {
      Object.assign(state.config, antes);
      await fallo(e);
    }
  },
  async cargarEjemplo() {
    await A.crearVarios('tareas', TAREAS_EJEMPLO);
    toast('Tareas de ejemplo cargadas');
  },
};

const ctx = {
  state,
  A,
  ir: (k) => { location.hash = `#/${k}`; },
  repintar: pintarVista,
};

// ---------- Pantallas de acceso ----------
function pantallaConfig() {
  pantalla(h('div', { class: 'caja' },
    h('h1', null, '💍 Falta un paso'),
    h('p', null, 'Abre el archivo js/config.js y pega tu URL de Supabase y tu clave «publishable». Las instrucciones están en el README.'),
    h('p', { class: 'ayuda' }, 'Luego recarga esta página.')));
}

function pantallaLogin() {
  let registro = false;
  const email = h('input', { type: 'email', required: true, autocomplete: 'email' });
  const pass = h('input', { type: 'password', required: true, minlength: '8', autocomplete: 'current-password' });
  const msg = h('p', { class: 'ayuda' });
  const titulo = h('h1', null, '💍 Nuestra boda');
  const boton = h('button', { class: 'btn primario ancho', type: 'submit' }, 'Entrar');
  const cambio = h('button', { class: 'enlace', type: 'button' }, 'No tengo cuenta: crear una');
  const pintarModo = () => {
    boton.textContent = registro ? 'Crear cuenta' : 'Entrar';
    cambio.textContent = registro ? 'Ya tengo cuenta: entrar' : 'No tengo cuenta: crear una';
    pass.autocomplete = registro ? 'new-password' : 'current-password';
    msg.textContent = '';
  };
  cambio.addEventListener('click', () => { registro = !registro; pintarModo(); });
  const form = h('form', {
    class: 'form',
    onsubmit: async (e) => {
      e.preventDefault();
      boton.disabled = true;
      msg.textContent = '';
      try {
        if (registro) {
          const r = await db.registrar(email.value.trim(), pass.value);
          if (!r.session) msg.textContent = 'Cuenta creada. Si tu proyecto pide confirmar el correo, revisa tu bandeja y vuelve a entrar.';
        } else {
          await db.entrar(email.value.trim(), pass.value);
        }
      } catch (err) {
        msg.textContent = mensaje(err);
      } finally {
        boton.disabled = false;
      }
    },
  }, campo('Correo', email), campo('Contraseña', pass, 'Mínimo 8 caracteres'), boton, msg, cambio);
  pantalla(h('div', { class: 'caja' }, titulo, form));
}

function pantallaOnboarding() {
  const codigo = h('input', { type: 'text', placeholder: 'Código de invitación', maxlength: '20', autocomplete: 'off' });
  const msg = h('p', { class: 'ayuda' });
  const ir = async (fn) => {
    msg.textContent = '';
    try {
      await fn();
      state.config = await db.cargarConfig();
      if (!state.config) throw new Error('No se pudo acceder a la boda. Revisa el código.');
      await iniciarApp();
    } catch (e) { msg.textContent = mensaje(e); }
  };
  pantalla(h('div', { class: 'caja' },
    h('h1', null, '💍 Empezamos'),
    h('p', null, `Has entrado como ${state.user.email}.`),
    h('div', { class: 'bloque' },
      h('h3', null, 'Soy la primera persona'),
      h('p', { class: 'ayuda' }, 'Crea la boda. Después te saldrá un código para invitar a tu pareja.'),
      h('button', { class: 'btn primario ancho', onclick: () => ir(() => db.iniciarBoda()) }, 'Crear nuestra boda')),
    h('div', { class: 'bloque' },
      h('h3', null, 'Mi pareja ya la creó'),
      codigo,
      h('button', { class: 'btn ancho', onclick: () => ir(() => db.unirse(codigo.value)) }, 'Unirme con el código')),
    msg,
    h('button', { class: 'enlace', onclick: () => db.salir() }, 'Cerrar sesión')));
}

// ---------- Aplicación ----------
function ajustes() {
  const c = state.config;
  const fecha = h('input', { type: 'date', value: c.fecha_boda });
  const cub = h('input', { type: 'number', min: '0', value: String(c.cubiertos_objetivo) });
  const precio = h('input', { type: 'number', min: '1', step: '0.01', value: String(c.precio_cubierto ?? 80) });
  const reemplazar = h('input', { type: 'checkbox' });
  const archivo = h('input', { type: 'file', accept: '.json,application/json' });
  archivo.addEventListener('change', async () => {
    const f = archivo.files && archivo.files[0];
    if (!f) return;
    try {
      const datos = JSON.parse(await f.text());
      const n = { m: (datos.mesas || []).length, i: (datos.invitados || []).length, t: (datos.tareas || []).length,
        g: (datos.gastos || []).length, p: (datos.pagos || []).length, c: (datos.cobros || []).length };
      const aviso = reemplazar.checked ? '\n\nSe BORRARÁ lo que ya hay de esos mismos apartados.' : '\n\nSe añadirá a lo que ya hay.';
      if (!confirm(`Importar ${n.m} mesas, ${n.i} invitados, ${n.t} tareas, ${n.g} categorías de gasto, ${n.p} pagos y ${n.c} cobros.${aviso}\n¿Continuar?`)) { archivo.value = ''; return; }
      cerrar();
      await A.importarTodo(datos, reemplazar.checked);
    } catch (err) {
      toast(`No se pudo leer el archivo: ${mensaje(err)}`, 'error');
      archivo.value = '';
    }
  });
  let cerrar;
  cerrar = modal('Ajustes', h('form', {
    class: 'form',
    onsubmit: async (e) => {
      e.preventDefault();
      const cambios = {
        fecha_boda: fecha.value || c.fecha_boda,
        cubiertos_objetivo: Math.max(0, parseInt(cub.value, 10) || 0),
        precio_cubierto: Math.max(1, parseFloat(precio.value) || 80),
      };
      cerrar();
      try {
        await db.editarConfig(cambios);
        Object.assign(state.config, cambios);
        pintarVista();
      } catch (err) { toast(mensaje(err), 'error'); }
    },
  },
    h('div', { class: 'fila3' }, campo('Fecha de la boda', fecha), campo('Cubiertos previstos', cub), campo('Precio del cubierto (€)', precio)),
    h('div', { class: 'bloque' },
      h('h3', null, 'Código para invitar a tu pareja'),
      h('div', { class: 'codigo' }, c.codigo),
      h('p', { class: 'ayuda' }, 'Solo funciona mientras no haya dos personas dentro. No lo compartas con nadie más.'),
      h('button', {
        type: 'button', class: 'btn',
        onclick: () => navigator.clipboard?.writeText(c.codigo).then(() => toast('Código copiado'), () => toast('No se pudo copiar', 'error')),
      }, 'Copiar código')),
    h('div', { class: 'bloque' },
      h('h3', null, 'Copia de seguridad'),
      h('p', { class: 'ayuda' }, 'Descarga todos tus datos en un archivo. Guárdalo de vez en cuando.'),
      h('button', {
        type: 'button', class: 'btn',
        onclick: () => descargar(`boda-copia-${new Date().toISOString().slice(0, 10)}.json`,
          JSON.stringify(exportar(state), null, 1), 'application/json'),
      }, 'Descargar copia (JSON)')),
    h('div', { class: 'bloque' },
      h('h3', null, 'Importar desde un archivo'),
      h('p', { class: 'ayuda' }, 'Para cargar tu Excel ya convertido (boda-import.json, boda-gastos.json) o restaurar una copia.'),
      archivo,
      h('label', { class: 'chk' }, reemplazar, 'Borrar antes lo que haya de esos apartados (sustituir)'),
      h('p', { class: 'ayuda' }, 'Si lo dejas sin marcar, se AÑADE a lo que ya hay.')),
    h('div', { class: 'acciones' }, h('span', { class: 'espacio' }),
      h('button', { type: 'button', class: 'btn', onclick: () => cerrar() }, 'Cancelar'),
      h('button', { type: 'submit', class: 'btn primario' }, 'Guardar'))));
}

async function recargarEnVivo() {
  clearTimeout(temporizador);
  temporizador = setTimeout(async function intento() {
    const a = document.activeElement;
    if (a && main && main.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
      temporizador = setTimeout(intento, 1500); // no interrumpas a quien está escribiendo
      return;
    }
    try {
      Object.assign(state, await db.cargarTodo());
      pintarVista();
    } catch (_) { /* se reintentará con el próximo cambio */ }
  }, 500);
}

async function iniciarApp() {
  Object.assign(state, await db.cargarTodo());
  nav = h('nav', { class: 'nav' }, Object.entries(VISTAS).map(([k, [ico, txt]]) =>
    h('a', { href: `#/${k}`, 'data-v': k }, h('span', { class: 'ico' }, ico), h('span', { class: 'txt' }, txt))));
  main = h('main', { id: 'vista' });
  app.replaceChildren(
    h('header', { class: 'cab' },
      h('div', { class: 'marca' }, '💍 Nuestra boda'),
      nav,
      h('div', { class: 'cab-der' },
        h('button', { class: 'icono', title: 'Ajustes', 'aria-label': 'Ajustes', onclick: ajustes }, '⚙'),
        h('button', { class: 'icono', title: 'Cerrar sesión', 'aria-label': 'Cerrar sesión', onclick: () => db.salir() }, '⎋'))),
    main,
    pie());
  pintarVista();
  if (quitarRealtime) quitarRealtime();
  quitarRealtime = db.suscribir(recargarEnVivo);
}

async function entrada(user) {
  if (state.user && state.user.id === user.id) return; // ya se está cargando o ya está cargada
  state.user = user;
  pantalla(h('p', { class: 'cargando' }, 'Cargando…'));
  try {
    state.config = await db.cargarConfig();
    if (!state.config) pantallaOnboarding();
    else await iniciarApp();
  } catch (e) {
    pantalla(h('div', { class: 'caja' }, h('h1', null, 'Algo ha fallado'), h('p', null, mensaje(e)),
      h('p', { class: 'ayuda' }, '¿Has ejecutado el archivo sql/01_schema.sql en Supabase?'),
      h('button', { class: 'btn', onclick: () => location.reload() }, 'Reintentar')));
  }
}

function salida() {
  state.user = null;
  state.config = null;
  Object.assign(state, { tareas: [], invitados: [], mesas: [], gastos: [], pagos: [], cobros: [] });
  main = null;
  nav = null;
  if (quitarRealtime) { quitarRealtime(); quitarRealtime = null; }
  pantallaLogin();
}

async function arrancar() {
  if (SUPABASE_URL.includes('PEGA_AQUI') || SUPABASE_KEY.includes('PEGA_AQUI')) { pantallaConfig(); return; }
  try {
    db = await import('./db.js');
  } catch (e) {
    pantalla(h('div', { class: 'caja' }, h('h1', null, 'No se pudo cargar'),
      h('p', null, 'No he podido descargar la librería de Supabase (esm.sh). Revisa tu conexión y recarga.')));
    return;
  }
  db.iniciar(SUPABASE_URL, SUPABASE_KEY);
  // Importante: no hacer llamadas a Supabase dentro de este callback (setTimeout las saca de él).
  db.sb.auth.onAuthStateChange((evento, ses) => {
    if (evento === 'SIGNED_OUT') salida();
    else if (ses && ses.user && (evento === 'SIGNED_IN' || evento === 'INITIAL_SESSION')) setTimeout(() => entrada(ses.user), 0);
  });
  const ses = await db.sesion();
  if (ses) await entrada(ses.user);
  else pantallaLogin();
}

window.addEventListener('hashchange', pintarVista);
if (window.matchMedia) window.matchMedia('(max-width: 860px)').addEventListener('change', pintarVista);
arrancar();
