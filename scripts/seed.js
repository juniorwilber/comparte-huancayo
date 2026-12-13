/**
 * Carga los datos de demostración en la base de datos configurada en .env (npm run seed).
 * ¡Borra los datos existentes! Úsalo solo en desarrollo.
 */
import { conectar, desconectar } from "../src/config/db.js";
import { crearIndices } from "../src/models/indices.js";
import { sembrar, PASSWORD_DEMO } from "./datos-demo.js";

try {
  const db = await conectar();
  await crearIndices(db);
  const resumen = await sembrar(db);
  console.log("Datos de demostración cargados:", resumen);
  console.log(`Contraseña de todas las cuentas demo: ${PASSWORD_DEMO}`);
  if (process.env.ADMIN_PASSWORD) console.log("El administrador usa la contraseña definida en ADMIN_PASSWORD.");
} catch (error) {
  console.error("No se pudieron cargar los datos:", error.message);
  process.exitCode = 1;
} finally {
  await desconectar();
}
