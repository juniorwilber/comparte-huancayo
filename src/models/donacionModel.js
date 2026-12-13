/**
 * Modelo de donaciones de alimentos.
 *
 * Ciclo de vida de una donación:
 *   disponible --(comedor reserva)--> reservada --(se recoge)--> entregada
 *        |                               |
 *        |                               +--(comedor libera)--> disponible
 *        +--(donante cancela)--> cancelada
 *        +--(pasa la fecha de vencimiento)--> vencida
 *
 * Los datos del donante y del comedor se copian dentro de la donación (desnormalización):
 * el listado no necesita $lookup y el historial conserva los nombres aunque luego cambien.
 * @module models/donacionModel
 */
import { obtenerDb } from "../config/db.js";
import { DISTRITOS, CATEGORIAS, UNIDADES } from "../config/config.js";
import { aObjectId, texto, verificar, crearError, generarPalabras, normalizar, escaparRegex, limite, hoyLima } from "../utils/util.js";

export const ESTADOS = ["disponible", "reservada", "entregada", "cancelada", "vencida"];
const coleccion = () => obtenerDb().collection("donaciones");

/**
 * Lo que ve cualquier visitante: sin dirección exacta ni teléfono del donante.
 * La dirección de recojo solo la ve el comedor que reservó (protección de datos personales).
 */
const PROYECCION_PUBLICA = {
  titulo: 1, categoria: 1, cantidad: 1, unidad: 1, kg: 1, fechaVencimiento: 1,
  distrito: 1, horarioRecojo: 1, horaLimite: 1, descripcion: 1, estado: 1, "donante.nombre": 1, creado: 1
};

/** Hora en formato de 24 horas, "HH:MM" (lo que envía un <input type="time">). */
const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Hoy en Perú a las 00:00 UTC, para comparar vencimientos por día (ver hoyLima). */
const inicioDelDia = () => hoyLima();

/**
 * Convierte lo que envía el formulario ("2026-12-12" o una fecha ISO) a ese día a las 00:00 UTC.
 * @param {*} valor
 * @returns {Date} Puede ser una fecha no válida (NaN) si el valor no es una fecha.
 */
function aDia(valor) {
  const d = new Date(typeof valor === "string" ? valor.slice(0, 10) : NaN);
  return Number.isNaN(d.getTime()) ? d : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Valida y limpia los datos del formulario de donación.
 * @param {Object} datos
 * @returns {Object} Donación lista para guardar.
 */
export function validar(datos) {
  const errores = {};
  const donacion = {
    titulo: texto(datos.titulo, 80),
    categoria: texto(datos.categoria, 40),
    unidad: texto(datos.unidad, 10),
    distrito: texto(datos.distrito, 40),
    direccionRecojo: texto(datos.direccionRecojo, 150),
    horarioRecojo: texto(datos.horarioRecojo, 80),
    descripcion: texto(datos.descripcion, 500)
  };
  const cantidad = Number(datos.cantidad);
  const vence = aDia(datos.fechaVencimiento);
  // Hora límite de recojo (opcional): pedida por donantes y comedores en las entrevistas
  const horaLimite = texto(datos.horaLimite, 5);

  if (donacion.titulo.length < 3) errores.titulo = "Describe el alimento en pocas palabras (mínimo 3 letras).";
  if (!CATEGORIAS.includes(donacion.categoria)) errores.categoria = "Elige una categoría.";
  if (!(donacion.unidad in UNIDADES)) errores.unidad = "Elige una unidad.";
  if (!Number.isFinite(cantidad) || cantidad <= 0 || cantidad > 10000) errores.cantidad = "La cantidad debe ser mayor que 0.";
  if (!DISTRITOS.includes(donacion.distrito)) errores.distrito = "Elige un distrito.";
  if (donacion.direccionRecojo.length < 5) errores.direccionRecojo = "Escribe dónde se recoge.";
  if (donacion.horarioRecojo.length < 3) errores.horarioRecojo = "Indica el horario de recojo.";
  if (horaLimite && !REGEX_HORA.test(horaLimite)) errores.horaLimite = "Indica la hora límite, por ejemplo 20:00.";
  if (Number.isNaN(vence.getTime())) {
    errores.fechaVencimiento = "Indica la fecha de vencimiento.";
  } else if (vence < inicioDelDia()) {
    // Ética: no se aceptan alimentos ya vencidos, por la salud de los beneficiarios
    errores.fechaVencimiento = "No se pueden donar alimentos vencidos.";
  }
  verificar(errores);

  return {
    ...donacion,
    cantidad: Math.round(cantidad * 100) / 100,
    // Peso estimado en kg para las métricas de impacto
    kg: Math.round(cantidad * UNIDADES[donacion.unidad] * 100) / 100,
    fechaVencimiento: vence,
    horaLimite: horaLimite || null,
    palabras: generarPalabras(donacion.titulo, donacion.categoria, donacion.descripcion)
  };
}

/**
 * Publica una donación nueva.
 * @param {Object} datos - Datos del formulario.
 * @param {Object} donante - Usuario que dona ({_id, nombre, organizacion, telefono}).
 */
export async function crear(datos, donante) {
  const donacion = {
    ...validar(datos),
    estado: "disponible",
    donante: { id: donante._id, nombre: donante.organizacion || donante.nombre, telefono: donante.telefono },
    comedor: null,
    creado: new Date()
  };
  const { insertedId } = await coleccion().insertOne(donacion);
  const { palabras, ...resto } = donacion;
  return { _id: insertedId, ...resto };
}

/**
 * Donaciones disponibles (lo que ve el público y los comedores).
 * @param {{q?:string, categoria?:string, distrito?:string, limite?:number}} filtros
 */
export function listarDisponibles({ q = "", categoria = "", distrito = "", limite: lim } = {}) {
  const filtro = { estado: "disponible", fechaVencimiento: { $gte: inicioDelDia() } };
  if (CATEGORIAS.includes(categoria)) filtro.categoria = categoria;
  if (DISTRITOS.includes(distrito)) filtro.distrito = distrito;
  // Búsqueda por prefijo de palabras: "pan fr" encuentra "Pan francés" (usa el índice "palabras")
  const terminos = normalizar(texto(q, 60)).split(/[^a-z0-9]+/).filter(Boolean).slice(0, 4);
  if (terminos.length > 0) filtro.$and = terminos.map((t) => ({ palabras: { $regex: "^" + escaparRegex(t) } }));

  // Primero lo que vence antes: así se rescata lo más urgente
  return coleccion().find(filtro, { projection: PROYECCION_PUBLICA })
    .sort({ fechaVencimiento: 1, _id: 1 }).limit(limite(lim, 24, 60)).toArray();
}

/**
 * Donaciones publicadas por un donante (todas sus columnas, porque son suyas).
 * @param {import("mongodb").ObjectId} idDonante
 */
export function listarDelDonante(idDonante) {
  return coleccion().find({ "donante.id": idDonante }, { projection: { palabras: 0 } }).sort({ creado: -1 }).limit(200).toArray();
}

/**
 * Donaciones que reservó o recibió un comedor (incluye dirección y teléfono para coordinar el recojo).
 * @param {import("mongodb").ObjectId} idComedor
 */
export function listarDelComedor(idComedor) {
  return coleccion().find({ "comedor.id": idComedor }, { projection: { palabras: 0 } }).sort({ reservadaEn: -1 }).limit(200).toArray();
}

/**
 * Todas las donaciones (administrador), con filtro opcional por estado.
 * @param {{estado?:string, limite?:number}} filtros
 */
export function listarTodas({ estado = "", limite: lim } = {}) {
  const filtro = ESTADOS.includes(estado) ? { estado } : {};
  return coleccion().find(filtro, { projection: { palabras: 0 } }).sort({ creado: -1 }).limit(limite(lim, 50, 200)).toArray();
}

/**
 * Busca una donación por id.
 * @param {string} id
 */
export async function obtener(id) {
  const donacion = await coleccion().findOne({ _id: aObjectId(id) }, { projection: { palabras: 0 } });
  if (!donacion) throw crearError(404, "La donación no existe.");
  return donacion;
}

/**
 * Comprueba que el usuario sea el dueño de la donación (o administrador).
 * Evita que un donante edite o borre las publicaciones de otro (control de acceso por recurso).
 */
function verificarDueno(donacion, usuario) {
  if (usuario.rol !== "admin" && String(donacion.donante.id) !== String(usuario._id)) {
    throw crearError(403, "Solo puedes modificar tus propias donaciones.");
  }
}

/**
 * El donante edita su donación. Solo se puede mientras esté disponible.
 * @param {string} id
 * @param {Object} datos
 * @param {Object} usuario - Usuario que hace el cambio.
 */
export async function actualizar(id, datos, usuario) {
  const actual = await obtener(id);
  verificarDueno(actual, usuario);
  const cambios = { ...validar(datos), actualizado: new Date() };
  // La condición estado: "disponible" en el filtro evita editar algo que un comedor acaba de reservar
  const resultado = await coleccion().findOneAndUpdate(
    { _id: actual._id, estado: "disponible" },
    { $set: cambios },
    { returnDocument: "after", projection: { palabras: 0 } }
  );
  if (!resultado) throw crearError(409, "Solo se pueden editar donaciones disponibles (esta ya fue reservada o cerrada).");
  return resultado;
}

/**
 * El donante cancela su donación (queda en el historial como "cancelada").
 * @param {string} id
 * @param {Object} usuario
 */
export async function cancelar(id, usuario) {
  const actual = await obtener(id);
  verificarDueno(actual, usuario);
  const resultado = await coleccion().findOneAndUpdate(
    { _id: actual._id, estado: { $in: ["disponible", "reservada"] } },
    { $set: { estado: "cancelada", actualizado: new Date(), avisoDonante: false } },
    { returnDocument: "after", projection: { palabras: 0 } }
  );
  if (!resultado) throw crearError(409, "Esta donación ya no se puede cancelar.");
  return resultado;
}

/**
 * Elimina definitivamente la donación. El donante solo puede borrar las que nunca se entregaron;
 * el administrador puede borrar cualquiera (moderación de contenido).
 * @param {string} id
 * @param {Object} usuario
 */
export async function eliminar(id, usuario) {
  const actual = await obtener(id);
  verificarDueno(actual, usuario);
  if (usuario.rol !== "admin" && actual.estado === "entregada") {
    throw crearError(409, "Las donaciones entregadas forman parte del historial de impacto y no se pueden borrar.");
  }
  await coleccion().deleteOne({ _id: actual._id });
}

/**
 * Un comedor verificado reserva una donación.
 * Operación atómica: el filtro { estado: "disponible" } garantiza que si dos comedores
 * reservan al mismo tiempo, solo uno lo consigue.
 * @param {string} id
 * @param {Object} comedor - Usuario con rol comedor.
 */
export async function reservar(id, comedor) {
  if (!comedor.verificado) throw crearError(403, "Tu comedor aún no fue verificado por el administrador.");
  const resultado = await coleccion().findOneAndUpdate(
    { _id: aObjectId(id), estado: "disponible", fechaVencimiento: { $gte: inicioDelDia() } },
    {
      $set: {
        estado: "reservada",
        comedor: { id: comedor._id, nombre: comedor.organizacion || comedor.nombre, telefono: comedor.telefono, beneficiarios: comedor.beneficiarios || 0 },
        reservadaEn: new Date(),
        // El donante verá un aviso en su panel hasta que lo marque como visto
        avisoDonante: true
      }
    },
    { returnDocument: "after", projection: { palabras: 0 } }
  );
  if (!resultado) throw crearError(409, "Otro comedor ya reservó esta donación o ya no está disponible.");
  return resultado;
}

/**
 * El comedor que reservó libera la donación (ya no puede recogerla) y vuelve a quedar disponible.
 * @param {string} id
 * @param {Object} comedor
 */
export async function liberar(id, comedor) {
  const resultado = await coleccion().findOneAndUpdate(
    { _id: aObjectId(id), estado: "reservada", "comedor.id": comedor._id },
    { $set: { estado: "disponible", comedor: null, reservadaEn: null, avisoDonante: false } },
    { returnDocument: "after", projection: { palabras: 0 } }
  );
  if (!resultado) throw crearError(409, "Solo puedes liberar donaciones que tu comedor tiene reservadas.");
  return resultado;
}

/**
 * Confirma que el alimento se entregó. Lo puede hacer el comedor que reservó o el donante.
 * Desde aquí la donación cuenta en las métricas de impacto.
 * @param {string} id
 * @param {Object} usuario
 */
export async function confirmarEntrega(id, usuario) {
  const actual = await obtener(id);
  const esDonante = String(actual.donante.id) === String(usuario._id);
  const esComedor = actual.comedor && String(actual.comedor.id) === String(usuario._id);
  if (!esDonante && !esComedor && usuario.rol !== "admin") {
    throw crearError(403, "Solo el donante o el comedor de esta donación pueden confirmar la entrega.");
  }
  const resultado = await coleccion().findOneAndUpdate(
    { _id: actual._id, estado: "reservada" },
    { $set: { estado: "entregada", entregadaEn: new Date(), avisoDonante: false } },
    { returnDocument: "after", projection: { palabras: 0 } }
  );
  if (!resultado) throw crearError(409, "Solo se pueden entregar donaciones reservadas.");
  return resultado;
}

/**
 * El donante marca como vistos los avisos de reserva de sus donaciones.
 * @param {import("mongodb").ObjectId} idDonante
 * @returns {Promise<number>} Cuántos avisos se marcaron.
 */
export async function marcarAvisosVistos(idDonante) {
  const { modifiedCount } = await coleccion().updateMany(
    { "donante.id": idDonante, avisoDonante: true },
    { $set: { avisoDonante: false } }
  );
  return modifiedCount;
}

/**
 * Marca como vencidas las donaciones disponibles cuya fecha ya pasó.
 * Se ejecuta al iniciar el servidor y cada hora.
 * @returns {Promise<number>} Cuántas se marcaron.
 */
export async function marcarVencidas() {
  const { modifiedCount } = await coleccion().updateMany(
    { estado: "disponible", fechaVencimiento: { $lt: inicioDelDia() } },
    { $set: { estado: "vencida" } }
  );
  return modifiedCount;
}
