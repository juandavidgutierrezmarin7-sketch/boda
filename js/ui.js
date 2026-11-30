// Ayudas de interfaz. Nunca se usa innerHTML con datos: todo va como texto.
import { fechaLocal } from './logic.js';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  let valor;
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') valor = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = true;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : String(kid));
  }
  if (valor !== undefined) el.value = valor; // después de los hijos (necesario en <select>)
  return el;
}

export function fmtFecha(iso) {
  const f = fechaLocal(iso);
  return f ? f.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

export function modal(titulo, cuerpo) {
  const onKey = (e) => { if (e.key === 'Escape') cerrar(); };
  const cerrar = () => {
    fondo.remove();
    document.removeEventListener('keydown', onKey);
  };
  const fondo = h('div', { class: 'modal-fondo', onmousedown: (e) => { if (e.target === fondo) cerrar(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'modal-cab' },
        h('h3', null, titulo),
        h('button', { class: 'icono', type: 'button', onclick: cerrar, 'aria-label': 'Cerrar' }, '✕')),
      h('div', { class: 'modal-cuerpo' }, cuerpo)));
  document.addEventListener('keydown', onKey);
  document.body.append(fondo);
  const primero = fondo.querySelector('input, select, textarea');
  if (primero) primero.focus();
  return cerrar;
}

export function toast(texto, tipo = 'ok') {
  let caja = document.getElementById('toasts');
  if (!caja) {
    caja = h('div', { id: 'toasts' });
    document.body.append(caja);
  }
  const t = h('div', { class: `toast ${tipo}` }, texto);
  caja.append(t);
  setTimeout(() => t.remove(), tipo === 'error' ? 6000 : 3000);
}

export function campo(etiqueta, control, ayuda) {
  return h('label', { class: 'campo' }, h('span', null, etiqueta), control, ayuda ? h('small', null, ayuda) : null);
}

export function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = h('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
