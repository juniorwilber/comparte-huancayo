/**
 * Manejo centralizado de errores.
 * Los errores esperados (validación, permisos, no encontrado) responden con su código y mensaje.
 * Los inesperados responden 500 con un mensaje genérico: nunca se envía el detalle técnico
 * al navegador (podría revelar información útil para un atacante), solo se registra en la consola.
 * @module middlewares/errores
 */

/** 404 para rutas de la API que no existen. */
export function rutaNoEncontrada(req, res) {
  res.status(404).json({ error: "Ruta no encontrada." });
}

/**
 * @type {import("express").ErrorRequestHandler}
 */
// eslint-disable-next-line no-unused-vars
export function manejarErrores(error, req, res, next) {
  let estado = error.estado || error.status || 500;
  if (error.type === "entity.parse.failed") estado = 400;
  if (error.type === "entity.too.large") estado = 413;

  if (estado >= 500) console.error("[error]", req.method, req.originalUrl, error);

  res.status(estado).json({
    error: estado >= 500 ? "Ocurrió un error en el servidor. Intenta de nuevo." : error.message,
    errores: error.errores
  });
}
