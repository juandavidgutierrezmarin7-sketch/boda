import { h, modal, campo, toast } from '../ui.js';
import { norm, cubierto, ocupacion, estadoMesa, colorGrupo, autoReparto } from '../logic.js';

const f = { q: '', grupo: '' };

function chip(inv, ctx, mesa) {
  const c = h('div', {
    class: `chip${cubierto(inv) ? '' : ' no-viene'}`,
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
  const panel = h('aside', { class: 'panel-sin-mesa' },
    titulo,
    h('input', { type: 'search', placeholder: 'Buscar…', value: f.q, oninput: (e) => { f.q = e.target.value; pintarLista(); } }),
    h('select', { value: f.grupo, onchange: (e) => { f.grupo = e.target.value; pintarLista(); } },
      h('option', { value: '' }, 'Todos los grupos'), grupos.map((g) => h('option', { value: g }, g))),
    lista,
    h('p', { class: 'ayuda' }, 'Arrastra a una mesa. En el móvil, toca a la persona para moverla.'));
  zonaSoltar(panel, (id) => A.mover(id, null));

  const rejilla = h('div', { class: 'rejilla-mesas' });
  if (!state.mesas.length) {
    rejilla.append(h('div', { class: 'vacio-grande' },
      h('p', null, 'Todavía no hay mesas.'),
      h('button', { class: 'btn primario', onclick: () => mesasEnBloque(ctx) }, 'Crear mesas')));
  }
  for (const m of state.mesas) {
    const miembros = state.invitados
      .filter((i) => i.mesa_id === m.id)
      .sort((a, b) => (b.id === m.capitan_id) - (a.id === m.capitan_id) || (a.numero ?? 1e9) - (b.numero ?? 1e9));
    const n = ocupacion(m, state.invitados);
    const est = estadoMesa(n, m.capacidad);
    const card = h('div', { class: `mesa e-${est}` },
      h('div', { class: 'mesa-cab' },
        h('span', { class: 'mesa-nombre' }, m.nombre),
        h('span', { class: 'mesa-n' }, `${n}/${m.capacidad}`),
        h('button', { class: 'icono', type: 'button', title: 'Editar mesa', 'aria-label': 'Editar mesa', onclick: () => editarMesa(m, ctx) }, '✎')),
      h('div', { class: 'chips' }, miembros.length ? miembros.map((i) => chip(i, ctx, m)) : h('p', { class: 'vacio' }, 'Arrastra invitados aquí')),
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
        }, 'Vaciar mesas'))),
    h('div', { class: 'mesas-layout' }, panel, rejilla));
  pintarLista();
  return cont;
}

function accionesInvitado(inv, ctx) {
  const { state, A } = ctx;
  const mesa = state.mesas.find((m) => m.id === inv.mesa_id);
  let cerrar;
  const sel = h('select', { value: inv.mesa_id || '' },
    h('option', { value: '' }, '— Sin mesa —'),
    state.mesas.map((m) => h('option', { value: m.id }, `${m.nombre} (${ocupacion(m, state.invitados)}/${m.capacidad})`)));
  sel.addEventListener('change', () => { cerrar(); A.mover(inv.id, sel.value || null); });
  cerrar = modal(inv.nombre, h('div', { class: 'form' },
    h('p', { class: 'ayuda' }, [inv.grupo || 'Sin grupo', inv.intolerancias ? `⚠ ${inv.intolerancias}` : ''].filter(Boolean).join(' · ')),
    campo('Mover a', sel),
    h('div', { class: 'acciones' },
      mesa ? h('button', {
        class: 'btn', type: 'button',
        onclick: () => { cerrar(); A.editar('mesas', mesa.id, { capitan_id: mesa.capitan_id === inv.id ? null : inv.id }); },
      }, mesa.capitan_id === inv.id ? 'Quitar de capitán' : '⭐ Hacer capitán de mesa') : null,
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
