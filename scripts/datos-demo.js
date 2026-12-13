/**
 * Datos de DEMOSTRACIÓN (ficticios) para probar la plataforma y grabar la sustentación.
 * Los nombres de personas, comercios y comedores son inventados; cualquier parecido es coincidencia.
 * @module scripts/datos-demo
 */
import * as Usuario from "../src/models/usuarioModel.js";
import { generarPalabras, hoyLima } from "../src/utils/util.js";
import { UNIDADES } from "../src/config/config.js";

/** Contraseña de todas las cuentas de demostración (también figura en el README). */
export const PASSWORD_DEMO = "comparte2026";

const DIA = 24 * 60 * 60 * 1000;
const enDias = (n) => new Date(Date.now() + n * DIA);
// Las fechas de vencimiento se guardan como día a las 00:00 UTC (igual que el modelo)
const diaVence = (n) => hoyLima(n);

/**
 * Borra las colecciones y carga los datos de demostración.
 * @param {import("mongodb").Db} db
 * @param {{passwordAdmin?:string}} [opciones] - En la web publicada, el administrador usa su propia contraseña.
 * @returns {Promise<Object>} Resumen de lo cargado.
 */
export async function sembrar(db, { passwordAdmin = PASSWORD_DEMO } = {}) {
  for (const nombre of ["usuarios", "donaciones", "necesidades", "mensajes"]) {
    await db.collection(nombre).deleteMany({});
  }

  const base = { password: PASSWORD_DEMO };
  const admin = await Usuario.crear({ ...base, password: passwordAdmin, rol: "admin", nombre: "Coordinación Comparte Huancayo", correo: "admin@comparte.pe", telefono: "964000001", distrito: "Huancayo", organizacion: "Comparte Huancayo", direccion: "" });

  const donantes = [];
  for (const d of [
    { nombre: "Carlos Rojas", correo: "panaderia@demo.pe", organizacion: "Panadería El Trigal", distrito: "El Tambo", direccion: "Av. Huancavelica 1520", telefono: "964100201" },
    { nombre: "Lucía Paucar", correo: "mercado@demo.pe", organizacion: "Puesto de frutas – Mercado Mayorista", distrito: "Huancayo", direccion: "Jr. Ica cuadra 3", telefono: "964100202" },
    { nombre: "Jorge Villanueva", correo: "minimarket@demo.pe", organizacion: "Minimarket Los Andes", distrito: "Chilca", direccion: "Av. 9 de Diciembre 845", telefono: "964100203" },
    { nombre: "Rosa Huamán", correo: "vecina@demo.pe", organizacion: "", distrito: "Pilcomayo", direccion: "Calle Real 210", telefono: "964100204" }
  ]) {
    donantes.push(await Usuario.crear({ ...base, ...d, rol: "donante" }));
  }

  const comedores = [];
  for (const c of [
    { nombre: "María Quispe", correo: "comedor1@demo.pe", organizacion: "Comedor Popular Santa Rosa", distrito: "Chilca", direccion: "Pasaje Los Olivos 120, Azapampa", telefono: "964200301", beneficiarios: 85 },
    { nombre: "Juana Cóndor", correo: "comedor2@demo.pe", organizacion: "Olla Común Nueva Esperanza", distrito: "El Tambo", direccion: "Jr. Las Retamas s/n, Umuto", telefono: "964200302", beneficiarios: 60 },
    { nombre: "Elena Ccanto", correo: "comedor3@demo.pe", organizacion: "Comedor Popular Virgen de Fátima", distrito: "Huancayo", direccion: "Av. Ferrocarril 2450, Ocopilla", telefono: "964200303", beneficiarios: 120 },
    { nombre: "Teresa Ñahui", correo: "comedor4@demo.pe", organizacion: "Comedor Las Begonias", distrito: "San Agustín de Cajas", direccion: "Jr. Libertad 330", telefono: "964200304", beneficiarios: 45 }
  ]) {
    comedores.push(await Usuario.crear({ ...base, ...c, rol: "comedor" }));
  }
  // Los tres primeros comedores ya fueron verificados; el cuarto espera la revisión del admin
  await db.collection("usuarios").updateMany({ _id: { $in: comedores.slice(0, 3).map((c) => c._id) } }, { $set: { verificado: true } });
  for (const c of comedores.slice(0, 3)) c.verificado = true;

  // ---- Donaciones ----
  const donacion = (donante, d, extra = {}) => ({
    titulo: d.titulo,
    categoria: d.categoria,
    cantidad: d.cantidad,
    unidad: d.unidad,
    kg: Math.round(d.cantidad * UNIDADES[d.unidad] * 100) / 100,
    fechaVencimiento: d.vence,
    distrito: donante.distrito,
    direccionRecojo: donante.direccion,
    horarioRecojo: d.horario || "Lunes a sábado, 6:00 p. m. a 8:00 p. m.",
    horaLimite: d.horaLimite || null,
    descripcion: d.descripcion || "",
    estado: "disponible",
    donante: { id: donante._id, nombre: donante.organizacion || donante.nombre, telefono: donante.telefono },
    comedor: null,
    palabras: generarPalabras(d.titulo, d.categoria, d.descripcion || ""),
    creado: extra.creado || new Date(),
    ...extra
  });
  const datosComedor = (c) => ({ id: c._id, nombre: c.organizacion, telefono: c.telefono, beneficiarios: c.beneficiarios });
  const [panaderia, mercado, minimarket, vecina] = donantes;
  const [santaRosa, esperanza, fatima] = comedores;

  const lista = [
    // Disponibles
    donacion(panaderia, { titulo: "Pan francés del día", categoria: "Panadería", cantidad: 120, unidad: "unidades", vence: diaVence(1), horaLimite: "20:00", descripcion: "Pan que no se vendió hoy, en buen estado. Traer bolsas." }),
    donacion(mercado, { titulo: "Plátanos de seda maduros", categoria: "Frutas y verduras", cantidad: 25, unidad: "kg", vence: diaVence(2), horaLimite: "13:00", horario: "Mañana de 7 a. m. a 1 p. m.", descripcion: "Maduros, ideales para mazamorra o queque." }),
    donacion(mercado, { titulo: "Tomates y zanahorias", categoria: "Frutas y verduras", cantidad: 18, unidad: "kg", vence: diaVence(3) }),
    donacion(minimarket, { titulo: "Yogur bebible 1 L", categoria: "Lácteos", cantidad: 24, unidad: "litros", vence: diaVence(4), descripcion: "Fecha de vencimiento cercana, mantener refrigerado." }),
    donacion(minimarket, { titulo: "Arroz y fideos (empaque dañado)", categoria: "Abarrotes", cantidad: 15, unidad: "kg", vence: diaVence(60), descripcion: "Empaque externo roto, producto sellado por dentro." }),
    donacion(vecina, { titulo: "Papa amarilla", categoria: "Frutas y verduras", cantidad: 30, unidad: "kg", vence: diaVence(10), horario: "Domingo en la mañana" }),
    // Reservada
    donacion(panaderia, { titulo: "Bizcochos y tortas del día", categoria: "Panadería", cantidad: 40, unidad: "unidades", vence: diaVence(1) },
      { estado: "reservada", comedor: datosComedor(esperanza), reservadaEn: new Date(), avisoDonante: true })
  ];

  // Entregadas en los últimos meses (para que las métricas de impacto tengan historia)
  const historicas = [
    [panaderia, santaRosa, "Pan francés", "Panadería", 150, "unidades", 95],
    [mercado, fatima, "Verduras surtidas", "Frutas y verduras", 40, "kg", 80],
    [minimarket, esperanza, "Leche evaporada", "Lácteos", 30, "litros", 70],
    [mercado, santaRosa, "Naranjas de Chanchamayo", "Frutas y verduras", 35, "kg", 55],
    [panaderia, fatima, "Pan integral", "Panadería", 100, "unidades", 40],
    [minimarket, fatima, "Atún y menestras", "Abarrotes", 20, "kg", 30],
    [vecina, esperanza, "Habas verdes", "Frutas y verduras", 12, "kg", 21],
    [mercado, fatima, "Zapallo y choclo", "Frutas y verduras", 45, "kg", 12],
    [panaderia, santaRosa, "Pan de yema", "Panadería", 80, "unidades", 6],
    [minimarket, santaRosa, "Queso fresco", "Lácteos", 8, "kg", 3]
  ];
  for (const [donante, comedor, titulo, categoria, cantidad, unidad, haceDias] of historicas) {
    const fecha = enDias(-haceDias);
    lista.push(donacion(donante, { titulo, categoria, cantidad, unidad, vence: diaVence(-haceDias + 2) }, {
      estado: "entregada", comedor: datosComedor(comedor), creado: fecha, reservadaEn: fecha, entregadaEn: enDias(-haceDias + 1)
    }));
  }
  // Una vencida y una cancelada, para mostrar todos los estados
  lista.push(donacion(vecina, { titulo: "Lechuga y espinaca", categoria: "Frutas y verduras", cantidad: 5, unidad: "kg", vence: diaVence(-2) }, { estado: "vencida", creado: enDias(-5) }));
  lista.push(donacion(minimarket, { titulo: "Galletas surtidas", categoria: "Abarrotes", cantidad: 6, unidad: "kg", vence: diaVence(20) }, { estado: "cancelada", creado: enDias(-8) }));
  await db.collection("donaciones").insertMany(lista);

  // ---- Necesidades ----
  const necesidad = (c, categoria, descripcion, urgencia) => ({
    categoria, descripcion, urgencia, activa: true,
    comedor: { id: c._id, nombre: c.organizacion, distrito: c.distrito, beneficiarios: c.beneficiarios },
    creado: new Date()
  });
  await db.collection("necesidades").insertMany([
    necesidad(santaRosa, "Abarrotes", "Arroz, aceite y menestras para el menú de la semana.", "alta"),
    necesidad(fatima, "Lácteos", "Leche para el desayuno de 40 niños.", "alta"),
    necesidad(esperanza, "Frutas y verduras", "Verduras para sopas (zanahoria, zapallo, papa).", "media"),
    necesidad(fatima, "Carnes y pescado", "Pollo o pescado al menos una vez por semana.", "baja")
  ]);

  await db.collection("mensajes").insertOne({
    nombre: "Pedro Salazar", correo: "pedro@demo.pe", leido: false, fecha: new Date(),
    mensaje: "Tengo un restaurante en El Tambo y quisiera donar comida preparada los domingos. ¿Cómo empiezo?"
  });

  return { admin: admin.correo, donantes: donantes.length, comedores: comedores.length, donaciones: lista.length };
}
