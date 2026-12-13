/**
 * Modo demostración (npm run demo): inicia un MongoDB temporal en memoria,
 * carga los datos de demostración y arranca la aplicación.
 * No necesita tener MongoDB instalado. Al cerrar el servidor los datos se pierden.
 */
import { MongoMemoryServer } from "mongodb-memory-server";
import { iniciar } from "../src/server.js";
import { obtenerDb } from "../src/config/db.js";
import { sembrar, PASSWORD_DEMO } from "./datos-demo.js";

console.log("Iniciando MongoDB en memoria (la primera vez descarga el motor, puede tardar)...");
const mongo = await MongoMemoryServer.create();
process.on("exit", () => mongo.stop());

await iniciar({ uri: mongo.getUri() });
const resumen = await sembrar(obtenerDb());

console.log("Datos de demostración cargados:", resumen);
console.log("Cuentas demo (contraseña para todas: " + PASSWORD_DEMO + "):");
console.log("  admin@comparte.pe     -> administrador");
console.log("  panaderia@demo.pe     -> donante");
console.log("  comedor1@demo.pe      -> comedor verificado");
console.log("  comedor4@demo.pe      -> comedor pendiente de verificación");
