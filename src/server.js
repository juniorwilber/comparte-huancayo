/**
 * Punto de entrada: conecta con MongoDB, crea los índices y arranca el servidor.
 * @module server
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "./app.js";
import { config } from "./config/config.js";
import { conectar, desconectar } from "./config/db.js";
import { crearIndices } from "./models/indices.js";
import { marcarVencidas } from "./models/donacionModel.js";

/**
 * Inicia el servidor.
 * @param {{uri?:string, puerto?:number}} [opciones] - Permite usar otra base (modo demo con MongoDB en memoria).
 * @returns {Promise<import("node:http").Server>}
 */
export async function iniciar({ uri, puerto = config.puerto } = {}) {
  try {
    const db = await conectar(uri);
    await crearIndices(db);
  } catch (error) {
    console.error("No se pudo conectar a MongoDB en", uri || config.mongoUri);
    console.error("¿Está iniciado el servicio de MongoDB? También puedes usar: npm run demo");
    console.error("Detalle:", error.message);
    process.exit(1);
  }

  // Las donaciones que pasaron su fecha se marcan como vencidas al iniciar y cada hora
  const revisarVencidas = async () => {
    const total = await marcarVencidas().catch(() => 0);
    if (total > 0) console.log(`[vencidas] ${total} donaciones marcadas como vencidas`);
  };
  await revisarVencidas();
  const temporizador = setInterval(revisarVencidas, 60 * 60 * 1000);

  const servidor = app.listen(puerto, () => {
    console.log(`Comparte Huancayo en http://localhost:${puerto}`);
  });
  servidor.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error(`El puerto ${puerto} ya está en uso. Cierra la otra instancia o cambia PORT en el archivo .env.`);
    } else {
      console.error(error);
    }
    process.exit(1);
  });

  const cerrar = async () => {
    clearInterval(temporizador);
    servidor.close();
    await desconectar();
    process.exit(0);
  };
  process.on("SIGINT", cerrar);
  process.on("SIGTERM", cerrar);
  return servidor;
}

// Si se ejecuta directamente (npm start), arranca con la configuración del .env
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  iniciar();
}
