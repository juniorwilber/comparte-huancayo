/**
 * Página de inicio de sesión y registro (ingresar.html).
 * ingresar.html?registro=comedor abre directamente el registro con ese rol.
 * @module ingresar
 */
import { api } from "./services/api.js";
import { mixinBase } from "./comun.js";

const { createApp } = Vue;
const parametros = new URLSearchParams(location.search);
const rolInicial = parametros.get("registro");

createApp({
  mixins: [mixinBase],

  data() {
    return {
      modo: rolInicial ? "registro" : "login",
      distritos: [],
      verPassword: false,
      enviando: false,
      errorGeneral: "",
      errores: {},
      login: { correo: "", password: "" },
      registro: {
        rol: rolInicial === "comedor" ? "comedor" : "donante",
        nombre: "", organizacion: "", telefono: "", distrito: "", direccion: "",
        beneficiarios: null, correo: "", password: "", aceptaTerminos: false
      }
    };
  },

  watch: {
    modo() {
      this.errorGeneral = "";
      this.errores = {};
    }
  },

  methods: {
    async ingresar() {
      this.enviando = true;
      this.errorGeneral = "";
      try {
        await api.post("/auth/login", this.login);
        location.href = "panel.html";
      } catch (e) {
        this.errorGeneral = e.message;
        this.login.password = "";
      } finally {
        this.enviando = false;
      }
    },

    async registrarse() {
      this.enviando = true;
      this.errorGeneral = "";
      this.errores = {};
      try {
        await api.post("/auth/registro", this.registro);
        location.href = "panel.html?bienvenida=1";
      } catch (e) {
        this.errores = e.errores || {};
        this.errorGeneral = e.message;
        window.scrollTo({ top: 0, behavior: "smooth" });
      } finally {
        this.enviando = false;
      }
    }
  },

  async mounted() {
    // Si ya hay sesión, va directo al panel
    try {
      const [{ usuario }, catalogos] = await Promise.all([api.get("/auth/sesion"), api.get("/catalogos")]);
      if (usuario) {
        location.replace("panel.html");
        return;
      }
      this.distritos = catalogos.distritos;
    } catch (e) {
      this.mostrarAviso(e.message, "error");
    }
  }
}).mount("#app");
