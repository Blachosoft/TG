# Arquitectura y Próximos Pasos de Desarrollo

**Última actualización:** 18 de junio de 2026  
**Estado general:** En producción parcial — Oracle SAC operativo · Integración HANA pendiente

---

## Arquitectura del Sistema

```
┌─────────────────────────────────────────────────────────┐
│                     FRONTEND                            │
│   React 18 + TypeScript + Vite + Tailwind CSS          │
│                                                         │
│   ✅ Login / autenticación básica                       │
│   ✅ Dashboard general                                  │
│   ✅ Módulo Diagnósticos (tabla, cards, mapa Leaflet)  │
│   ✅ Módulo Revisiones (mapa de usuarios/trafos)       │
│   ✅ Módulo Asociaciones SPARD                         │
│   ✅ Módulo Nuevos Suministros                         │
│   ✅ Exportar a Excel (XLSX)                           │
└────────────────┬────────────────────────────────────────┘
                 │ HTTP/REST  (axios + @tanstack/react-query)
┌────────────────┴────────────────────────────────────────┐
│                     BACKEND                             │
│              NestJS + Node.js 20                        │
│                                                         │
│  API REST documentada con Swagger (/api/docs)          │
│                                                         │
│  Módulos de negocio implementados:                     │
│    ✅ DiagnosticosModule   — TIPO 36                   │
│    ✅ RevisionesModule     — TIPO 9 / 19               │
│    ✅ AsociacionesModule   — SPARD                     │
│    ✅ SuministrosModule    — Nuevos suministros        │
│    ✅ OrdenesModule        — Órdenes consolidadas      │
│                                                         │
│  Cache Layer (Redis)                                   │
│    ✅ TTL por endpoint, caché de queries pesadas        │
│    ✅ Invalidación por key prefijada por versión        │
│                                                         │
│  Database Layer                                        │
│    ✅ OracleService — pool node-oracledb               │
│    ✅ Sin JOINs en DB — toda lógica relacional en RAM  │
│    ✅ IN-chunks de 900 elementos (límite Oracle)       │
│    ⏳ HanaService — placeholder listo, sin conexión    │
└──────────┬─────────────────────┬───────────────────────┘
           │ node-oracledb        │ (futuro) hana-client
┌──────────┴──────────┐ ┌────────┴──────────────────────┐
│   ORACLE (SAC)      │ │   SAP HANA                    │
│   Solo lectura      │ │   Pendiente credenciales       │
│   Millones de       │ │   Datos de pérdidas reales:   │
│   registros         │ │   - Pérdidas actuales          │
│   Trafos, clientes, │ │   - E. Operativa               │
│   revisiones,       │ │   - E. Administrada            │
│   facturación,      │ │   - E. Identificada            │
│   aforos…           │ │   (antes: Excel Hana en red)  │
└─────────────────────┘ └───────────────────────────────┘
```

---

## Flujo de Datos

### Consulta típica con caché

```
Usuario → Frontend → Backend API
                        ↓
                    ¿En caché Redis?
                        ├─ Sí ─────────────────────────── → Respuesta
                        └─ No → Oracle SAC
                                  ├─ Query simple tabla 1
                                  ├─ Query simple tabla 2  (IN-chunks)
                                  ├─ Combinar en memoria (Map O(1))
                                  └─ Guardar en Redis → Respuesta
```

### Proceso de diagnóstico (flujo real)

```
1. Revisor carga revisión en Oracle (TIPO=36)
2. Backend: getStats() consulta REVISIONES + CLI_TECNICO + TRANSFORMADORES + CLI_FACTURACION
3. Backend aplica reglas FRENTE_RULES (tabla hardcoded) → frentes activados
4. Frontend: muestra KPIs (trafos, órdenes, recuento, fecha ejecución, kWh)
             + tablita resumen energético
             + mapa Leaflet con usuarios clasificados (fraude / anomalía / normal)
5. HANA (cuando esté disponible): getPerdidasActualesFromHana() → pérdidas actuales reales
```

---

## Estado de Implementación

### Lo que está funcionando (Oracle SAC)
| Funcionalidad | Estado |
|---|---|
| Listado y paginación de diagnósticos (TIPO=36) | ✅ |
| Filtros: trafo, regional, frente, resultado, estado, fechas | ✅ |
| Frentes activados por reglas (FRENTE_RULES) | ✅ |
| KPIs: trafos, total órdenes, recuento cierre (normal/fraude/anomalía/no ejecutada) | ✅ |
| KPIs energéticos: kWh entrada (macro), kWh facturados, kWh estimado aforo, % pérdidas | ✅ |
| Fecha de ejecución (última FECHA_SISTEMA del filtro) | ✅ |
| Requinte (= kWh entrada − kWh facturados) | ✅ |
| Mapa de trafos y usuarios con conexiones (Leaflet) | ✅ |
| Exportación a Excel | ✅ |
| Listado de revisiones (TIPO 9/19) con mapa | ✅ |
| Módulo Asociaciones SPARD | ✅ |
| Módulo Nuevos Suministros | ✅ |
| Caché Redis por endpoint y filtro | ✅ |

### Pendiente — requiere SAP HANA
| Campo | Descripción | Gancho en código |
|---|---|---|
| `perdidasActuales` | Pérdidas reales del período (diferencia histórica) | `getPerdidasActualesFromHana()` en `diagnosticos.service.ts` |
| `energiaOperativa` | Energía recuperada por frente operativo | Añadir al return de `calcPerdidasKpis()` |
| `energiaAdministrada` | Energía gestionada administrativamente | Añadir al return de `calcPerdidasKpis()` |
| `energiaIdentificada` | Energía identificada como pérdida no técnica | Añadir al return de `calcPerdidasKpis()` |

---

## Próximos Pasos Priorizados

### Prioridad 1 — Integración HANA (en cuanto se tenga acceso)
1. Crear `backend/src/database/hana.service.ts` con pool `@sap/hana-client`
2. Completar `getPerdidasActualesFromHana()` en `diagnosticos.service.ts`
3. Agregar `energiaOperativa`, `energiaAdministrada`, `energiaIdentificada` al tipo de stats
4. Actualizar frontend para leer y mostrar esos campos en la tablita de resumen energético
5. Eliminar los `0` y `N/D` que actualmente representan esos valores

### Prioridad 2 — Mejoras UX/UI
- [ ] Gráficos de evolución temporal (Recharts)
- [ ] Virtualización de tabla para grandes datasets
- [ ] Notificaciones del sistema en el header
- [ ] Barra de búsqueda global
- [ ] Responsive completo en mobile

### Prioridad 3 — Autenticación y roles
- [ ] Login integrado con directorio corporativo (LDAP/AD)
- [ ] Roles: Administrador / Analista / Revisor (solo lectura)
- [ ] Guards NestJS por rol en endpoints
- [ ] Persistencia de sesión con JWT

### Prioridad 4 — Optimizaciones
- [ ] Ajustar TTL de caché por volumen de datos
- [ ] Índices Oracle (si se obtienen permisos DBA)
- [ ] Exportación PDF de diagnósticos individuales
- [ ] Implementar colas con Bull para procesos pesados
- [ ] Compresión de respuestas HTTP
- [ ] Lazy loading de componentes

### Fase 6: Características Avanzadas
- [ ] Autenticación y autorización de usuarios
- [ ] Roles y permisos
- [ ] Auditoría de acciones
- [ ] Notificaciones en tiempo real
- [ ] Exportación de datos (Excel, PDF, CSV)
- [ ] Dashboard personalizable por usuario

### Fase 7: Testing y Calidad
- [ ] Tests unitarios (Backend)
- [ ] Tests de integración
- [ ] Tests E2E (Frontend)
- [ ] Performance testing
- [ ] Security auditing
- [ ] Code coverage > 80%

### Fase 8: Deployment y DevOps
- [ ] CI/CD con GitHub Actions o similar
- [ ] Configuración de ambientes (dev, staging, prod)
- [ ] Monitoreo con Prometheus/Grafana
- [ ] Logging estructurado
- [ ] Backup automático de Redis
- [ ] Health checks y auto-recovery

---

## 🔑 Puntos Críticos a Implementar

### 1. Tabla de Reglas de Frentes
**Ubicación:** `backend/src/modules/diagnosticos/diagnosticos.service.ts`

```typescript
// TODO: Implementar lógica completa
async analizarFrente(id: string) {
  const diagnostico = await this.findOne(id);
  
  // Ejemplo de reglas a implementar:
  const reglas = [
    {
      condicion: diagnostico.VOLTAJE < 110,
      frente: 'MANTENIMIENTO_ELECTRICO',
      prioridad: 'ALTA'
    },
    {
      condicion: diagnostico.FRAUDES_DETECTADOS > 0,
      frente: 'INVESTIGACION_FRAUDES',
      prioridad: 'CRITICA'
    },
    // ... más reglas según tu negocio
  ];
  
  // Evaluar reglas y retornar frentes a abrir
}
```

### 2. Integración de Mapas
**Ubicación:** `frontend/src/pages/Revisiones.tsx`

```typescript
// TODO: Implementar Leaflet
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';

function MapaRevisiones({ trafo, usuarios }) {
  return (
    <MapContainer center={[trafo.lat, trafo.lng]} zoom={15}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Marker position={[trafo.lat, trafo.lng]}>
        <Popup>Transformador {trafo.id}</Popup>
      </Marker>
      {usuarios.map(u => (
        <Marker key={u.id} position={[u.lat, u.lng]} />
      ))}
    </MapContainer>
  );
}
```

### 3. Gráficos Estadísticos
**Ubicación:** `frontend/src/pages/Dashboard.tsx`

```typescript
// TODO: Implementar Recharts
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';

function GraficoDiagnosticos({ data }) {
  return (
    <LineChart width={500} height={300} data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="mes" />
      <YAxis />
      <Tooltip />
      <Line type="monotone" dataKey="diagnosticos" stroke="#0ea5e9" />
    </LineChart>
  );
}
```

### 4. Virtualización de Tablas
**Ubicación:** Frontend - componente de tabla

```typescript
// TODO: Implementar para grandes datasets
import { useVirtualizer } from '@tanstack/react-virtual';

function TablaDiagnosticos({ data }) {
  const parentRef = useRef();
  
  const rowVirtualizer = useVirtualizer({
    count: data.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 50,
  });
  
  // Renderizar solo filas visibles
}
```

---

## 📊 Esquema de Base de Datos Esperado

**Nota:** Estas son las tablas/vistas que el sistema espera. Adapta según tu esquema real.

### Tablas Principales

```sql
-- Transformadores
TRAFOS (
  ID_TRAFO,
  CODIGO,
  UBICACION,
  LATITUD,
  LONGITUD,
  ESTADO
)

-- Diagnósticos
DIAGNOSTICOS (
  ID_DIAGNOSTICO,
  ID_TRAFO,
  FECHA_REVISION,
  ESTADO,
  OBSERVACIONES,
  DETALLES
)

-- Usuarios/Clientes
USUARIOS (
  ID_USUARIO,
  ID_TRAFO,
  NOMBRE,
  DIRECCION,
  LATITUD,
  LONGITUD,
  ESTADO
)

-- Fraudes
FRAUDES (
  ID_FRAUDE,
  ID_USUARIO,
  TIPO_FRAUDE,
  FECHA_DETECCION,
  DESCRIPCION
)

-- Anomalías
ANOMALIAS (
  ID_ANOMALIA,
  ID_USUARIO,
  TIPO_ANOMALIA,
  FECHA_DETECCION,
  DESCRIPCION
)

-- Nuevos Suministros
NUEVOS_SUMINISTROS (
  ID_SUMINISTRO,
  ID_TRAFO,
  NOMBRE_PERSONA,
  DIRECCION,
  LATITUD,
  LONGITUD,
  ESTADO, -- LEGALIZADO, POR_LEGALIZAR, NO_LEGALIZADO
  FECHA_DETECCION,
  FECHA_LEGALIZACION
)
```

---

## 🛠️ Herramientas de Desarrollo

### Recomendadas para este proyecto:

1. **VS Code Extensions:**
   - ESLint
   - Prettier
   - Thunder Client (testing API)
   - Docker
   - Oracle Developer Tools

2. **Database Tools:**
   - DBeaver (para explorar Oracle)
   - SQL Developer
   - Oracle SQL Plus

3. **API Testing:**
   - Swagger UI (incluido en `/api/docs`)
   - Postman
   - Thunder Client

4. **Monitoreo (futuro):**
   - Redis Commander (UI para Redis)
   - NestJS Logger
   - PM2 (para producción)

---

## 📈 Métricas de Éxito

### Performance
- [ ] Consultas < 500ms (con caché)
- [ ] Consultas < 2s (sin caché)
- [ ] TTI (Time to Interactive) < 3s
- [ ] Cache hit rate > 80%

### Calidad
- [ ] Code coverage > 80%
- [ ] 0 vulnerabilidades críticas
- [ ] Lighthouse score > 90

### Funcionalidad
- [ ] Todos los módulos funcionales
- [ ] 10 usuarios concurrentes sin degradación
- [ ] Manejo correcto de millones de registros

---

## 🎯 Checklist de Implementación

### Inmediato (esta semana)
- [ ] Configurar credenciales Oracle en `.env`
- [ ] Probar conexión a base de datos
- [ ] Explorar esquema real de Oracle
- [ ] Actualizar primera consulta SQL de ejemplo

### Corto plazo (2-4 semanas)
- [ ] Adaptar todas las consultas SQL
- [ ] Implementar lógica de frentes
- [ ] Agregar mapas interactivos
- [ ] Implementar gráficos estadísticos

### Mediano plazo (1-2 meses)
- [ ] Authentication & Authorization
- [ ] Exportación de reportes
- [ ] Optimización de rendimiento
- [ ] Tests unitarios e integración

### Largo plazo (3+ meses)
- [ ] Características avanzadas
- [ ] Monitoreo y observabilidad
- [ ] CI/CD completo
- [ ] Documentación de usuario final

---

## 💡 Consejos

1. **Empieza por un módulo:** Enfócate en Diagnósticos primero
2. **Itera rápido:** Implementa features básicas antes de optimizar
3. **Usa Swagger:** Documenta tu API mientras la desarrollas
4. **Git commits frecuentes:** Pequeños cambios, commits frecuentes
5. **Consulta el README:** Toda la documentación está disponible

---

## 📞 Soporte

Para dudas o problemas:
1. Revisa el [README.md](README.md) completo
2. Consulta la [Guía de Inicio Rápido](INICIO_RAPIDO.md)
3. Revisa los logs: `docker-compose logs -f`
4. Verifica la documentación de la API: http://localhost:3000/api/docs

---

**¡El proyecto está listo para comenzar el desarrollo! 🚀**
