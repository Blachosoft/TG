# GUÍA DE INICIO RÁPIDO — TG-CRPE

**Última actualización:** 18 jun 2026

---

## Requisitos previos

- Node.js 20+
- Acceso a Oracle SAC (`P_CENS01STB`)
- Redis (local o Docker)

---

## Variables de entorno (backend)

Editar `backend/.env`:

```env
ORACLE_USER=tu_usuario
ORACLE_PASSWORD=tu_contraseña
ORACLE_CONNECTION_STRING=P_CENS01STB

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Puerto backend
PORT=3000
```

---

## Opción A — Desarrollo local

**Terminal 1 · Backend:**
```powershell
cd backend
npm install
npm run start:dev
```

**Terminal 2 · Frontend:**
```powershell
cd frontend
npm install
npm run dev
```

**Terminal 3 · Redis:**
```powershell
docker run --name tg-crpe-redis -p 6379:6379 -d redis:7-alpine
```

URLs:
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000
- Swagger: http://localhost:3000/api/docs

---

## Opción B — Docker Compose

```powershell
# Desarrollo (hot-reload)
docker-compose -f docker-compose.dev.yml up --build

# Producción
docker-compose up --build
```

URLs (Docker):
- Frontend: http://localhost
- API: http://localhost:3000
- Swagger: http://localhost:3000/api/docs

---

## Verificación rápida

1. Abrir Swagger → probar `GET /diagnosticos/stats` — debe responder con `trafoCount`, `totalOrdenes`, `fechaEjecucion`.
2. Abrir Frontend → ir a **Diagnósticos** → los KPIs deben cargar en < 3 s (primera vez) o < 500 ms (con caché).
3. El campo **Pérdidas actuales** y las columnas **E. Adm.** / **E. Iden.** muestran `N/D` hasta conectar HANA.

---

## Integración SAP HANA (cuando esté disponible)

1. Instalar `npm install @sap/hana-client` en `backend/`.
2. Crear `backend/src/database/hana.service.ts` con el pool.
3. Completar el método `getPerdidasActualesFromHana()` en `diagnosticos.service.ts`.
4. Agregar los campos `energiaOperativa`, `energiaAdministrada`, `energiaIdentificada` al tipo de retorno de `getStats()`.
5. Actualizar el frontend para leer esos campos en la tablita de resumen energético.

---

## 🔧 Comandos Útiles

### Backend
```powershell
cd backend

# Desarrollo con hot-reload
npm run start:dev

# Compilar para producción
npm run build

# Tests
npm run test

# Linting
npm run lint
```

### Frontend
```powershell
cd frontend

# Desarrollo con hot-reload
npm run dev

# Compilar para producción
npm run build

# Preview de build de producción
npm run preview

# Linting
npm run lint
```

### Docker
```powershell
# Ver logs de todos los servicios
docker-compose logs -f

# Ver logs de un servicio específico
docker-compose logs -f backend

# Detener servicios
docker-compose down

# Reconstruir servicios
docker-compose up --build
```

---

## 📁 Estructura del Proyecto

```
TG-CRPE/
├── backend/                    # Backend NestJS
│   ├── src/
│   │   ├── database/          # Conexión a Oracle
│   │   ├── modules/
│   │   │   ├── diagnosticos/  # Módulo de diagnósticos
│   │   │   ├── revisiones/    # Módulo de revisiones
│   │   │   ├── asociaciones/  # Módulo de asociaciones
│   │   │   └── suministros/   # Módulo de nuevos suministros
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── .env                   # ⚠️ CONFIGURAR CON TUS CREDENCIALES
│   └── package.json
│
├── frontend/                   # Frontend React
│   ├── src/
│   │   ├── components/        # Componentes reutilizables
│   │   ├── pages/            # Páginas principales
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Diagnosticos.tsx
│   │   │   ├── Revisiones.tsx
│   │   │   ├── Asociaciones.tsx
│   │   │   └── Suministros.tsx
│   │   ├── lib/              # Utilidades
│   │   └── App.tsx
│   └── package.json
│
├── docker-compose.yml         # Docker para producción
├── docker-compose.dev.yml     # Docker para desarrollo
└── README.md                  # Documentación completa
```

---

## 🎯 Módulos Implementados

### 1. Diagnósticos
- **Endpoints:**
  - `GET /api/v1/diagnosticos` - Lista de diagnósticos
  - `GET /api/v1/diagnosticos/:id` - Detalle de diagnóstico
  - `GET /api/v1/diagnosticos/:id/frentes` - Analizar frentes

### 2. Revisiones
- **Endpoints:**
  - `GET /api/v1/revisiones/trafo/:trafoId` - Revisión completa
  - `GET /api/v1/revisiones/trafo/:trafoId/usuarios` - Usuarios asociados
  - `GET /api/v1/revisiones/trafo/:trafoId/fraudes` - Fraudes detectados
  - `GET /api/v1/revisiones/trafo/:trafoId/anomalias` - Anomalías
  - `GET /api/v1/revisiones/trafo/:trafoId/mapa` - Datos georeferenciados

### 3. Asociaciones
- **Endpoints:**
  - `GET /api/v1/asociaciones/trafo/:trafoId/incorrectas` - Asociaciones incorrectas
  - `GET /api/v1/asociaciones/trafo/:trafoId/pendientes-asocio` - Pendientes de asociar
  - `GET /api/v1/asociaciones/trafo/:trafoId/pendientes-desasocio` - Pendientes de desasociar

### 4. Nuevos Suministros
- **Endpoints:**
  - `GET /api/v1/suministros/nuevos` - Lista de nuevos suministros
  - `GET /api/v1/suministros/trafo/:trafoId/nuevos` - Por transformador
  - `GET /api/v1/suministros/estadisticas` - Estadísticas
  - `GET /api/v1/suministros/:id` - Detalle de suministro

---

## ⚠️ Importante: Adaptar Consultas SQL

Los servicios incluyen **consultas SQL de ejemplo** que debes adaptar a tu esquema real de Oracle:

1. Abre cada archivo de servicio en `backend/src/modules/*/`
2. Busca los comentarios `TODO: Reemplazar con la consulta real`
3. Modifica las consultas según tu esquema de base de datos

**Archivos a revisar:**
- `backend/src/modules/diagnosticos/diagnosticos.service.ts`
- `backend/src/modules/revisiones/revisiones.service.ts`
- `backend/src/modules/asociaciones/asociaciones.service.ts`
- `backend/src/modules/suministros/suministros.service.ts`

---

## 🐛 Solución de Problemas

### Error de conexión a Oracle
```
Error: ORA-XXXXX: ...
```
**Solución:**
1. Verifica las credenciales en `backend/.env`
2. Asegúrate de que el servidor Oracle sea accesible
3. Verifica que el puerto no esté bloqueado por firewall

### Puerto ya en uso
```
Error: listen EADDRINUSE :::3000
```
**Solución:**
1. Cierra la aplicación que usa el puerto
2. O cambia el puerto en `backend/.env` (PORT=3001)

### Redis no disponible
```
Error: Redis connection refused
```
**Solución:**
```powershell
# Iniciar Redis con Docker
docker run --name tg-crpe-redis -p 6379:6379 -d redis:7-alpine
```

---

## 📚 Recursos

- **Documentación NestJS:** https://docs.nestjs.com/
- **Documentación React:** https://react.dev/
- **Documentación Vite:** https://vitejs.dev/
- **Documentación Tailwind:** https://tailwindcss.com/
- **Documentación Oracle Node:** https://oracle.github.io/node-oracledb/

---

## 🎉 ¡Estás listo para desarrollar!

El proyecto está completamente configurado. Solo necesitas:

1. ✏️ Configurar credenciales de Oracle en `backend/.env`
2. 🚀 Elegir tu método de ejecución (local o Docker)
3. 🔨 Adaptar las consultas SQL a tu esquema
4. 💻 ¡Comenzar a desarrollar!

**Para más información, consulta el [README.md](README.md) completo.**
