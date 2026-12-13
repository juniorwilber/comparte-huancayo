/**
 * Página pública (index.html): impacto, alimentos disponibles, necesidades, comedores y contacto.
 * @module inicio
 */
import { api } from "./services/api.js";
import { mixinBase } from "./comun.js";

const { createApp } = Vue;

createApp({
  mixins: [mixinBase],

  data() {
    return {
      usuario: null,
      catalogos: { categorias: [], distritos: [] },
      impacto: null,
      donaciones: [],
      necesidades: [],
      comedores: [],
      filtros: { q: "", categoria: "", distrito: "" },
      cargando: true,
      error: "",
      reservando: null,
      peticion: 0,
      esperaBusqueda: null,
      contacto: { nombre: "", correo: "", mensaje: "" },
      erroresContacto: {},
      enviando: false
    };
  },

  watch: {
    // Espera 300 ms después de la última tecla antes de buscar (no se hace una petición por letra)
    "filtros.q"() {
      clearTimeout(this.esperaBusqueda);
      this.esperaBusqueda = setTimeout(() => this.cargarDonaciones(), 300);
    },
    "filtros.categoria"() { this.cargarDonaciones(); },
    "filtros.distrito"() { this.cargarDonaciones(); }
  },

  methods: {
    async cargarDonaciones() {
      const numero = ++this.peticion;
      this.cargando = true;
      this.error = "";
      try {
        const lista = await api.get("/donaciones", this.filtros);
        // Si el usuario cambió los filtros mientras tanto, se ignora la respuesta vieja
        if (numero === this.peticion) this.donaciones = lista;
      } catch (e) {
        if (numero === this.peticion) this.error = e.message;
      } finally {
        if (numero === this.peticion) this.cargando = false;
      }
    },

    limpiarFiltros() {
      this.filtros = { q: "", categoria: "", distrito: "" };
    },

    async reservar(donacion) {
      if (!confirm(`¿Reservar "${donacion.titulo}" para tu comedor? Te comprometes a recogerlo en el horario indicado.`)) return;
      this.reservando = donacion._id;
      try {
        await api.post(`/donaciones/${donacion._id}/reservar`);
        this.mostrarAviso("¡Reservado! Revisa en tu panel la dirección y el teléfono para recogerlo.");
        this.cargarDonaciones();
      } catch (e) {
        this.mostrarAviso(e.message, "error");
        this.cargarDonaciones();
      } finally {
        this.reservando = null;
      }
    },

    async enviarMensaje() {
      this.enviando = true;
      this.erroresContacto = {};
      try {
        const r = await api.post("/mensajes", this.contacto);
        this.mostrarAviso(`Gracias, ${r.nombre}. Te responderemos pronto.`);
        this.contacto = { nombre: "", correo: "", mensaje: "" };
      } catch (e) {
        this.erroresContacto = e.errores || {};
        this.mostrarAviso(e.message, "error");
      } finally {
        this.enviando = false;
      }
    }
  },

  async mounted() {
    this.cargarDonaciones();
    // Peticiones independientes en paralelo; si una falla, las demás se muestran igual
    const [sesion, catalogos, impacto, necesidades, comedores] = await Promise.allSettled([
      api.get("/auth/sesion"), api.get("/catalogos"), api.get("/impacto"), api.get("/necesidades"), api.get("/comedores")
    ]);
    if (sesion.status === "fulfilled") this.usuario = sesion.value.usuario;
    if (catalogos.status === "fulfilled") this.catalogos = catalogos.value;
    if (impacto.status === "fulfilled") this.impacto = impacto.value;
    if (necesidades.status === "fulfilled") this.necesidades = necesidades.value;
    if (comedores.status === "fulfilled") this.comedores = comedores.value;
  }
}).mount("#app");
