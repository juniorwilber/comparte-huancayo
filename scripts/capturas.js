/**
 * Toma las capturas de pantalla del informe y del manual (npm run capturas).
 * Usa un MongoDB en memoria con los datos de demostración y el navegador Edge o Chrome ya instalado.
 * Las imágenes se guardan en docs/capturas.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { MongoMemoryServer } from "mongodb-memory-server";
import { app } from "../src/app.js";
import { conectar, desconectar } from "../src/config/db.js";
import { crearIndices } from "../src/models/indices.js";
import { sembrar, PASSWORD_DEMO } from "./datos-demo.js";

const carpeta = path.resolve("docs/capturas");
fs.mkdirSync(carpeta, { recursive: true });

const mongo = await MongoMemoryServer.create();
const db = await conectar(mongo.getUri(), "capturas");
await crearIndices(db);
await sembrar(db);
const servidor = app.listen(0);
const base = `http://localhost:${servidor.address().port}`;

// Busca un navegador instalado (Edge viene con Windows)
const navegadores = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe"
];
const navegador = await chromium.launch({ executablePath: navegadores.find((r) => fs.existsSync(r)) });

/** Abre una página nueva (escritorio o celular), opcionalmente con sesión iniciada. */
async function abrir({ correo, movil = false } = {}) {
  const contexto = await navegador.newContext(movil
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 768 } });
  if (correo) {
    const r = await contexto.request.post(base + "/api/auth/login", { data: { correo, password: PASSWORD_DEMO } });
    if (!r.ok()) throw new Error("No se pudo iniciar sesión con " + correo);
  }
  const pagina = await contexto.newPage();
  pagina.on("dialog", (d) => d.accept()); // acepta los confirm() de las acciones
  return pagina;
}

async function capturar(pagina, nombre, opciones = {}) {
  await pagina.waitForTimeout(500);
  await pagina.screenshot({ path: path.join(carpeta, nombre + ".png"), ...opciones });
  console.log("  ✓", nombre);
}

try {
  console.log("Tomando capturas en", carpeta);

  let p = await abrir();
  await p.goto(base + "/");
  await capturar(p, "inicio");
  await p.goto(base + "/#donaciones");
  await capturar(p, "inicio-donaciones", { fullPage: false });
  await p.goto(base + "/#necesidades");
  await capturar(p, "inicio-necesidades");
  await p.goto(base + "/ingresar.html?registro=comedor");
  await capturar(p, "registro", { fullPage: true });

  p = await abrir({ movil: true });
  await p.goto(base + "/");
  await capturar(p, "inicio-movil");

  p = await abrir({ correo: "panaderia@demo.pe" });
  await p.goto(base + "/panel.html");
  await p.getByRole("button", { name: "Publicar alimento" }).click();
  await p.fill("#d-titulo", "Empanadas de queso");
  await p.selectOption("#d-categoria", "Panadería");
  await p.fill("#d-cantidad", "30");
  await p.selectOption("#d-unidad", "unidades");
  await p.fill("#d-horario", "Hoy de 6 a 8 p. m.");
  await capturar(p, "donante-publicar", { fullPage: true });

  p = await abrir({ correo: "comedor1@demo.pe" });
  await p.goto(base + "/panel.html");
  await capturar(p, "comedor-disponibles");
  await p.locator(".tarjeta-pie button").first().click();
  await p.waitForTimeout(800);
  await p.getByRole("tab", { name: "Mis reservas" }).click();
  await capturar(p, "comedor-reservas");

  p = await abrir({ correo: "admin@comparte.pe" });
  await p.goto(base + "/panel.html");
  await capturar(p, "admin-resumen", { fullPage: true });
  await p.getByRole("tab", { name: "Usuarios" }).click();
  await capturar(p, "admin-usuarios");

  p = await abrir({ correo: "panaderia@demo.pe", movil: true });
  await p.goto(base + "/panel.html");
  await capturar(p, "donante-movil");
} finally {
  await navegador.close();
  servidor.close();
  await desconectar();
  await mongo.stop();
}
