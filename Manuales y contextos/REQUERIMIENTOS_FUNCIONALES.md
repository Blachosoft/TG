# Requerimientos Funcionales - Sistema TG-CRPE

**Proyecto:** Sistema de Diagnósticos y Revisiones de Dispositivos  
**Versión:** 1.1  
**Fecha:** 18 de junio de 2026

> **Leyenda de estado:** ✅ Implementado · ⚠️ Parcial · ⏳ Pendiente

---

## Estado general por módulo

| Módulo | Estado | Notas |
|---|---|---|
| Login | ✅ | Pantalla implementada |
| Dashboard | ✅ | KPIs generales activos |
| Diagnósticos | ✅ | Tabla, cards, mapa, filtros, exportar Excel |
| Revisiones | ✅ | Mapa con usuarios, filtros |
| Asociaciones SPARD | ✅ | Lista con frentes |
| Nuevos Suministros | ✅ | Lista con clasificación |
| Balance energético (Oracle) | ✅ | kWh macro, facturados, aforo, % pérdidas, requinte |
| Pérdidas actuales / E. por tipo | ⏳ | Requiere SAP HANA |
| Búsqueda global (header) | ⏳ | No implementado |
| Notificaciones del sistema | ⏳ | No implementado |
| Gestión de usuarios / roles | ⏳ | No implementado |
| Gráficos temporales (Recharts) | ⏳ | No implementado |

---

## Índice de Módulos

1. [Home / Dashboard Inicial](#1-home--dashboard-inicial)
2. [Diagnósticos](#2-diagnósticos)
3. [Revisiones](#3-revisiones)
4. [SPARD (Asociaciones)](#4-spard-asociaciones)
5. [Nuevos Suministros](#5-nuevos-suministros)
6. [Funcionalidades Transversales](#6-funcionalidades-transversales)

---

# 1. Home / Dashboard Inicial

## RF-HOME-001: Pantalla Principal del Sistema

**Módulo:** Home / Dashboard  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
Pantalla de inicio que sirve como punto de acceso a todos los módulos del sistema. Proporciona una vista general del estado operativo, métricas clave y acceso rápido a las funcionalidades principales.

### Actor(es)
- Administrador
- Analista
- Revisor (con permisos limitados según rol)

---

## RF-HOME-002: Sidebar de Navegación

**Módulo:** Home / Navegación  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
Menú lateral que permite la navegación entre los diferentes módulos del sistema. Debe ser colapsable para optimizar espacio en pantalla.

### Elementos Requeridos

#### Header del Sidebar
- Logo o marca del sistema
- Nombre/título del sistema

#### Menú Items (en orden)
1. **Dashboard**
   - Ruta: `/dashboard` o `/`

2. **Diagnósticos**
   - Ruta: `/diagnosticos`

3. **Revisiones**
   - Ruta: `/revisiones`

4. **SPARD**
   - Ruta: `/spard`

5. **Suministros**
   - Ruta: `/suministros`

6. **Configuración**
   - Ruta: `/configuracion`
   - Separación visual del resto de items

7. **Cerrar Sesión**
   - Acción: Logout del sistema

### Funcionalidad Requerida

#### Botón Hamburger/Toggle
- **Funcionalidad:** Alternar entre estado expandido y colapsado
- **Estado expandido:** Muestra iconos + texto de cada opción
- **Estado colapsado:** Muestra solo iconos
- **Persistencia:** El estado debe persistir durante la sesión del usuario

#### Estados de los Items
- **Normal:** Estado por defecto
- **Hover:** Feedback visual al pasar el mouse
- **Activo:** Indicación visual clara de la página actual
- **Tooltip:** Mostrar nombre del módulo cuando está colapsado

#### Comportamiento Responsive
- **Desktop:** Sidebar visible, usuario puede colapsarlo
- **Tablet:** Comportamiento adaptado al espacio disponible
- **Mobile:** Sidebar como overlay, oculto por defecto

### Criterios de Aceptación
- [ ] Navegación funcional a todos los módulos
- [ ] Botón toggle colapsa/expande el sidebar correctamente
- [ ] Estado colapsado muestra tooltips al hacer hover
- [ ] Estado del sidebar persiste durante la sesión
- [ ] Item activo se identifica claramente
- [ ] Funcional en todas las resoluciones (desktop, tablet, mobile)
- [ ] En mobile, click fuera del sidebar lo cierra
- [ ] Cerrar sesión solicita confirmación antes de ejecutar
- [ ] Navegación accesible por teclado

### Dependencias Técnicas
- **Frontend:** React Router para rutas activas
- **State management:** Context o Redux para estado del sidebar
- **Persistencia:** localStorage para guardar estado colapsado/expandido
- **Animaciones:** CSS transitions o Framer Motion

### Notas Técnicas
- Usar `position: fixed` o `sticky` para mantener sidebar visible
- Considerar accesibilidad: navegación por teclado (Tab, Enter)
- ARIA labels para screen readers
- Z-index apropiado para overlay en mobile

---

## RF-HOME-003: Header Principal

**Módulo:** Home / Navegación  
**Prioridad:** Alta  
**Complejidad:** Baja

### Descripción
Barra superior que muestra información contextual, búsqueda global y opciones de usuario.

### Elementos Requeridos

#### Sección Izquierda
- **Breadcrumb o título de sección**
  - Dinámico según la página actual
- **Saludo personalizado**
  - Muestra el nombre del usuario autenticado

#### Sección Central
- **Barra de búsqueda global**
  - Funcionalidad: Buscar en todas las entidades del sistema (trafos, diagnósticos, usuarios, etc.)
  - Responsive: Adaptada al espacio disponible

#### Sección Derecha
1. **Notificaciones**
   - Indicador visual de notificaciones
   - Contador de notificaciones no leídas
   - Dropdown con lista de notificaciones al hacer click
   
2. **Perfil de usuario**
   - Identificación visual del usuario (avatar/iniciales)
   - Dropdown al hacer click con opciones:
     - Ver perfil
     - Configuración
     - Cerrar sesión

### Funcionalidad Requerida

#### Búsqueda Global
- Buscar en múltiples entidades del sistema
- Resultados agrupados por categoría (Transformadores, Diagnósticos, Usuarios, etc.)
- Click en resultado navega al detalle
- Mínimo de caracteres para activar búsqueda

#### Notificaciones
- **Tipos de notificaciones:**
  - Nuevos diagnósticos cargados
  - Frentes de trabajo activados
  - Revisiones pendientes
  - Alertas del sistema
- Opción para marcar notificaciones como leídas (individual o todas)
- Persistencia de notificaciones por usuario

#### Menú de Usuario
- **Opciones disponibles:**
  - Ver perfil del usuario
  - Acceder a configuración
  - Cerrar sesión (con confirmación)

### Criterios de Aceptación
- [ ] Visible en todas las páginas del sistema
- [ ] Título/breadcrumb dinámico según la página actual
- [ ] Saludo personalizado con nombre del usuario
- [ ] Búsqueda global funcional
- [ ] Resultados de búsqueda agrupados por tipo
- [ ] Contador de notificaciones actualizado
- [ ] Lista de notificaciones accesible
- [ ] Menú de usuario funcional con todas las opciones
- [ ] Responsive en todas las resoluciones

### Dependencias Técnicas
- **API endpoints:**
  - `GET /api/search?q={query}` - Búsqueda global
  - `GET /api/notifications` - Obtener notificaciones
  - `PUT /api/notifications/{id}/read` - Marcar como leída
  - `GET /api/auth/me` - Datos del usuario actual
- **State management:** Context o Redux para datos de usuario
- **Caché:** Resultados de búsqueda recientes (opcional)

### Notas Técnicas
- Debounce de 300ms en búsqueda para no saturar el servidor
- Notificaciones pueden usar WebSockets o polling cada 30s
- Avatar usar librería como `react-avatar` o implementación custom
- Considerar accesibilidad: ARIA labels, navegación por teclado

---

## RF-HOME-004: Indicadores Clave (KPIs)

**Módulo:** Home / Dashboard  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
Indicadores clave de rendimiento del sistema mostrados de forma visual y actualizada.

### Métricas Requeridas

#### Métrica 1: Estado del Sistema
- **Información:** Estado actual de conectividad y operación
- **Valores posibles:** Activo / Inactivo / Mantenimiento
- **Indicación visual:** Diferenciación clara entre estados

#### Métrica 2: Registros Totales
- **Información:** Total de registros en el sistema
- **Formato:** Número formateado legible (separador de miles)
- **Detalle adicional:** Tipo de registros incluidos

#### Métrica 3: Efectividad Operativa
- **Información:** Porcentaje de casos resueltos exitosamente
- **Formato:** Porcentaje
- **Detalle adicional:** Tendencia comparativa (ej: vs mes anterior)

### Funcionalidad Requerida

- Actualización automática de datos (periódica)
- Indicador de carga mientras se obtienen datos
- Información adicional disponible (tooltip o similar)
- Diferenciación visual clara entre métricas
- Layout responsive según dispositivo

### Criterios de Aceptación
- [ ] Las 3 métricas se muestran correctamente
- [ ] Valores numéricos formateados apropiadamente
- [ ] Estados/valores diferenciados visualmente
- [ ] Datos se actualizan automáticamente
- [ ] Indicador de carga durante actualización
- [ ] Responsive en todas las resoluciones
- [ ] Información adicional accesible (tooltip/detalle)

### Dependencias Técnicas
- **API endpoint:** `GET /api/dashboard/metrics`
- **Response esperado:**
```json
{
  "systemStatus": {
    "value": "Activo",
    "color": "green"
  },
  "totalRecords": {
    "value": 1234,
    "subtitle": "Diagnósticos + Revisiones"
  },
  "operationalEffectiveness": {
    "value": 98,
    "trend": "+2",
    "comparison": "vs mes anterior"
  }
}
```
- **Caché Redis:** `dashboard:metrics` con TTL de 5 minutos
- **Librerías sugeridas:**
  - `react-countup` para animaciones de números
  - `lucide-react` o `react-icons` para iconos

---

## RF-HOME-005: Accesos a Módulos Principales

**Módulo:** Home / Dashboard  
**Prioridad:** Alta  
**Complejidad:** Baja

### Descripción
Accesos visuales a los 4 módulos principales del sistema con información descriptiva.

### Módulos a Mostrar

#### 1. Diagnósticos
- **Descripción:** "Análisis y evaluación de transformadores con apertura automática de frentes de trabajo."
- **Ruta:** `/diagnosticos`

#### 2. Revisiones
- **Descripción:** "Revisión en campo de trafos y usuarios con detección de fraudes y anomalías."
- **Ruta:** `/revisiones`

#### 3. SPARD
- **Descripción:** "Asociación y desasociación de usuarios a transformadores de la red."
- **Ruta:** `/spard`

#### 4. Nuevos Suministros
- **Descripción:** "Gestión de suministros no registrados con seguimiento de legalización."
- **Ruta:** `/suministros`

### Información Requerida por Módulo
- Título del módulo
- Descripción breve de funcionalidad
- Identificación visual (icono/imagen)
- Botón o acción de acceso

### Funcionalidad Requerida
- Click en módulo navega a la ruta correspondiente
- Feedback visual al hacer hover
- Layout responsive adaptado al tamaño de pantalla
- Todos los módulos accesibles

### Criterios de Aceptación
- [ ] Los 4 módulos se muestran correctamente
- [ ] Cada módulo muestra título y descripción
- [ ] Identificación visual clara de cada módulo
- [ ] Navegación funcional a cada módulo
- [ ] Feedback visual en interacciones
- [ ] Layout responsive según resolución
- [ ] Accesible por teclado

### Dependencias Técnicas
- **Frontend:** React Router para navegación
- **Animaciones:** CSS transitions o Framer Motion
- **Iconos:** Lucide React, React Icons o Heroicons
- **No requiere API:** Contenido estático en frontend

### Notas Técnicas
- Cards pueden ser componentes reutilizables
- Contenido (títulos, descripciones) puede venir de archivo de configuración
- Considerar lazy loading de íconos si son pesados
- ARIA labels para accesibilidad

---

## RF-HOME-006: Adaptabilidad a Dispositivos

**Módulo:** Home / General  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
El dashboard debe adaptarse correctamente a diferentes dispositivos y resoluciones de pantalla.

### Tipos de Dispositivo

#### Mobile (Smartphones)
- Sidebar oculto por defecto, se muestra como overlay
- Búsqueda adaptada al espacio disponible
- KPIs y módulos en disposición vertical
- Elementos interactivos con tamaño apropiado para touch

#### Tablet (Dispositivos medianos)
- Sidebar colapsable
- Elementos del header visibles y accesibles
- KPIs y módulos en layout adaptado (2-3 columnas)

#### Desktop (Monitores y laptops)
- Sidebar expandido por defecto
- Todos los elementos con espacio amplio
- KPIs en fila (3 columnas)
- Módulos en fila (adaptado al ancho disponible)

### Criterios de Aceptación
- [ ] Layout adaptado correctamente en mobile, tablet y desktop
- [ ] Sin scroll horizontal en ninguna resolución
- [ ] Elementos interactivos accesibles en dispositivos táctiles
- [ ] Texto legible en todas las resoluciones
- [ ] Navegación funcional con touch y mouse
- [ ] Probado en navegadores principales (Chrome, Firefox, Safari, Edge)
- [ ] Probado en dispositivos iOS y Android

---

## Resumen de Endpoints API - Home

| Endpoint | Método | Descripción | Caché |
|----------|--------|-------------|-------|
| `/api/dashboard/metrics` | GET | Obtener KPIs principales | 5 min |
| `/api/search?q={query}` | GET | Búsqueda global | No |
| `/api/notifications` | GET | Notificaciones del usuario | 30 seg |
| `/api/notifications/{id}/read` | PUT | Marcar notificación como leída | - |
| `/api/auth/me` | GET | Datos del usuario actual | Sesión |

---

## Mockups/Referencias Visuales

✅ Ver imagen adjunta: `dashboard_powerbi_reference.png`
- Referencia de Power BI actual
- Colores institucionales (verde)
- Layout general de cards
- Estructura del sidebar

---

**Notas Generales:**
- Todos los tiempos de carga deben ser < 2 segundos
- Animaciones suaves y no invasivas
- Accesibilidad WCAG 2.1 nivel AA mínimo
- Soporte de idioma español (futuro: multi-idioma)
- Logs de errores en consola para debugging

---

# 2. Diagnósticos

## RF-DIAG-001: Pantalla Principal de Diagnósticos

**Módulo:** Diagnósticos  
**Prioridad:** Alta  
**Complejidad:** Alta

### Descripción
Módulo que permite visualizar y analizar los diagnósticos realizados a transformadores, identificando los frentes de trabajo que fueron activados automáticamente según las reglas del sistema.

### Objetivo
Facilitar la visualización y análisis de diagnósticos de transformadores, mostrando claramente qué frentes se activaron y por qué razón.

---

## RF-DIAG-002: Alternancia de Vistas (Tabla / Cards)

**Módulo:** Diagnósticos  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
El sistema debe permitir al usuario alternar entre dos formatos de visualización de los diagnósticos: vista de tabla (tradicional) y vista de cards/tarjetas (moderna).

### Formatos de Visualización

#### Vista de Tabla
- Presentación tradicional en formato de tabla
- Todas las columnas visibles simultáneamente
- Orientada a usuarios experimentados con Power BI
- Ideal para análisis comparativo rápido

#### Vista de Cards/Tarjetas
- Presentación en formato de grid de tarjetas
- Información organizada por transformador
- Más visual e intuitiva
- Orientada a usuarios de nuevo ingreso

### Funcionalidad Requerida

#### Control de Alternancia
- Elemento de control visible (botón, toggle, selector) para cambiar entre vistas
- Indicación clara de la vista activa actual
- Cambio instantáneo entre vistas sin recargar datos
- Preferencia de vista persiste durante la sesión del usuario

#### Comportamiento
- Los mismos datos se muestran en ambas vistas
- Filtros aplicados se mantienen al cambiar de vista
- Ordenamiento se mantiene al cambiar de vista (si aplica)
- Paginación independiente por vista

### Criterios de Aceptación
- [ ] Control de alternancia visible y accesible
- [ ] Cambio entre vistas es inmediato (< 500ms)
- [ ] Datos idénticos en ambas vistas
- [ ] Filtros aplicados se mantienen al cambiar vista
- [ ] Preferencia de vista se guarda durante la sesión
- [ ] Indicación visual clara de la vista activa
- [ ] Responsive en ambas vistas

### Dependencias Técnicas
- **State management:** Guardar preferencia de vista en localStorage
- **Mismo endpoint API:** Ambas vistas consumen los mismos datos

---

## RF-DIAG-003: Datos a Mostrar por Diagnóstico

**Módulo:** Diagnósticos  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
Información que debe mostrarse por cada diagnóstico de transformador, tanto en vista de tabla como en vista de cards.

### Datos Principales Requeridos

#### Información del Transformador
- **Código/ID del transformador**
- **Nombre o identificación del trafo**
- **Ubicación** (dirección o coordenadas)
- **Estado actual**

#### Información del Diagnóstico
- **Fecha del diagnóstico**
- **Revisor** (persona que realizó el diagnóstico)
- **Estado del diagnóstico** (completado, pendiente, etc.)

#### Frentes Activados
- **Frente(s) de trabajo activado(s)**
  - Puede ser uno o múltiples frentes
  - Identificación clara de cada frente
- **Observación/Respaldo de activación**
  - Razón por la que se activó el frente
  - Justificación o evidencia
  - Datos específicos que dispararon la regla

#### Datos Adicionales (según referencia Power BI)
- Datos visibles en la referencia de Power BI proporcionada
- Métricas o indicadores relevantes
- Información de contexto del transformador

### Organización de Datos

#### En Vista de Tabla
- Cada fila = un diagnóstico
- Columnas ordenables
- Información condensada legible
- Posibilidad de expandir para ver más detalles

#### En Vista de Cards
- Cada card = un diagnóstico
- Información jerárquica (título, datos principales, detalle)
- Frentes activados destacados visualmente
- Observación/respaldo visible sin clic adicional

### Criterios de Aceptación
- [ ] Todos los datos principales visibles en ambas vistas
- [ ] Frentes activados claramente identificados
- [ ] Observación/respaldo accesible sin clicks adicionales
- [ ] Información del revisor visible
- [ ] Fechas formateadas apropiadamente
- [ ] Identificación clara del transformador
- [ ] Si hay múltiples frentes, todos son visibles

---

## RF-DIAG-004: Vista de Tabla - Funcionalidad

**Módulo:** Diagnósticos  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
Funcionalidades específicas de la vista de tabla de diagnósticos.

### Funcionalidades Requeridas

#### Ordenamiento
- Capacidad de ordenar por columnas principales
- Orden ascendente/descendente
- Indicación de columna ordenada actualmente

#### Paginación
- Navegación entre páginas de resultados
- Selector de cantidad de registros por página
- Indicador de posición actual y total

#### Selección de Registros
- Selección múltiple de diagnósticos
- Opción de seleccionar/deseleccionar todos
- Acciones en lote sobre registros seleccionados

#### Expansión de Información
- Acceso a información extendida sin cambiar de página
- Visualización de datos completos de frentes y observaciones

### Criterios de Aceptación
- [ ] Ordenamiento funcional en columnas principales
- [ ] Paginación operativa con controles de navegación
- [ ] Selector de registros por página funcional
- [ ] Acceso a información extendida disponible
- [ ] Selección múltiple funcional
- [ ] Funcional en diferentes dispositivos

### Dependencias Técnicas
- Virtualización para tablas con miles de registros

---

## RF-DIAG-005: Vista de Cards - Funcionalidad

**Módulo:** Diagnósticos  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
Funcionalidades específicas de la vista de cards/tarjetas de diagnósticos.

### Contenido por Card
- Identificación del transformador
- Datos principales del diagnóstico
- Frentes activados
- Observación/respaldo
- Información adicional (fecha, revisor)

### Funcionalidades Requeridas

#### Visualización
- Organización en grid adaptable al espacio disponible
- Información principal visible sin interacción adicional
- Frentes activados identificables

#### Interacción
- Acceso a detalle completo desde cada card
- Feedback visual en interacciones
- Acciones rápidas disponibles (ver detalle, exportar)

#### Paginación
- Navegación entre páginas de cards
- Selector de cantidad por página
- Indicador de posición

### Criterios de Aceptación
- [ ] Información principal visible sin clicks adicionales
- [ ] Frentes activados claramente identificables
- [ ] Observación accesible
- [ ] Navegación a detalle funcional
- [ ] Paginación operativa
- [ ] Adaptable a diferentes dispositivos

---

## RF-DIAG-006: Filtros y Búsqueda

**Módulo:** Diagnósticos  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
Herramientas de filtrado y búsqueda para localizar diagnósticos específicos.

### Filtros Requeridos

#### Filtros Básicos
- **Por fecha:**
  - Rango de fechas (desde - hasta)
  - Períodos predefinidos (hoy, última semana, último mes, etc.)
  
- **Por frente activado:**
  - Selector múltiple de frentes
  - Opción "Todos los frentes"
  - Filtrar por frentes específicos

- **Por revisor:**
  - Lista de revisores disponibles
  - Búsqueda por nombre de revisor

- **Por estado del diagnóstico:**
  - Completado, pendiente, en revisión, etc.

- **Por transformador:**
  - Búsqueda por código o nombre de transformador

#### Funcionalidad de Filtros
- Aplicación inmediata o con botón "Aplicar"
- Indicador visual de filtros activos
- Contador de resultados filtrados
- Opción "Limpiar filtros" para resetear

#### Búsqueda Rápida
- Campo de búsqueda general
- Busca en múltiples campos (trafo, revisor, observaciones)
- Resultados en tiempo real o con debounce

### Comportamiento
- Filtros se mantienen al cambiar de vista (tabla/cards)
- Filtros persisten durante la sesión (opcional)
- Combinación de múltiples filtros (AND lógico)

### Criterios de Aceptación
- [ ] Filtro por fecha funcional con selector de rango
- [ ] Filtro por frente con selección múltiple
- [ ] Filtro por revisor operativo
- [ ] Búsqueda rápida funcional en campos principales
- [ ] Indicador visual de filtros activos
- [ ] Botón limpiar filtros resetea todos los filtros
- [ ] Contador de resultados actualizado
- [ ] Filtros se mantienen al cambiar de vista

### Dependencias Técnicas
- **API endpoint:** `GET /api/diagnosticos?filters={...}`
- **Query params:** fecha_desde, fecha_hasta, frente, revisor, estado, search

---

## RF-DIAG-007: Detalle de Diagnóstico

**Módulo:** Diagnósticos  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
Vista detallada de un diagnóstico específico con toda la información completa.

### Información a Mostrar

#### Sección: Información del Transformador
- Código/ID completo
- Nombre y ubicación detallada
- Estado actual
- Historial de estados (opcional)
- Usuarios asociados al transformador

#### Sección: Información del Diagnóstico
- Fecha y hora del diagnóstico
- Revisor (nombre completo, ID)
- Duración de la revisión (si aplica)
- Estado del diagnóstico
- Observaciones generales

#### Sección: Frentes Activados
- Lista completa de frentes activados
- Por cada frente:
  - Nombre del frente
  - Razón de activación (regla que se disparó)
  - Observación/respaldo específico
  - Evidencias o datos que cumplieron la regla
  - Estado del frente (activo, cerrado, en proceso)

#### Sección: Evidencias (si aplica)
- Fotografías tomadas durante la revisión
- Documentos adjuntos
- Mediciones o datos técnicos

#### Sección: Acciones Ejecutadas
- Actividades realizadas durante la visita
- Actividades pendientes registradas

### Funcionalidad
- Navegación de regreso a listado principal
- Exportar detalle (PDF, Excel)
- Editar observaciones (si tiene permisos)
- Descargar evidencias

### Criterios de Aceptación
- [ ] Toda la información del diagnóstico visible
- [ ] Frentes activados con explicación clara
- [ ] Evidencias accesibles y visualizables
- [ ] Navegación de regreso funcional
- [ ] Exportación de detalle operativa
- [ ] Información organizada por secciones legibles

### Dependencias Técnicas
- **API endpoint:** `GET /api/diagnosticos/{id}`
- **Rutas:** `/diagnosticos/{id}`

---

## RF-DIAG-008: Exportación de Datos

**Módulo:** Diagnósticos  
**Prioridad:** Media  
**Complejidad:** Baja

### Descripción
Funcionalidad para exportar datos de diagnósticos en diferentes formatos.

### Funcionalidad Requerida

#### Formatos de Exportación
- **Excel (.xlsx):** Tabla completa con todos los campos
- **PDF:** Reporte formateado con diagnósticos seleccionados
- **CSV:** Datos en formato plano

#### Alcance de Exportación
- **Exportar vista actual:** Solo diagnósticos visibles (con filtros aplicados)
- **Exportar seleccionados:** Solo diagnósticos seleccionados en tabla
- **Exportar todo:** Todos los diagnósticos (con confirmación si son muchos)
- **Exportar detalle individual:** Desde vista de detalle

#### Contenido Exportado
- Todos los campos visibles
- Frentes activados
- Observaciones completas
- Metadatos (fecha de exportación, usuario que exporta, filtros aplicados)

### Criterios de Aceptación
- [ ] Exportación a Excel funcional
- [ ] Exportación a PDF con formato legible
- [ ] CSV con datos completos
- [ ] Opción de exportar vista actual o todo
- [ ] Indicador durante proceso de exportación
- [ ] Descarga automática del archivo generado
- [ ] Nombres de archivo descriptivos (fecha, tipo, etc.)

### Dependencias Técnicas
- **API endpoint:** `POST /api/diagnosticos/export`

---

## RF-DIAG-009: Indicadores y Estadísticas

**Módulo:** Diagnósticos  
**Prioridad:** Media  
**Complejidad:** Media

### Descripción
Visualización de métricas e indicadores clave sobre los diagnósticos.

### Métricas Requeridas

#### KPIs Principales
- **Total de diagnósticos** (en período actual)
- **Diagnósticos con frentes activados** (cantidad y porcentaje)
- **Frentes más activados** (top 5 o 10)
- **Revisores más activos** (cantidad de diagnósticos por revisor)

#### Visualizaciones
- **Gráfico de barras:** Frentes activados por tipo
- **Gráfico de línea:** Tendencia de diagnósticos en el tiempo
- **Gráfico circular:** Distribución de estados de diagnósticos
- **Mapa de calor:** Ubicación geográfica de diagnósticos (opcional)

### Funcionalidad
- Filtrable por mismo rango de fechas que listado
- Actualización automática al aplicar filtros
- Exportable como imagen o en reporte

### Criterios de Aceptación
- [ ] KPIs visibles y actualizados
- [ ] Gráficos cargados correctamente
- [ ] Filtros aplicados afectan las métricas
- [ ] Visualizaciones responsive
- [ ] Datos consistentes con el listado

### Dependencias Técnicas
- **API endpoint:** `GET /api/diagnosticos/stats?filters={...}`

---

## RF-DIAG-010: Comportamiento Responsive

**Módulo:** Diagnósticos  
**Prioridad:** Alta  
**Complejidad:** Media

### Descripción
Adaptación del módulo de diagnósticos a diferentes dispositivos.

### Adaptaciones Requeridas

#### Mobile
- Vista de cards preferida por defecto
- Filtros en panel expansible/colapsable
- Tabla con scroll horizontal si es necesario
- KPIs en disposición vertical

#### Tablet
- Ambas vistas funcionales
- Grid de cards adaptado (2-3 columnas)
- Filtros en sidebar o panel lateral
- Tabla con columnas priorizadas

#### Desktop
- Vista de tabla preferida por defecto (usuarios Power BI)
- Filtros en panel lateral permanente
- Grid de cards con 3-4 columnas
- Espacio óptimo para todas las funcionalidades

### Criterios de Aceptación
- [ ] Ambas vistas funcionales en todos los dispositivos
- [ ] Filtros accesibles en todas las resoluciones
- [ ] Navegación adaptada a touch y mouse
- [ ] No hay pérdida de funcionalidad en ningún dispositivo
- [ ] Preferencia de vista apropiada por defecto según dispositivo

---

## Resumen de Endpoints API - Diagnósticos

| Endpoint | Método | Descripción | Caché |
|----------|--------|-------------|-------|
| `/api/diagnosticos` | GET | Listado de diagnósticos con filtros | 2 min |
| `/api/diagnosticos/{id}` | GET | Detalle completo de un diagnóstico | 5 min |
| `/api/diagnosticos/stats` | GET | Estadísticas y métricas | 5 min |
| `/api/diagnosticos/export` | POST | Exportar diagnósticos | No |
| `/api/diagnosticos/frentes` | GET | Lista de frentes disponibles (para filtros) | 1 hora |
| `/api/diagnosticos/revisores` | GET | Lista de revisores (para filtros) | 1 hora |

---

## Tabla de Reglas de Activación de Frentes

**Nota:** La lógica de activación de frentes está basada en una tabla de reglas que relaciona:
- Condiciones del diagnóstico (datos reportados por el revisor)
- Frente(s) a activar
- Criterios/umbrales aplicables

Esta tabla debe ser:
- Configurable por administradores
- Auditable (log de cambios)
- Documentada en módulo de Configuración

---

_Continuación: Revisiones, SPARD, Nuevos Suministros (pendiente)_

