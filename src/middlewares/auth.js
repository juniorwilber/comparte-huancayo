/**
 * Middlewares de autenticación (¿quién eres?) y autorización (¿qué puedes hacer?).
 *
 * La sesión es un token JWT firmado con un secreto del servidor y guardado en una cookie:
 *  - httpOnly: el JavaScript de la página no puede leerla (protege contra robo por XSS).
 *  - sameSite "strict": el navegador no la envía desde otros sitios (protege contra CSRF).
 *  - secure (en producción): solo viaja por HTTPS.
 * @module middlewares/auth
 */
import jwt from "jsonwebtoken";
import { config } from "../config/config.js";
import * as Usuario from "../models/usuarioModel.js";
import { crearError } from "../utils/util.js";

/** Opciones de la cookie de sesión. */
export const opcionesCookie = {
  httpOnly: true,
  sameSite: "strict",
  secure: config.produccion,
  path: "/"
};

/**
 * Firma el token y lo envía en la cookie de sesión.
 * @param {import("express").Response} res
 * @param {{_id:*, rol:string}} usuario
 */
export function iniciarSesion(res, usuario) {
  const token = jwt.sign({ sub: String(usuario._id), rol: usuario.rol }, config.jwtSecreto, {
    expiresIn: config.jwtExpira,
    algorithm: "HS256"
  });
  res.cookie(config.nombreCookie, token, { ...opcionesCookie, maxAge: 8 * 60 * 60 * 1000 });
}

/** Borra la cookie de sesión. */
export function cerrarSesion(res) {
  res.clearCookie(config.nombreCookie, opcionesCookie);
}

/**
 * Lee el token de la cookie y devuelve el usuario, o null si no hay sesión válida.
 * Siempre se vuelve a leer el usuario de la base de datos: si el admin lo desactivó
 * o lo verificó, el cambio se aplica de inmediato aunque el token siga vigente.
 * @param {import("express").Request} req
 */
async function usuarioDeLaSesion(req) {
  const token = req.cookies?.[config.nombreCookie];
  if (!token) return null;
  try {
    const datos = jwt.verify(token, config.jwtSecreto, { algorithms: ["HS256"] });
    const usuario = await Usuario.buscarPorId(datos.sub);
    return usuario && usuario.activo ? usuario : null;
  } catch {
    return null; // token vencido, alterado o con id no válido
  }
}

/**
 * Exige una sesión válida. Deja el usuario en req.usuario.
 * @type {import("express").RequestHandler}
 */
export async function autenticar(req, res, next) {
  const usuario = await usuarioDeLaSesion(req);
  if (!usuario) {
    cerrarSesion(res);
    return next(crearError(401, "Inicia sesión para continuar."));
  }
  req.usuario = usuario;
  next();
}

/**
 * Si hay sesión, deja el usuario en req.usuario; si no, continúa igual (rutas públicas).
 * @type {import("express").RequestHandler}
 */
export async function sesionOpcional(req, res, next) {
  req.usuario = await usuarioDeLaSesion(req);
  next();
}

/**
 * Permite el acceso solo a los roles indicados. Se usa después de autenticar.
 * @example rutas.delete("/usuarios/:id", autenticar, autorizar("admin"), controlador)
 * @param {...("donante"|"comedor"|"admin")} roles
 * @returns {import("express").RequestHandler}
 */
export function autorizar(...roles) {
  return (req, res, next) => {
    if (!req.usuario || !roles.includes(req.usuario.rol)) {
      return next(crearError(403, "No tienes permiso para hacer esta acción."));
    }
    next();
  };
}
