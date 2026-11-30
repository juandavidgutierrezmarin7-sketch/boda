import { h, modal, campo, fmtFecha } from '../ui.js';
import { AREAS, BLOQUES, bloqueDeArea, diasHasta, norm } from '../logic.js';

const esMovil = () => !!(window.matchMedia && window.matchMedia('(max-width: 860px)').matches);
const f = { vista: esMovil() ? 'lista' : 'tablero', bloque: 'todo', area: '', quien: '', q: '', ocultarHechas: false };
const COLS = [['pendiente', 'Pendiente'], ['en_curso', 'En curso'], ['hecho', 'Hecho']];
const RESP = { nosotros: '🙋 Nosotros', delegada: '👤 Delegada', sin_asignar: '❓ Sin asignar' };

function respTexto(t) {
  if (t.responsable_tipo === 'delegada') return `👤 ${t.responsable_nombre || 'Delegada'}`;
  return RESP[t.responsable_tipo] || RESP.nosotros;
}

const enBloque = (t) => f.bloque === 'todo' || (t.bloque || 'general') === f.bloque;

function visibles(ts) {
  return ts.filter((t) =>
    enBloque(t) &&
    (!f.area || t.area === f.area) &&
    (!f.quien || (f.quien === 'sin_avisar' ? t.responsable_tipo === 'delegada' && !t.avisado && t.estado !== 'hecho' : t.responsable_tipo === f.quien)) &&
    (!f.ocultarHechas || t.estado !== 'hecho') &&
    (!f.q || norm(`${t.titulo} ${t.notas} ${t.responsable_nombre} ${t.area}`).includes(norm(f.q))));
}

const PESO = { alta: 0, media: 1, baja: 2 };
function ordenar(ts) {
  return [...ts].sort((a, b) => {
    const da = a.fecha_limite || '9999', db = b.fecha_limite || '9999';
    return da.localeCompare(db) || PESO[a.prioridad] - PESO[b.prioridad] || a.titulo.localeCompare(b.titulo, 'es');
  });
}

function chipsExtra(t) {
  return [
    t.fase ? h('span', { class: 'chip-fase' }, t.fase) : null,
    t.categoria ? h('span', { class: 'chip-fase' }, t.categoria) : null,
    t.responsable_tipo === 'delegada' && !t.avisado && t.estado !== 'hecho' ? h('span', { class: 'chip-aviso' }, '📣 sin avisar') : null,
  ];
}

function chipFecha(t) {
  if (!t.fecha_limite) return null;
  const d = diasHasta(t.fecha_limite);
  const tarde = d !== null && d < 0 && t.estado !== 'hecho';
  return h('span', { class: tarde ? 'chip-f tarde' : 'chip-f' }, `${tarde ? '⚠ ' : '📅 '}${fmtFecha(t.fecha_limite)}`);
}

function tarjeta(t, ctx) {
  return h('div', {
    class: `tarjeta pr-${t.prioridad}${t.estado === 'hecho' ? ' hecha' : ''}`,
    draggable: 'true',
    ondragstart: (e) => { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; },
    onclick: () => editarTarea(t, ctx),
  },
    h('div', { class: 't-titulo' }, t.titulo),
    h('div', { class: 't-meta' },
      h('span', { class: 'chip-a' }, t.area),
      h('span', { class: `chip-r r-${t.responsable_tipo}` }, respTexto(t)),
      chipsExtra(t),
      chipFecha(t)));
}

function fila(t, ctx) {
  return h('div', { class: `fila-t pr-${t.prioridad}${t.estado === 'hecho' ? ' hecha' : ''}`, onclick: () => editarTarea(t, ctx) },
    h('input', {
      type: 'checkbox',
      checked: t.estado === 'hecho',
      'aria-label': 'Marcar como hecha',
      onclick: (e) => e.stopPropagation(),
      onchange: (e) => ctx.A.editar('tareas', t.id, { estado: e.target.checked ? 'hecho' : 'pendiente' }),
    }),
    h('div', { class: 'fila-cuerpo' },
      h('div', { class: 't-titulo' }, t.titulo),
      h('div', { class: 't-meta' },
        t.estado === 'en_curso' ? h('span', { class: 'chip-e' }, 'En curso') : null,
        h('span', { class: `chip-r r-${t.responsable_tipo}` }, respTexto(t)),
        chipsExtra(t),
        chipFecha(t),
        t.detalle ? h('span', { class: 'nota' }, t.detalle) : null,
        t.notas ? h('span', { class: 'nota' }, t.notas) : null)));
}

export function render(ctx) {
  const { state, A } = ctx;
  const cont = h('div', { class: 'vista-tareas' });
  const zona = h('div', { class: 'zona-tareas' });

  const pintar = () => {
    zona.replaceChildren();
    const ts = visibles(state.tareas);
    if (!state.tareas.length) {
      zona.append(h('div', { class: 'vacio-grande' },
        h('p', null, 'Todavía no hay tareas.'),
        h('button', { class: 'btn primario', onclick: () => A.cargarEjemplo() }, 'Cargar tareas de ejemplo (39)'),
        h('p', { class: 'ayuda' }, 'Después las ajustas, borras o añades las tuyas.')));
      return;
    }
    if (!ts.length) { zona.append(h('div', { class: 'vacio-grande' }, 'No hay tareas con esos filtros.')); return; }
    if (f.vista === 'tablero') {
      const tablero = h('div', { class: 'tablero' });
      for (const [estado, titulo] of COLS) {
        const lista = ordenar(ts.filter((t) => t.estado === estado));
        const col = h('div', { class: `columna c-${estado}` },
          h('h3', null, titulo, h('span', { class: 'n' }, lista.length)),
          h('div', { class: 'col-lista' }, lista.length ? lista.map((t) => tarjeta(t, ctx)) : h('p', { class: 'vacio' }, 'Nada aquí')));
        col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('sobre'); });
        col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('sobre'); });
        col.addEventListener('drop', (e) => {
          e.preventDefault();
          col.classList.remove('sobre');
          const id = e.dataTransfer.getData('text/plain');
          const t = state.tareas.find((x) => x.id === id);
          if (t && t.estado !== estado) A.editar('tareas', id, { estado });
        });
        tablero.append(col);
      }
      zona.append(tablero);
    } else {
      const areas = [...new Set(ts.map((t) => t.area))];
      areas.sort((a, b) => (AREAS.indexOf(a) + 1 || 99) - (AREAS.indexOf(b) + 1 || 99) || a.localeCompare(b, 'es'));
      for (const a of areas) {
        const g = ordenar(ts.filter((t) => t.area === a));
        const hechas = g.filter((t) => t.estado === 'hecho').length;
        zona.append(h('h3', { class: 'grupo-area' }, a, h('small', null, `${hechas}/${g.length}`)), g.map((t) => fila(t, ctx)));
      }
    }
  };

  const areasSel = [...new Set([...AREAS, ...state.tareas.map((t) => t.area)])];
  const nuevoTitulo = h('input', { type: 'text', placeholder: 'Nueva tarea… (Enter para añadir)', maxlength: '200' });
  const nuevoArea = h('select', { 'aria-label': 'Área' }, areasSel.map((a) => h('option', { value: a }, a)));
  const anadir = () => {
    const titulo = nuevoTitulo.value.trim();
    if (!titulo) return;
    nuevoTitulo.value = '';
    const bloque = f.bloque === 'todo' ? bloqueDeArea(nuevoArea.value) : f.bloque;
    A.crear('tareas', { titulo, area: nuevoArea.value, bloque });
  };
  nuevoTitulo.addEventListener('keydown', (e) => { if (e.key === 'Enter') anadir(); });

  const btnVista = (v, txt) => h('button', {
    class: `seg${f.vista === v ? ' on' : ''}`,
    onclick: () => { f.vista = v; ctx.repintar(); },
  }, txt);

  const conteo = (b) => {
    const ts = b === 'todo' ? state.tareas : state.tareas.filter((t) => (t.bloque || 'general') === b);
    return [ts.filter((t) => t.estado !== 'hecho').length, ts.length];
  };
  const selector = h('div', { class: 'bloques', role: 'tablist' },
    [...BLOQUES, ['todo', 'Todo']].map(([b, nombre]) => {
      const [pend, tot] = conteo(b);
      return h('button', {
        class: `bloque-btn${f.bloque === b ? ' on' : ''}`,
        role: 'tab',
        'aria-selected': String(f.bloque === b),
        onclick: () => { f.bloque = b; ctx.repintar(); },
      }, nombre, h('small', null, `${pend}/${tot}`));
    }));

  cont.append(
    selector,
    h('div', { class: 'barra' },
      h('div', { class: 'alta-rapida' }, nuevoTitulo, nuevoArea,
        h('button', { class: 'btn primario', onclick: anadir }, 'Añadir'),
        h('button', { class: 'btn', onclick: () => editarTarea(null, ctx) }, 'Con detalles…')),
      h('div', { class: 'filtros' },
        h('input', { type: 'search', placeholder: 'Buscar…', value: f.q, oninput: (e) => { f.q = e.target.value; pintar(); } }),
        h('select', { value: f.area, onchange: (e) => { f.area = e.target.value; pintar(); } },
          h('option', { value: '' }, 'Todas las áreas'), areasSel.map((a) => h('option', { value: a }, a))),
        h('select', { value: f.quien, onchange: (e) => { f.quien = e.target.value; pintar(); } },
          h('option', { value: '' }, 'Todos los responsables'),
          h('option', { value: 'nosotros' }, 'Nosotros'),
          h('option', { value: 'delegada' }, 'Delegadas'),
          h('option', { value: 'sin_asignar' }, 'Sin asignar'),
          h('option', { value: 'sin_avisar' }, 'Delegadas sin avisar')),
        h('label', { class: 'chk' },
          h('input', { type: 'checkbox', checked: f.ocultarHechas, onchange: (e) => { f.ocultarHechas = e.target.checked; pintar(); } }),
          'Ocultar hechas'),
        h('div', { class: 'segmentos' }, btnVista('tablero', 'Tablero'), btnVista('lista', 'Lista')))),
    zona);
  pintar();
  return cont;
}

export function editarTarea(t, ctx) {
  const { state, A } = ctx;
  const nueva = !t;
  const base = t || {
    titulo: '', area: AREAS[0], estado: 'pendiente', responsable_tipo: 'nosotros', responsable_nombre: '', prioridad: 'media',
    bloque: f.bloque === 'todo' ? 'general' : f.bloque, fecha_limite: null, notas: '', fase: '', categoria: '', detalle: '', suplente: '', telefono: '', cuando: '', lectura: '', avisado: false,
  };
  const areas = [...new Set([...AREAS, ...state.tareas.map((x) => x.area)])];
  const nombres = [...new Set(state.tareas.flatMap((x) => [x.responsable_nombre, x.suplente]).filter(Boolean))];
  const txt = (v, max, extra = {}) => h('input', { type: 'text', value: v || '', maxlength: String(max), ...extra });

  const titulo = txt(base.titulo, 200, { required: true });
  const area = txt(base.area, 60, { list: 'dl-areas' });
  const estado = h('select', { value: base.estado }, COLS.map(([v, l]) => h('option', { value: v }, l)));
  const tipo = h('select', { value: base.responsable_tipo },
    h('option', { value: 'nosotros' }, 'Nosotros (nos toca)'),
    h('option', { value: 'delegada' }, 'Delegada en otra persona'),
    h('option', { value: 'sin_asignar' }, 'Sin asignar (por delegar)'));
  const nombre = txt(base.responsable_nombre, 60, { list: 'dl-nombres', placeholder: 'Nombre de quien se encarga' });
  const suplente = txt(base.suplente, 60, { list: 'dl-nombres' });
  const telefono = txt(base.telefono, 30, { type: 'tel', inputmode: 'tel' });
  const avisado = h('input', { type: 'checkbox', checked: base.avisado });
  const prio = h('select', { value: base.prioridad },
    h('option', { value: 'alta' }, 'Alta'), h('option', { value: 'media' }, 'Media'), h('option', { value: 'baja' }, 'Baja'));
  const fecha = h('input', { type: 'date', value: base.fecha_limite || '' });
  const bloque = h('select', { value: base.bloque || 'general' }, BLOQUES.map(([v, l]) => h('option', { value: v }, l)));
  const fase = txt(base.fase, 60);
  const categoria = txt(base.categoria, 60);
  const cuando = txt(base.cuando, 100, { placeholder: 'Hora o momento' });
  const lectura = txt(base.lectura, 200);
  const detalle = h('textarea', { rows: '2', maxlength: '500', value: base.detalle || '' });
  const notas = h('textarea', { rows: '3', maxlength: '1000', value: base.notas || '' });

  const bloqueDeleg = h('div', { class: 'bloque-deleg' },
    h('div', { class: 'fila2' }, campo('¿Quién se encarga?', nombre), campo('Suplente', suplente)),
    h('div', { class: 'fila2' }, campo('Teléfono', telefono),
      h('label', { class: 'chk avisado' }, avisado, '¿Ya le has avisado?')));
  const mostrar = () => { bloqueDeleg.style.display = tipo.value === 'delegada' ? '' : 'none'; };
  tipo.addEventListener('change', mostrar);
  mostrar();

  let cerrar;
  const guardar = (e) => {
    e.preventDefault();
    const tt = titulo.value.trim();
    if (!tt) { titulo.focus(); return; }
    const deleg = tipo.value === 'delegada';
    const cambios = {
      titulo: tt,
      area: area.value.trim() || 'Otros',
      estado: estado.value,
      bloque: bloque.value,
      responsable_tipo: tipo.value,
      responsable_nombre: deleg ? nombre.value.trim() : '',
      suplente: deleg ? suplente.value.trim() : '',
      telefono: deleg ? telefono.value.trim() : '',
      avisado: deleg ? avisado.checked : false,
      prioridad: prio.value,
      fecha_limite: fecha.value || null,
      fase: fase.value.trim(),
      categoria: categoria.value.trim(),
      cuando: cuando.value.trim(),
      lectura: lectura.value.trim(),
      detalle: detalle.value.trim(),
      notas: notas.value.trim(),
    };
    cerrar();
    if (nueva) A.crear('tareas', cambios); else A.editar('tareas', t.id, cambios);
  };

  const form = h('form', { class: 'form', onsubmit: guardar },
    campo('Tarea', titulo),
    h('div', { class: 'fila2' }, campo('Área', area), campo('Bloque', bloque)),
    campo('Estado', estado),
    campo('Responsable', tipo),
    bloqueDeleg,
    h('div', { class: 'fila2' }, campo('Prioridad', prio), campo('Fecha límite', fecha)),
    h('div', { class: 'fila2' }, campo('Fase / plazo', fase), campo('Categoría', categoria)),
    h('div', { class: 'fila2' }, campo('Cuándo / hora', cuando), campo('Lectura / texto', lectura)),
    campo('Detalle', detalle),
    campo('Notas', notas),
    h('datalist', { id: 'dl-areas' }, areas.map((a) => h('option', { value: a }))),
    h('datalist', { id: 'dl-nombres' }, nombres.map((a) => h('option', { value: a }))),
    h('div', { class: 'acciones' },
      nueva ? null : h('button', {
        type: 'button', class: 'btn peligro',
        onclick: () => { if (confirm('¿Borrar esta tarea?')) { cerrar(); A.borrar('tareas', t.id); } },
      }, 'Borrar'),
      h('span', { class: 'espacio' }),
      h('button', { type: 'button', class: 'btn', onclick: () => cerrar() }, 'Cancelar'),
      h('button', { type: 'submit', class: 'btn primario' }, 'Guardar')));
  cerrar = modal(nueva ? 'Nueva tarea' : 'Editar tarea', form);
}
