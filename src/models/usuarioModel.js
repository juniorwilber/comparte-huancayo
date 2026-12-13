/**
 * Modelo de usuarios: valida los datos y accede a la colección "usuarios".
 *
 * Roles:
 *  - donante: comercio, mercado, panadería o vecino que publica alimentos.
 *  - comedor: comedor popular u olla común que reserva y recoge alimentos.
 *             Debe ser verificado por un administrador antes de poder reservar.
 *  - admin:   coordina la plataforma (verifica comedores, modera publicaciones).
 *
 * La contraseña NUNCA se guarda en texto plano: se guarda su hash con bcrypt.
 * @module models/usuarioModel
 */
import bcrypt from "bcryptjs";
import { obtenerDb } from "../config/db.js";
import { config, DISTRITOS } from "../config/config.js";
import { aObjectId, texto, verificar, crearError, limite, escaparRegex, REGEX_CORREO, REGEX_CELULAR } from "../utils/util.js";

export const ROLES = ["donante", "comedor", "admin"];
const coleccion = () => obtenerDb().collection("usuarios");

/** Campos que se pueden enviar al navegador (nunca el hash ni los intentos de acceso). */
export const PROYECCION_PUBLICA = {
  nombre: 1, correo: 1, rol: 1, telefono: 1, distrito: 1, organizacion: 1,
  direccion: 1, beneficiarios: 1, activo: 1, verificado: 1, creado: 1
};

/** Máximo de intentos fallidos antes de bloquear temporalmente la cuenta. */
const MAX_INTENTOS = 5;
const MINUTOS_BLOQUEO = 15;

/**
 * Reglas de contraseña: al menos 8 caracteres, una letra y un número.
 * @param {string} password
 * @returns {string|null} Mensaje de error o null si es válida.
 */
export function validarPassword(password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 72) {
    return "La contraseña debe tener entre 8 y 72 caracteres.";
  }
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    return "La contraseña debe tener al menos una letra y un número.";
  }
  return null;
}

/**
 * Valida y limpia los datos de perfil (comunes al registro y a la edición).
 * @param {Object} datos - Datos recibidos del formulario.
 * @param {string} rol - Rol del usuario, cambia qué campos son obligatorios.
 * @returns {Object} Datos limpios.
 */
function validarPerfil(datos, rol) {
  const errores = {};
  const perfil = {
    nombre: texto(datos.nombre, 80),
    telefono: texto(datos.telefono, 9).replace(/\D/g, ""),
    distrito: texto(datos.distrito, 40),
    organizacion: texto(datos.organizacion, 100),
    direccion: texto(datos.direccion, 150)
  };

  if (perfil.nombre.length < 3) errores.nombre = "Escribe tu nombre completo (mínimo 3 letras).";
  if (!REGEX_CELULAR.test(perfil.telefono)) errores.telefono = "El celular debe tener 9 dígitos y empezar con 9.";
  if (!DISTRITOS.includes(perfil.distrito)) errores.distrito = "Elige un distrito de la lista.";

  if (rol === "comedor") {
    const beneficiarios = Number(datos.beneficiarios);
    if (perfil.organizacion.length < 3) errores.organizacion = "Escribe el nombre del comedor.";
    if (perfil.direccion.length < 5) errores.direccion = "Escribe la dirección del comedor.";
    if (!Number.isInteger(beneficiarios) || beneficiarios < 1 || beneficiarios > 5000) {
      errores.beneficiarios = "Indica cuántas personas atiende el comedor (1 a 5000).";
    }
    perfil.beneficiarios = beneficiarios;
  }
  verificar(errores);
  return perfil;
}

/**
 * Registra un usuario nuevo. Desde la web solo se puede elegir "donante" o "comedor";
 * los administradores se crean con el script de carga (nadie puede registrarse como admin).
 * @param {Object} datos
 * @returns {Promise<Object>} Usuario creado sin datos sensibles.
 */
export async function registrar(datos) {
  const rol = datos.rol === "comedor" ? "comedor" : "donante";
  const correo = texto(datos.correo, 120).toLowerCase();
  const errores = {};
  if (!REGEX_CORREO.test(correo)) errores.correo = "Escribe un correo válido.";
  const errorPassword = validarPassword(datos.password);
  if (errorPassword) errores.password = errorPassword;
  verificar(errores);

  const perfil = validarPerfil(datos, rol);
  return crear({ ...perfil, correo, password: datos.password, rol });
}

/**
 * Inserta el usuario con la contraseña cifrada. Lo usan el registro y el script de carga.
 * @param {Object} datos - Datos ya validados, con la contraseña en texto plano.
 */
export async function crear({ password, ...datos }) {
  const usuario = {
    ...datos,
    passwordHash: await bcrypt.hash(password, config.rondasBcrypt),
    activo: true,
    // Los comedores esperan la verificación del administrador; donantes y admins quedan verificados
    verificado: datos.rol !== "comedor",
    intentosFallidos: 0,
    bloqueadoHasta: null,
    creado: new Date()
  };
  try {
    const { insertedId } = await coleccion().insertOne(usuario);
    return buscarPorId(insertedId);
  } catch (error) {
    // 11000 = clave duplicada (índice único del correo)
    if (error.code === 11000) throw crearError(409, "Ya existe una cuenta con ese correo.", { correo: "Este correo ya está registrado." });
    throw error;
  }
}

/**
 * Comprueba el correo y la contraseña. Bloquea la cuenta 15 minutos tras 5 intentos fallidos
 * para frenar ataques de fuerza bruta.
 * @param {string} correo
 * @param {string} password
 * @returns {Promise<Object>} Usuario autenticado sin datos sensibles.
 */
export async function autenticar(correo, password) {
  // El mismo mensaje para "no existe" y "contraseña incorrecta": no revela qué correos están registrados
  const errorGenerico = crearError(401, "Correo o contraseña incorrectos.");
  const usuario = await coleccion().findOne({ correo: texto(correo, 120).toLowerCase() });
  if (!usuario || typeof password !== "string") throw errorGenerico;

  if (usuario.bloqueadoHasta && usuario.bloqueadoHasta > new Date()) {
    throw crearError(429, `Cuenta bloqueada por varios intentos fallidos. Intenta en ${MINUTOS_BLOQUEO} minutos.`);
  }
  if (!usuario.activo) throw crearError(403, "Tu cuenta está desactivada. Comunícate con el administrador.");

  const correcta = await bcrypt.compare(password, usuario.passwordHash);
  if (!correcta) {
    const intentos = (usuario.intentosFallidos || 0) + 1;
    const cambios = { intentosFallidos: intentos };
    if (intentos >= MAX_INTENTOS) {
      cambios.bloqueadoHasta = new Date(Date.now() + MINUTOS_BLOQUEO * 60 * 1000);
      cambios.intentosFallidos = 0;
    }
    await coleccion().updateOne({ _id: usuario._id }, { $set: cambios });
    throw errorGenerico;
  }

  await coleccion().updateOne({ _id: usuario._id }, { $set: { intentosFallidos: 0, bloqueadoHasta: null, ultimoAcceso: new Date() } });
  return buscarPorId(usuario._id);
}

/**
 * Busca un usuario por su id (sin hash de contraseña).
 * @param {string|import("mongodb").ObjectId} id
 */
export function buscarPorId(id) {
  return coleccion().findOne({ _id: aObjectId(id) }, { projection: PROYECCION_PUBLICA });
}

/**
 * El usuario edita su propio perfil (no puede cambiar su rol ni su verificación).
 * @param {string} id
 * @param {Object} datos
 */
export async function actualizarPerfil(id, datos) {
  const actual = await buscarPorId(id);
  if (!actual) throw crearError(404, "El usuario no existe.");
  const perfil = validarPerfil(datos, actual.rol);
  return coleccion().findOneAndUpdate(
    { _id: actual._id },
    { $set: { ...perfil, actualizado: new Date() } },
    { returnDocument: "after", projection: PROYECCION_PUBLICA }
  );
}

/**
 * Cambia la contraseña comprobando primero la actual.
 * @param {string} id
 * @param {string} actual
 * @param {string} nueva
 */
export async function cambiarPassword(id, actual, nueva) {
  const usuario = await coleccion().findOne({ _id: aObjectId(id) });
  if (!usuario || typeof actual !== "string" || !(await bcrypt.compare(actual, usuario.passwordHash))) {
    throw crearError(400, "La contraseña actual no es correcta.", { actual: "La contraseña actual no es correcta." });
  }
  const error = validarPassword(nueva);
  if (error) throw crearError(400, error, { nueva: error });
  const passwordHash = await bcrypt.hash(nueva, config.rondasBcrypt);
  await coleccion().updateOne({ _id: usuario._id }, { $set: { passwordHash, actualizado: new Date() } });
}

/**
 * Lista de usuarios para el administrador.
 * @param {{rol?:string, pendientes?:string, q?:string, limite?:number}} filtros
 */
export function listar({ rol = "", pendientes = "", q = "", limite: lim } = {}) {
  const filtro = {};
  if (ROLES.includes(rol)) filtro.rol = rol;
  if (pendientes === "1") Object.assign(filtro, { rol: "comedor", verificado: false });
  const busqueda = texto(q, 60);
  if (busqueda) {
    const regex = { $regex: escaparRegex(busqueda), $options: "i" };
    filtro.$or = [{ nombre: regex }, { correo: regex }, { organizacion: regex }];
  }
  return coleccion().find(filtro, { projection: PROYECCION_PUBLICA }).sort({ creado: -1 }).limit(limite(lim, 50, 200)).toArray();
}

/**
 * El administrador activa/desactiva una cuenta o verifica un comedor.
 * @param {string} id
 * @param {{activo?:boolean, verificado?:boolean}} cambios
 * @param {string} idAdmin - El admin no puede desactivarse a sí mismo.
 */
export async function cambiarEstado(id, { activo, verificado }, idAdmin) {
  const cambios = {};
  if (typeof activo === "boolean") cambios.activo = activo;
  if (typeof verificado === "boolean") cambios.verificado = verificado;
  if (Object.keys(cambios).length === 0) throw crearError(400, "No hay cambios que guardar.");
  if (String(id) === String(idAdmin) && cambios.activo === false) {
    throw crearError(400, "No puedes desactivar tu propia cuenta.");
  }
  const usuario = await coleccion().findOneAndUpdate(
    { _id: aObjectId(id) },
    { $set: { ...cambios, actualizado: new Date() } },
    { returnDocument: "after", projection: PROYECCION_PUBLICA }
  );
  if (!usuario) throw crearError(404, "El usuario no existe.");
  return usuario;
}

/**
 * Elimina una cuenta (solo administrador, y nunca la propia).
 * @param {string} id
 * @param {string} idAdmin
 */
export async function eliminar(id, idAdmin) {
  if (String(id) === String(idAdmin)) throw crearError(400, "No puedes eliminar tu propia cuenta.");
  const { deletedCount } = await coleccion().deleteOne({ _id: aObjectId(id) });
  if (deletedCount === 0) throw crearError(404, "El usuario no existe.");
}

/** Comedores verificados y activos, con cuántas personas atienden (para la página pública). */
export function comedoresVerificados() {
  return coleccion()
    .find({ rol: "comedor", verificado: true, activo: true }, { projection: { organizacion: 1, distrito: 1, beneficiarios: 1 } })
    .sort({ organizacion: 1 })
    .toArray();
}
