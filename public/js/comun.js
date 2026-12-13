/**
 * Funciones y mezclas (mixins) de Vue compartidas por todas las páginas:
 * preferencias de accesibilidad, avisos, formato de fechas e íconos.
 * @module comun
 */

// ---------- Accesibilidad ----------
// Pensado para usuarios con distinto nivel tecnológico y visual (por ejemplo, adultos mayores
// que coordinan comedores): letra grande y alto contraste, guardados en el navegador.
const PREFERENCIAS = ["letra-grande", "alto-contraste"];

/** Aplica las preferencias guardadas al cargar la página. */
export function aplicarPreferencias() {
  for (const clase of PREFERENCIAS) {
    document.documentElement.classList.toggle(clase, localStorage.getItem(clase) === "1");
  }
}
aplicarPreferencias();

/**
 * Activa o desactiva una preferencia.
 * @param {"letra-grande"|"alto-contraste"} clase
 * @returns {boolean} Si quedó activa.
 */
export function alternarPreferencia(clase) {
  const activa = document.documentElement.classList.toggle(clase);
  localStorage.setItem(clase, activa ? "1" : "0");
  return activa;
}

// ---------- Formatos ----------
const formatoFecha = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric" });
// Las fechas de vencimiento son días de calendario guardados a las 00:00 UTC: se muestran en UTC
const formatoDia = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const formatoFechaHora = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Momento (publicación, entrega) en la hora local: "12 dic. 2026" */
export const fecha = (valor) => (valor ? formatoFecha.format(new Date(valor)) : "—");
/** Día de vencimiento: "12 dic. 2026" */
export const fechaDia = (valor) => (valor ? formatoDia.format(new Date(valor)) : "—");
/** "12 dic., 18:30" */
export const fechaHora = (valor) => (valor ? formatoFechaHora.format(new Date(valor)) : "—");
/** Número con separador de miles: 1 234,5 */
export const numero = (n) => Number(n || 0).toLocaleString("es-PE");

/**
 * Días que faltan para el vencimiento (comparando solo la fecha, sin la hora).
 * @param {string|Date} valor
 */
export function diasParaVencer(valor) {
  const vence = new Date(valor);
  const hoy = new Date();
  const a = Date.UTC(vence.getUTCFullYear(), vence.getUTCMonth(), vence.getUTCDate());
  const b = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((a - b) / 86400000);
}

/** Texto y clase de color según la urgencia del vencimiento. */
export function vencimiento(valor) {
  const dias = diasParaVencer(valor);
  if (dias < 0) return { texto: "Vencido", clase: "vence-urgente" };
  if (dias === 0) return { texto: "Vence hoy", clase: "vence-urgente" };
  if (dias === 1) return { texto: "Vence mañana", clase: "vence-urgente" };
  if (dias <= 3) return { texto: `Vence en ${dias} días`, clase: "vence-pronto" };
  return { texto: `Vence en ${dias} días`, clase: "vence-normal" };
}

/** Ícono de Bootstrap Icons para cada categoría de alimento. */
export function iconoCategoria(categoria) {
  return {
    "Frutas y verduras": "bi-apple",
    "Panadería": "bi-basket2",
    "Lácteos": "bi-cup-straw",
    "Abarrotes": "bi-box-seam",
    "Carnes y pescado": "bi-egg-fried",
    "Comida preparada": "bi-fire"
  }[categoria] || "bi-bag-heart";
}

/** Fecha de hoy en formato yyyy-mm-dd (para el mínimo del campo de fecha). */
export function hoyISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// ---------- Mixin base de Vue ----------
/** Datos y métodos que usan todas las aplicaciones Vue del sitio. */
export const mixinBase = {
  data() {
    return {
      aviso: { texto: "", tipo: "ok", visible: false },
      letraGrande: document.documentElement.classList.contains("letra-grande"),
      altoContraste: document.documentElement.classList.contains("alto-contraste")
    };
  },
  methods: {
    fecha, fechaDia, fechaHora, numero, vencimiento, iconoCategoria,

    /**
     * Muestra un aviso flotante. El aviso tiene role="status" para que los lectores de pantalla lo lean.
     * @param {string} texto
     * @param {"ok"|"error"} [tipo]
     */
    mostrarAviso(texto, tipo = "ok") {
      this.aviso = { texto, tipo, visible: true };
      clearTimeout(this._temporizadorAviso);
      this._temporizadorAviso = setTimeout(() => { this.aviso.visible = false; }, 4500);
    },
    alternarLetra() { this.letraGrande = alternarPreferencia("letra-grande"); },
    alternarContraste() { this.altoContraste = alternarPreferencia("alto-contraste"); }
  }
};
