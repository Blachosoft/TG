# Stack Tecnológico - Sistema de Análisis y Dashboards

## 📋 Resumen del Proyecto

Sistema web de análisis de datos con múltiples módulos para visualización mediante dashboards y reportes, diseñado para manejar millones de registros con aproximadamente 10 usuarios concurrentes.

---

## 🛠️ Tecnologías Principales

### Frontend
- **React**
- **TypeScript** - Tipado estático para mayor robustez
- **Tailwind CSS** - Framework CSS utility-first
- **GSAP (GreenSock Animation Platform)** - Animaciones avanzadas

### Backend
- **NestJS** - Framework progresivo de Node.js
  - Arquitectura modular y escalable
  - Inyección de dependencias nativa
  - TypeScript como lenguaje principal
  - Ideal para sistemas complejos con múltiples módulos
- **Node.js** - Runtime de JavaScript

### Base de Datos
- **Oracle Database** (Conexión existente)
  - Solo permisos de lectura
  - Millones de registros
  - Operaciones de análisis

### Cache
- **Redis** - Sistema de caché en memoria
  - Reducción de carga en Oracle
  - Mejora de tiempos de respuesta
  - Caché de consultas pesadas

### Deployment
- **Docker** - Contenedorización
- **Docker Compose** - Orquestación de servicios

---

## 📦 Librerías y Dependencias

### Backend (NestJS)
- **`node-oracledb`** - Cliente oficial de Oracle para Node.js
- **`ioredis`** - Cliente Redis de alto rendimiento
- **`@nestjs/bull`** - Procesamiento de trabajos en segundo plano
- **`bull`** - Cola de trabajos para análisis pesados
- **`class-validator`** - Validación de datos
- **`class-transformer`** - Transformación de objetos
- **`@nestjs/swagger`** - Documentación automática de API

### Frontend (React)
- **`react-query` / `@tanstack/react-query`** - Gestión de estado del servidor
- **`react-router-dom`** - Enrutamiento
- **`recharts` / `chart.js`** - Gráficos y visualizaciones
- **`leaflet` / `mapbox-gl`** - Mapas interactivos
- **`react-virtual` / `@tanstack/react-virtual`** - Virtualización de tablas
- **`axios`** - Cliente HTTP
- **`zod`** - Validación de esquemas TypeScript

---

## ✨ Características Principales

### Funcionalidades
- ✅ Dashboards interactivos
- ✅ Reportes dinámicos
- ✅ Gráficos estadísticos
- ✅ Mapas de ubicación
- ✅ Tablas con millones de registros (virtualización)

### Capacidades Técnicas
- ✅ Solo lectura de datos (read-only)
- ✅ Sistema online únicamente
- ✅ 10 usuarios concurrentes
- ✅ Caché inteligente para optimización
- ✅ Animaciones fluidas en UI

---