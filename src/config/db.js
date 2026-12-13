/**
 * Conexión a MongoDB.
 * Se crea UN solo cliente con pool de conexiones y se reutiliza en todas las peticiones
 * (técnica aprendida en el PA03: abrir una conexión por consulta es mucho más lento).
 * @module config/db
 */
import { MongoClient } from "mongodb";
import { config } from "./config.js";

let cliente = null;
let db = null;

/**
 * Abre la conexión (si todavía no existe) y devuelve la base de datos.
 * @param {string} [uri] - Cadena de conexión; por defecto la de la configuración.
 * @param {string} [nombreBase] - Nombre de la base de datos.
 * @returns {Promise<import("mongodb").Db>}
 */
export async function conectar(uri = config.mongoUri, nombreBase = config.baseDatos) {
  if (db) return db;
  cliente = new MongoClient(uri, { maxPoolSize: 20, serverSelectionTimeoutMS: 5000 });
  await cliente.connect();
  db = cliente.db(nombreBase);
  return db;
}

/**
 * Devuelve la base de datos ya conectada.
 * @returns {import("mongodb").Db}
 * @throws {Error} Si todavía no se llamó a conectar().
 */
export function obtenerDb() {
  if (!db) throw new Error("La base de datos no está conectada.");
  return db;
}

/** Cierra la conexión con MongoDB. */
export async function desconectar() {
  if (cliente) await cliente.close();
  cliente = null;
  db = null;
}
