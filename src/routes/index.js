/**
 * Rutas de la API REST. Aquí se ve de un vistazo qué puede hacer cada rol:
 * cada ruta protegida pasa por autenticar (sesión) y autorizar (rol) antes del controlador.
 *
 * | Rol      | Puede                                                                 |
 * |----------|-----------------------------------------------------------------------|
 * | Público  | ver donaciones disponibles, necesidades, comedores, impacto; contacto |
 * | donante  | CRUD de sus donaciones, avisos de reserva, confirmar entregas          |
 * | comedor  | reservar/liberar donaciones, confirmar recepción, CRUD de necesidades |
 * | admin    | todo lo anterior + usuarios, verificación de comedores, mensajes      |
 * @module routes/index
 */
import { Router } from "express";
import { autenticar, autorizar, sesionOpcional } from "../middlewares/auth.js";
import { limiteLogin, limiteRegistro, limiteContacto } from "../middlewares/seguridad.js";
import * as auth from "../controllers/authController.js";
import * as donaciones from "../controllers/donacionController.js";
import * as necesidades from "../controllers/necesidadController.js";
import * as usuarios from "../controllers/usuarioController.js";
import * as general from "../controllers/generalController.js";

export const rutas = Router();
const soloAdmin = [autenticar, autorizar("admin")];

// ---------- Autenticación ----------
rutas.post("/auth/registro", limiteRegistro, auth.registro);
rutas.post("/auth/login", limiteLogin, auth.login);
rutas.post("/auth/logout", auth.logout);
rutas.get("/auth/yo", autenticar, auth.yo);
rutas.get("/auth/sesion", sesionOpcional, auth.sesion);
rutas.put("/auth/perfil", autenticar, auth.actualizarPerfil);
rutas.put("/auth/password", autenticar, auth.cambiarPassword);

// ---------- Datos públicos ----------
rutas.get("/catalogos", general.catalogos);
rutas.get("/impacto", general.impacto);
rutas.get("/comedores", general.comedores);
rutas.post("/mensajes", limiteContacto, general.crearMensaje);

// ---------- Donaciones ----------
rutas.get("/donaciones", donaciones.listarDisponibles);
rutas.get("/donaciones/mias", autenticar, autorizar("donante", "comedor"), donaciones.listarMias);
rutas.get("/donaciones/todas", soloAdmin, donaciones.listarTodas);
rutas.post("/donaciones", autenticar, autorizar("donante"), donaciones.crear);
rutas.post("/donaciones/avisos/vistos", autenticar, autorizar("donante"), donaciones.marcarAvisosVistos);
rutas.put("/donaciones/:id", autenticar, autorizar("donante", "admin"), donaciones.actualizar);
rutas.delete("/donaciones/:id", autenticar, autorizar("donante", "admin"), donaciones.eliminar);
rutas.post("/donaciones/:id/cancelar", autenticar, autorizar("donante", "admin"), donaciones.cancelar);
rutas.post("/donaciones/:id/reservar", autenticar, autorizar("comedor"), donaciones.reservar);
rutas.post("/donaciones/:id/liberar", autenticar, autorizar("comedor"), donaciones.liberar);
rutas.post("/donaciones/:id/entregar", autenticar, donaciones.confirmarEntrega);

// ---------- Necesidades de los comedores ----------
rutas.get("/necesidades", necesidades.listarActivas);
rutas.get("/necesidades/mias", autenticar, autorizar("comedor"), necesidades.listarMias);
rutas.post("/necesidades", autenticar, autorizar("comedor"), necesidades.crear);
rutas.put("/necesidades/:id", autenticar, autorizar("comedor", "admin"), necesidades.actualizar);
rutas.delete("/necesidades/:id", autenticar, autorizar("comedor", "admin"), necesidades.eliminar);

// ---------- Administración ----------
rutas.get("/usuarios", soloAdmin, usuarios.listar);
rutas.patch("/usuarios/:id", soloAdmin, usuarios.cambiarEstado);
rutas.delete("/usuarios/:id", soloAdmin, usuarios.eliminar);
rutas.get("/impacto/detalle", soloAdmin, general.impactoDetalle);
rutas.get("/mensajes", soloAdmin, general.listarMensajes);
rutas.patch("/mensajes/:id", soloAdmin, general.marcarMensajeLeido);
rutas.delete("/mensajes/:id", soloAdmin, general.eliminarMensaje);
