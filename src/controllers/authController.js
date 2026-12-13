/**
 * Controlador de autenticación: registro, inicio y cierre de sesión, y perfil propio.
 * Los controladores solo reciben la petición, llaman al modelo y responden;
 * la validación y el acceso a datos están en los modelos.
 * @module controllers/authController
 */
import * as Usuario from "../models/usuarioModel.js";
import * as Impacto from "../models/impactoModel.js";
import { iniciarSesion, cerrarSesion } from "../middlewares/auth.js";
import { crearError } from "../utils/util.js";

/**
 * POST /api/auth/registro — crea la cuenta e inicia sesión.
 * @type {import("express").RequestHandler}
 */
export async function registro(req, res) {
  if (req.body?.aceptaTerminos !== true) {
    throw crearError(400, "Debes aceptar los términos y la política de privacidad.", { aceptaTerminos: "Acepta los términos para continuar." });
  }
  const usuario = await Usuario.registrar(req.body);
  iniciarSesion(res, usuario);
  res.status(201).json(usuario);
}

/**
 * POST /api/auth/login
 * @type {import("express").RequestHandler}
 */
export async function login(req, res) {
  const usuario = await Usuario.autenticar(req.body?.correo, req.body?.password);
  iniciarSesion(res, usuario);
  res.json(usuario);
}

/**
 * POST /api/auth/logout
 * @type {import("express").RequestHandler}
 */
export function logout(req, res) {
  cerrarSesion(res);
  res.status(204).end();
}

/**
 * GET /api/auth/yo — datos del usuario conectado y su impacto personal.
 * @type {import("express").RequestHandler}
 */
export async function yo(req, res) {
  const impacto = req.usuario.rol === "admin" ? null : await Impacto.delUsuario(req.usuario._id, req.usuario.rol);
  res.json({ usuario: req.usuario, impacto });
}

/**
 * GET /api/auth/sesion — como /yo, pero sin error si no hay sesión (lo usan las páginas públicas).
 * @type {import("express").RequestHandler}
 */
export function sesion(req, res) {
  res.json({ usuario: req.usuario || null });
}

/**
 * PUT /api/auth/perfil — el usuario edita sus propios datos.
 * @type {import("express").RequestHandler}
 */
export async function actualizarPerfil(req, res) {
  res.json(await Usuario.actualizarPerfil(req.usuario._id, req.body || {}));
}

/**
 * PUT /api/auth/password
 * @type {import("express").RequestHandler}
 */
export async function cambiarPassword(req, res) {
  await Usuario.cambiarPassword(req.usuario._id, req.body?.actual, req.body?.nueva);
  res.status(204).end();
}
