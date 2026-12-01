import { h, fmtFecha } from '../ui.js';
import { resumenTareas, urgentes, motivo, resumenInvitados, ocupacion, estadoMesa, resumenGastos, eur, num2 } from '../logic.js';
import { editarTarea } from './tareas.js';
import { fotoNovios } from '../tema.js';

const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0);

function kpi(valor, etiqueta, clase, alClick) {
  return h('button', { class: `kpi ${clase || ''}`, onclick: alClick },
    h('b', null, valor), h('span', null, etiqueta));
}

function barra(partes) {
  return h('div', { class: 'barra-prog' }, partes.map(([p, color]) => {
    const s = h('span', { class: color });
    s.style.width = `${p}%`;
    return s;
  }));
}

export function render(ctx) {
  const { state, A, ir } = ctx;
  const hoy = new Date();
  const rt = resumenTareas(state.tareas, hoy);
  const ri = resumenInvitados(state.invitados, state.mesas);
  const dias = state.config ? Math.ceil((new Date(`${state.config.fecha_boda}T12:00:00`) - hoy) / 86400000) : null;
  const objetivo = state.config ? state.config.cubiertos_objetivo : 0;

  const precio = Number(state.config?.precio_cubierto) || 80;
  const rg = resumenGastos(state.gastos, state.pagos, state.cobros, precio);

  const urg = urgentes(state.tareas, hoy, 8);
  const lista = urg.length
    ? urg.map((t) => {
        const m = motivo(t, hoy);
        return h('div', { class: 'urg' },
          h('input', {
            type: 'checkbox', 'aria-label': 'Marcar como hecha',
            onchange: () => A.editar('tareas', t.id, { estado: 'hecho' }),
          }),
          h('div', { class: 'urg-cuerpo', onclick: () => editarTarea(t, ctx) },
            h('div', { class: 't-titulo' }, t.titulo),
            h('div', { class: 't-meta' },
              h('span', { class: 'chip-a' }, t.area),
              t.responsable_tipo === 'delegada' ? h('span', { class: 'chip-r r-delegada' }, `👤 ${t.responsable_nombre || 'Delegada'}`) : null,
              t.responsable_tipo === 'sin_asignar' ? h('span', { class: 'chip-r r-sin_asignar' }, '❓ Sin asignar') : null,
              t.fecha_limite ? h('span', { class: 'chip-f' }, `📅 ${fmtFecha(t.fecha_limite)}`) : null)),
          h('span', { class: `motivo m-${m.tono}` }, m.texto));
      })
    : h('p', { class: 'vacio' }, state.tareas.length ? '🎉 No queda nada pendiente.' : 'Aún no hay tareas. Ve a la pestaña Tareas.');

  const mesasLlenas = state.mesas.filter((m) => estadoMesa(ocupacion(m, state.invitados), m.capacidad) === 'over');
  const huecos = state.mesas.reduce((s, m) => s + Math.max(0, m.capacidad - ocupacion(m, state.invitados)), 0);

  return h('div', { class: 'resumen' },
    h('section', { class: 'hero' },
      fotoNovios('foto-hero'),
      h('div', { class: 'hero-texto' },
        h('div', { class: 'hero-dias' }, dias === null ? '' : dias > 1 ? `Faltan ${dias} días` : dias === 1 ? '¡Mañana es la boda!' : dias === 0 ? '¡Hoy es el gran día!' : '¡Ya estáis casados!'),
        h('div', { class: 'hero-fecha' }, state.config ? fmtFecha(state.config.fecha_boda) : '')),
      h('div', { class: 'hero-prog hero-texto' },
        h('div', { class: 'hero-pct' }, `${pct(rt.hecho, rt.total)}%`),
        h('small', null, `${rt.hecho} de ${rt.total} tareas hechas`))),

    h('section', { class: 'kpis' },
      kpi(rt.hecho, 'Hechas', 'k-hecho', () => ir('tareas')),
      kpi(rt.delegada, 'Delegadas', 'k-delegada', () => ir('tareas')),
      kpi(rt.nosotros, 'Nos tocan', 'k-nosotros', () => ir('tareas')),
      kpi(rt.sin_asignar, 'Sin asignar', rt.sin_asignar ? 'k-alerta' : 'k-sin', () => ir('tareas')),
      kpi(rt.sinAvisar, 'Sin avisar', rt.sinAvisar ? 'k-alerta' : 'k-sin', () => ir('tareas')),
      kpi(rt.vencidas, 'Vencidas', rt.vencidas ? 'k-alerta' : 'k-sin', () => ir('tareas'))),
    h('div', { class: 'cols' },
      h('section', { class: 'tarjeta-bloque grande' },
        h('h2', null, 'Lo más urgente ahora'),
        h('div', { class: 'urg-lista' }, lista)),
      h('div', { class: 'lateral' },
        h('section', { class: 'tarjeta-bloque' },
          h('h2', null, 'Invitados'),
          h('div', { class: 'num-grande' }, `${ri.activos}`, h('small', null, objetivo ? ` de ${objetivo} cubiertos` : ' invitados')),
          objetivo ? barra([[Math.min(100, pct(ri.activos, objetivo)), 'v-azul']]) : null,
          h('ul', { class: 'datos' },
            h('li', null, h('b', null, ri.confirmados), ' confirmados'),
            h('li', null, h('b', null, ri.pendientes), ' «no sé» para el convite'),
            h('li', null, h('b', null, ri.noVienen), ' no vienen'),
            h('li', null, h('b', null, ri.ninos), ' niños (menú infantil)'),
            h('li', { class: ri.conIntolerancia ? 'aviso' : '' }, h('b', null, ri.conIntolerancia), ' con dieta o necesidad')),
          h('button', { class: 'btn', onclick: () => ir('invitados') }, 'Ver invitados')),
        h('section', { class: 'tarjeta-bloque' },
          h('h2', null, 'Mesas'),
          h('div', { class: 'num-grande' }, `${state.mesas.length}`, h('small', null, ' mesas')),
          h('ul', { class: 'datos' },
            h('li', { class: ri.sinMesa ? 'aviso' : '' }, h('b', null, ri.sinMesa), ' invitados sin mesa'),
            h('li', null, h('b', null, huecos), ' huecos libres'),
            h('li', { class: mesasLlenas.length ? 'aviso' : '' }, h('b', null, mesasLlenas.length), ' mesas pasadas de aforo')),
          h('button', { class: 'btn', onclick: () => ir('mesas') }, 'Ir a las mesas')),
        h('section', { class: 'tarjeta-bloque' },
          h('h2', null, 'Dinero'),
          h('div', { class: 'num-grande' }, eur(rg.pagado), h('small', null, ` pagados de ${eur(rg.previsto)}`)),
          rg.previsto ? barra([[Math.min(100, pct(rg.pagado, rg.previsto)), rg.pendiente < 0 ? 'v-rojo' : 'v-verde']]) : null,
          h('ul', { class: 'datos' },
            h('li', { class: rg.pendiente < 0 ? 'aviso' : '' }, h('b', null, eur(rg.pendiente)), ' pendiente de pagar'),
            h('li', null, h('b', null, eur(rg.recibido)), ` recibido (${num2(rg.cubiertosCobrados)} cubiertos)`),
            h('li', null, h('b', null, eur(rg.neto)), ' coste real hasta hoy')),
          h('button', { class: 'btn', onclick: () => ir('gastos') }, 'Ver gastos')))));
}
