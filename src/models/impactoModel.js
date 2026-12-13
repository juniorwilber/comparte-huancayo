/**
 * Modelo de impacto social: calcula las métricas con agregaciones de MongoDB
 * a partir de las donaciones entregadas.
 *
 * Supuestos (se explican también en la página "Cómo medimos el impacto"):
 *  - Ración: 400 g de alimento por persona y comida (supuesto del proyecto, aproximado).
 *  - Emisiones evitadas: 2.5 kg de CO2 equivalente por cada kg de alimento que no se desperdicia.
 *    FAO (2013) estimó 3.3 mil millones de toneladas de CO2e por 1.3 mil millones de toneladas
 *    de alimentos perdidos o desperdiciados al año, es decir ≈ 2.5 kg CO2e por kg.
 * @module models/impactoModel
 */
import { obtenerDb } from "../config/db.js";

export const KG_POR_RACION = 0.4;
export const CO2_POR_KG = 2.5;

const donaciones = () => obtenerDb().collection("donaciones");

const redondear = (n) => Math.round(n * 10) / 10;

/**
 * Resumen general para la página pública.
 * @returns {Promise<{kg:number, entregas:number, raciones:number, co2:number, disponibles:number, comedores:number, donantes:number, beneficiarios:number}>}
 */
export async function resumen() {
  const db = obtenerDb();
  const [entregadas] = await donaciones().aggregate([
    { $match: { estado: "entregada" } },
    {
      $group: {
        _id: null,
        kg: { $sum: "$kg" },
        entregas: { $sum: 1 },
        donantes: { $addToSet: "$donante.id" }
      }
    }
  ]).toArray();

  const [disponibles, comedores] = await Promise.all([
    donaciones().countDocuments({ estado: "disponible" }),
    db.collection("usuarios").aggregate([
      { $match: { rol: "comedor", verificado: true, activo: true } },
      { $group: { _id: null, total: { $sum: 1 }, beneficiarios: { $sum: "$beneficiarios" } } }
    ]).toArray()
  ]);

  const kg = entregadas?.kg || 0;
  return {
    kg: redondear(kg),
    entregas: entregadas?.entregas || 0,
    raciones: Math.floor(kg / KG_POR_RACION),
    co2: redondear(kg * CO2_POR_KG),
    donantes: entregadas?.donantes.length || 0,
    disponibles,
    comedores: comedores[0]?.total || 0,
    beneficiarios: comedores[0]?.beneficiarios || 0
  };
}

/**
 * Detalle para el panel del administrador: kg entregados por distrito, por categoría y por mes,
 * y cuántas donaciones hay en cada estado.
 */
export async function detalle() {
  const [resultado] = await donaciones().aggregate([
    {
      $facet: {
        porEstado: [{ $group: { _id: "$estado", total: { $sum: 1 } } }, { $sort: { total: -1 } }],
        porDistrito: [
          { $match: { estado: "entregada" } },
          { $group: { _id: "$distrito", kg: { $sum: "$kg" }, entregas: { $sum: 1 } } },
          { $sort: { kg: -1 } }
        ],
        porCategoria: [
          { $match: { estado: "entregada" } },
          { $group: { _id: "$categoria", kg: { $sum: "$kg" } } },
          { $sort: { kg: -1 } }
        ],
        porMes: [
          { $match: { estado: "entregada" } },
          { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$entregadaEn" } }, kg: { $sum: "$kg" } } },
          { $sort: { _id: 1 } }
        ],
        topComedores: [
          { $match: { estado: "entregada" } },
          { $group: { _id: "$comedor.nombre", kg: { $sum: "$kg" }, entregas: { $sum: 1 } } },
          { $sort: { kg: -1 } },
          { $limit: 5 }
        ]
      }
    }
  ]).toArray();

  const conRedondeo = (lista) => lista.map((x) => ({ ...x, kg: redondear(x.kg) }));
  return {
    porEstado: resultado.porEstado,
    porDistrito: conRedondeo(resultado.porDistrito),
    porCategoria: conRedondeo(resultado.porCategoria),
    porMes: conRedondeo(resultado.porMes),
    topComedores: conRedondeo(resultado.topComedores)
  };
}

/**
 * Impacto personal de un donante o comedor (lo que ve en su panel).
 * @param {import("mongodb").ObjectId} idUsuario
 * @param {"donante"|"comedor"} rol
 */
export async function delUsuario(idUsuario, rol) {
  const campo = rol === "comedor" ? "comedor.id" : "donante.id";
  const [r] = await donaciones().aggregate([
    { $match: { [campo]: idUsuario, estado: "entregada" } },
    { $group: { _id: null, kg: { $sum: "$kg" }, entregas: { $sum: 1 } } }
  ]).toArray();
  const kg = r?.kg || 0;
  return { kg: redondear(kg), entregas: r?.entregas || 0, raciones: Math.floor(kg / KG_POR_RACION), co2: redondear(kg * CO2_POR_KG) };
}
