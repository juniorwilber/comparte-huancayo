# Arquitectura de Comparte Huancayo

## 1. Vista general (MVC)

```mermaid
flowchart LR
  subgraph Navegador["Navegador (celular o PC)"]
    V["VISTA<br/>HTML + Vue.js 3 + Bootstrap 5<br/>index · ingresar · panel"]
  end
  subgraph Servidor["Servidor Node.js + Express 5"]
    MW["Middlewares<br/>Helmet · rate limit · soloJson<br/>autenticar (JWT) · autorizar(rol)"]
    R["Rutas REST<br/>/api/..."]
    C["CONTROLADORES<br/>auth · donaciones · necesidades<br/>usuarios · general"]
    M["MODELOS<br/>validación + reglas de negocio<br/>usuario · donación · necesidad<br/>mensaje · impacto"]
  end
  DB[("MongoDB<br/>usuarios · donaciones<br/>necesidades · mensajes")]

  V -- "fetch JSON + cookie httpOnly" --> MW --> R --> C --> M --> DB
  M -- datos --> C -- JSON --> V
```

- **Modelo** (`src/models`): valida los datos, aplica las reglas (por ejemplo, «no se aceptan alimentos vencidos», «solo el dueño edita su donación», «reserva atómica») y consulta MongoDB.
- **Vista** (`public`): páginas HTML con Vue.js 3. Solo muestran datos y llaman a la API.
- **Controlador** (`src/controllers`): recibe la petición, llama al modelo y responde. No tiene lógica de negocio.
- **Rutas** (`src/routes/index.js`): conectan cada URL con su controlador y declaran qué rol puede usarla.

## 2. Flujo principal de una donación

```mermaid
sequenceDiagram
  actor D as Donante
  actor C as Comedor
  participant API as API Express
  participant DB as MongoDB
  D->>API: POST /api/donaciones (alimento, cantidad, vencimiento)
  API->>DB: insertOne {estado: disponible}
  C->>API: GET /api/donaciones (público, sin dirección)
  C->>API: POST /api/donaciones/:id/reservar
  API->>DB: findOneAndUpdate {estado: disponible} → reservada
  Note over API,DB: Atómico: si dos comedores reservan a la vez, solo uno lo consigue
  API-->>C: dirección + celular del donante
  C->>D: coordina por WhatsApp o llamada
  C->>API: POST /api/donaciones/:id/entregar
  API->>DB: estado → entregada (cuenta en el impacto)
```

## 3. Estados de una donación

```mermaid
stateDiagram-v2
  [*] --> disponible: el donante publica
  disponible --> reservada: un comedor verificado reserva
  reservada --> disponible: el comedor libera
  reservada --> entregada: se confirma la entrega
  disponible --> cancelada: el donante cancela
  reservada --> cancelada: el donante cancela
  disponible --> vencida: pasa la fecha (revisión cada hora)
  entregada --> [*]
```

## 4. Modelo de datos (colecciones de MongoDB)

```mermaid
erDiagram
  USUARIO ||--o{ DONACION : "publica (donante)"
  USUARIO ||--o{ DONACION : "reserva (comedor)"
  USUARIO ||--o{ NECESIDAD : "publica (comedor)"
  USUARIO {
    ObjectId _id
    string nombre
    string correo "único"
    string passwordHash "bcrypt"
    string rol "donante | comedor | admin"
    string telefono
    string distrito
    string organizacion
    string direccion
    int beneficiarios "solo comedor"
    bool activo
    bool verificado
    int intentosFallidos
    date bloqueadoHasta
  }
  DONACION {
    ObjectId _id
    string titulo
    string categoria
    number cantidad
    string unidad
    number kg "peso estimado"
    date fechaVencimiento
    string distrito
    string direccionRecojo "privada"
    string horarioRecojo
    string estado
    object donante "copia: id, nombre, telefono"
    object comedor "copia: id, nombre, telefono"
    array palabras "índice de búsqueda"
    date creado
    date reservadaEn
    date entregadaEn
  }
  NECESIDAD {
    ObjectId _id
    string categoria
    string descripcion
    string urgencia "alta | media | baja"
    bool activa
    object comedor "copia: id, nombre, distrito"
  }
  MENSAJE {
    ObjectId _id
    string nombre
    string correo
    string mensaje
    bool leido
    date fecha
  }
```

Se copian los datos del donante y del comedor dentro de la donación (**desnormalización**): el listado no necesita
`$lookup` y el historial conserva los nombres aunque cambien después.

## 5. Índices

| Colección | Índice | Para qué consulta |
|---|---|---|
| usuarios | `{correo}` único | inicio de sesión y evitar cuentas duplicadas |
| usuarios | `{rol, verificado, creado}` | comedores pendientes de verificar |
| donaciones | `{estado, fechaVencimiento, _id}` | listado público ordenado por urgencia |
| donaciones | `{estado, distrito, fechaVencimiento}` | listado filtrado por distrito |
| donaciones | `{palabras}` (multiclave) | búsqueda por prefijo («pan fr» → «Pan francés») |
| donaciones | `{donante.id, creado}` / `{comedor.id, reservadaEn}` | «Mis donaciones» y «Mis reservas» |
| necesidades | `{activa, creado}` / `{comedor.id, creado}` | listado público y del comedor |

## 6. API REST

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/api/auth/registro` · `/api/auth/login` · `/api/auth/logout` | público |
| GET | `/api/auth/yo` · PUT `/api/auth/perfil` · PUT `/api/auth/password` | con sesión |
| GET | `/api/catalogos` · `/api/impacto` · `/api/comedores` · `/api/necesidades` · `/api/donaciones` | público |
| POST | `/api/mensajes` | público (con rate limit) |
| GET | `/api/donaciones/mias` | donante, comedor |
| POST | `/api/donaciones` | donante |
| POST | `/api/donaciones/avisos/vistos` | donante (marca como vistos los avisos de reserva) |
| PUT / DELETE | `/api/donaciones/:id` · POST `/:id/cancelar` | donante dueño, admin |
| POST | `/api/donaciones/:id/reservar` · `/:id/liberar` | comedor (verificado) |
| POST | `/api/donaciones/:id/entregar` | donante o comedor de esa donación |
| GET / POST / PUT / DELETE | `/api/necesidades/mias` · `/api/necesidades/:id` | comedor dueño, admin |
| GET / PATCH / DELETE | `/api/usuarios` · `/api/usuarios/:id` | admin |
| GET | `/api/donaciones/todas` · `/api/impacto/detalle` · `/api/mensajes` | admin |

## 7. Decisiones de diseño (accesibilidad, escalabilidad y sostenibilidad)

- **Accesibilidad**: muchas coordinadoras de comedores usan solo el celular y tienen poca experiencia digital. Por eso hay botones grandes, lenguaje sencillo, letra grande y alto contraste, el flujo se resuelve en tres pasos y la coordinación se hace por WhatsApp, que ya conocen.
- **Escalabilidad**: la API no guarda estado (JWT), así que se pueden levantar varias instancias. Los índices hacen que las consultas no recorran toda la colección, y el pool de conexiones a MongoDB se reutiliza (técnicas del PA03).
- **Sostenibilidad**: el proyecto es software libre (MIT), funciona en servicios gratuitos (por ejemplo MongoDB Atlas M0 y Render), las librerías se sirven desde el propio servidor (sin depender de un CDN) y el código está documentado para que otra persona pueda mantenerlo.
