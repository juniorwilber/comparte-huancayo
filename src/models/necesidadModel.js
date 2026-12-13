/**
 * Modelo de necesidades: cada comedor publica qué alimentos le hacen falta,
 * para que los donantes sepan qué donar y dónde hace más falta.
 * @module models/necesidadModel
 */
import { obtenerDb } from "../config/db.js";
import { CATEGORIAS } from "../config/config.js";
import { aObjectId, texto, verificar, crearError } from "../utils/util.js";

export const URGENCIAS = ["alta", "media", "baja"];
const coleccion = () => obtenerDb().collection("necesidades");

/**
 * Valida los datos de una necesidad.
 * @param {Object} datos
 */
function validar(datos) {
  const errores = {};
  const necesidad = {
    categoria: texto(datos.categoria, 40),
    descripcion: texto(datos.descripcion, 300),
    urgencia: texto(datos.urgencia, 10),
    activa: datos.activa !== false
  };
  if (!CATEGORIAS.includes(necesidad.categoria)) errores.categoria = "Elige una categoría.";
  if (necesidad.descripcion.length < 5) errores.descripcion = "Describe lo que necesita el comedor.";
  if (!URGENCIAS.includes(necesidad.urgencia)) errores.urgencia = "Elige la urgencia.";
  verificar(errores);
  return necesidad;
}

/** Comprueba que la necesidad sea del comedor que la modifica (o que sea admin). */
async function obtenerPropia(id, usuario) {
  const necesidad = await coleccion().findOne({ _id: aObjectId(id) });
  if (!necesidad) throw crearError(404, "La necesidad no existe.");
  if (usuario.rol !== "admin" && String(necesidad.comedor.id) !== String(usuario._id)) {
    throw crearError(403, "Solo puedes modificar las necesidades de tu comedor.");
  }
  return necesidad;
}

/**
 * Publica una necesidad del comedor.
 * @param {Object} datos
 * @param {Object} comedor - Usuario con rol comedor.
 */
export async function crear(datos, comedor) {
  if (!comedor.verificado) throw crearError(403, "Tu comedor aún no fue verificado por el administrador.");
  const necesidad = {
    ...validar(datos),
    comedor: { id: comedor._id, nombre: comedor.organizacion, distrito: comedor.distrito, beneficiarios: comedor.beneficiarios },
    creado: new Date()
  };
  const { insertedId } = await coleccion().insertOne(necesidad);
  return { _id: insertedId, ...necesidad };
}

/** Necesidades activas de todos los comedores, primero las urgentes (página pública). */
export async function listarActivas() {
  const lista = await coleccion()
    .find({ activa: true }, { projection: { "comedor.id": 0 } })
    .sort({ creado: -1 }).limit(60).toArray();
  return lista.sort((a, b) => URGENCIAS.indexOf(a.urgencia) - URGENCIAS.indexOf(b.urgencia));
}

/**
 * Necesidades de un comedor (activas e inactivas).
 * @param {import("mongodb").ObjectId} idComedor
 */
export function listarDelComedor(idComedor) {
  return coleccion().find({ "comedor.id": idComedor }).sort({ creado: -1 }).toArray();
}

/**
 * Edita una necesidad (por ejemplo, desactivarla cuando ya se cubrió).
 * @param {string} id
 * @param {Object} datos
 * @param {Object} usuario
 */
export async function actualizar(id, datos, usuario) {
  const actual = await obtenerPropia(id, usuario);
  return coleccion().findOneAndUpdate(
    { _id: actual._id },
    { $set: { ...validar(datos), actualizado: new Date() } },
    { returnDocument: "after" }
  );
}

/**
 * Elimina una necesidad.
 * @param {string} id
 * @param {Object} usuario
 */
export async function eliminar(id, usuario) {
  const actual = await obtenerPropia(id, usuario);
  await coleccion().deleteOne({ _id: actual._id });
}
