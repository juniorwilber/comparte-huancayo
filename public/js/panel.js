/**
 * Panel privado (panel.html). Muestra pestañas distintas según el rol del usuario:
 *  - donante: publicar y administrar sus donaciones, ver necesidades.
 *  - comedor: reservar alimentos, coordinar recojos, publicar necesidades.
 *  - admin:   reportes, verificación de comedores, moderación y mensajes.
 * El servidor vuelve a comprobar los permisos en cada petición: ocultar un botón aquí
 * es solo comodidad, la seguridad real está en el backend.
 * @module panel
 */
import { api } from "./services/api.js";
import { mixinBase, hoyISO } from "./comun.js";

const { createApp } = Vue;

const PESTANAS = {
  donante: [
    { id: "donaciones", texto: "Mis donaciones", icono: "bi-gift" },
    { id: "necesidades", texto: "Necesidades", icono: "bi-megaphone" },
    { id: "perfil", texto: "Mi perfil", icono: "bi-person" }
  ],
  comedor: [
    { id: "disponibles", texto: "Alimentos disponibles", icono: "bi-basket" },
    { id: "reservas", texto: "Mis reservas", icono: "bi-truck" },
    { id: "misNecesidades", texto: "Mis necesidades", icono: "bi-megaphone" },
    { id: "perfil", texto: "Mi perfil", icono: "bi-person" }
  ],
  admin: [
    { id: "resumen", texto: "Resumen", icono: "bi-bar-chart" },
    { id: "usuarios", texto: "Usuarios", icono: "bi-people" },
    { id: "todas", texto: "Donaciones", icono: "bi-list-check" },
    { id: "mensajes", texto: "Mensajes", icono: "bi-envelope" },
    { id: "perfil", texto: "Mi perfil", icono: "bi-person" }
  ]
};

const donacionVacia = (usuario) => ({
  titulo: "", categoria: "", cantidad: null, unidad: "kg", fechaVencimiento: "",
  distrito: usuario?.distrito || "", direccionRecojo: usuario?.direccion || "",
  horarioRecojo: "", horaLimite: "", descripcion: ""
});
const necesidadVacia = () => ({ categoria: "", descripcion: "", urgencia: "media", activa: true });

createApp({
  mixins: [mixinBase],

  data() {
    return {
      cargandoSesion: true,
      usuario: null,
      impacto: null,
      catalogos: { categorias: [], distritos: [], unidades: [] },
      pestana: "",
      hoy: hoyISO(),
      ocupado: false,
      errores: {},

      // Donante
      misDonaciones: [],
      formDonacion: null, // null = formulario cerrado
      editandoId: null,
      temporizadorAvisos: null,
      // Comedor
      reservaReciente: null, // la que el comedor acaba de reservar, para avisar al donante
      disponibles: [],
      filtroDisponibles: { q: "", categoria: "", distrito: "" },
      reservas: [],
      misNecesidades: [],
      formNecesidad: null,
      editandoNecesidadId: null,
      // Compartido
      necesidades: [],
      // Admin
      detalle: null,
      usuarios: [],
      filtroUsuarios: { rol: "", pendientes: "", q: "" },
      todas: [],
      filtroEstado: "",
      mensajes: [],
      // Perfil
      perfil: {},
      password: { actual: "", nueva: "" }
    };
  },

  computed: {
    pestanas() {
      return this.usuario ? PESTANAS[this.usuario.rol] : [];
    },
    nombreRol() {
      return { donante: "Donante", comedor: "Comedor", admin: "Administración" }[this.usuario?.rol];
    },
    /** Donaciones del donante que un comedor reservó y que aún no vio. */
    avisosReserva() {
      return this.misDonaciones.filter((d) => d.avisoDonante && d.estado === "reservada");
    },
    pendientesVerificar() {
      return this.usuarios.filter((u) => u.rol === "comedor" && !u.verificado).length;
    },
    maxKgDistrito() {
      return Math.max(1, ...(this.detalle?.porDistrito || []).map((x) => x.kg));
    },
    maxKgMes() {
      return Math.max(1, ...(this.detalle?.porMes || []).map((x) => x.kg));
    }
  },

  watch: {
    pestana(nueva) {
      this.errores = {};
      if (nueva !== "reservas") this.reservaReciente = null;
      this.cargarPestana(nueva);
    },
    filtroDisponibles: { deep: true, handler() { this.cargarPestana("disponibles"); } },
    filtroEstado() { this.cargarPestana("todas"); }
  },

  methods: {
    /** Carga los datos de la pestaña que se abre. */
    async cargarPestana(id) {
      try {
        switch (id) {
          case "donaciones": this.misDonaciones = await api.get("/donaciones/mias"); break;
          case "necesidades": this.necesidades = await api.get("/necesidades"); break;
          case "disponibles": this.disponibles = await api.get("/donaciones", this.filtroDisponibles); break;
          case "reservas": this.reservas = await api.get("/donaciones/mias"); break;
          case "misNecesidades": this.misNecesidades = await api.get("/necesidades/mias"); break;
          case "resumen": this.detalle = await api.get("/impacto/detalle"); break;
          case "usuarios": this.usuarios = await api.get("/usuarios", this.filtroUsuarios); break;
          case "todas": this.todas = await api.get("/donaciones/todas", { estado: this.filtroEstado }); break;
          case "mensajes": this.mensajes = await api.get("/mensajes"); break;
          case "perfil": this.perfil = { ...this.usuario }; this.password = { actual: "", nueva: "" }; break;
        }
      } catch (e) {
        this.manejarError(e);
      }
    },

    /** Si la sesión venció, vuelve a la página de ingreso. */
    manejarError(e) {
      if (e.estado === 401) {
        location.href = "ingresar.html";
        return;
      }
      this.errores = e.errores || {};
      this.mostrarAviso(e.message, "error");
    },

    /**
     * Ejecuta una acción con la API mostrando un aviso y recargando la pestaña actual.
     * @param {() => Promise<*>} accion
     * @param {string} mensajeOk
     */
    async ejecutar(accion, mensajeOk) {
      this.ocupado = true;
      this.errores = {};
      try {
        await accion();
        if (mensajeOk) this.mostrarAviso(mensajeOk);
        await Promise.all([this.cargarPestana(this.pestana), this.actualizarImpacto()]);
        return true;
      } catch (e) {
        this.manejarError(e);
        return false;
      } finally {
        this.ocupado = false;
      }
    },

    async actualizarImpacto() {
      const { usuario, impacto } = await api.get("/auth/yo");
      this.usuario = usuario;
      this.impacto = impacto;
    },

    async cerrarSesion() {
      await api.post("/auth/logout").catch(() => {});
      location.href = "index.html";
    },

    // ---------- Donante ----------
    nuevaDonacion() {
      this.editandoId = null;
      this.errores = {};
      this.formDonacion = donacionVacia(this.usuario);
    },
    editarDonacion(d) {
      this.editandoId = d._id;
      this.errores = {};
      this.formDonacion = { ...d, fechaVencimiento: d.fechaVencimiento.slice(0, 10), horaLimite: d.horaLimite || "", declara: false };
    },
    async guardarDonacion() {
      // Compromiso ético del donante con la inocuidad del alimento
      if (!this.formDonacion.declara) {
        this.errores = { declara: "Debes confirmar que el alimento está en buen estado." };
        return;
      }
      const ok = await this.ejecutar(
        () => (this.editandoId ? api.put(`/donaciones/${this.editandoId}`, this.formDonacion) : api.post("/donaciones", this.formDonacion)),
        this.editandoId ? "Donación actualizada." : "¡Gracias! Tu donación ya está publicada."
      );
      if (ok) this.formDonacion = null;
    },
    cancelarDonacion(d) {
      if (!confirm(`¿Cancelar la donación "${d.titulo}"? Si un comedor la reservó, avísale por teléfono.`)) return;
      this.ejecutar(() => api.post(`/donaciones/${d._id}/cancelar`), "Donación cancelada.");
    },
    eliminarDonacion(d) {
      if (!confirm(`¿Eliminar definitivamente "${d.titulo}"? Esta acción no se puede deshacer.`)) return;
      this.ejecutar(() => api.eliminar(`/donaciones/${d._id}`), "Donación eliminada.");
    },
    marcarAvisosVistos() {
      this.ejecutar(() => api.post("/donaciones/avisos/vistos"), null);
    },
    /** Revisa cada minuto si un comedor reservó, sin recargar la página. */
    async revisarAvisos() {
      if (this.pestana !== "donaciones" || this.formDonacion || this.ocupado) return;
      this.misDonaciones = await api.get("/donaciones/mias").catch(() => this.misDonaciones);
    },
    confirmarEntrega(d) {
      if (!confirm(`¿Confirmas que "${d.titulo}" ya fue entregado?`)) return;
      this.ejecutar(() => api.post(`/donaciones/${d._id}/entregar`), "¡Entrega confirmada! Se sumó al impacto de la comunidad.");
    },

    // ---------- Comedor ----------
    async reservar(d) {
      if (!confirm(`¿Reservar "${d.titulo}"? Te comprometes a recogerlo en el horario indicado.`)) return;
      let reservada = null;
      const ok = await this.ejecutar(async () => { reservada = await api.post(`/donaciones/${d._id}/reservar`); }, "¡Reservado!");
      if (ok) {
        // Lleva a «Mis reservas», donde se muestra el botón para avisar al donante por WhatsApp
        this.reservaReciente = reservada;
        this.pestana = "reservas";
      }
    },
    /** Mensaje de WhatsApp con el que el comedor avisa al donante que reservó su alimento. */
    mensajeReserva(d) {
      const hasta = d.horaLimite ? ` (hasta las ${d.horaLimite})` : "";
      return `Hola, le escribimos de ${this.usuario.organizacion || this.usuario.nombre}. Reservamos su donación «${d.titulo}» en Comparte Huancayo. ` +
        `Pasaremos a recogerla en el horario indicado: ${d.horarioRecojo}${hasta}. ¡Muchas gracias!`;
    },
    liberar(d) {
      if (!confirm(`¿Liberar "${d.titulo}"? Volverá a estar disponible para otros comedores.`)) return;
      this.ejecutar(() => api.post(`/donaciones/${d._id}/liberar`), "Reserva liberada.");
    },
    nuevaNecesidad() {
      this.editandoNecesidadId = null;
      this.errores = {};
      this.formNecesidad = necesidadVacia();
    },
    editarNecesidad(n) {
      this.editandoNecesidadId = n._id;
      this.errores = {};
      this.formNecesidad = { categoria: n.categoria, descripcion: n.descripcion, urgencia: n.urgencia, activa: n.activa };
    },
    async guardarNecesidad() {
      const ok = await this.ejecutar(
        () => (this.editandoNecesidadId ? api.put(`/necesidades/${this.editandoNecesidadId}`, this.formNecesidad) : api.post("/necesidades", this.formNecesidad)),
        "Necesidad guardada."
      );
      if (ok) this.formNecesidad = null;
    },
    alternarNecesidad(n) {
      this.ejecutar(() => api.put(`/necesidades/${n._id}`, { ...n, activa: !n.activa }), n.activa ? "Marcada como cubierta." : "Necesidad activada.");
    },
    eliminarNecesidad(n) {
      if (!confirm("¿Eliminar esta necesidad?")) return;
      this.ejecutar(() => api.eliminar(`/necesidades/${n._id}`), "Necesidad eliminada.");
    },
    /** Enlace para llamar o escribir por WhatsApp (muy usado en los comedores). */
    enlaceWhatsapp(telefono, texto) {
      return `https://wa.me/51${telefono}?text=${encodeURIComponent(texto)}`;
    },

    // ---------- Admin ----------
    buscarUsuarios() { this.cargarPestana("usuarios"); },
    cambiarUsuario(u, cambios, mensaje) {
      this.ejecutar(() => api.patch(`/usuarios/${u._id}`, cambios), mensaje);
    },
    eliminarUsuario(u) {
      if (!confirm(`¿Eliminar la cuenta de ${u.nombre}? Esta acción no se puede deshacer. (Sus donaciones quedan en el historial.)`)) return;
      this.ejecutar(() => api.eliminar(`/usuarios/${u._id}`), "Cuenta eliminada.");
    },
    marcarLeido(m) {
      this.ejecutar(() => api.patch(`/mensajes/${m._id}`), null);
    },
    eliminarMensaje(m) {
      if (!confirm("¿Eliminar este mensaje?")) return;
      this.ejecutar(() => api.eliminar(`/mensajes/${m._id}`), "Mensaje eliminado.");
    },
    porcentaje(valor, maximo) {
      return Math.max(2, Math.round((valor / maximo) * 100)) + "%";
    },

    // ---------- Perfil ----------
    async guardarPerfil() {
      const ok = await this.ejecutar(() => api.put("/auth/perfil", this.perfil), "Perfil actualizado.");
      if (ok) this.perfil = { ...this.usuario };
    },
    async cambiarPassword() {
      const ok = await this.ejecutar(() => api.put("/auth/password", this.password), "Contraseña cambiada.");
      if (ok) this.password = { actual: "", nueva: "" };
    }
  },

  async mounted() {
    try {
      const [sesion, catalogos] = await Promise.all([api.get("/auth/yo"), api.get("/catalogos")]);
      this.usuario = sesion.usuario;
      this.impacto = sesion.impacto;
      this.catalogos = catalogos;
      this.pestana = this.pestanas[0].id;
      if (this.usuario.rol === "donante") this.temporizadorAvisos = setInterval(() => this.revisarAvisos(), 60 * 1000);
      if (new URLSearchParams(location.search).get("bienvenida")) {
        this.mostrarAviso(`¡Bienvenido(a), ${this.usuario.nombre}! Tu cuenta fue creada.`);
        history.replaceState(null, "", "panel.html");
      }
    } catch {
      location.replace("ingresar.html");
      return;
    } finally {
      this.cargandoSesion = false;
    }
  }
}).mount("#app");
