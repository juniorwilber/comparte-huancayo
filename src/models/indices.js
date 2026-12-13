/**
 * Índices de la base de datos. Cada uno existe para una consulta concreta de la aplicación
 * (técnicas del PA03: regla ESR = Igualdad, Orden, Rango).
 * @module models/indices
 */

export const INDICES = {
  usuarios: [
    // Un correo = una cuenta; además acelera el inicio de sesión
    { key: { correo: 1 }, name: "correo_unico", unique: true },
    // Lista del administrador: comedores pendientes de verificar
    { key: { rol: 1, verificado: 1, creado: -1 }, name: "rol_verificado" }
  ],
  donaciones: [
    // Listado público: estado (igualdad) + vencimiento (orden y rango)
    { key: { estado: 1, fechaVencimiento: 1, _id: 1 }, name: "estado_vencimiento" },
    // Mismo listado filtrado por distrito
    { key: { estado: 1, distrito: 1, fechaVencimiento: 1 }, name: "estado_distrito" },
    // Búsqueda por prefijo de palabras (índice multiclave)
    { key: { palabras: 1 }, name: "palabras" },
    // "Mis donaciones" del donante y "mis reservas" del comedor
    { key: { "donante.id": 1, creado: -1 }, name: "donante" },
    { key: { "comedor.id": 1, reservadaEn: -1 }, name: "comedor" }
  ],
  necesidades: [
    { key: { activa: 1, creado: -1 }, name: "activas" },
    { key: { "comedor.id": 1, creado: -1 }, name: "comedor" }
  ],
  mensajes: [{ key: { fecha: -1 }, name: "fecha" }]
};

/**
 * Crea todos los índices (si ya existen, MongoDB no hace nada).
 * @param {import("mongodb").Db} db
 */
export async function crearIndices(db) {
  for (const [coleccion, indices] of Object.entries(INDICES)) {
    await db.collection(coleccion).createIndexes(indices);
  }
}
