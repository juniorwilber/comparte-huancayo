/**
 * Cliente de la API REST. Todas las peticiones del navegador pasan por aquí.
 * La sesión viaja sola en la cookie httpOnly (el JavaScript nunca ve el token).
 * @module services/api
 */

/**
 * Hace una petición a /api y devuelve el JSON, o lanza un Error con el mensaje del servidor.
 * @param {"GET"|"POST"|"PUT"|"PATCH"|"DELETE"} metodo
 * @param {string} ruta - Ej: "/donaciones".
 * @param {Object} [opciones]
 * @param {Object} [opciones.params] - Parámetros de la URL (?q=...).
 * @param {Object} [opciones.datos] - Cuerpo JSON.
 */
async function pedir(metodo, ruta, { params, datos } = {}) {
  const url = new URL("/api" + ruta, location.origin);
  for (const [clave, valor] of Object.entries(params || {})) {
    if (valor !== undefined && valor !== null && valor !== "") url.searchParams.set(clave, valor);
  }
  const envia = ["POST", "PUT", "PATCH"].includes(metodo);

  let respuesta;
  try {
    respuesta = await fetch(url, {
      method: metodo,
      credentials: "same-origin",
      headers: envia ? { "Content-Type": "application/json" } : undefined,
      // El servidor exige JSON en todas las peticiones que modifican datos (protección CSRF)
      body: envia ? JSON.stringify(datos ?? {}) : undefined
    });
  } catch {
    throw new Error("No hay conexión con el servidor. Revisa tu internet e inténtalo otra vez.");
  }

  if (respuesta.status === 204) return null;
  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    const error = new Error(cuerpo.error || `Error ${respuesta.status}`);
    error.estado = respuesta.status;
    error.errores = cuerpo.errores || {};
    throw error;
  }
  return cuerpo;
}

export const api = {
  get: (ruta, params) => pedir("GET", ruta, { params }),
  post: (ruta, datos) => pedir("POST", ruta, { datos }),
  put: (ruta, datos) => pedir("PUT", ruta, { datos }),
  patch: (ruta, datos) => pedir("PATCH", ruta, { datos }),
  eliminar: (ruta) => pedir("DELETE", ruta)
};
