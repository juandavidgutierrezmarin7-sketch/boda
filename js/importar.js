// Formato "boda-v1": sirve para importar tu Excel (ya convertido) y como copia de seguridad.
// Lógica pura (sin red ni DOM).

const CAMPOS_MESA = ['nombre', 'capacidad', 'orden'];
const CAMPOS_INV = ['numero', 'nombre', 'grupo', 'asiste_ceremonia', 'invitacion', 'confirmado', 'puede_pagar', 'prioridad',
  'menu', 'detalle_para', 'detalle_personalizado', 'detalle_listo', 'intolerancias', 'notas_dieta', 'necesidad_especial', 'pref_mesa', 'notas'];
const CAMPOS_TAREA = ['titulo', 'area', 'bloque', 'fase', 'categoria', 'detalle', 'estado', 'responsable_tipo', 'responsable_nombre',
  'suplente', 'telefono', 'cuando', 'lectura', 'avisado', 'prioridad', 'fecha_limite', 'notas'];
const CAMPOS_CAT = ['nombre', 'previsto', 'orden'];
const CAMPOS_PAGO = ['fecha', 'concepto', 'importe', 'notas'];
const CAMPOS_COBRO = ['fecha', 'importe', 'metodo', 'notas'];

// Solo se copian campos conocidos; los nulos se omiten (la base de datos pone su valor por defecto).
function elegir(o, campos) {
  const r = {};
  for (const c of campos) if (o[c] !== undefined && o[c] !== null) r[c] = o[c];
  return r;
}

export function preparar(datos, uuid = () => crypto.randomUUID()) {
  if (!datos || datos.formato !== 'boda-v1') throw new Error('Este archivo no es una copia válida de esta web (falta formato «boda-v1»).');
  const idMesa = new Map();
  const idInv = new Map();
  const idCat = new Map();
  const mesas = (datos.mesas || []).map((m) => {
    const id = uuid();
    idMesa.set(m.clave, id);
    return { id, ...elegir(m, CAMPOS_MESA) };
  });
  const invitados = (datos.invitados || []).map((i) => {
    const id = uuid();
    idInv.set(i.clave, id);
    return { id, ...elegir(i, CAMPOS_INV), mesa_id: idMesa.get(i.mesa) || null };
  });
  const capitanes = (datos.mesas || [])
    .filter((m) => m.capitan && idInv.has(m.capitan))
    .map((m) => ({ mesa: idMesa.get(m.clave), capitan: idInv.get(m.capitan) }));
  const tareas = (datos.tareas || []).map((t) => elegir(t, CAMPOS_TAREA));
  const gastos = (datos.gastos || []).map((c) => {
    const id = uuid();
    idCat.set(c.clave ?? c.nombre, id);
    return { id, ...elegir(c, CAMPOS_CAT) };
  });
  const pagos = (datos.pagos || []).map((p) => ({ ...elegir(p, CAMPOS_PAGO), categoria_id: idCat.get(p.categoria) || null }));
  const cobros = (datos.cobros || []).map((c) => elegir(c, CAMPOS_COBRO));
  return { mesas, invitados, capitanes, tareas, gastos, pagos, cobros };
}

export function exportar(state) {
  return {
    formato: 'boda-v1',
    exportado: new Date().toISOString(),
    mesas: state.mesas.map((m) => ({ clave: m.id, ...elegir(m, CAMPOS_MESA), capitan: m.capitan_id || null })),
    invitados: state.invitados.map((i) => ({ clave: i.id, ...elegir(i, CAMPOS_INV), mesa: i.mesa_id || null })),
    tareas: state.tareas.map((t) => elegir(t, CAMPOS_TAREA)),
    gastos: state.gastos.map((c) => ({ clave: c.id, ...elegir(c, CAMPOS_CAT) })),
    pagos: state.pagos.map((p) => ({ ...elegir(p, CAMPOS_PAGO), categoria: p.categoria_id || null })),
    cobros: state.cobros.map((c) => elegir(c, CAMPOS_COBRO)),
  };
}
