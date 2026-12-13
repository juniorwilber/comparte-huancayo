/**
 * Medidas de seguridad web (basadas en el OWASP Top 10):
 *  - Cabeceras HTTP seguras con Helmet (CSP, anti-clickjacking, no-sniff, HSTS...).
 *  - Límite de peticiones (rate limit) en login, registro y contacto contra fuerza bruta y spam.
 *  - Las peticiones que modifican datos deben enviar JSON (bloquea formularios CSRF de otros sitios).
 * @module middlewares/seguridad
 */
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { crearError } from "../utils/util.js";

/**
 * Cabeceras de seguridad. La Política de Seguridad de Contenido (CSP) solo permite cargar
 * scripts, estilos e imágenes del propio servidor.
 * 'unsafe-eval' es necesario porque Vue compila las plantillas del HTML en el navegador
 * (build "global" sin paso de compilación); no se permite ningún script en línea.
 */
export const cabecerasSeguras = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-eval'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],
      objectSrc: ["'none'"],
      // En desarrollo (http://localhost) no se fuerza HTTPS
      upgradeInsecureRequests: process.env.NODE_ENV === "production" ? [] : null
    }
  }
});

/** Respuesta común cuando se supera un límite. */
const mensajeLimite = (texto) => ({ error: texto });

/**
 * Login: 10 intentos FALLIDOS cada 15 minutos por IP.
 * Los accesos correctos no cuentan: varias personas de un mismo local (misma IP) pueden entrar sin bloquearse.
 */
export const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: mensajeLimite("Demasiados intentos de inicio de sesión. Espera 15 minutos.")
});

/** Registro: 5 cuentas por hora por IP. */
export const limiteRegistro = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: mensajeLimite("Se crearon demasiadas cuentas desde tu conexión. Intenta en una hora.")
});

/** Contacto: 5 mensajes cada 10 minutos por IP. */
export const limiteContacto = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: mensajeLimite("Enviaste muchos mensajes seguidos. Intenta en unos minutos.")
});

/** Límite general de la API: 300 peticiones por minuto por IP. */
export const limiteGeneral = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: mensajeLimite("Demasiadas peticiones. Espera un momento.")
});

/**
 * Exige "Content-Type: application/json" en POST, PUT y PATCH.
 * Un formulario HTML de otro sitio no puede enviar JSON sin permiso (CORS), así que esto,
 * junto con la cookie sameSite, evita ataques CSRF.
 * @type {import("express").RequestHandler}
 */
export function soloJson(req, res, next) {
  const modifica = ["POST", "PUT", "PATCH"].includes(req.method);
  if (modifica && !req.is("application/json")) {
    return next(crearError(415, "Las peticiones deben enviar datos en formato JSON."));
  }
  next();
}
