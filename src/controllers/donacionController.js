/**
 * Controlador de donaciones (CRUD + reservar, liberar y confirmar entrega).
 * En Express 5 los errores de las funciones async llegan solos al middleware de errores.
 * @module controllers/donacionController
 */
import * as Donacion from "../models/donacionModel.js";

/** GET /api/donaciones — disponibles (público). */
export async function listarDisponibles(req, res) {
  res.json(await Donacion.listarDisponibles(req.query));
}

/** GET /api/donaciones/mias — las del usuario conectado (donante: publicadas; comedor: reservadas). */
export async function listarMias(req, res) {
  const { usuario } = req;
  const lista = usuario.rol === "comedor"
    ? await Donacion.listarDelComedor(usuario._id)
    : await Donacion.listarDelDonante(usuario._id);
  res.json(lista);
}

/** GET /api/donaciones/todas — administrador. */
export async function listarTodas(req, res) {
  res.json(await Donacion.listarTodas(req.query));
}

/** POST /api/donaciones — donante publica. */
export async function crear(req, res) {
  res.status(201).json(await Donacion.crear(req.body || {}, req.usuario));
}

/** PUT /api/donaciones/:id — donante edita la suya. */
export async function actualizar(req, res) {
  res.json(await Donacion.actualizar(req.params.id, req.body || {}, req.usuario));
}

/** POST /api/donaciones/:id/cancelar */
export async function cancelar(req, res) {
  res.json(await Donacion.cancelar(req.params.id, req.usuario));
}

/** DELETE /api/donaciones/:id */
export async function eliminar(req, res) {
  await Donacion.eliminar(req.params.id, req.usuario);
  res.status(204).end();
}

/** POST /api/donaciones/:id/reservar — comedor verificado. */
export async function reservar(req, res) {
  res.json(await Donacion.reservar(req.params.id, req.usuario));
}

/** POST /api/donaciones/:id/liberar — el comedor ya no puede recogerla. */
export async function liberar(req, res) {
  res.json(await Donacion.liberar(req.params.id, req.usuario));
}

/** POST /api/donaciones/avisos/vistos — el donante ya vio quién reservó sus donaciones. */
export async function marcarAvisosVistos(req, res) {
  res.json({ marcados: await Donacion.marcarAvisosVistos(req.usuario._id) });
}

/** POST /api/donaciones/:id/entregar — confirma la entrega. */
export async function confirmarEntrega(req, res) {
  res.json(await Donacion.confirmarEntrega(req.params.id, req.usuario));
}
