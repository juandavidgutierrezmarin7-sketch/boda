import { h, modal, campo, fmtFecha, toast } from '../ui.js';
import { resumenGastos, cubiertosDe, eur, num2, redondea } from '../logic.js';

const f = { sub: 'resumen' };
const METODOS = ['Transferencia', 'Efectivo', 'Bizum', 'Otro'];

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const numero = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? redondea(n) : NaN;
};
const importeInput = (valor = '', extra = {}) => h('input', {
  type: 'number', step: '0.01', min: '0', inputmode: 'decimal', value: valor === '' ? '' : String(valor), placeholder: '0,00', ...extra,
});

function kpi(valor, etiqueta, clase) {
  return h('div', { class: `kpi ${clase || ''}` }, h('b', null, valor), h('span', null, etiqueta));
}

export function render(ctx) {
  const { state } = ctx;
  const precio = Number(state.config?.precio_cubierto) || 80;
  const objetivo = state.config?.cubiertos_objetivo || 0;
  const r = resumenGastos(state.gastos, state.pagos, state.cobros, precio);

  const kpis = h('section', { class: 'kpis kpis-gastos' },
    kpi(eur(r.previsto), 'Total previsto'),
    kpi(eur(r.pagado), 'Pagado', 'k-hecho'),
    kpi(eur(r.pendiente), 'Pendiente de pagar', r.pendiente < 0 ? 'k-alerta' : 'k-nosotros'),
    kpi(eur(r.recibido), 'Recibido de invitados', 'k-delegada'),
    kpi(eur(r.neto), 'Coste real (pagado − recibido)'),
    kpi(`${num2(r.cubiertosCobrados)}${objetivo ? ` / ${objetivo}` : ''}`, 'Cubiertos cobrados'));

  const sub = (v, txt) => h('button', {
    class: `seg${f.sub === v ? ' on' : ''}`, onclick: () => { f.sub = v; ctx.repintar(); },
  }, txt);

  const cuerpo = f.sub === 'pagos' ? vistaPagos(ctx) : f.sub === 'cobros' ? vistaCobros(ctx, precio, objetivo, r) : vistaResumen(ctx, r);

  return h('div', { class: 'vista-gastos' },
    kpis,
    h('div', { class: 'barra' }, h('div', { class: 'segmentos' },
      sub('resumen', 'Por categoría'), sub('pagos', `Pagos (${state.pagos.length})`), sub('cobros', `Cobros (${state.cobros.length})`))),
    cuerpo);
}

// ---------- Resumen por categoría ----------
function vistaResumen(ctx, r) {
  const { state, A } = ctx;
  const nueva = h('input', { type: 'text', placeholder: 'Nueva categoría… (Enter)', maxlength: '60' });
  const nuevaPrev = importeInput('', { 'aria-label': 'Previsto' });
  const anadir = () => {
    const nombre = nueva.value.trim();
    if (!nombre) return;
    const prev = numero(nuevaPrev.value);
    const orden = state.gastos.reduce((m, c) => Math.max(m, c.orden || 0), 0) + 1;
    A.crear('gastos', { nombre, previsto: Number.isNaN(prev) || prev < 0 ? 0 : prev, orden });
  };
  nueva.addEventListener('keydown', (e) => { if (e.key === 'Enter') anadir(); });

  const filas = r.filas.map((x) => {
    const c = x.cat;
    const barra = h('span', { class: x.pendiente < 0 ? 'v-rojo' : 'v-verde' });
    barra.style.width = `${x.pct === null ? 0 : Math.min(100, Math.round(x.pct * 100))}%`;
    return h('div', { class: 'gasto-fila' },
      h('div', { class: 'gasto-cab' },
        c ? h('input', {
          type: 'text', value: c.nombre, maxlength: '60', 'aria-label': 'Categoría',
          onchange: (e) => { const v = e.target.value.trim(); if (v) A.editar('gastos', c.id, { nombre: v }, true); else e.target.value = c.nombre; },
        }) : h('span', { class: 'gasto-suelto' }, 'Sin categoría'),
        c ? importeInput(x.previsto, {
          'aria-label': 'Previsto',
          onchange: (e) => {
            const v = numero(e.target.value);
            if (Number.isNaN(v) || v < 0) { e.target.value = String(x.previsto); return; }
            A.editar('gastos', c.id, { previsto: v });
          },
        }) : null,
        c ? h('button', {
          class: 'icono', type: 'button', title: 'Borrar categoría', 'aria-label': 'Borrar categoría',
          onclick: () => { if (confirm(`¿Borrar la categoría «${c.nombre}»? Sus pagos se conservan como «Sin categoría».`)) A.borrar('gastos', c.id); },
        }, '🗑') : null),
      h('div', { class: 'barra-prog' }, barra),
      h('div', { class: 'gasto-nums' },
        h('span', null, 'Pagado ', h('b', null, eur(x.pagado)), x.nPagos ? ` · ${x.nPagos} pago${x.nPagos === 1 ? '' : 's'}` : ''),
        h('span', { class: x.pendiente < 0 ? 'neg' : '' }, c ? 'Pendiente ' : 'Sin presupuesto ', h('b', null, eur(x.pendiente)))));
  });

  return h('div', null,
    h('div', { class: 'alta-rapida' }, nueva, nuevaPrev, h('button', { class: 'btn primario', onclick: anadir }, 'Añadir categoría')),
    state.gastos.length || r.filas.length
      ? h('div', { class: 'gasto-lista' }, filas)
      : h('div', { class: 'vacio-grande' }, h('p', null, 'Todavía no hay categorías de gasto.'),
        h('p', { class: 'ayuda' }, 'Añade una arriba o importa boda-gastos.json desde ⚙ Ajustes.')),
    h('p', { class: 'ayuda' }, 'El «pendiente» sale solo: previsto menos lo pagado en esa categoría. En rojo si te has pasado.'));
}

// ---------- Pagos ----------
function vistaPagos(ctx) {
  const { state, A } = ctx;
  const fecha = h('input', { type: 'date', value: hoyISO(), 'aria-label': 'Fecha' });
  const cat = h('select', { 'aria-label': 'Categoría' }, h('option', { value: '' }, '— Categoría —'),
    state.gastos.map((c) => h('option', { value: c.id }, c.nombre)));
  const concepto = h('input', { type: 'text', placeholder: 'Concepto (ej. señal fotógrafo)', maxlength: '200' });
  const importe = importeInput('', { 'aria-label': 'Importe' });
  const anadir = () => {
    const v = numero(importe.value);
    if (Number.isNaN(v) || v < 0) { importe.focus(); toast('Pon un importe válido', 'error'); return; }
    A.crear('pagos', { fecha: fecha.value || hoyISO(), categoria_id: cat.value || null, concepto: concepto.value.trim(), importe: v, notas: '' });
    concepto.value = ''; importe.value = '';
  };
  concepto.addEventListener('keydown', (e) => { if (e.key === 'Enter') anadir(); });
  importe.addEventListener('keydown', (e) => { if (e.key === 'Enter') anadir(); });

  const nombreCat = new Map(state.gastos.map((c) => [c.id, c.nombre]));
  const orden = [...state.pagos].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  return h('div', null,
    h('div', { class: 'alta-rapida alta-pago' }, fecha, cat, concepto, importe, h('button', { class: 'btn primario', onclick: anadir }, 'Añadir pago')),
    orden.length
      ? h('div', { class: 'mov-lista' }, orden.map((p) => h('div', { class: 'mov', onclick: () => editarPago(p, ctx) },
        h('div', { class: 'mov-main' },
          h('div', { class: 't-titulo' }, p.concepto || '(sin concepto)'),
          h('div', { class: 't-meta' },
            h('span', { class: 'chip-f' }, fmtFecha(p.fecha)),
            h('span', { class: 'chip-a' }, nombreCat.get(p.categoria_id) || 'Sin categoría'),
            p.notas ? h('span', { class: 'nota' }, p.notas) : null)),
        h('b', { class: 'mov-imp' }, eur(p.importe)))))
      : h('div', { class: 'vacio-grande' }, 'Aún no hay pagos. Anota aquí cada transferencia que hagáis.'));
}

function editarPago(p, ctx) {
  const { state, A } = ctx;
  const fecha = h('input', { type: 'date', value: p.fecha });
  const ops = [['', '— Sin categoría —'], ...state.gastos.map((c) => [c.id, c.nombre])];
  const cat = h('select', { value: p.categoria_id || '' }, ops.map(([v, l]) => h('option', { value: v }, l)));
  const concepto = h('input', { type: 'text', value: p.concepto, maxlength: '200' });
  const importe = importeInput(p.importe);
  const notas = h('textarea', { rows: '2', maxlength: '500', value: p.notas || '' });
  let cerrar;
  cerrar = modal('Editar pago', h('form', {
    class: 'form',
    onsubmit: (e) => {
      e.preventDefault();
      const v = numero(importe.value);
      if (Number.isNaN(v) || v < 0) { importe.focus(); return; }
      cerrar();
      A.editar('pagos', p.id, { fecha: fecha.value || p.fecha, categoria_id: cat.value || null, concepto: concepto.value.trim(), importe: v, notas: notas.value.trim() });
    },
  },
    h('div', { class: 'fila2' }, campo('Fecha', fecha), campo('Importe (€)', importe)),
    campo('Categoría', cat), campo('Concepto', concepto), campo('Notas', notas),
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'btn peligro', onclick: () => { if (confirm('¿Borrar este pago?')) { cerrar(); A.borrar('pagos', p.id); } } }, 'Borrar'),
      h('span', { class: 'espacio' }),
      h('button', { type: 'button', class: 'btn', onclick: () => cerrar() }, 'Cancelar'),
      h('button', { type: 'submit', class: 'btn primario' }, 'Guardar'))));
}

// ---------- Cobros de invitados ----------
function vistaCobros(ctx, precio, objetivo, r) {
  const { state, A } = ctx;
  const inputPrecio = importeInput(precio, {
    min: '1', 'aria-label': 'Precio del cubierto',
    onchange: (e) => {
      const v = numero(e.target.value);
      if (Number.isNaN(v) || v < 1) { e.target.value = String(precio); return; }
      A.configurar({ precio_cubierto: v });
    },
  });
  const fecha = h('input', { type: 'date', value: hoyISO(), 'aria-label': 'Fecha' });
  const importe = importeInput('', { min: '0.01', 'aria-label': 'Importe recibido' });
  const metodo = h('select', { 'aria-label': 'Método' }, METODOS.map((m) => h('option', { value: m }, m)));
  const nota = h('input', { type: 'text', placeholder: 'Nota (opcional, sin nombres)', maxlength: '300' });
  const equiv = h('small', { class: 'equiv' });
  const calc = () => {
    const v = numero(importe.value);
    equiv.textContent = !Number.isNaN(v) && v > 0 ? `= ${num2(cubiertosDe(v, precio))} cubiertos` : '';
  };
  importe.addEventListener('input', calc);
  const anadir = () => {
    const v = numero(importe.value);
    if (Number.isNaN(v) || v <= 0) { importe.focus(); toast('Pon un importe mayor que 0', 'error'); return; }
    A.crear('cobros', { fecha: fecha.value || hoyISO(), importe: v, metodo: metodo.value, notas: nota.value.trim() });
    importe.value = ''; nota.value = ''; calc();
  };
  importe.addEventListener('keydown', (e) => { if (e.key === 'Enter') anadir(); });

  const orden = [...state.cobros].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  return h('div', null,
    h('div', { class: 'precio-cubierto' }, h('label', null, 'Precio del cubierto (€)', inputPrecio),
      h('span', { class: 'ayuda' }, `Cobrado hasta ahora: ${num2(r.cubiertosCobrados)} cubiertos` +
        (objetivo ? ` de ${objetivo} (${Math.round((r.cubiertosCobrados * 100) / objetivo)} %)` : ''))),
    h('div', { class: 'alta-rapida alta-pago' }, fecha, importe, metodo, nota, equiv, h('button', { class: 'btn primario', onclick: anadir }, 'Añadir cobro')),
    orden.length
      ? h('div', { class: 'mov-lista' }, orden.map((c) => h('div', { class: 'mov', onclick: () => editarCobro(c, ctx, precio) },
        h('div', { class: 'mov-main' },
          h('div', { class: 't-titulo' }, `${c.metodo} · ${num2(cubiertosDe(c.importe, precio))} cubiertos`),
          h('div', { class: 't-meta' }, h('span', { class: 'chip-f' }, fmtFecha(c.fecha)), c.notas ? h('span', { class: 'nota' }, c.notas) : null)),
        h('b', { class: 'mov-imp pos' }, eur(c.importe)))))
      : h('div', { class: 'vacio-grande' }, 'Aún no hay cobros. Anota el importe y el método; no hace falta poner nombres.'));
}

function editarCobro(c, ctx, precio) {
  const { A } = ctx;
  const fecha = h('input', { type: 'date', value: c.fecha });
  const importe = importeInput(c.importe, { min: '0.01' });
  const ops = METODOS.includes(c.metodo) ? METODOS : [...METODOS, c.metodo];
  const metodo = h('select', { value: c.metodo }, ops.map((m) => h('option', { value: m }, m)));
  const notas = h('textarea', { rows: '2', maxlength: '300', value: c.notas || '' });
  let cerrar;
  cerrar = modal('Editar cobro', h('form', {
    class: 'form',
    onsubmit: (e) => {
      e.preventDefault();
      const v = numero(importe.value);
      if (Number.isNaN(v) || v <= 0) { importe.focus(); return; }
      cerrar();
      A.editar('cobros', c.id, { fecha: fecha.value || c.fecha, importe: v, metodo: metodo.value, notas: notas.value.trim() });
    },
  },
    h('div', { class: 'fila2' }, campo('Fecha', fecha), campo('Importe (€)', importe)),
    campo('Método', metodo), campo('Notas', notas),
    h('p', { class: 'ayuda' }, `Equivale a ${num2(cubiertosDe(c.importe, precio))} cubiertos (a ${num2(precio)} €).`),
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'btn peligro', onclick: () => { if (confirm('¿Borrar este cobro?')) { cerrar(); A.borrar('cobros', c.id); } } }, 'Borrar'),
      h('span', { class: 'espacio' }),
      h('button', { type: 'button', class: 'btn', onclick: () => cerrar() }, 'Cancelar'),
      h('button', { type: 'submit', class: 'btn primario' }, 'Guardar'))));
}
