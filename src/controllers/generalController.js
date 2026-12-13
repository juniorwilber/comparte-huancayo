/**
 * Controlador de datos generales: impacto social, comedores, catálogos y mensajes de contacto.
 * @module controllers/generalController
 */
import * as Impacto from "../models/impactoModel.js";
import * as Usuario from "../models/usuarioModel.js";
import * as Mensaje from "../models/mensajeModel.js";
import { DISTRITOS, CATEGORIAS, UNIDADES } from "../config/config.js";

/** GET /api/catalogos — listas para los formularios (distritos, categorías, unidades). */
export function catalogos(req, res) {
  res.json({ distritos: DISTRITOS, categorias: CATEGORIAS, unidades: Object.keys(UNIDADES) });
}

/** GET /api/impacto — métricas públicas. */
export async function impacto(req, res) {
  res.json({
    ...(await Impacto.resumen()),
    supuestos: { kgPorRacion: Impacto.KG_POR_RACION, co2PorKg: Impacto.CO2_POR_KG }
  });
}

/** GET /api/impacto/detalle — reportes del administrador. */
export async function impactoDetalle(req, res) {
  res.json(await Impacto.detalle());
}

/** GET /api/comedores — comedores verificados (público, sin datos de contacto). */
export async function comedores(req, res) {
  res.json(await Usuario.comedoresVerificados());
}

/** POST /api/mensajes — formulario de contacto (público). */
export async function crearMensaje(req, res) {
  res.status(201).json(await Mensaje.crear(req.body || {}));
}

/** GET /api/mensajes — administrador. */
export async function listarMensajes(req, res) {
  res.json(await Mensaje.listar(req.query.limite));
}

/** PATCH /api/mensajes/:id — marcar como leído. */
export async function marcarMensajeLeido(req, res) {
  res.json(await Mensaje.marcarLeido(req.params.id));
}

/** DELETE /api/mensajes/:id */
export async function eliminarMensaje(req, res) {
  await Mensaje.eliminar(req.params.id);
  res.status(204).end();
}
