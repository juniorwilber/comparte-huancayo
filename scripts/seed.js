/**
 * Carga los datos de demostración en la base de datos configurada en .env (npm run seed).
 * ¡Borra los datos existentes! Úsalo solo en desarrollo.
 */
import dns from "node:dns";
import { conectar, desconectar } from "../src/config/db.js";
import { crearIndices } from "../src/models/indices.js";
import { sembrar, PASSWORD_DEMO } from "./datos-demo.js";

// Algunos routers domésticos rechazan las consultas DNS que usa Node para las cadenas
// mongodb+srv:// de MongoDB Atlas. Se prueban primero DNS públicos y luego los del sistema.
const publicos = ["8.8.8.8", "1.1.1.1"];
dns.setServers([...publicos, ...dns.getServers()]);
dns.promises.setServers([...publicos, ...dns.promises.getServers()]);

try {
  const db = await conectar();
  await crearIndices(db);
  // En la web publicada, el administrador usa su propia contraseña (ADMIN_PASSWORD) y no la de demostración
  const resumen = await sembrar(db, { passwordAdmin: process.env.ADMIN_PASSWORD || PASSWORD_DEMO });
  console.log("Datos de demostración cargados:", resumen);
  console.log(`Contraseña de todas las cuentas demo: ${PASSWORD_DEMO}`);
  if (process.env.ADMIN_PASSWORD) console.log("El administrador usa la contraseña definida en ADMIN_PASSWORD.");
} catch (error) {
  console.error("No se pudieron cargar los datos:", error.message);
  process.exitCode = 1;
} finally {
  await desconectar();
}
