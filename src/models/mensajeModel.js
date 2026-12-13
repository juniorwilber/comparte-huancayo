/**
 * Modelo de mensajes del formulario de contacto.
 * @module models/mensajeModel
 */
import { obtenerDb } from "../config/db.js";
import { aObjectId, texto, verificar, crearError, limite, REGEX_CORREO } from "../utils/util.js";

const coleccion = () => obtenerDb().collection("mensajes");

/**
 * Guarda un mensaje de contacto.
 * @param {{nombre:string, correo:string, mensaje:string}} datos
 */
export async function crear(datos) {
  const mensaje = {
    nombre: texto(datos.nombre, 80),
    correo: texto(datos.correo, 120).toLowerCase(),
    mensaje: texto(datos.mensaje, 1000)
  };
  const errores = {};
  if (mensaje.nombre.length < 3) errores.nombre = "Escribe tu nombre.";
  if (!REGEX_CORREO.test(mensaje.correo)) errores.correo = "Escribe un correo válido.";
  if (mensaje.mensaje.length < 10) errores.mensaje = "El mensaje debe tener al menos 10 caracteres.";
  verificar(errores);

  const registro = { ...mensaje, leido: false, fecha: new Date() };
  const { insertedId } = await coleccion().insertOne(registro);
  return { _id: insertedId, nombre: registro.nombre };
}

/**
 * Últimos mensajes recibidos (administrador).
 * @param {number} [lim]
 */
export function listar(lim) {
  return coleccion().find({}).sort({ fecha: -1 }).limit(limite(lim, 50, 200)).toArray();
}

/**
 * Marca un mensaje como leído.
 * @param {string} id
 */
export async function marcarLeido(id) {
  const resultado = await coleccion().findOneAndUpdate({ _id: aObjectId(id) }, { $set: { leido: true } }, { returnDocument: "after" });
  if (!resultado) throw crearError(404, "El mensaje no existe.");
  return resultado;
}

/**
 * Elimina un mensaje.
 * @param {string} id
 */
export async function eliminar(id) {
  const { deletedCount } = await coleccion().deleteOne({ _id: aObjectId(id) });
  if (deletedCount === 0) throw crearError(404, "El mensaje no existe.");
}
