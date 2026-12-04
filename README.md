# TechInterview Edge AI

Simulador de entrevistas técnicas con evaluación por rúbrica, construido 100 % sobre la plataforma **Cloudflare** (Workers + D1 + Workers AI). Un candidato responde preguntas generadas por IA, recibe una calificación objetiva y retroalimentación detallada; un entrevistador puede crear su cuenta, compartir un enlace de prueba y revisar a todos sus participantes desde un centro de control.

> Proyecto desarrollado por **Cristian Camilo Duque Franco** (Full Stack Junior).
https://techinterview-edge-ai.dsll.workers.dev/

<p align="center">
  <img src="docs/captura-inicio.png" alt="Pantalla de inicio de TechInterview Edge AI" width="600">
</p>

---

## Características

**Para el candidato**
- 6 tracks de prueba: Backend Node.js, SQL & Bases de Datos, Frontend React, Arquitectura Cloud & Edge, Python & Data Engineering y QA & Pruebas de Software.
- Dificultad Junior / Mid / Senior, con 3, 5 o 7 preguntas por entrevista.
- Temporizador opcional por pregunta (3 min o 5 min).
- Preguntas generadas por IA y evaluadas con una rúbrica de 3 criterios (0–10): **precisión técnica**, **profundidad y claridad** y **casos borde**.
- Retroalimentación por pregunta (fortalezas, brechas y respuesta ideal de referencia) y resumen ejecutivo final.
- Plataforma completa en **español / inglés**, incluyendo la prueba y la revisión de resultados.
- Reanudación de la entrevista si se recarga la página.
- Historial de entrevistas con confirmación antes de eliminar.

**Para el entrevistador**
- Registro e inicio de sesión con usuario, empresa y contraseña (sin correo), con código de recuperación entregado una sola vez.
- Opción "sin empresa" para quien solo quiere practicar.
- Centro de control con enlace de invitación configurable (con expiración y regeneración).
- Tabla de participantes con tiempo, fallos, calificación y etiquetas **aprobó / en proceso / no aprobó**.
- Exportación del reporte a **Excel**.

**Seguridad e integridad**
- Detección de cambio de pestaña: 1.ª infracción = advertencia, 2.ª = sesión bloqueada (el contador vive en el servidor).
- Cierre de sesión automático por inactividad (aviso a los 5 min con 3 min de gracia).
- Contraseñas con PBKDF2-SHA256 y sal aleatoria; cookie de sesión con token aleatorio (el servidor guarda solo su hash).
- Límite de peticiones (rate limiting) sobre D1 y tope diario opcional para el uso de IA.

---

## Stack tecnológico

| Capa | Tecnología |
|------|-----------|
| Backend | Cloudflare Workers, [Hono](https://hono.dev), [Zod](https://zod.dev), TypeScript |
| Base de datos | Cloudflare D1 (SQLite) con migraciones |
| IA | Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) |
| Frontend | React 19, Vite, Tailwind CSS 4, Recharts, react-markdown, ExcelJS |
| Despliegue | Wrangler (el Worker también sirve el frontend como SPA) |

---

## Estructura del proyecto

```
techinterview-edge-ai/
├── backend/
│   └── src/
│       ├── ai/             # Integración con Workers AI (preguntas y evaluación)
│       ├── controllers/    # Validación de entrada y respuesta HTTP
│       ├── middleware/     # Auth, rate limit, manejo de errores
│       ├── repositories/   # Acceso a D1
│       ├── routes/         # /api/v1/...
│       ├── services/       # Lógica de negocio
│       ├── types/ utils/
│       └── index.ts        # Entrada del Worker
├── frontend/
│   ├── public/
│   └── src/                # components, pages, hooks, i18n, auth, lib
├── migrations/             # Esquema de D1 (0001 … 0010)
├── wrangler.jsonc          # Configuración de Cloudflare
└── package.json
```

---

## Requisitos previos

- [Node.js](https://nodejs.org) **20 o superior**
- Una cuenta gratuita de [Cloudflare](https://dash.cloudflare.com) (para D1, Workers AI y el despliegue)
- Git

---

## Instalación y ejecución local

```bash
# 1. Clonar el repositorio
git clone https://github.com/CrisDuq-dev/techinterview-edge-ai.git
cd techinterview-edge-ai

# 2. Instalar dependencias (instala también las del frontend por los workspaces)
npm install

# 3. Iniciar sesión en Cloudflare (necesario para Workers AI)
npx wrangler login

# 4. Aplicar las migraciones a la base de datos local
npm run db:migrate:local

# 5. Compilar el frontend
npm run build:frontend

# 6. Levantar la app en http://localhost:8787
npm run dev
```

Para desarrollar el frontend con recarga en caliente, en otra terminal:

```bash
cd frontend
npm run dev     # http://localhost:5173 (el proxy envía /api al Worker en :8787)
```

> **Nota:** Workers AI se ejecuta en la nube de Cloudflare incluso en modo local, por eso hace falta `wrangler login`.

---

## Configurar tu propia base de datos D1

El archivo `wrangler.jsonc` apunta a una base de datos concreta. Si clonas el proyecto con tu propia cuenta de Cloudflare, crea la tuya:

```bash
npm run db:create
```

Copia el `database_id` que muestra el comando y reemplázalo en `wrangler.jsonc`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "techinterview-db",
    "database_id": "TU_DATABASE_ID",
    "migrations_dir": "migrations"
  }
]
```

---

## Despliegue

```bash
# Aplicar migraciones en la base de datos remota
npm run db:migrate:remote

# Compilar el frontend y desplegar el Worker
npm run deploy
```

Wrangler mostrará la URL pública (`https://techinterview-edge-ai.<tu-subdominio>.workers.dev`). Para usar un dominio propio, agrégalo desde el panel de Cloudflare en *Workers & Pages → tu Worker → Settings → Domains & Routes*.

### Variables opcionales

| Variable | Descripción |
|----------|-------------|
| `ALLOWED_ORIGINS` | Orígenes extra permitidos por CORS, separados por coma. En producción normalmente no hace falta porque app y API comparten dominio. |
| `AI_DAILY_LIMIT` | Tope diario de peticiones que usan IA (vacío o `0` = sin tope). |

Se configuran en `wrangler.jsonc` (sección `vars`) o como secretos/variables desde el panel de Cloudflare.

---

## Scripts disponibles

| Comando | Qué hace |
|---------|----------|
| `npm run dev` | Levanta el Worker local con Wrangler |
| `npm run build` | Compila el frontend |
| `npm run deploy` | Compila el frontend y despliega a Cloudflare |
| `npm run db:create` | Crea la base de datos D1 |
| `npm run db:migrate:local` | Aplica migraciones en local |
| `npm run db:migrate:remote` | Aplica migraciones en producción |
| `npm run typecheck` | Verifica tipos de backend y frontend |

---

## API (resumen)

Todas las rutas cuelgan de `/api/v1`.

| Recurso | Endpoints |
|---------|-----------|
| Sesiones | `POST /sessions`, `GET /sessions`, `GET /sessions/participants`, `GET /sessions/:id`, `DELETE /sessions/:id` |
| Turnos | `POST /sessions/:id/turns/:turnId/start`, `POST /sessions/:id/turns/:turnId/answer` |
| Integridad | `POST /sessions/:id/cheat`, `POST /sessions/:id/abandon` |
| Autenticación | `POST /auth/register`, `/login`, `/logout`, `/recover`, `/change-password`, `/recovery-code`; `GET /auth/me` |
| Invitaciones | `GET /invites`, `POST /invites/regenerate`, `PUT /invites/config`, `GET /invites/resolve/:token` |
| Traducción | `POST /translate` |
| Salud | `GET /api/health` |

---

## Roadmap

- [ ] Mejor manejo de errores en la UI (toasts/banners)
- [ ] Exportar reporte a PDF
- [ ] Modo claro/oscuro
- [ ] Tracks y preguntas personalizadas
- [ ] Pruebas unitarias y E2E (Vitest + Playwright)
- [ ] CI/CD con GitHub Actions

---

## Autor

**Cristian Camilo Duque Franco**
Desarrollador Full Stack Junior · Aprendiz ADSO – SENA
📧 cristian.duquefranco@gmail.com

---

## Licencia

Distribuido bajo la licencia **MIT**. Consulta el archivo [LICENSE](LICENSE) para más información.
