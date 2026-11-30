// ============================================================
//  AQUÍ EDITAS TODO. Cada tarea es una línea { ... },
//  estado: "hecho" | "delegado" | "pendiente" | "por-delegar"
//    hecho       -> ya está resuelto
//    delegado    -> otra persona se encarga (pon su nombre en "quien")
//    pendiente   -> me toca a mí y aún no está hecho
//    por-delegar -> hay que repartirla, aún sin responsable
//  fecha (opcional): "AAAA-MM-DD" límite. Si pasa y no está hecha, se marca en rojo.
//  Pon solo nombres de pila. No pongas datos de salud ni teléfonos (la web es pública).
// ============================================================
window.BODA = {
  fecha: "2027-04-10T12:00:00",
  titulo: "Nuestra boda",
  subtitulo: "10 de abril de 2027 · Iglesia San Francisco Javier, 12:00 · La Finca Mayor",
  tareas: [
    // ---------- MISA ----------
    { area: "Misa", titulo: "Reservar iglesia y hora (12:00)", estado: "hecho" },
    { area: "Misa", titulo: "Elegir lecturas", estado: "por-delegar", notas: "Dos lecturas + salmo" },
    { area: "Misa", titulo: "Quién lee cada lectura", estado: "por-delegar" },
    { area: "Misa", titulo: "Moniciones", estado: "por-delegar" },
    { area: "Misa", titulo: "Peticiones (preparar y repartir)", estado: "por-delegar" },
    { area: "Misa", titulo: "Arras: comprar y elegir quién las lleva", estado: "pendiente" },
    { area: "Misa", titulo: "Manto de la Virgen / ofrenda", estado: "por-delegar" },
    { area: "Misa", titulo: "Flores de la iglesia", estado: "por-delegar", notas: "Después se llevan al convite" },
    { area: "Misa", titulo: "Cantos y música de la misa", estado: "pendiente" },
    { area: "Misa", titulo: "Hablar con el párroco: papeles y ensayo", estado: "pendiente" },

    // ---------- CONVITE ----------
    { area: "Convite", titulo: "Reservar La Finca Mayor", estado: "hecho" },
    { area: "Convite", titulo: "Cerrar menú y número de cubiertos", estado: "pendiente" },
    { area: "Convite", titulo: "Reparto de mesas", estado: "pendiente", notas: "Mesas de 10–12, capitán de mesa" },
    { area: "Convite", titulo: "Confirmar intolerancias con la finca", estado: "pendiente" },
    { area: "Convite", titulo: "Mesa de chuches", estado: "por-delegar" },
    { area: "Convite", titulo: "Llevar las flores de la iglesia al convite", estado: "por-delegar" },
    { area: "Convite", titulo: "Barra libre: confirmar condiciones", estado: "pendiente" },
    { area: "Convite", titulo: "Música / DJ", estado: "pendiente" },
    { area: "Convite", titulo: "Seating plan y minutas (carteles de mesa)", estado: "pendiente" },

    // ---------- INVITACIONES ----------
    { area: "Invitaciones", titulo: "Diseño de la invitación (tríptico 29,7×15)", estado: "hecho" },
    { area: "Invitaciones", titulo: "Texto personalizado de cada invitación", estado: "pendiente" },
    { area: "Invitaciones", titulo: "Imprimir en imprenta", estado: "pendiente", fecha: "2027-01-31" },
    { area: "Invitaciones", titulo: "Repartir invitaciones", estado: "pendiente", fecha: "2027-02-28" },
    { area: "Invitaciones", titulo: "Controlar confirmaciones de asistencia", estado: "pendiente" },

    // ---------- NOVIOS ----------
    { area: "Novios", titulo: "Traje del novio", estado: "pendiente", notas: "Presupuesto ~500 €" },
    { area: "Novios", titulo: "Vestido de la novia", estado: "pendiente" },
    { area: "Novios", titulo: "Alianzas", estado: "pendiente" },
    { area: "Novios", titulo: "Peluquería y maquillaje", estado: "pendiente" },

    // ---------- PROVEEDORES ----------
    { area: "Proveedores", titulo: "Fotógrafo", estado: "pendiente", notas: "Presupuesto ~400 €" },
    { area: "Proveedores", titulo: "Flores / ramo / decoración", estado: "pendiente", notas: "Presupuesto ~800 €" },
    { area: "Proveedores", titulo: "Detalles para los invitados", estado: "pendiente", notas: "Presupuesto ~600 €" },
    { area: "Proveedores", titulo: "Transporte de novios", estado: "por-delegar" },

    // ---------- DINERO Y PAPELES ----------
    { area: "Dinero y papeles", titulo: "Anotar pagos de cubiertos recibidos", estado: "pendiente" },
    { area: "Dinero y papeles", titulo: "Cobrar a los invitados (80 € por cubierto)", estado: "pendiente" },
    { area: "Dinero y papeles", titulo: "Expediente matrimonial / papeles", estado: "pendiente", fecha: "2027-01-31" },

    // ---------- LUNA DE MIEL ----------
    { area: "Luna de miel", titulo: "Elegir destino y reservar viaje", estado: "pendiente", notas: "Presupuesto ~1.000 €" },

    // ---------- DÍA DE LA BODA ----------
    { area: "Día de la boda", titulo: "Guion del día (horarios de todo)", estado: "pendiente" },
    { area: "Día de la boda", titulo: "Encargado de recoger regalos y sobres", estado: "por-delegar" },
    { area: "Día de la boda", titulo: "Persona de contacto para proveedores ese día", estado: "por-delegar" },
  ],
};
