// Lógica pura (sin DOM ni red): se puede probar con Node.

export const AREAS = [
  'Misa', 'Convite', 'Invitaciones', 'Novios', 'Proveedores',
  'Dinero y papeles', 'Luna de miel', 'Día de la boda', 'Otros',
];

export function norm(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function fechaLocal(iso) {
  if (!iso) return null;
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function diasHasta(iso, hoy = new Date()) {
  const f = fechaLocal(iso);
  if (!f) return null;
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((f - h) / 86400000);
}

// ---------- Tareas ----------
// hecho | delegada | sin_asignar | nosotros
export function bucket(t) {
  if (t.estado === 'hecho') return 'hecho';
  if (t.responsable_tipo === 'delegada') return 'delegada';
  if (t.responsable_tipo === 'sin_asignar') return 'sin_asignar';
  return 'nosotros';
}

export function resumenTareas(ts, hoy = new Date()) {
  const r = { total: ts.length, hecho: 0, delegada: 0, nosotros: 0, sin_asignar: 0, vencidas: 0, en_curso: 0, sinAvisar: 0 };
  for (const t of ts) {
    r[bucket(t)] += 1;
    if (t.estado !== 'hecho' && t.responsable_tipo === 'delegada' && !t.avisado) r.sinAvisar += 1;
    if (t.estado === 'en_curso') r.en_curso += 1;
    const d = diasHasta(t.fecha_limite, hoy);
    if (t.estado !== 'hecho' && d !== null && d < 0) r.vencidas += 1;
  }
  return r;
}

export function puntuacion(t, hoy = new Date()) {
  if (t.estado === 'hecho') return -Infinity;
  let s = 0;
  const d = diasHasta(t.fecha_limite, hoy);
  if (d !== null) {
    if (d < 0) s += 1000 + Math.min(-d, 200);
    else if (d <= 7) s += 800 - d * 10;
    else if (d <= 30) s += 500 - d;
    else if (d <= 90) s += 200 - d / 2;
    else s += 20;
  }
  if (t.prioridad === 'alta') s += 300;
  else if (t.prioridad === 'media') s += 100;
  if (t.responsable_tipo === 'sin_asignar') s += 60;
  if (t.estado === 'en_curso') s += 40;
  return s;
}

export function urgentes(ts, hoy = new Date(), n = 8) {
  return ts
    .filter((t) => t.estado !== 'hecho')
    .map((t) => ({ t, p: puntuacion(t, hoy) }))
    .sort((a, b) => b.p - a.p || String(a.t.titulo).localeCompare(String(b.t.titulo), 'es'))
    .slice(0, n)
    .map((x) => x.t);
}

export function motivo(t, hoy = new Date()) {
  const d = diasHasta(t.fecha_limite, hoy);
  if (d !== null && d < 0) return { texto: d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`, tono: 'rojo' };
  if (d === 0) return { texto: 'Vence hoy', tono: 'rojo' };
  if (d !== null && d <= 30) return { texto: d === 1 ? 'Vence mañana' : `Vence en ${d} días`, tono: 'ambar' };
  if (t.prioridad === 'alta') return { texto: 'Prioridad alta', tono: 'ambar' };
  if (t.responsable_tipo === 'sin_asignar') return { texto: 'Sin responsable', tono: 'rosa' };
  if (d !== null) return { texto: `Vence en ${d} días`, tono: 'gris' };
  return { texto: 'Sin fecha', tono: 'gris' };
}

// ---------- Invitados y mesas ----------
// Ocupa cubierto (y se sienta en una mesa) quien no ha dicho que no y no es del grupo «Trabajadores».
export function cubierto(i) {
  return i.confirmado !== 'no' && norm(i.grupo) !== 'trabajadores';
}

export function activos(invs) {
  return invs.filter(cubierto);
}

export function ocupacion(mesa, invs) {
  return invs.filter((i) => i.mesa_id === mesa.id && cubierto(i)).length;
}

export function estadoMesa(n, cap) {
  return n > cap ? 'over' : n === cap ? 'full' : 'ok';
}

export function resumenInvitados(invs, mesas) {
  const act = activos(invs);
  const ids = new Set(mesas.map((m) => m.id));
  return {
    total: invs.length,
    activos: act.length,
    confirmados: invs.filter((i) => i.confirmado === 'si').length,
    pendientes: invs.filter((i) => i.confirmado === 'pendiente').length,
    noVienen: invs.filter((i) => i.confirmado === 'no').length,
    sinMesa: act.filter((i) => !i.mesa_id || !ids.has(i.mesa_id)).length,
    conIntolerancia: act.filter((i) => (i.intolerancias || '').trim() !== '' || (i.necesidad_especial || '').trim() !== '').length,
    ceremonia: invs.filter((i) => i.asiste_ceremonia === 'Si').length,
    ninos: act.filter((i) => norm(i.menu) === 'infantil').length,
    sinCubierto: invs.filter((i) => i.confirmado !== 'no' && !cubierto(i)).length,
    plazas: mesas.reduce((s, m) => s + m.capacidad, 0),
  };
}

export function colorGrupo(g) {
  const s = norm(g) || 'sin grupo';
  let hsh = 0;
  for (let i = 0; i < s.length; i++) hsh = (hsh * 31 + s.charCodeAt(i)) >>> 0;
  return `hsl(${hsh % 360} 55% 48%)`;
}

// Reparte a los invitados sin mesa agrupando por "grupo".
// Intenta meter cada grupo entero en la mesa donde mejor encaje; si no cabe, lo parte.
export function autoReparto(invs, mesas) {
  const libres = new Map(mesas.map((m) => [m.id, m.capacidad - ocupacion(m, invs)]));
  const sin = activos(invs).filter((i) => !i.mesa_id);
  const grupos = new Map();
  for (const i of sin) {
    const k = (i.grupo || '').trim() || 'Sin grupo';
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(i);
  }
  const orden = [...grupos.entries()].sort((a, b) => b[1].length - a[1].length);
  const asignaciones = [];
  const sinSitio = [];
  for (const [, miembros] of orden) {
    let resto = [...miembros];
    while (resto.length) {
      const cand = mesas
        .filter((m) => libres.get(m.id) >= resto.length)
        .sort((a, b) => libres.get(a.id) - libres.get(b.id))[0];
      if (cand) {
        resto.forEach((i) => asignaciones.push({ id: i.id, mesa_id: cand.id }));
        libres.set(cand.id, libres.get(cand.id) - resto.length);
        resto = [];
        continue;
      }
      const mayor = [...mesas].sort((a, b) => libres.get(b.id) - libres.get(a.id))[0];
      const l = mayor ? libres.get(mayor.id) : 0;
      if (!mayor || l <= 0) {
        sinSitio.push(...resto);
        resto = [];
        break;
      }
      const parte = resto.splice(0, l);
      parte.forEach((i) => asignaciones.push({ id: i.id, mesa_id: mayor.id }));
      libres.set(mayor.id, 0);
    }
  }
  return { asignaciones, sinSitio };
}

// ---------- Importar invitados desde Excel / CSV pegado ----------
function dividirLinea(linea, d) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (q) {
      if (c === '"') {
        if (linea[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === d) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const SI = new Set(['si', 's', 'x', '1', 'true', 'yes', 'y', '✓', '✔']);
export const esSi = (v) => SI.has(norm(v));
// Devuelve 'Si' | 'No' | 'No sé' (vacío o dudoso = 'No sé').
export function tres(v) {
  const n = norm(v);
  if (SI.has(n)) return 'Si';
  return n === 'no' ? 'No' : 'No sé';
}

export function parseImport(texto) {
  const lineas = String(texto || '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lineas.length) return { filas: [], omitidas: 0 };
  const d = texto.includes('\t')
    ? '\t'
    : (texto.match(/;/g) || []).length > (texto.match(/,/g) || []).length ? ';' : ',';
  const celdas = lineas.map((l) => dividirLinea(l, d));
  let idx;
  let datos = celdas;
  const cab = celdas[0].map(norm);
  if (cab.some((c) => c.includes('nombre'))) {
    idx = {
      numero: cab.findIndex((c) => /^(n[º°o.]?|num.*)$/.test(c)),
      nombre: cab.findIndex((c) => c.includes('nombre')),
      grupo: cab.findIndex((c) => c.includes('grupo')),
      asiste: cab.findIndex((c) => c.includes('ceremonia') || c.includes('asist')),
      invitacion: cab.findIndex((c) => c.includes('invitacion')),
      intol: cab.findIndex((c) => c.includes('intoleranc') || c.includes('alerg')),
    };
    datos = celdas.slice(1);
  } else if (celdas[0].length >= 2 && /^\d+$/.test(celdas[0][0])) {
    idx = { numero: 0, nombre: 1, grupo: 2, asiste: 3, invitacion: 4, intol: -1 };
  } else {
    idx = { numero: -1, nombre: 0, grupo: 1, asiste: 2, invitacion: 3, intol: -1 };
  }
  const get = (fila, i) => (i >= 0 && i < fila.length ? fila[i] : '');
  const filas = [];
  let omitidas = 0;
  for (const f of datos) {
    const nombre = get(f, idx.nombre);
    if (!nombre) { omitidas++; continue; }
    const num = parseInt(get(f, idx.numero), 10);
    filas.push({
      numero: Number.isFinite(num) ? num : null,
      nombre: nombre.slice(0, 120),
      grupo: get(f, idx.grupo).slice(0, 60),
      asiste_ceremonia: tres(get(f, idx.asiste)),
      invitacion: get(f, idx.invitacion).slice(0, 60),
      intolerancias: get(f, idx.intol).slice(0, 300),
    });
  }
  return { filas, omitidas };
}

export function csvCelda(v) {
  const s = String(v ?? '');
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// ---------- Gastos ----------
export const redondea = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const eur = (n) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
export const num2 = (n) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(Number(n) || 0);

export function resumenGastos(cats, pagos, cobros, precio) {
  const suma = (xs) => redondea(xs.reduce((s, x) => s + Number(x.importe || 0), 0));
  const previsto = redondea(cats.reduce((s, c) => s + Number(c.previsto || 0), 0));
  const pagado = suma(pagos);
  const recibido = suma(cobros);
  const ids = new Set(cats.map((c) => c.id));
  const filas = cats.map((c) => {
    const ps = pagos.filter((p) => p.categoria_id === c.id);
    const pag = suma(ps);
    const prev = redondea(c.previsto);
    return { cat: c, previsto: prev, pagado: pag, pendiente: redondea(prev - pag), pct: prev > 0 ? pag / prev : null, nPagos: ps.length };
  });
  const sueltos = pagos.filter((p) => !p.categoria_id || !ids.has(p.categoria_id));
  if (sueltos.length) {
    const s = suma(sueltos);
    filas.push({ cat: null, previsto: 0, pagado: s, pendiente: redondea(-s), pct: null, nPagos: sueltos.length });
  }
  return {
    previsto, pagado, pendiente: redondea(previsto - pagado), recibido, neto: redondea(pagado - recibido), filas,
    cubiertosCobrados: Number(precio) > 0 ? redondea(recibido / Number(precio)) : 0,
  };
}

// Equivalente en cubiertos de un cobro (160 € / 80 € = 2; 200 € = 2,5).
export const cubiertosDe = (importe, precio) => (Number(precio) > 0 ? redondea(Number(importe) / Number(precio)) : 0);

// Bloques del tablero de tareas (interruptor Ceremonia / Convite / Viaje / General).
export const BLOQUES = [['ceremonia', 'Ceremonia'], ['convite', 'Convite'], ['viaje', 'Viaje de novios'], ['general', 'General']];
export function bloqueDeArea(area) {
  const a = norm(area || '');
  if (a === 'misa' || a.includes('ceremonia')) return 'ceremonia';
  if (a === 'convite') return 'convite';
  if (a.includes('luna de miel') || a.includes('viaje')) return 'viaje';
  return 'general';
}
