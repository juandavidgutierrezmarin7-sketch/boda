// Ambientación de la web. Todo lo "decorativo" está aquí para cambiarlo o quitarlo fácilmente.
// - Isla de San Miguel (Azores): img/paisaje-azores.svg (lagunas gemelas y hortensias)
// - Vuestra foto en el Vaticano: guarda la foto como  img/vaticano.jpg  (si no está, simplemente no se muestra)
// - Feria de Abril: guirnalda de farolillos (img/farolillos.svg) y franja de lunares (CSS)
// - Morat: solo títulos de canciones, como detalle en el pie de página.
import { h } from './ui.js';

export const TEMA = { foto: true, farolillos: true, lunares: true, morat: true };
export const FOTO = 'img/vaticano.jpg';
export const CANCIONES_MORAT = ['Aprender a Quererte', 'Mi Nuevo Vicio', 'Cómo Te Atreves', 'Besos en Guerra', 'Yo Contigo, Tú Conmigo'];

// Marco redondo con la foto; si el archivo no existe se retira solo.
export function fotoNovios(clase = 'foto-novios') {
  if (!TEMA.foto) return null;
  return h('img', { class: clase, src: FOTO, alt: 'Nosotros en el Vaticano', loading: 'lazy', onerror: (e) => e.target.remove() });
}

// Pie con una canción de Morat distinta cada día de la semana.
export function pie() {
  if (!TEMA.morat) return null;
  const c = CANCIONES_MORAT[new Date().getDay() % CANCIONES_MORAT.length];
  return h('footer', { class: 'pie' }, `🎶 Hoy suena Morat: «${c}»`);
}
