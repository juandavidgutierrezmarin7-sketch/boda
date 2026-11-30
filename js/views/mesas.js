import { h, modal, campo, toast } from '../ui.js';
import { editarInvitado } from './invitados.js';
import { norm, cubierto, ocupacion, estadoMesa, colorGrupo, autoReparto } from '../logic.js';

const f = { q: '', grupo: '', mq: '', mfiltro: '', abierto: false };

function chip(inv, ctx, mesa) {
  const hit = f.mq && norm(inv.nombre).includes(norm(f.mq));
  const c = h('div', {
    class: `chip${cubierto(inv) ? '' : ' no-viene'}${hit ? ' hit' : ''}`,
    draggable: 'true',
    title: [inv.grupo, inv.menu === 'Infantil' ? 'Menú infantil' : '', inv.intolerancias ? `⚠ ${inv.intolerancias}` : '',
      inv.necesidad_especial ? `♿ ${inv.necesidad_especial}` : '', inv.pref_mesa ? `🪑 ${inv.pref_mesa}` : ''].filter(Boolean).join(' · '),
    ondragstart: (e) => { e.dataTransfer.setData('text/plain', inv.id); e.dataTransfer.effectAllowed = 'move'; },
    onclick: () => accionesInvitado(inv, ctx),
  },
    mesa && mesa.capitan_id === inv.id ? h('span', { class: 'capitan' }, '⭐') : null,
    h('span', { class: 'chip-nombre' }, inv.nombre),
    inv.menu === 'Infantil' ? h('span', { class: 'chip-nino' }, '🧒') : null,
    inv.intolerancias || inv.necesidad_especial ? h('span', { class: 'chip-aviso' }, '⚠') : null,
    inv.pref_mesa ? h('span', { class: 'chip-pref' }, '🪑') : null);
  c.style.setProperty('--g', colorGrupo(inv.grupo));
  return c;
}

function zonaSoltar(el, alSoltar) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('sobre'); });
  el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('sobre'); });
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('sobre');
    const id = e.dataTransfer.getData('text/plain');
    if (id) alSoltar(id);
  });
}

export function render(ctx) {
  const { state, A } = ctx;
  const cont = h('div', { class: 'vista-mesas' });
  const lista = h('div', { class: 'sin-mesa-lista' });
  const titulo = h('h3');

  const sinMesa = () => {
    const ids = new Set(state.mesas.map((m) => m.id));
    return state.invitados.filter((i) => cubierto(i) && (!i.mesa_id || !ids.has(i.mesa_id)));
  };

  const pintarLista = () => {
    const todos = sinMesa();
    const vis = todos.filter((i) =>
      (!f.q || norm(`${i.nombre} ${i.grupo}`).includes(norm(f.q))) && (!f.grupo || (i.grupo || '(sin grupo)') === f.grupo));
    titulo.textContent = `Sin mesa (${todos.length})`;
    lista.replaceChildren();
    if (!vis.length) { lista.append(h('p', { class: 'vacio' }, todos.length ? 'Nadie con esos filtros.' : '🎉 Todos tienen mesa')); return; }
    const porGrupo = new Map();
    for (const i of vis) {
      const g = i.grupo || '(sin grupo)';
      if (!porGrupo.has(g)) porGrupo.set(g, []);
      porGrupo.get(g).push(i);
    }
    for (const [g, ms] of [...porGrupo.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'))) {
      lista.append(h('div', { class: 'grupo-cab' }, g, h('small', null, ms.length)), h('div', { class: 'chips' }, ms.map((i) => chip(i, ctx, null))));
    }
  };

  const grupos = [...new Set(state.invitados.map((i) => i.grupo || '(sin grupo)'))].sort((a, b) => a.localeCompare(b, 'es'));
  const cierra = h('button', { class: 'btn cerrar-hoja', type: 'button', onclick: () => { f.abierto = false; actualizarHoja(); } }, 'Cerrar ✕');
  const panel = h('aside', { class: 'panel-sin-mesa', id: 'mesa-cero' },
    h('div', { class: 'panel-cab' }, titulo, cierra),
    h('input', { type: 'search', placeholder: 'Buscar en Mesa 0…', value: f.q, oninput: (e) => { f.q = e.target.value; pintarLista(); } }),
    h('select', { value: f.grupo, onchange: (e) => { f.grupo = e.target.value; pintarLista(); } },
      h('option', { value: '' }, 'Todos los grupos'), grupos.map((g) => h('option', { value: g }, g))),
    lista,
    h('p', { class: 'ayuda' }, 'Toca a una persona para elegir su mesa. En el ordenador también puedes arrastrar.'));
  zonaSoltar(panel, (id) => A.mover(id, null));

  const barraCero = h('button', { class: 'barra-cero', type: 'button', onclick: () => { f.abierto = !f.abierto; actualizarHoja(); } });
  function actualizarHoja() {
    panel.classList.toggle('abierto', f.abierto);
    barraCero.classList.toggle('on', f.abierto);
    const n = sinMesa().length;
    barraCero.textContent = `${f.abierto ? '▾' : '▴'} Mesa 0 · sin mesa (${n})`;
    barraCero.classList.toggle('aviso', n > 0);
  }

  const rejilla = h('div', { class: 'rejilla-mesas' });
  const pintarRejilla = () => {
    rejilla.replaceChildren();
    if (!state.mesas.length) {
      rejilla.append(h('div', { class: 'vacio-grande' },
        h('p', null, 'Todavía no hay mesas.'),
        h('button', { class: 'btn primario', onclick: () => mesasEnBloque(ctx) }, 'Crear mesas')));
      return;
    }
    let vistas = 0;
    for (const m of state.mesas) {
      const miembros = state.invitados
        .filter((i) => i.mesa_id === m.id)
        .sort((a, b) => (b.id === m.capitan_id) - (a.id === m.capitan_id) || (a.numero ?? 1e9) - (b.numero ?? 1e9));
      const n = ocupacion(m, state.invitados);
      const est = estadoMesa(n, m.capacidad);
      if (f.mfiltro === 'huecos' && !(n < m.capacidad)) continue;
      if (f.mfiltro === 'over' && est !== 'over') continue;
      if (f.mq && !miembros.some((i) => norm(i.nombre).includes(norm(f.mq))) && !norm(m.nombre).includes(norm(f.mq))) continue;
      vistas++;
      const card = h('div', { class: `mesa e-${est}` },
        h('div', { class: 'mesa-cab' },
          h('span', { class: 'mesa-nombre' }, m.nombre),
          h('span', { class: 'mesa-n' }, `${n}/${m.capacidad}`),
          h('button', { class: 'icono', type: 'button', title: 'Editar mesa', 'aria-label': 'Editar mesa', onclick: () => editarMesa(m, ctx) }, '✎')),
        h('div', { class: 'chips' }, miembros.length ? miembros.map((i) => chip(i, ctx, m)) : h('p', { class: 'vacio' }, 'Vacía · toca a alguien de Mesa 0')),
        h('div', { class: 'mesa-pie' }, est === 'over' ? `⚠ ${n - m.capacidad} de más` : est === 'full' ? 'Completa' : `${m.capacidad - n} libres`));
      zonaSoltar(card, (id) => {
        const inv = state.invitados.find((i) => i.id === id);
        if (inv && inv.mesa_id !== m.id) {
          A.mover(id, m.id);
          if (n + 1 > m.capacidad) toast(`${m.nombre} se pasa de aforo`, 'error');
        }
      });
      rejilla.append(card);
    }
    if (!vistas) rejilla.append(h('p', { class: 'vacio' }, 'Ninguna mesa coincide con ese filtro.'));
  };

  const autoReparto_ = () => {
    const { asignaciones, sinSitio } = autoReparto(state.invitados, state.mesas);
    if (!asignaciones.length) { toast(sinSitio.length ? 'No hay huecos libres en las mesas' : 'No hay nadie sin mesa'); return; }
    if (!confirm(`Se sentarán ${asignaciones.length} invitados sin mesa, agrupados por «grupo».` +
      (sinSitio.length ? `\nQuedarán ${sinSitio.length} sin sitio por falta de huecos.` : '') + '\n¿Continuar?')) return;
    A.repartir(asignaciones);
  };

  cont.append(
    h('div', { class: 'barra' },
      h('div', { class: 'alta-rapida' },
        h('button', { class: 'btn primario', onclick: autoReparto_ }, 'Reparto automático por grupo'),
        h('button', { class: 'btn', onclick: () => mesasEnBloque(ctx) }, '+ Mesas'),
        h('button', {
          class: 'btn peligro',
          onclick: () => { if (confirm('¿Quitar a TODOS los invitados de sus mesas?')) A.vaciarMesas(); },
        }, 'Vaciar mesas')),
      h('div', { class: 'filtros' },
        h('input', { type: 'search', placeholder: 'Buscar persona o mesa…', value: f.mq, oninput: (e) => { f.mq = e.target.value; pintarRejilla(); } }),
        h('select', { value: f.mfiltro, 'aria-label': 'Filtrar mesas', onchange: (e) => { f.mfiltro = e.target.value; pintarRejilla(); } },
          h('option', { value: '' }, 'Todas las mesas'),
          h('option', { value: 'huecos' }, 'Con huecos libres'),
          h('option', { value: 'over' }, 'Pasadas de aforo')))),
    h('div', { class: 'mesas-layout' }, panel, rejilla),
    barraCero);
  pintarRejilla();
  actualizarHoja();
  pintarLista();
  return cont;
}

function accionesInvitado(inv, ctx) {
  const { state, A } = ctx;
  const mesa = state.mesas.find((m) => m.id === inv.mesa_id);
  let cerrar;
  const ir = (mesaId, m) => {
    cerrar();
    A.mover(inv.id, mesaId);
    if (m && ocupacion(m, state.invitados) + (cubierto(inv) ? 1 : 0) > m.capacidad) toast(`${m.nombre} se pasa de aforo`, 'error');
  };
  const opcion = (txt, sub, activa, alClick, clases = '') => h('button', {
    type: 'button', class: `opcion-mesa${activa ? ' actual' : ''} ${clases}`, onclick: alClick,
  }, h('span', null, txt), h('small', null, sub));
  const lista = h('div', { class: 'lista-mesas' });
  const buscar = h('input', { type: 'search', placeholder: 'Buscar mesa…' });
  const pintar = () => {
    const q = norm(buscar.value);
    lista.replaceChildren(...[
      !q || norm('mesa 0 sin mesa').includes(q)
        ? opcion('↩ Mesa 0 (sin mesa)', '', !inv.mesa_id, () => ir(null, null), 'cero') : null,
      ...state.mesas.filter((m) => !q || norm(m.nombre).includes(q)).map((m) => {
        const n = ocupacion(m, state.invitados);
        const libres = m.capacidad - n;
        return opcion(m.nombre, libres > 0 ? `${libres} libres` : libres === 0 ? 'completa' : `⚠ ${-libres} de más`, m.id === inv.mesa_id,
          () => { if (m.id !== inv.mesa_id) ir(m.id, m); else cerrar(); }, libres <= 0 ? 'llena' : '');
      })].filter(Boolean));
  };
  buscar.addEventListener('input', pintar);
  pintar();
  cerrar = modal(inv.nombre, h('div', { class: 'form' },
    h('p', { class: 'ayuda' }, [inv.grupo || 'Sin grupo', inv.menu === 'Infantil' ? '🧒 infantil' : '', inv.intolerancias ? `⚠ ${inv.intolerancias}` : '',
      inv.pref_mesa ? `🪑 ${inv.pref_mesa}` : ''].filter(Boolean).join(' · ')),
    mesa ? h('p', { class: 'ayuda' }, `Ahora en: ${mesa.nombre}`) : h('p', { class: 'ayuda' }, 'Ahora en Mesa 0 (sin mesa)'),
    buscar,
    lista,
    h('div', { class: 'acciones' },
      mesa ? h('button', {
        class: 'btn', type: 'button',
        onclick: () => { cerrar(); A.editar('mesas', mesa.id, { capitan_id: mesa.capitan_id === inv.id ? null : inv.id }); },
      }, mesa.capitan_id === inv.id ? 'Quitar de capitán' : '⭐ Hacer capitán') : null,
      h('button', { class: 'btn', type: 'button', onclick: () => { cerrar(); editarInvitado(inv, ctx); } }, 'Editar ficha'),
      h('span', { class: 'espacio' }),
      h('button', { class: 'btn', type: 'button', onclick: () => cerrar() }, 'Cerrar'))));
}

function editarMesa(m, ctx) {
  const { state, A } = ctx;
  const nombre = h('input', { type: 'text', value: m.nombre, maxlength: '60', required: true });
  const cap = h('input', { type: 'number', value: String(m.capacidad), min: '1', max: '40' });
  const miembros = state.invitados.filter((i) => i.mesa_id === m.id);
  const capitan = h('select', { value: m.capitan_id || '' },
    h('option', { value: '' }, '— Sin capitán —'), miembros.map((i) => h('option', { value: i.id }, i.nombre)));
  let cerrar;
  const form = h('form', {
    class: 'form',
    onsubmit: (e) => {
      e.preventDefault();
      const c = Math.max(1, Math.min(40, parseInt(cap.value, 10) || m.capacidad));
      const nom = nombre.value.trim();
      if (!nom) return;
      cerrar();
      A.editar('mesas', m.id, { nombre: nom, capacidad: c, capitan_id: capitan.value || null });
    },
  },
    h('div', { class: 'fila2' }, campo('Nombre', nombre), campo('Plazas', cap)),
    campo('Capitán de mesa', capitan),
    h('div', { class: 'acciones' },
      h('button', {
        type: 'button', class: 'btn peligro',
        onclick: () => { if (confirm(`¿Borrar ${m.nombre}? Sus invitados quedarán sin mesa.`)) { cerrar(); A.borrar('mesas', m.id); } },
      }, 'Borrar mesa'),
      h('span', { class: 'espacio' }),
      h('button', { type: 'button', class: 'btn', onclick: () => cerrar() }, 'Cancelar'),
      h('button', { type: 'submit', class: 'btn primario' }, 'Guardar')));
  cerrar = modal('Editar mesa', form);
}

function mesasEnBloque(ctx) {
  const { state, A } = ctx;
  const num = h('input', { type: 'number', value: '10', min: '1', max: '60' });
  const cap = h('input', { type: 'number', value: '12', min: '1', max: '40' });
  let cerrar;
  cerrar = modal('Crear mesas', h('form', {
    class: 'form',
    onsubmit: (e) => {
      e.preventDefault();
      const n = Math.max(1, Math.min(60, parseInt(num.value, 10) || 1));
      const c = Math.max(1, Math.min(40, parseInt(cap.value, 10) || 12));
      cerrar();
      A.crearMesas(n, c);
    },
  },
    h('p', { class: 'ayuda' }, `Ahora hay ${state.mesas.length} mesas. Se añadirán a continuación, con nombre «Mesa N».`),
    h('div', { class: 'fila2' }, campo('¿Cuántas mesas?', num), campo('Plazas por mesa', cap)),
    h('div', { class: 'acciones' }, h('span', { class: 'espacio' }),
      h('button', { type: 'button', class: 'btn', onclick: () => cerrar() }, 'Cancelar'),
      h('button', { type: 'submit', class: 'btn primario' }, 'Crear'))));
}
