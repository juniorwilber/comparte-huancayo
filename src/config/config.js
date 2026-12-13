/**
 * Configuración general de la aplicación.
 * Los valores se leen de las variables de entorno (archivo .env, ver .env.example)
 * y, si no existen, se usan valores por defecto pensados para desarrollo.
 * @module config/config
 */
import crypto from "node:crypto";

try {
  process.loadEnvFile();
} catch {
  // Sin archivo .env se usan los valores por defecto
}

const produccion = process.env.NODE_ENV === "production";

if (produccion && !process.env.JWT_SECRET) {
  // En producción nunca se arranca sin un secreto propio: los tokens podrían falsificarse
  throw new Error("Falta la variable JWT_SECRET en producción.");
}

export const config = {
  produccion,
  puerto: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGO_URI || "mongodb://127.0.0.1:27017",
  baseDatos: process.env.DB_NAME || "comparte_huancayo",
  // En desarrollo, si no hay secreto se genera uno aleatorio en cada arranque
  // (las sesiones se cierran al reiniciar el servidor, pero nunca se usa un secreto conocido)
  jwtSecreto: process.env.JWT_SECRET || crypto.randomBytes(48).toString("hex"),
  jwtExpira: process.env.JWT_EXPIRA || "8h",
  nombreCookie: "ch_sesion",
  // Costo de bcrypt: 2^11 rondas. Más alto = más seguro pero más lento al iniciar sesión.
  rondasBcrypt: 11
};

/** Distritos de la provincia de Huancayo donde opera la plataforma. */
export const DISTRITOS = [
  "Huancayo", "El Tambo", "Chilca", "Pilcomayo", "San Agustín de Cajas",
  "Huancán", "Sapallanga", "San Jerónimo de Tunán", "Hualhuas", "Sicaya", "Huayucachi", "Viques"
];

/** Tipos de alimento que se pueden donar. */
export const CATEGORIAS = [
  "Frutas y verduras", "Panadería", "Lácteos", "Abarrotes", "Carnes y pescado", "Comida preparada", "Otros"
];

/** Unidades de medida aceptadas y su equivalencia aproximada en kg (para las métricas de impacto). */
export const UNIDADES = { kg: 1, unidades: 0.25, litros: 1, raciones: 0.4 };
