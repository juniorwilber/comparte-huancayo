/**
 * Controlador de necesidades de los comedores (CRUD).
 * @module controllers/necesidadController
 */
import * as Necesidad from "../models/necesidadModel.js";

/** GET /api/necesidades — activas (público). */
export async function listarActivas(req, res) {
  res.json(await Necesidad.listarActivas());
}

/** GET /api/necesidades/mias — las del comedor conectado. */
export async function listarMias(req, res) {
  res.json(await Necesidad.listarDelComedor(req.usuario._id));
}

/** POST /api/necesidades */
export async function crear(req, res) {
  res.status(201).json(await Necesidad.crear(req.body || {}, req.usuario));
}

/** PUT /api/necesidades/:id */
export async function actualizar(req, res) {
  res.json(await Necesidad.actualizar(req.params.id, req.body || {}, req.usuario));
}

/** DELETE /api/necesidades/:id */
export async function eliminar(req, res) {
  await Necesidad.eliminar(req.params.id, req.usuario);
  res.status(204).end();
}
