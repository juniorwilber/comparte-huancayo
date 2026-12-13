# Comparte Huancayo

Plataforma web para **donar alimentos próximos a vencer a los comedores populares y ollas comunes de Huancayo (Junín)**.
Panaderías, mercados, bodegas y vecinos publican alimentos en buen estado; los comedores verificados los reservan,
coordinan el recojo y confirman la entrega. Cada entrega se suma a las métricas de impacto: kilos rescatados,
raciones y CO₂ evitado.

Proyecto final de **Programación Web**, Universidad Continental (2026).

![Página de inicio](docs/capturas/inicio.png)

## Problema que resuelve

Cada día en Huancayo se desechan alimentos aptos para el consumo (pan del día, frutas maduras, lácteos con fecha cercana),
mientras los comedores populares y ollas comunes atienden a familias vulnerables con recursos limitados.
Los dos lados existen, pero no tienen un canal simple para encontrarse a tiempo. Comparte Huancayo es ese canal:
gratuito, desde el celular y sin intermediarios.

## Funcionalidades

| Rol | Puede hacer |
|---|---|
| **Visitante** | Ver alimentos disponibles (sin datos de contacto), necesidades de los comedores, comedores verificados y el impacto; enviar un mensaje |
| **Donante** | Registrarse; publicar, editar, cancelar y eliminar sus donaciones con hora límite de recojo; recibir un aviso cuando un comedor reserva; confirmar la entrega; ver su impacto |
| **Comedor** | Registrarse (queda pendiente de verificación); reservar y liberar alimentos; avisar al donante por WhatsApp al reservar; ver la dirección y el celular para recoger; confirmar la recepción; publicar sus necesidades (CRUD) |
| **Administrador** | Ver reportes por distrito, mes, categoría y comedor; verificar comedores; activar, desactivar y eliminar cuentas; moderar donaciones; leer los mensajes |

Otras características:

- **Accesibilidad**: botón de letra grande y de alto contraste, navegación con teclado, etiquetas para lectores de pantalla, botones de 44 px y lenguaje sencillo.
- **Responsive**: diseñado primero para el celular (Bootstrap 5).
- **Coordinación por WhatsApp**: botón con un mensaje ya escrito para el donante o el comedor.
- **Vencimiento automático**: las donaciones que pasan su fecha se marcan como vencidas cada hora.

## Arquitectura (MVC)

```
src/
  config/        configuración (.env) y conexión a MongoDB
  models/        MODELO: datos, validación y reglas de negocio (usuarios, donaciones, necesidades, mensajes, impacto)
  controllers/   CONTROLADOR: reciben la petición HTTP, llaman al modelo y responden JSON
  routes/        rutas REST con su autenticación y permisos por rol
  middlewares/   autenticación (JWT), seguridad (Helmet, rate limit) y manejo de errores
  app.js         une todo en la aplicación Express
  server.js      punto de entrada
public/          VISTA: páginas HTML con Vue.js 3 y Bootstrap 5
scripts/         datos de demostración y modo demo
test/            pruebas automáticas de la API
docs/            arquitectura, manual de usuario y capturas
```

El diagrama de arquitectura y el modelo de datos están en [docs/arquitectura.md](docs/arquitectura.md).

## Tecnologías

| Capa | Tecnología | Por qué |
|---|---|---|
| Vista | **Vue.js 3** + Bootstrap 5 | Framework reactivo y liviano; funciona sin paso de compilación, lo que facilita el mantenimiento por la comunidad |
| Controlador | **Node.js + Express 5** | API REST simple; Express 5 maneja los errores de las funciones async |
| Modelo | **MongoDB** | Documentos flexibles (la donación guarda una copia del donante y del comedor); agregaciones para las métricas |
| Seguridad | bcryptjs, jsonwebtoken, Helmet, express-rate-limit | Ver la sección siguiente |

## Seguridad aplicada

| Riesgo (OWASP Top 10) | Medida |
|---|---|
| Contraseñas robadas | Hash **bcrypt**; mínimo 8 caracteres con letras y números |
| Fuerza bruta | **Bloqueo de la cuenta** 15 min tras 5 intentos fallidos + **rate limit** por IP en login, registro y contacto |
| Robo de sesión (XSS) | Token JWT en cookie **httpOnly**; Vue escapa todo el texto; **CSP** sin scripts en línea |
| CSRF | Cookie **SameSite=Strict** y la API solo acepta **JSON** en las peticiones que modifican datos |
| Control de acceso roto | Middleware `autorizar(rol)` en cada ruta y comprobación de **dueño del recurso** en el modelo |
| Inyección NoSQL | Todo dato del usuario se convierte a texto, número o fecha antes de consultar; las regex se escapan |
| Exposición de datos | El listado público oculta la dirección y el celular; nunca se envía el hash; los errores 500 no muestran detalles |
| Escalada de privilegios | Nadie puede registrarse como administrador; los comedores necesitan verificación |
| Configuración insegura | Helmet (CSP, X-Frame-Options, HSTS, no-sniff), sin cabecera `X-Powered-By`, límite de 50 KB en el cuerpo |

Las 16 pruebas de `test/api.test.js` comprueban estas medidas.

## Cómo ejecutarlo

Necesitas **Node.js 20.12 o superior**.

### Opción 1: demostración rápida (sin instalar MongoDB)

```powershell
npm install
npm run demo
```

Abre http://localhost:3000. Se inicia un MongoDB temporal en memoria con datos de ejemplo (se borran al cerrar).

### Opción 2: con MongoDB instalado

```powershell
copy .env.example .env
npm install
npm run seed
npm start
```

### Opción 3: publicar en internet (Render + MongoDB Atlas, gratis)

1. En [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) crea un clúster **M0** (gratuito), un usuario de base de datos y, en *Network Access*, permite el acceso desde `0.0.0.0/0` (Render no tiene IP fija). Copia la cadena de conexión `mongodb+srv://...`.
2. En [Render](https://render.com) elige **New → Blueprint**, conecta este repositorio y pega la cadena en `MONGO_URI`. El archivo `render.yaml` configura lo demás (`NODE_ENV=production` y un `JWT_SECRET` aleatorio).
3. Para cargar los datos de demostración en Atlas, pon la misma cadena en `MONGO_URI` de tu `.env` local, define `ADMIN_PASSWORD` con una contraseña propia para el administrador y ejecuta `npm run seed`. Vuelve a ejecutarlo antes de una demostración para renovar las fechas de vencimiento (borra los datos anteriores).

En el plan gratuito, el servidor se apaga tras 15 minutos sin visitas: la primera carga después de eso tarda alrededor de un minuto.

### Cuentas de demostración

Todas usan la contraseña `comparte2026`:

| Correo | Rol |
|---|---|
| `admin@comparte.pe` | Administrador |
| `panaderia@demo.pe` | Donante (panadería) |
| `mercado@demo.pe` | Donante (puesto de mercado) |
| `comedor1@demo.pe` | Comedor verificado |
| `comedor4@demo.pe` | Comedor pendiente de verificación |

### Pruebas

```powershell
npm test
```

## Métricas de impacto: cómo se calculan

- **Kg rescatados**: suma del peso estimado de las donaciones **entregadas**. Equivalencias: 1 unidad ≈ 0.25 kg, 1 litro ≈ 1 kg, 1 ración ≈ 0.4 kg.
- **Raciones**: kg ÷ 0.4 (supuesto del proyecto: 400 g por comida).
- **CO₂e evitado**: kg × 2.5, según la huella del desperdicio de alimentos estimada por la FAO (2013): 3.3 Gt de CO₂e por 1.3 Gt de alimentos desperdiciados.

## Créditos y licencias

Código propio bajo licencia [MIT](LICENSE). Librerías de terceros:

| Librería | Licencia |
|---|---|
| Vue.js 3 | MIT |
| Bootstrap 5 y Bootstrap Icons | MIT |
| Express 5, cookie-parser, compression | MIT |
| MongoDB Node.js Driver | Apache 2.0 |
| Helmet, express-rate-limit, jsonwebtoken | MIT |
| bcryptjs | BSD-3-Clause |
| mongodb-memory-server (solo desarrollo) | MIT |

El logo es un diseño original en SVG. No se usan fotos ni marcas de terceros.
**Todos los nombres de personas, negocios y comedores de los datos de demostración son ficticios.**

### Referencias

- FAO. (2013). *Food wastage footprint: Impacts on natural resources. Summary report*. Organización de las Naciones Unidas para la Alimentación y la Agricultura.
- Congreso de la República del Perú. (2011). *Ley N.° 29733, Ley de Protección de Datos Personales*.
- Congreso de la República del Perú. (2016). *Ley N.° 30498, Ley que promueve la donación de alimentos y facilita el transporte de donaciones en situaciones de desastres naturales*.
- OWASP Foundation. (2021). *OWASP Top 10*. https://owasp.org/Top10/

---

Hecho por **Wilber Quichua Puelles** · Programación Web · Universidad Continental · Huancayo, 2026
