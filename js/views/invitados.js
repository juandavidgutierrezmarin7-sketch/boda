import { h, modal, campo, toast, descargar } from '../ui.js';
import { norm, cubierto, ocupacion, resumenInvitados, parseImport, csvCelda } from '../logic.js';

const f = { q: '', grupo: '', filtro: '' };
const CONF = { si: 'Sí', pendiente: 'No sé', no: 'No' };
const TRES = ['Si', 'No', 'No sé'];
const MENUS = ['Adulto', 'Infantil'];
const COLS = ['Nº', 'Nombre', 'Grupo', 'Asist. ceremonia', 'Invitación', 'Asist. convite', 'Puede pagar', 'Prioridad', 'Menú',
  'Detalle para', 'Detalle personalizado', 'Detalle listo', 'Dieta / alergia', 'Notas dieta', 'Necesidad especial',
  'Preferencias de mesa', 'MESA', 'Capitán', 'Cubierto', ''];

function pasa(i, mesas) {
  if (f.q && !norm(`${i.nombre} ${i.grupo} ${i.intolerancias} ${i.notas_dieta} ${i.necesidad_especial} ${i.pref_mesa} ${i.detalle_para}`).includes(norm(f.q))) return false;
  if (f.grupo && (i.grupo || '(sin grupo)') !== f.grupo) return false;
  const ids = new Set(mesas.map((m) => m.id));
  switch (f.filtro) {
    case 'sin_mesa': return cubierto(i) && (!i.mesa_id || !ids.has(i.mesa_id));
    case 'pendiente': return i.confirmado === 'pendiente';
    case 'si': return i.confirmado === 'si';
    case 'no': return i.confirmado === 'no';
    case 'dieta': return (i.intolerancias || '').trim() !== '' || (i.necesidad_especial || '').trim() !== '';
    case 'ceremonia': return i.asiste_ceremonia === 'Si';
    case 'ceremonia_dudosa': return i.asiste_ceremonia === 'No sé';
    case 'ninos': return norm(i.menu) === 'infantil';
    case 'sin_cubierto': return i.confirmado !== 'no' && !cubierto(i);
    default: return true;
  }
}

function selectDe(opciones, valor, alCambiar, etiqueta) {
  const ops = opciones.some(([v]) => v === valor) || valor === undefined || valor === null ? opciones : [...opciones, [valor, valor]];
  return h('select', { value: valor, 'aria-label': etiqueta, onchange: (e) => alCambiar(e.target.value) },
    ops.map(([v, l]) => h('option', { value: v }, l)));
}

const esMovil = () => !!(window.matchMedia && window.matchMedia('(max-width: 860px)').matches);

export function render(ctx) {
  const { state, A } = ctx;
  const cont = h('div', { class: 'vista-invitados' });
  const resumenEl = h('div', { class: 'mini-resumen' });
  const tbody = h('tbody');
  const contador = h('span', { class: 'contador' });
  const tabla = h('div', { class: 'tabla-scroll tabla-ancha' },
    h('table', { class: 'tabla' },
      h('thead', null, h('tr', null, COLS.map((t, k) => h('th', { class: k === 0 ? 'sticky-1' : k === 1 ? 'sticky-2' : '' }, t)))),
      tbody));

  const pintarResumen = () => {
    const r = resumenInvitados(state.invitados, state.mesas);
    resumenEl.replaceChildren(
      h('span', null, h('b', null, r.activos), ' cubiertos'),
      h('span', null, h('b', null, r.confirmados), ' confirmados'),
      h('span', null, h('b', null, r.pendientes), ' «no sé»'),
      h('span', null, h('b', null, r.noVienen), ' no vienen'),
      h('span', { class: r.sinMesa ? 'aviso' : '' }, h('b', null, r.sinMesa), ' sin mesa'),
      h('span', null, h('b', null, r.ninos), ' niños'),
      h('span', null, h('b', null, r.conIntolerancia), ' con dieta/necesidad'));
  };

  const silencioso = (id, c) => A.editar('invitados', id, c, true);
  const opcionesMesa = () => [['', '— Sin mesa —'],
    ...state.mesas.map((m) => [m.id, `${m.nombre} (${ocupacion(m, state.invitados)}/${m.capacidad})`])];

  const campoTxt = (i, clave, etiqueta, max = 120, extra = {}) => h('input', {
    type: 'text', value: i[clave] || '', maxlength: String(max), 'aria-label': etiqueta, ...extra,
    onchange: (e) => silencioso(i.id, { [clave]: e.target.value.trim() }),
  });
  const mesaDe = (i) => state.mesas.find((m) => m.id === i.mesa_id);
  const esCapitan = (i) => state.mesas.some((m) => m.capitan_id === i.id);
  const ponerCapitan = (i, on) => {
    const m = mesaDe(i);
    if (!m) { toast('Primero asígnale una mesa'); ctx.repintar(); return; }
    A.editar('mesas', m.id, { capitan_id: on ? i.id : null });
  };
  const botones = (i) => h('span', { class: 'nowrap' },
    h('button', { class: 'icono', type: 'button', title: 'Editar', 'aria-label': 'Editar', onclick: () => editarInvitado(i, ctx) }, '✎'),
    h('button', {
      class: 'icono', type: 'button', title: 'Borrar invitado', 'aria-label': 'Borrar invitado',
      onclick: () => { if (confirm(`¿Borrar a ${i.nombre}?`)) A.borrar('invitados', i.id); },
    }, '🗑'));
  const selNombre = (i) => h('input', {
    type: 'text', value: i.nombre, maxlength: '120', 'aria-label': 'Nombre',
    onchange: (e) => { const v = e.target.value.trim(); if (v) silencioso(i.id, { nombre: v }); else e.target.value = i.nombre; },
  });
  const selCer = (i) => selectDe(TRES.map((v) => [v, v === 'Si' ? 'Sí' : v]), i.asiste_ceremonia, (v) => silencioso(i.id, { asiste_ceremonia: v }), 'Ceremonia');
  const selConv = (i) => selectDe(Object.entries(CONF), i.confirmado, (v) => A.editar('invitados', i.id, { confirmado: v }), 'Convite');
  const selMenu = (i) => selectDe(MENUS.map((m) => [m, m]), i.menu || 'Adulto', (v) => silencioso(i.id, { menu: v }), 'Menú');
  const selMesa = (i) => selectDe(opcionesMesa(), i.mesa_id || '', (v) => A.mover(i.id, v || null), 'Mesa');

  const filaInv = (i) => h('tr', { class: !cubierto(i) ? 'no-viene' : '' },
    h('td', { class: 'num sticky-1' }, i.numero ?? ''),
    h('td', { class: 'sticky-2' }, selNombre(i)),
    h('td', null, h('input', {
      type: 'text', value: i.grupo, list: 'dl-grupos', maxlength: '60', 'aria-label': 'Grupo',
      onchange: (e) => A.editar('invitados', i.id, { grupo: e.target.value.trim() }),
    })),
    h('td', null, selCer(i)),
    h('td', null, campoTxt(i, 'invitacion', 'Invitación', 60)),
    h('td', null, selConv(i)),
    h('td', null, campoTxt(i, 'puede_pagar', 'Puede pagar', 20)),
    h('td', null, campoTxt(i, 'prioridad', 'Prioridad', 20)),
    h('td', null, selMenu(i)),
    h('td', null, campoTxt(i, 'detalle_para', 'Detalle para', 30)),
    h('td', null, campoTxt(i, 'detalle_personalizado', 'Detalle personalizado', 300)),
    h('td', null, campoTxt(i, 'detalle_listo', 'Detalle listo', 30)),
    h('td', null, campoTxt(i, 'intolerancias', 'Dieta o alergia', 300, { placeholder: '—' })),
    h('td', null, campoTxt(i, 'notas_dieta', 'Notas dieta', 300, { placeholder: '—' })),
    h('td', null, campoTxt(i, 'necesidad_especial', 'Necesidad especial', 200, { placeholder: '—' })),
    h('td', null, campoTxt(i, 'pref_mesa', 'Preferencias de mesa', 300, { placeholder: '—' })),
    h('td', null, selMesa(i)),
    h('td', { class: 'centro' }, h('input', {
      type: 'checkbox', checked: esCapitan(i), 'aria-label': 'Capitán de mesa',
      onchange: (e) => ponerCapitan(i, e.target.checked),
    })),
    h('td', { class: 'centro' }, cubierto(i) ? '✓' : '—'),
    h('td', { class: 'centro' }, botones(i)));

  const tarjetaInv = (i) => {
    const m = mesaDe(i);
    const extra = [i.intolerancias, i.notas_dieta, i.necesidad_especial].filter((x) => (x || '').trim());
    return h('div', { class: `inv-card${!cubierto(i) ? ' no-viene' : ''}` },
      h('div', { class: 'inv-cab' },
        h('span', { class: 'num' }, i.numero ?? ''), selNombre(i), botones(i)),
      h('div', { class: 'inv-sub' }, i.grupo || '(sin grupo)', i.menu === 'Infantil' ? ' · 🧒 infantil' : '', esCapitan(i) ? ' · ⭐ capitán' : ''),
      h('div', { class: 'inv-sels' },
        h('label', null, h('small', null, 'Convite'), selConv(i)),
        h('label', null, h('small', null, 'Ceremonia'), selCer(i)),
        h('label', { class: 'ancho' }, h('small', null, 'Mesa'), selMesa(i))),
      extra.length ? h('div', { class: 'inv-nota' }, `🍽 ${extra.join(' · ')}`) : null,
      i.pref_mesa ? h('div', { class: 'inv-nota' }, `🪑 ${i.pref_mesa}`) : null,
      m ? null : (cubierto(i) ? h('div', { class: 'inv-nota aviso' }, 'Sin mesa') : null));
  };

  const cards = h('div', { class: 'inv-cards' });
  const pintar = () => {
    const lista = state.invitados.filter((i) => pasa(i, state.mesas));
    contador.textContent = `${lista.length} de ${state.invitados.length}`;
    const vacio = state.invitados.length
      ? 'No hay invitados con esos filtros.'
      : 'Todavía no hay invitados. Importa tu Excel desde ⚙ Ajustes, o usa «Importar» (pegar filas) o «+ Invitado».';
    if (esMovil()) {
      tabla.style.display = 'none'; cards.style.display = '';
      cards.replaceChildren(...(lista.length ? lista.map(tarjetaInv) : [h('p', { class: 'vacio' }, vacio)]));
    } else {
      cards.style.display = 'none'; tabla.style.display = '';
      tbody.replaceChildren(...lista.map(filaInv));
      if (!lista.length) tbody.append(h('tr', null, h('td', { colspan: String(COLS.length), class: 'vacio' }, vacio)));
    }
  };

  const grupos = [...new Set(state.invitados.map((i) => i.grupo || '(sin grupo)'))].sort((a, b) => a.localeCompare(b, 'es'));

  const exportar = () => {
    const nom = new Map(state.mesas.map((m) => [m.id, m.nombre]));
    const cab = COLS.slice(0, -1);
    const filas = state.invitados.map((i) => [i.numero ?? '', i.nombre, i.grupo, i.asiste_ceremonia, i.invitacion, CONF[i.confirmado],
      i.puede_pagar, i.prioridad, i.menu, i.detalle_para, i.detalle_personalizado, i.detalle_listo, i.intolerancias, i.notas_dieta,
      i.necesidad_especial, i.pref_mesa, nom.get(i.mesa_id) || '', state.mesas.some((m) => m.capitan_id === i.id) ? 'Sí' : '',
      cubierto(i) ? 'Sí' : 'No']);
    const csv = [cab, ...filas].map((r) => r.map(csvCelda).join(';')).join('\r\n');
    descargar('invitados.csv', `﻿${csv}`, 'text/csv;charset=utf-8');
  };

  cont.append(
    h('div', { class: 'barra' },
      h('div', { class: 'filtros' },
        h('input', { type: 'search', placeholder: 'Buscar nombre, grupo, dieta…', value: f.q, oninput: (e) => { f.q = e.target.value; pintar(); } }),
        h('select', { value: f.grupo, onchange: (e) => { f.grupo = e.target.value; pintar(); } },
          h('option', { value: '' }, 'Todos los grupos'), grupos.map((g) => h('option', { value: g }, g))),
        h('select', { value: f.filtro, onchange: (e) => { f.filtro = e.target.value; pintar(); } },
          h('option', { value: '' }, 'Todos'),
          h('option', { value: 'sin_mesa' }, 'Sin mesa'),
          h('option', { value: 'pendiente' }, 'Convite: «no sé»'),
          h('option', { value: 'si' }, 'Convite: sí'),
          h('option', { value: 'no' }, 'No vienen'),
          h('option', { value: 'dieta' }, 'Con dieta o necesidad'),
          h('option', { value: 'ceremonia' }, 'Ceremonia: sí'),
          h('option', { value: 'ceremonia_dudosa' }, 'Ceremonia: «no sé»'),
          h('option', { value: 'ninos' }, 'Menú infantil'),
          h('option', { value: 'sin_cubierto' }, 'Sin cubierto (trabajadores)')),
        contador),
      h('div', { class: 'alta-rapida' },
        h('button', { class: 'btn primario', onclick: () => editarInvitado(null, ctx) }, '+ Invitado'),
        h('button', { class: 'btn', onclick: () => importar(ctx) }, 'Importar (pegar)'),
        h('button', { class: 'btn', onclick: exportar }, 'Exportar CSV'))),
    resumenEl,
    tabla,
    cards,
    h('datalist', { id: 'dl-grupos' }, [...new Set(state.invitados.map((i) => i.grupo).filter(Boolean))].map((g) => h('option', { value: g }))));
  pintarResumen();
  pintar();
  return cont;
}

function siguienteNumero(state) {
  return state.invitados.reduce((m, i) => Math.max(m, i.numero || 0), 0) + 1;
}

export function editarInvitado(inv, ctx) {
  const { state, A } = ctx;
  const nuevo = !inv;
  const b = inv || {
    nombre: '', grupo: '', asiste_ceremonia: 'No sé', invitacion: '', confirmado: 'pendiente', menu: 'Adulto', puede_pagar: '',
    prioridad: '', intolerancias: '', necesidad_especial: '', pref_mesa: '', detalle_para: '', detalle_personalizado: '',
    detalle_listo: '', notas_dieta: '', notas: '', mesa_id: null,
  };
  const txt = (v, max = 120, extra = {}) => h('input', { type: 'text', value: v || '', maxlength: String(max), ...extra });
  const nombre = txt(b.nombre, 120, { required: true });
  const grupo = txt(b.grupo, 60, { list: 'dl-grupos2' });
  const cer = selectDe(TRES.map((v) => [v, v === 'Si' ? 'Sí' : v]), b.asiste_ceremonia, () => {}, 'Ceremonia');
  const conv = selectDe(Object.entries(CONF), b.confirmado, () => {}, 'Convite');
  const menu = selectDe(MENUS.map((m) => [m, m]), b.menu || 'Adulto', () => {}, 'Menú');
  const mesa = selectDe([['', '— Sin mesa —'], ...state.mesas.map((m) => [m.id, m.nombre])], b.mesa_id || '', () => {}, 'Mesa');
  const inv_ = txt(b.invitacion, 60, { placeholder: 'Papel, Digital…' });
  const pagar = txt(b.puede_pagar, 20);
  const prio = txt(b.prioridad, 20);
  const intol = txt(b.intolerancias, 300);
  const nec = txt(b.necesidad_especial, 200);
  const notasDieta = txt(b.notas_dieta, 300);
  const capitan = h('input', { type: 'checkbox', checked: !nuevo && state.mesas.some((m) => m.capitan_id === inv.id) });
  const pref = txt(b.pref_mesa, 300, { placeholder: 'Sentar con / no sentar con…' });
  const detPara = txt(b.detalle_para, 30);
  const detPers = txt(b.detalle_personalizado, 300);
  const detListo = txt(b.detalle_listo, 30);
  const notas = h('textarea', { rows: '2', maxlength: '500', value: b.notas || '' });
  let cerrar;
  const form = h('form', {
    class: 'form',
    onsubmit: (e) => {
      e.preventDefault();
      const n = nombre.value.trim();
      if (!n) { nombre.focus(); return; }
      const datos = {
        nombre: n, grupo: grupo.value.trim(), asiste_ceremonia: cer.value, confirmado: conv.value, menu: menu.value,
        invitacion: inv_.value.trim(), puede_pagar: pagar.value.trim(), prioridad: prio.value.trim(),
        intolerancias: intol.value.trim(), notas_dieta: notasDieta.value.trim(), necesidad_especial: nec.value.trim(), pref_mesa: pref.value.trim(),
        detalle_para: detPara.value.trim(), detalle_personalizado: detPers.value.trim(), detalle_listo: detListo.value.trim(),
        notas: notas.value.trim(),
      };
      cerrar();
      if (nuevo) A.crear('invitados', { ...datos, numero: siguienteNumero(state), mesa_id: mesa.value || null });
      else {
        A.editar('invitados', inv.id, datos);
        if ((mesa.value || null) !== (inv.mesa_id || null)) A.mover(inv.id, mesa.value || null);
        const m = state.mesas.find((x) => x.id === (mesa.value || null));
        const era = state.mesas.find((x) => x.capitan_id === inv.id);
        if (capitan.checked && m && m.capitan_id !== inv.id) A.editar('mesas', m.id, { capitan_id: inv.id });
        else if (!capitan.checked && era) A.editar('mesas', era.id, { capitan_id: null });
      }
    },
  },
    h('div', { class: 'fila2' }, campo('Nombre', nombre), campo('Grupo', grupo)),
    h('div', { class: 'fila3' }, campo('Ceremonia', cer), campo('Convite', conv), campo('Menú', menu)),
    h('div', { class: 'fila2' }, campo('Mesa', mesa), campo('Invitación', inv_)),
    h('div', { class: 'fila2' }, campo('Dieta / alergia', intol), campo('Notas dieta', notasDieta)),
    campo('Necesidad especial', nec),
    campo('Preferencias de mesa', pref),
    nuevo ? null : h('label', { class: 'chk' }, capitan, 'Capitán de su mesa'),
    h('div', { class: 'fila2' }, campo('Puede pagar', pagar), campo('Prioridad', prio)),
    h('div', { class: 'fila3' }, campo('Detalle para', detPara), campo('Detalle personalizado', detPers), campo('Detalle listo', detListo)),
    campo('Notas', notas),
    h('datalist', { id: 'dl-grupos2' }, [...new Set(state.invitados.map((i) => i.grupo).filter(Boolean))].map((g) => h('option', { value: g }))),
    h('div', { class: 'acciones' },
      nuevo ? null : h('button', {
        type: 'button', class: 'btn peligro',
        onclick: () => { if (confirm(`¿Borrar a ${inv.nombre}?`)) { cerrar(); A.borrar('invitados', inv.id); } },
      }, 'Borrar'),
      h('span', { class: 'espacio' }),
      h('button', { type: 'button', class: 'btn', onclick: () => cerrar() }, 'Cancelar'),
      h('button', { type: 'submit', class: 'btn primario' }, nuevo ? 'Añadir' : 'Guardar')));
  cerrar = modal(nuevo ? 'Nuevo invitado' : b.nombre, form);
}

function importar(ctx) {
  const { state, A } = ctx;
  const area = h('textarea', {
    rows: '10', class: 'mono',
    placeholder: 'Pega aquí las filas copiadas de tu Excel.\nColumnas: Nº, Nombre, Grupo, Asist. ceremonia, Invitación\n(con o sin fila de cabecera)',
  });
  const omitir = h('input', { type: 'checkbox', checked: true });
  const info = h('p', { class: 'ayuda' }, 'Nada que importar todavía.');
  const boton = h('button', { type: 'button', class: 'btn primario', disabled: true }, 'Importar');
  let cerrar;
  const existentes = new Set(state.invitados.map((i) => norm(i.nombre)));
  const calcular = () => {
    const { filas, omitidas } = parseImport(area.value);
    const nuevas = omitir.checked ? filas.filter((x) => !existentes.has(norm(x.nombre))) : filas;
    info.textContent = filas.length
      ? `Se importarán ${nuevas.length} invitados` +
        (filas.length - nuevas.length ? ` (${filas.length - nuevas.length} ya existen)` : '') +
        (omitidas ? ` · ${omitidas} líneas sin nombre ignoradas` : '') + '.'
      : 'Nada que importar todavía.';
    boton.disabled = !nuevas.length;
    return nuevas;
  };
  area.addEventListener('input', calcular);
  omitir.addEventListener('change', calcular);
  boton.addEventListener('click', async () => {
    const nuevas = calcular();
    if (!nuevas.length) return;
    let n = siguienteNumero(state);
    const filas = nuevas.map((x) => ({ ...x, numero: x.numero ?? n++ }));
    cerrar();
    await A.crearVarios('invitados', filas);
    toast(`${filas.length} invitados importados`);
  });
  cerrar = modal('Importar invitados (pegar)', h('div', { class: 'form' },
    h('p', { class: 'ayuda' }, 'Copia las celdas en Excel (Ctrl+C) y pégalas aquí (Ctrl+V). También vale un CSV.'),
    area,
    h('label', { class: 'chk' }, omitir, 'Saltar los que ya están en la lista (mismo nombre)'),
    info,
    h('div', { class: 'acciones' }, h('span', { class: 'espacio' }),
      h('button', { type: 'button', class: 'btn', onclick: () => cerrar() }, 'Cancelar'), boton)));
}
