/**
 * Pruebas de la API (npm test). Usan un MongoDB en memoria y los datos de demostración.
 * Comprueban el flujo principal y, sobre todo, que la seguridad funcione:
 * rutas protegidas, permisos por rol y que un usuario no pueda tocar datos ajenos.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import { app } from "../src/app.js";
import { conectar, desconectar, obtenerDb } from "../src/config/db.js";
import { crearIndices } from "../src/models/indices.js";
import { sembrar, PASSWORD_DEMO } from "../scripts/datos-demo.js";

let mongo, servidor, base;

before(async () => {
  mongo = await MongoMemoryServer.create();
  const db = await conectar(mongo.getUri(), "prueba");
  await crearIndices(db);
  await sembrar(db);
  servidor = app.listen(0);
  base = `http://127.0.0.1:${servidor.address().port}/api`;
});

after(async () => {
  servidor.close();
  await desconectar();
  await mongo.stop();
});

/** Cliente sencillo que guarda la cookie de sesión, como haría el navegador. */
function cliente() {
  let cookie = "";
  return async function pedir(metodo, ruta, datos) {
    const headers = { cookie };
    if (metodo !== "GET" && metodo !== "DELETE") headers["Content-Type"] = "application/json";
    const r = await fetch(base + ruta, { method: metodo, headers, body: datos === undefined ? (headers["Content-Type"] ? "{}" : undefined) : JSON.stringify(datos) });
    const nueva = r.headers.get("set-cookie");
    if (nueva) cookie = nueva.split(";")[0];
    const cuerpo = r.status === 204 ? null : await r.json().catch(() => null);
    return { estado: r.status, cuerpo, headers: r.headers };
  };
}

async function entrar(correo) {
  const c = cliente();
  const r = await c("POST", "/auth/login", { correo, password: PASSWORD_DEMO });
  assert.equal(r.estado, 200, `login de ${correo}`);
  return c;
}

const manana = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

test("las páginas públicas responden y envían cabeceras de seguridad", async () => {
  const r = await cliente()("GET", "/impacto");
  assert.equal(r.estado, 200);
  assert.ok(r.cuerpo.kg > 0);
  assert.ok(r.headers.get("content-security-policy"));
  assert.equal(r.headers.get("x-powered-by"), null);
});

test("el listado público no muestra la dirección ni el teléfono del donante", async () => {
  const { cuerpo } = await cliente()("GET", "/donaciones");
  assert.ok(cuerpo.length > 0);
  assert.equal(cuerpo[0].direccionRecojo, undefined);
  assert.equal(cuerpo[0].donante.telefono, undefined);
});

test("sin sesión no se puede publicar ni administrar", async () => {
  const anonimo = cliente();
  assert.equal((await anonimo("POST", "/donaciones", {})).estado, 401);
  assert.equal((await anonimo("GET", "/usuarios")).estado, 401);
});

test("la contraseña incorrecta no permite entrar y no revela si el correo existe", async () => {
  const c = cliente();
  const malo = await c("POST", "/auth/login", { correo: "admin@comparte.pe", password: "otra-clave1" });
  const noExiste = await c("POST", "/auth/login", { correo: "nadie@demo.pe", password: "otra-clave1" });
  assert.equal(malo.estado, 401);
  assert.equal(malo.cuerpo.error, noExiste.cuerpo.error);
});

test("rechaza intentos de inyección NoSQL en el login", async () => {
  const r = await cliente()("POST", "/auth/login", { correo: { $ne: "" }, password: { $ne: "" } });
  assert.equal(r.estado, 401);
});

test("rechaza peticiones que no son JSON (protección CSRF)", async () => {
  const r = await fetch(base + "/mensajes", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "nombre=x" });
  assert.equal(r.status, 415);
});

test("el registro no permite crear administradores y guarda la contraseña cifrada", async () => {
  const c = cliente();
  const r = await c("POST", "/auth/registro", {
    nombre: "Nuevo Donante", correo: "nuevo@demo.pe", password: "clave12345", rol: "admin",
    telefono: "987654321", distrito: "El Tambo", aceptaTerminos: true
  });
  assert.equal(r.estado, 201);
  assert.equal(r.cuerpo.rol, "donante");
  assert.equal(r.cuerpo.passwordHash, undefined);
  const guardado = await obtenerDb().collection("usuarios").findOne({ correo: "nuevo@demo.pe" });
  assert.notEqual(guardado.passwordHash, "clave12345");
  assert.match(guardado.passwordHash, /^\$2[aby]\$/);
});

test("valida los datos del registro", async () => {
  const r = await cliente()("POST", "/auth/registro", { correo: "malo", password: "123", aceptaTerminos: true });
  assert.equal(r.estado, 400);
  assert.ok(r.cuerpo.errores.correo);
  assert.ok(r.cuerpo.errores.password);
});

test("flujo completo: donante publica, comedor reserva y confirma, impacto sube", async () => {
  const donante = await entrar("panaderia@demo.pe");
  const comedor = await entrar("comedor1@demo.pe");
  const antes = (await cliente()("GET", "/impacto")).cuerpo.kg;

  const creada = await donante("POST", "/donaciones", {
    titulo: "Empanadas del día", categoria: "Panadería", cantidad: 20, unidad: "unidades",
    fechaVencimiento: manana(), distrito: "El Tambo", direccionRecojo: "Av. Huancavelica 1520", horarioRecojo: "7 p. m."
  });
  assert.equal(creada.estado, 201);
  const id = creada.cuerpo._id;

  const reservada = await comedor("POST", `/donaciones/${id}/reservar`);
  assert.equal(reservada.estado, 200);
  assert.equal(reservada.cuerpo.estado, "reservada");
  // Después de reservar, el comedor sí ve la dirección para recoger
  assert.equal(reservada.cuerpo.direccionRecojo, "Av. Huancavelica 1520");

  // Un segundo comedor ya no puede reservarla
  const otro = await entrar("comedor2@demo.pe");
  assert.equal((await otro("POST", `/donaciones/${id}/reservar`)).estado, 409);

  const entregada = await comedor("POST", `/donaciones/${id}/entregar`);
  assert.equal(entregada.cuerpo.estado, "entregada");

  const despues = (await cliente()("GET", "/impacto")).cuerpo.kg;
  assert.equal(Math.round((despues - antes) * 10) / 10, 5); // 20 unidades x 0.25 kg
});

test("hora límite de recojo y aviso al donante cuando un comedor reserva", async () => {
  const donante = await entrar("mercado@demo.pe");
  const comedor = await entrar("comedor3@demo.pe");
  const datos = {
    titulo: "Lechugas frescas", categoria: "Frutas y verduras", cantidad: 6, unidad: "kg",
    fechaVencimiento: manana(), distrito: "Huancayo", direccionRecojo: "Mercado Modelo, puesto 45", horarioRecojo: "Mañana temprano"
  };
  // Una hora mal escrita se rechaza
  const mala = await donante("POST", "/donaciones", { ...datos, horaLimite: "25:99" });
  assert.equal(mala.estado, 400);
  assert.ok(mala.cuerpo.errores.horaLimite);

  const creada = await donante("POST", "/donaciones", { ...datos, horaLimite: "10:30" });
  assert.equal(creada.estado, 201);
  const id = creada.cuerpo._id;
  // El público ve la hora límite
  const publica = (await cliente()("GET", "/donaciones?q=lechugas")).cuerpo.find((d) => d._id === id);
  assert.equal(publica.horaLimite, "10:30");

  await comedor("POST", `/donaciones/${id}/reservar`);
  const conAviso = (await donante("GET", "/donaciones/mias")).cuerpo.find((d) => d._id === id);
  assert.equal(conAviso.avisoDonante, true);

  // Solo el donante marca sus avisos como vistos
  assert.equal((await comedor("POST", "/donaciones/avisos/vistos")).estado, 403);
  assert.equal((await donante("POST", "/donaciones/avisos/vistos")).estado, 200);
  const visto = (await donante("GET", "/donaciones/mias")).cuerpo.find((d) => d._id === id);
  assert.equal(visto.avisoDonante, false);
});

test("no se aceptan alimentos vencidos", async () => {
  const donante = await entrar("mercado@demo.pe");
  const r = await donante("POST", "/donaciones", {
    titulo: "Fruta", categoria: "Frutas y verduras", cantidad: 5, unidad: "kg",
    fechaVencimiento: "2020-01-01", distrito: "Huancayo", direccionRecojo: "Jr. Ica 300", horarioRecojo: "mañana"
  });
  assert.equal(r.estado, 400);
  assert.ok(r.cuerpo.errores.fechaVencimiento);
});

test("un donante no puede editar ni borrar donaciones de otro", async () => {
  const dueno = await entrar("minimarket@demo.pe");
  const ajeno = await entrar("vecina@demo.pe");
  const [suya] = (await dueno("GET", "/donaciones/mias")).cuerpo.filter((d) => d.estado === "disponible");
  assert.equal((await ajeno("DELETE", `/donaciones/${suya._id}`)).estado, 403);
  assert.equal((await ajeno("PUT", `/donaciones/${suya._id}`, { ...suya })).estado, 403);
});

test("un comedor sin verificar no puede reservar; el admin lo verifica y ya puede", async () => {
  const pendiente = await entrar("comedor4@demo.pe");
  const [disponible] = (await cliente()("GET", "/donaciones")).cuerpo;
  assert.equal((await pendiente("POST", `/donaciones/${disponible._id}/reservar`)).estado, 403);

  const admin = await entrar("admin@comparte.pe");
  const [comedor] = (await admin("GET", "/usuarios?pendientes=1")).cuerpo;
  assert.equal(comedor.correo, "comedor4@demo.pe");
  assert.equal((await admin("PATCH", `/usuarios/${comedor._id}`, { verificado: true })).estado, 200);

  assert.equal((await pendiente("POST", `/donaciones/${disponible._id}/reservar`)).estado, 200);
});

test("un donante o comedor no puede entrar a la administración", async () => {
  const donante = await entrar("panaderia@demo.pe");
  assert.equal((await donante("GET", "/usuarios")).estado, 403);
  assert.equal((await donante("GET", "/mensajes")).estado, 403);
});

test("una cuenta desactivada pierde la sesión de inmediato", async () => {
  const vecina = await entrar("vecina@demo.pe");
  const admin = await entrar("admin@comparte.pe");
  const [usuario] = (await admin("GET", "/usuarios?q=vecina")).cuerpo;
  await admin("PATCH", `/usuarios/${usuario._id}`, { activo: false });
  assert.equal((await vecina("GET", "/auth/yo")).estado, 401);
  await admin("PATCH", `/usuarios/${usuario._id}`, { activo: true });
});

test("CRUD de necesidades del comedor", async () => {
  const comedor = await entrar("comedor2@demo.pe");
  const creada = await comedor("POST", "/necesidades", { categoria: "Abarrotes", descripcion: "Azúcar y avena", urgencia: "media" });
  assert.equal(creada.estado, 201);
  const editada = await comedor("PUT", `/necesidades/${creada.cuerpo._id}`, { categoria: "Abarrotes", descripcion: "Azúcar y avena", urgencia: "alta", activa: false });
  assert.equal(editada.cuerpo.activa, false);
  assert.equal((await comedor("DELETE", `/necesidades/${creada.cuerpo._id}`)).estado, 204);
});

test("bloquea la cuenta tras 5 contraseñas incorrectas", async () => {
  const c = cliente();
  for (let i = 0; i < 5; i++) await c("POST", "/auth/login", { correo: "comedor3@demo.pe", password: "incorrecta1" });
  const r = await c("POST", "/auth/login", { correo: "comedor3@demo.pe", password: PASSWORD_DEMO });
  assert.equal(r.estado, 429);
});
