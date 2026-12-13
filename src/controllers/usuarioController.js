/**
 * Controlador de usuarios para el administrador: listar, verificar comedores,
 * activar/desactivar y eliminar cuentas.
 * @module controllers/usuarioController
 */
import * as Usuario from "../models/usuarioModel.js";

/** GET /api/usuarios?rol=&pendientes=1&q= */
export async function listar(req, res) {
  res.json(await Usuario.listar(req.query));
}

/** PATCH /api/usuarios/:id — { activo?: boolean, verificado?: boolean } */
export async function cambiarEstado(req, res) {
  res.json(await Usuario.cambiarEstado(req.params.id, req.body || {}, req.usuario._id));
}

/** DELETE /api/usuarios/:id */
export async function eliminar(req, res) {
  await Usuario.eliminar(req.params.id, req.usuario._id);
  res.status(204).end();
}
