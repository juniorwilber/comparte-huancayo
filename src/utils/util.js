/**
 * Funciones de apoyo compartidas por los modelos y controladores.
 * @module utils/util
 */
import { ObjectId } from "mongodb";

/**
 * Quita tildes, pasa a minúsculas y recorta espacios: "Pan Francés" -> "pan frances".
 * @param {string} texto
 * @returns {string}
 */
export function normalizar(texto = "") {
  return String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Palabras únicas y normalizadas de un texto, para el índice multiclave de búsqueda.
 * @param {...string} textos
 * @returns {string[]}
 */
export function generarPalabras(...textos) {
  const palabras = normalizar(textos.join(" ")).split(/[^a-z0-9]+/);
  return [...new Set(palabras.filter((p) => p.length > 1))];
}

/**
 * Escapa los caracteres especiales para usar el texto dentro de una expresión regular
 * (evita que el usuario inyecte patrones que hagan lenta la consulta).
 * @param {string} texto
 * @returns {string}
 */
export function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Convierte un texto a ObjectId o lanza un error 400 si no es válido.
 * @param {string} id
 * @returns {ObjectId}
 */
export function aObjectId(id) {
  if (!ObjectId.isValid(String(id))) throw crearError(400, "El id no es válido.");
  return new ObjectId(String(id));
}

/**
 * Limpia un texto recibido del usuario: lo convierte a string, recorta y limita su largo.
 * Así un atacante no puede enviar objetos (inyección NoSQL como {"$gt": ""}) en lugar de texto.
 * @param {*} valor
 * @param {number} [maximo=200]
 * @returns {string}
 */
export function texto(valor, maximo = 200) {
  if (valor === null || valor === undefined || typeof valor === "object") return "";
  return String(valor).trim().slice(0, maximo);
}

/**
 * Crea un error con código de estado HTTP, que el middleware de errores convierte en respuesta JSON.
 * @param {number} estado - Código HTTP (400, 401, 403, 404, 409...).
 * @param {string} mensaje - Texto para el usuario.
 * @param {Object<string,string>} [errores] - Errores por campo del formulario.
 * @returns {Error & {estado:number, errores?:Object}}
 */
export function crearError(estado, mensaje, errores) {
  const error = new Error(mensaje);
  error.estado = estado;
  if (errores) error.errores = errores;
  return error;
}

/**
 * Error 400 con el detalle de cada campo no válido.
 * @param {Object<string,string>} errores
 */
export function errorValidacion(errores) {
  return crearError(400, "Hay datos no válidos. Revisa los campos marcados.", errores);
}

/**
 * Lanza el error de validación solo si hay errores.
 * @param {Object<string,string>} errores
 */
export function verificar(errores) {
  if (Object.keys(errores).length > 0) throw errorValidacion(errores);
}

/**
 * Convierte el parámetro "limite" de la URL en un número entero dentro de un rango seguro.
 * @param {*} valor
 * @param {number} [porDefecto=20]
 * @param {number} [maximo=100]
 */
export function limite(valor, porDefecto = 20, maximo = 100) {
  return Math.min(Math.max(Math.trunc(Number(valor)) || porDefecto, 1), maximo);
}

const formatoDiaLima = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" });

/**
 * Día de hoy en Perú (zona America/Lima) como fecha a las 00:00 UTC.
 * Las fechas de vencimiento se guardan así ("2026-12-12" -> 2026-12-12T00:00Z), de modo que
 * la comparación por día funciona igual aunque el servidor esté en otra zona horaria.
 * @param {number} [sumarDias=0]
 * @returns {Date}
 */
export function hoyLima(sumarDias = 0) {
  const hoy = new Date(formatoDiaLima.format(new Date()));
  return new Date(hoy.getTime() + sumarDias * 24 * 60 * 60 * 1000);
}

/** Expresión regular simple para validar correos. */
export const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Teléfono peruano: 9 dígitos que empiezan con 9 (celular). */
export const REGEX_CELULAR = /^9\d{8}$/;
