/**
 * Aplicación Express: une los middlewares, las rutas de la API (controladores)
 * y los archivos estáticos (vistas). Se exporta sin iniciar el servidor para poder probarla.
 *
 * Arquitectura MVC:
 *   Modelo      -> src/models       (datos, validación y reglas de negocio con MongoDB)
 *   Vista       -> public           (páginas HTML + Vue.js 3 + Bootstrap 5)
 *   Controlador -> src/controllers  (reciben la petición HTTP, llaman al modelo y responden)
 *   Rutas       -> src/routes       (conectan cada URL con su controlador y sus permisos)
 * @module app
 */
import express from "express";
import compression from "compression";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rutas } from "./routes/index.js";
import { cabecerasSeguras, limiteGeneral, soloJson } from "./middlewares/seguridad.js";
import { rutaNoEncontrada, manejarErrores } from "./middlewares/errores.js";

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dependencias = path.join(raiz, "node_modules");

export const app = express();

// Oculta "X-Powered-By: Express" (no revelar la tecnología del servidor)
app.disable("x-powered-by");
// Detrás de un proxy (Render, Railway, Nginx) para que el rate limit vea la IP real
app.set("trust proxy", 1);

app.use(cabecerasSeguras);
app.use(compression());
app.use(cookieParser());
// Límite de tamaño del cuerpo: evita que envíen datos gigantes para saturar el servidor
app.use(express.json({ limit: "50kb" }));

// ---------- API ----------
app.use("/api", limiteGeneral, soloJson, rutas);
app.use("/api", rutaNoEncontrada);

// ---------- Librerías del navegador servidas desde node_modules ----------
// (sin CDN externo: la página funciona aunque falle internet en la red local y la CSP queda estricta)
const estaticoLibreria = (carpeta) => express.static(path.join(dependencias, carpeta), { maxAge: "7d" });
app.use("/vendor/vue", estaticoLibreria("vue/dist"));
app.use("/vendor/bootstrap", estaticoLibreria("bootstrap/dist"));
app.use("/vendor/bootstrap-icons", estaticoLibreria("bootstrap-icons/font"));

// ---------- Vistas ----------
app.use(express.static(path.join(raiz, "public"), { maxAge: "1h", extensions: ["html"] }));

app.use(manejarErrores);
