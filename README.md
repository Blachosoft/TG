# TG-CRPE — Sistema de Diagnósticos y Revisiones de Dispositivos

**Versión:** 1.0 · **Última actualización:** 18 jun 2026  
Sistema web que reemplaza los reportes de Power BI, permitiendo analizar diagnósticos y revisiones de transformadores, gestionar frentes de trabajo y visualizar el balance energético de los circuitos.

> **Base de datos activa:** Oracle SAC (lectura) — **Pendiente:** SAP HANA (pérdidas reales y energía por tipo)

## Módulos disponibles

| Módulo | Ruta | Estado |
|---|---|---|
| Login | `/` | ✅ Activo |
| Dashboard | `/dashboard` | ✅ Activo |
| Diagnósticos (TIPO 36) | `/diagnosticos` | ✅ Activo |
| Revisiones (TIPO 9/19) | `/revisiones` | ✅ Activo |
| Asociaciones SPARD | `/asociaciones` | ✅ Activo |
| Nuevos Suministros | `/suministros` | ✅ Activo |

## Arquitectura

- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + Leaflet
- **Backend**: NestJS + Node.js 20
- **Base de Datos**: Oracle SAC (solo lectura, sin JOINs en DB)
- **Energía (pendiente)**: SAP HANA — gancho `getPerdidasActualesFromHana()` listo
- **Caché**: Redis
- **Deployment**: Docker + Docker Compose

## 📋 Requisitos Previos

- Node.js 20 o superior
- Docker y Docker Compose
- Acceso a una base de datos Oracle

## 🚀 Instalación

### 1. Clonar el repositorio

```bash
git clone <repository-url>
cd TG-CRPE
```

### 2. Configurar variables de entorno

#### Backend
```bash
cd backend
cp .env.example .env
# Editar .env con tus credenciales de Oracle y configuración
```

#### Frontend
```bash
cd frontend
cp .env.example .env
# Editar .env con la URL del API
```

#### Docker
```bash
# En el directorio raíz
cp .env.example .env
# Editar .env con tus credenciales de Oracle
```

### 3. Instalar dependencias (Desarrollo local)

#### Backend
```bash
cd backend
npm install
```

#### Frontend
```bash
cd frontend
npm install
```

## 🏃 Ejecución

### Opción 1: Desarrollo local (sin Docker)

#### Terminal 1 - Backend
```bash
cd backend
npm run start:dev
```

#### Terminal 2 - Frontend
```bash
cd frontend
npm run dev
```

#### Terminal 3 - Redis (opcional, con Docker)
```bash
docker run -p 6379:6379 redis:7-alpine
```

**URLs:**
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000
- API Docs: http://localhost:3000/api/docs

### Opción 2: Con Docker Compose (Desarrollo)

```bash
# Construir e iniciar todos los servicios
docker-compose -f docker-compose.dev.yml up --build

# O en segundo plano
docker-compose -f docker-compose.dev.yml up -d --build
```

### Opción 3: Con Docker Compose (Producción)

```bash
# Construir e iniciar todos los servicios
docker-compose up --build

# O en segundo plano
docker-compose up -d --build
```

**URLs con Docker:**
- Frontend: http://localhost
- Backend API: http://localhost:3000
- API Docs: http://localhost:3000/api/docs

## 📁 Estructura del Proyecto

```
TG-CRPE/
├── backend/                 # Backend NestJS
│   ├── src/
│   │   ├── database/       # Módulo de Oracle Database
│   │   ├── modules/
│   │   │   ├── diagnosticos/
│   │   │   ├── revisiones/
│   │   │   ├── asociaciones/
│   │   │   └── suministros/
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── Dockerfile
│   ├── Dockerfile.dev
│   └── package.json
│
├── frontend/               # Frontend React
│   ├── src/
│   │   ├── components/    # Componentes reutilizables
│   │   ├── pages/         # Páginas de la aplicación
│   │   ├── lib/           # Utilidades y configuración
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── Dockerfile
│   ├── Dockerfile.dev
│   ├── nginx.conf
│   └── package.json
│
├── docker-compose.yml      # Producción
├── docker-compose.dev.yml  # Desarrollo
└── README.md
```

## 🔧 Comandos Útiles

### Backend

```bash
# Desarrollo con hot-reload
npm run start:dev

# Compilar para producción
npm run build

# Ejecutar en producción
npm run start:prod

# Linting
npm run lint

# Tests
npm run test
```

### Frontend

```bash
# Desarrollo con hot-reload
npm run dev

# Compilar para producción
npm run build

# Preview de producción
npm run preview

# Linting
npm run lint
```

### Docker

```bash
# Ver logs
docker-compose logs -f

# Ver logs de un servicio específico
docker-compose logs -f backend

# Detener servicios
docker-compose down

# Detener y limpiar volúmenes
docker-compose down -v

# Reconstruir un servicio específico
docker-compose build backend
```

## 🎯 Funcionalidades Principales

### 1. Diagnósticos
- Listar diagnósticos con paginación
- Ver detalle de diagnóstico
- Analizar frentes de trabajo según diagnóstico

### 2. Revisiones
- Ver revisión completa de transformador
- Listar usuarios asociados
- Identificar fraudes y anomalías
- Visualización en mapa

### 3. Asociaciones
- Gestionar asociaciones incorrectas
- Pendientes de asociar (nuevos usuarios)
- Pendientes de desasociar (usuarios no encontrados)

### 4. Nuevos Suministros
- Listar nuevos suministros por estado
- Estadísticas de legalización
- Seguimiento por transformador

## 🔒 Configuración de Oracle Database

El sistema requiere acceso de solo lectura a Oracle Database. Configurar las siguientes variables en `.env`:

```env
ORACLE_USER=tu_usuario
ORACLE_PASSWORD=tu_contraseña
ORACLE_CONNECTION_STRING=host:puerto/servicio
ORACLE_POOL_MIN=2
ORACLE_POOL_MAX=10
```

## 📊 API Documentation

Una vez iniciado el backend, la documentación interactiva de Swagger está disponible en:

```
http://localhost:3000/api/docs
```

## 🐛 Troubleshooting

### Error de conexión a Oracle

- Verificar que las credenciales en `.env` sean correctas
- Asegurarse de que el servidor Oracle sea accesible desde la red
- Verificar que Oracle Instant Client esté correctamente instalado (en Docker se instala automáticamente)

### Error de conexión a Redis

- Verificar que Redis esté corriendo
- Si usas Docker Compose, asegúrate de que el servicio `redis` esté healthy

### Puerto ya en uso

Si los puertos 3000, 5173 o 80 ya están en uso, puedes cambiarlos en:
- Backend: `backend/.env` (PORT)
- Frontend: `frontend/vite.config.ts` (server.port)
- Docker: `docker-compose.yml` (ports)

## 📝 Notas

- Las consultas SQL en los servicios son plantillas y deben adaptarse a tu esquema de base de datos real
- El sistema solo realiza operaciones de lectura en Oracle Database
- Redis se usa como caché para optimizar consultas pesadas
- Todos los módulos tienen soporte para paginación y caché

## 🤝 Contribución

1. Crear una rama feature
2. Hacer commits con mensajes descriptivos
3. Crear Pull Request

## 📄 Licencia

Privado - Todos los derechos reservados
