# Análisis de Base de Datos — Sistema TG-CRPE
**Fecha:** 18 de junio de 2026  
**Contexto:** Migración de Power BI a aplicativo web (NestJS + React)  
**Restricciones:** Solo lectura · Sin JOINs en DB · Lógica de negocio en backend · Sin modificar BD

---

## 1. Inventario de Tablas Oracle (`SAC.*`)

| # | Tabla | Columnas clave | Para qué sirve |
|---|-------|----------------|----------------|
| 1 | `SAC.REVISIONES` | `NUMERO_REVISION`, `CLIENTE_ID`, `TIPO`, `ESTADO`, `MOTIVO`, `OBSERVACION`, `REVISOR`, `RESPONSABLE`, `SOLICITANTE`, `FECHA_SOLICITUD`, `FECHA_REVISION`, `FECHA_SISTEMA`, `GLOSA`, `COMENTARIO`, `INGRESO`, `NUMERO_PROCESO` | **Tabla central** — órdenes de revisión y diagnóstico |
| 2 | `SAC.CLIENTES` | `CLIENTE_ID`, `CONSECUTIVO`, `ZONA`, `CICLO`, `DEPTO`, `MUNICIPIO`, `BARRIO`, `ESTADO_CLIENTE`, `CLASE_SERVICIO`, `TARIFA`, `DIRECCION`, `GPS_LATITUD`, `GPS_LONGITUD`, `NRO_MEDIDORES`, `CODIGO_SIE` | Info del cliente y su ubicación GPS |
| 3 | `SAC.CLI_TECNICO` | `CLIENTE_ID`, `TRANSFORMADOR_ID` | Relación cliente ↔ transformador |
| 4 | `SAC.TRANSFORMADORES` | `TRANSFORMADOR_ID`, `CODIGO_UBIC_TRANSFORMADOR`, `CIRCUITO`, `LATITUD`, `LONGITUD`, `MACROMEDIDOR_PRINCIPAL` | Datos del trafo y su GPS |
| 5 | `SAC.MUNICIPIOS` | `MUNICIPIO`, `DEPTO`, `DESCRIPCION` | Nombre del municipio |
| 6 | `SAC.MULTITABLA` | `TABLA`, `CODIGO_NUM`, `CODIGO_CAR`, `DESCRIPCION`, `VALOR_1`, `VALOR_2` | Catálogo maestro de múltiples dominios |
| 7 | `SAC.REV_NOTIFICACIONES` | `NUMERO_REVISION`, `NOTIFICACION_ID`, `ITEM_ID`, `LISTA_ID`, `DESCRIPCION`, `ITEM_ID_PADRE`, `LISTA_ID_PADRE` | Reporte del revisor — hallazgos del trafo |
| 8 | `SAC.CIRCUITOS` | `CIRCUITO`, `SUBESTACION` | Datos del circuito eléctrico |
| 9 | `SAC.MEDIDORES` | `CLIENTE_ID`, `ESTADO`, `TIPO_MEDIDOR`, `LOCALIZACION` | Medidor activo del cliente |
| 10 | `SAC.AFOROS` | `NUMERO_REVISION`, `CARGA`, `FACTOR_HORAS`, `CANTIDAD` | Carga energética por revisión |
| 11 | `SAC.CLI_FACTURACION` | `CLIENTE_ID`, `CONSECUTIVO`, `CONSUMO_ACTIVA` | Último consumo facturado |
| 12 | `SAC.CLI_LECTURAS` | `CLIENTE_ID`, `CONSECUTIVO`, `TIPO_LECTURA`, `CONSUMO_FACTURADO`, `PROMEDIO` | Histórico de lecturas |
| 13 | `SAC.V_MED_ACCIONES_IUD` | `NUMERO_PROCESO`, `NUMERO_REVISION`, `ACCION_MEDIDOR`, `NUMERO_MEDIDOR`, `MED_ACCION_ID` | Acciones sobre medidores (retiro / instalación) |

---

## 2. Dominios de la tabla `SAC.MULTITABLA`

> Esta tabla centraliza todos los catálogos del sistema. Se consulta una sola vez por sesión/caché y se cruza en memoria en el backend.

| Valor de `TABLA` | Clave de cruce | Campo de origen | Descripción del dominio |
|------------------|----------------|-----------------|------------------------|
| `REVISORES` | `CODIGO_NUM` = `R.REVISOR` | `VALOR_1`=cédula, `VALOR_2`=cód.contratista | Revisores de campo |
| `REV_ESTADO` | `CODIGO_CAR` = `R.ESTADO` | — | Estado de la revisión |
| `REV_TIPO` | `CODIGO_NUM` = `R.TIPO` | `CODIGO_CAR` vincula MOTIVO/OBSERVACION | Tipo de orden (9, 19, 36…) |
| `REV_MOTIVO` | `CODIGO_NUM` = `R.MOTIVO`, `CODIGO_CAR` = tipo | — | Motivo de generación de la orden |
| `REV_OBSERVACION` | `CODIGO_NUM` = `R.OBSERVACION`, `CODIGO_CAR` = tipo | — | Código de cierre / resultado |
| `REV_SOLICITA` | `CODIGO_NUM` = `R.SOLICITANTE` | — | Entidad que solicita la revisión |
| `REV_CONTRATISTA` | `CODIGO_NUM` = `REVISORES.VALOR_2` | — | Empresa contratista |
| `CLASE_SERVICIO` | `CODIGO_NUM` = `C.CLASE_SERVICIO` | — | Tipo de servicio del cliente |
| `TARIFAS` | `CODIGO_NUM` = `C.TARIFA` | — | Tarifa del cliente |
| `CLI_ESTADO` | `CODIGO_NUM` = `C.ESTADO_CLIENTE` | — | Estado del cliente |
| `BARRIOS` | `CODIGO_NUM` = `C.BARRIO`, `CODIGO_CAR` = `C.MUNICIPIO` | — | Nombre del barrio |
| `DEPTOS` | `CODIGO_NUM` = `C.DEPTO` | — | Nombre del departamento |
| `INS_SUBES` | `CODIGO_CAR` = `CIRCUITOS.SUBESTACION` | — | Nombre de la subestación |
| `TNTRV` | `CODIGO_CAR` = `RN.NOTIFICACION_ID` | — | Tipo de notificación del revisor |
| `ITERV` | `CODIGO_CAR` = `RN.ITEM_ID` | — | Descripción del ítem reportado |
| `REV_UBIELEM` | `CODIGO_CAR`=`'ME'`, `CODIGO_NUM`=`medidor.LOCALIZACION` | — | Ubicación física del medidor |
| `COD_SIE` | `CODIGO_CAR` = `C.CODIGO_SIE` | — | Actividad económica del cliente |

---

## 3. Consultas individuales por módulo

> **Principio:** Cada consulta toca **una sola tabla**. Los cruces se hacen en el backend con `Map<key, value>` (O(1)).  
> Los `IN (...)` se parten en **chunks de 900** para respetar el límite de Oracle.

---

### 3.1 Módulo Diagnósticos (TIPO = 36)

| ID | Consulta | Tabla | Filtros principales | Columnas requeridas |
|----|----------|-------|---------------------|---------------------|
| D-1 | Revisiones base | `SAC.REVISIONES` | `TIPO = 36`, rango `FECHA_SISTEMA` | `NUMERO_REVISION`, `CLIENTE_ID`, `ESTADO`, `MOTIVO`, `OBSERVACION`, `REVISOR`, `FECHA_SOLICITUD`, `FECHA_REVISION`, `FECHA_SISTEMA`, `GLOSA` |
| D-2 | Clientes | `SAC.CLIENTES` | `CLIENTE_ID IN (…)` | `ZONA`, `CICLO`, `DEPTO`, `MUNICIPIO`, `BARRIO`, `CLASE_SERVICIO`, `TARIFA`, `ESTADO_CLIENTE` |
| D-3 | Relación cliente-trafo | `SAC.CLI_TECNICO` | `CLIENTE_ID IN (…)` | `TRANSFORMADOR_ID` |
| D-4 | Transformadores | `SAC.TRANSFORMADORES` | `TRANSFORMADOR_ID IN (…)` | `CODIGO_UBIC_TRANSFORMADOR`, `CIRCUITO`, `LATITUD`, `LONGITUD` |
| D-5 | Municipios | `SAC.MUNICIPIOS` | `MUNICIPIO IN (…)` (o sin filtro, se cachea) | `DESCRIPCION` |
| D-6 | Circuitos | `SAC.CIRCUITOS` | `CIRCUITO IN (…)` | `SUBESTACION` |
| D-7 | Catálogos | `SAC.MULTITABLA` | `TABLA IN ('REVISORES','REV_ESTADO','REV_TIPO','REV_MOTIVO','REV_OBSERVACION','CLASE_SERVICIO','TARIFAS','CLI_ESTADO','BARRIOS','DEPTOS','INS_SUBES','REV_CONTRATISTA')` | `TABLA`, `CODIGO_NUM`, `CODIGO_CAR`, `DESCRIPCION`, `VALOR_1`, `VALOR_2` |
| D-8 | Notificaciones revisor | `SAC.REV_NOTIFICACIONES` | `NUMERO_REVISION IN (…)` | `NOTIFICACION_ID`, `ITEM_ID`, `LISTA_ID`, `DESCRIPCION`, `ITEM_ID_PADRE`, `LISTA_ID_PADRE` |
| D-9 | Descripciones notificaciones | `SAC.MULTITABLA` | `TABLA IN ('TNTRV','ITERV')` | `CODIGO_CAR`, `DESCRIPCION` |

---

### 3.2 Módulo Revisiones (TIPO IN (9, 19))

| ID | Consulta | Tabla | Filtros principales | Columnas requeridas |
|----|----------|-------|---------------------|---------------------|
| R-1 | Revisiones base | `SAC.REVISIONES` | `TIPO IN (9,19)`, rango fechas | `NUMERO_REVISION`, `CLIENTE_ID`, `ESTADO`, `MOTIVO`, `OBSERVACION`, `REVISOR`, `RESPONSABLE`, `NUMERO_PROCESO`, `FECHA_*`, `GLOSA` |
| R-2 | Clientes | `SAC.CLIENTES` | `CLIENTE_ID IN (…)` | Mismo que D-2 + `GPS_LATITUD`, `GPS_LONGITUD` |
| R-3 | Relación cliente-trafo | `SAC.CLI_TECNICO` | `CLIENTE_ID IN (…)` | `TRANSFORMADOR_ID` |
| R-4 | Transformadores | `SAC.TRANSFORMADORES` | `TRANSFORMADOR_ID IN (…)` | Mismo que D-4 + `LATITUD`, `LONGITUD` |
| R-5 | Municipios | `SAC.MUNICIPIOS` | `MUNICIPIO IN (…)` | `DESCRIPCION` |
| R-6 | Circuitos | `SAC.CIRCUITOS` | `CIRCUITO IN (…)` | `SUBESTACION` |
| R-7 | Catálogos | `SAC.MULTITABLA` | Mismo que D-7 | Mismas columnas |
| R-8 | Medidor activo | `SAC.MEDIDORES` | `CLIENTE_ID IN (…)`, `ESTADO = 'I'`, `TIPO_MEDIDOR NOT IN ('0','BR','2','B')` | `LOCALIZACION` |
| R-9 | Acciones medidor | `SAC.V_MED_ACCIONES_IUD` | `NUMERO_PROCESO IN (…)`, `ACCION_MEDIDOR IN ('R','I')` | `NUMERO_PROCESO`, `ACCION_MEDIDOR`, `NUMERO_MEDIDOR`, `MED_ACCION_ID` |
| R-10 | Aforo energético | `SAC.AFOROS` | `NUMERO_REVISION IN (…)` | `NUMERO_REVISION`, `CARGA`, `FACTOR_HORAS`, `CANTIDAD` |
| R-11 | Último consumo | `SAC.CLI_FACTURACION` | `CLIENTE_ID IN (…)`, `ROWNUM = 1` por cliente | `CONSUMO_ACTIVA` |
| R-12 | Promedio lecturas | `SAC.CLI_LECTURAS` | `CLIENTE_ID IN (…)`, `TIPO_LECTURA NOT IN ('U1','R1','S5','W1','V5')`, `CONSUMO_FACTURADO IS NOT NULL`, `ROWNUM = 1` | `PROMEDIO` |
| R-13 | Ubicación medidor (catálogo) | `SAC.MULTITABLA` | `TABLA = 'REV_UBIELEM'`, `CODIGO_CAR = 'ME'` | `CODIGO_NUM`, `DESCRIPCION` |
| R-14 | Actividad económica (catálogo) | `SAC.MULTITABLA` | `TABLA = 'COD_SIE'` | `CODIGO_CAR`, `DESCRIPCION` |

---

### 3.3 Módulo Asociaciones SPARD

| ID | Consulta | Tabla | Filtros | Columnas requeridas |
|----|----------|-------|---------|---------------------|
| A-1 | Notificaciones SPARD | `SAC.REV_NOTIFICACIONES` | `NUMERO_REVISION IN (…)` | Todos los campos — se filtra en backend por `NOTIFICACION_ID` = Asociar/Desasociar |
| A-2 | Clientes del trafo | `SAC.CLI_TECNICO` | `TRANSFORMADOR_ID = ?` | `CLIENTE_ID` |
| A-3 | GPS clientes | `SAC.CLIENTES` | `CLIENTE_ID IN (…)` | `GPS_LATITUD`, `GPS_LONGITUD`, `DIRECCION` |
| A-4 | GPS trafo | `SAC.TRANSFORMADORES` | `TRANSFORMADOR_ID = ?` | `LATITUD`, `LONGITUD`, `CODIGO_UBIC_TRANSFORMADOR` |

---

### 3.4 Módulo Nuevos Suministros

| ID | Consulta | Tabla | Filtros | Columnas requeridas |
|----|----------|-------|---------|---------------------|
| N-1 | Notificaciones NSU | `SAC.REV_NOTIFICACIONES` | `NUMERO_REVISION IN (…)` | Todos — se filtra en backend por reglas `NSU_01` a `NSU_06` |
| N-2 | Revisión contexto | `SAC.REVISIONES` | `TIPO = 36`, `ESTADO = 'F'` | `NUMERO_REVISION`, `CLIENTE_ID`, `FECHA_*` |
| N-3 | Datos trafo | `SAC.TRANSFORMADORES` | `TRANSFORMADOR_ID IN (…)` | `CODIGO_UBIC_TRANSFORMADOR` |

---

## 4. Reglas de negocio que viven en el Backend (no en la DB)

> Todo lo que en Power BI era una medida DAX o un `CASE WHEN` complejo en SQL se traslada a TypeScript en el backend.

### 4.1 Clasificación TIPO_RESULTADO

```typescript
function classifyTipoResultado(observacion: number): string {
  const ANOMALIA = [8,9,10,11,13,15,16,61,92,99,158,172,174,175,177,178,193,444,449,450,465,2];
  const FRAUDE   = [31,90,121,159,160,161,162,163,164,165,166,169,170,171,173,176,179,191,192,287,288,289,456,435];
  const NO_EJEC  = [12,27,53,77,85,107,108,109,150,185,417,418,421,424,427,428,430,433,434,435,436,437,438,443,290];
  if (ANOMALIA.includes(observacion)) return 'ANOMALIA';
  if (FRAUDE.includes(observacion))   return 'FRAUDE';
  if (NO_EJEC.includes(observacion))  return 'NO EJECUTADA';
  return 'NORMAL';
}
```

### 4.2 Clasificación PROGRAMA (circuito → grupo regulatorio)

Se implementa en backend con un `Map<circuito, {grupo, clase}>` y luego se combina con el `MOTIVO` para determinar la prioridad (P1…P10) y si aplica RI.

### 4.3 Reglas de Frentes (equivalente al DAX `Observaciones frentes txt`)

Las 33 reglas de la tabla `Condicionales Frentes` de Power BI están implementadas como el array `FRENTE_RULES[]` en `diagnosticos.service.ts`:

| ID Condición | Frente | DESC_NOTIFICACION | DESC_LISTA_ID | DESC_ITEM_ID |
|---|---|---|---|---|
| ASO_01 – ASO_06 | Asocia SPARD Usuarios | Asociar / Desasociar | Nodo, kWh/mes, Usuario, Transformador | Asocio / Desasocio |
| CON_01 – CON_02 | Control | Estado de los elementos | Suspendido con medidor / Cortado pero tiene servicio | Irregularidades |
| COO_01 | Coordinación | Usuarios a Normalizar | kWh/mes- Servicios provisionales | Servicios provisionales |
| GES_01 | Gestión Social | Estado Circuito | Orden público | Grupo 0 Acceso y transformador |
| MAC_01 – MAC_04 | Macromedidor | Estado Circuito | Cárcamos sellados/vulnerables, Colillas, L.D. caja bornera | Grupo 1 Puntos de conexión |
| NSU_01 – NSU_06 | Nuevos Suministros | Usuarios a Normalizar | kWh/mes Energía legalizada/no legalizada/por legalizar, Cantidad | — |
| RED_01 – RED_09 | Redes | Estado Circuito | Amerita remodelación, Empalmes, L.D. trenza, Red encerrada, etc. | Grupo 2 Red de distribución |
| REV_01 – REV_03 | Revisiones | Posibles Irregularidades | kWh a recuperar, Listado de cierres, Código Usuario | Irregularidad |

### 4.4 Cálculo Aforo (kWh)

```typescript
const kwh = aforos
  .filter(a => a.NUMERO_REVISION === revision)
  .reduce((sum, i) => sum + Math.round((i.CARGA ?? 0) * (i.FACTOR_HORAS ?? 0) * 30 * (i.CANTIDAD ?? 0) / 1000 * 100) / 100, 0);
```

### 4.5 Conteo cierre órdenes (equivalente DAX `Recuento cierre Ordenes`)

```typescript
const resumen = ordenes.reduce((acc, o) => {
  acc[o.TIPO_RESULTADO] = (acc[o.TIPO_RESULTADO] ?? 0) + 1;
  return acc;
}, {} as Record<string, number>);
// { NORMAL: 120, ANOMALIA: 45, FRAUDE: 12, 'NO EJECUTADA': 8 }
```

---

## 5. Flujo de procesamiento en el Backend

```
Petición frontend (filtros: fechaDesde, fechaHasta, trafo, regional, circuito...)
        │
        ▼
[Paso 1] SAC.REVISIONES  ← filtro por TIPO + FECHA_SISTEMA + filtros adicionales
         → Retorna: NUMERO_REVISION[], CLIENTE_ID[]
        │
        ▼
[Paso 2] En paralelo (Promise.all):
    ├── SAC.CLIENTES        WHERE CLIENTE_ID IN (chunk 900)
    ├── SAC.CLI_TECNICO     WHERE CLIENTE_ID IN (chunk 900)
    └── SAC.MULTITABLA      WHERE TABLA IN ('REVISORES', 'REV_ESTADO', ...)  ← cacheable
        │
        ▼
[Paso 3] Backend extrae TRANSFORMADOR_ID[] de CLI_TECNICO
    └── SAC.TRANSFORMADORES WHERE TRANSFORMADOR_ID IN (chunk 900)
        │
        ▼
[Paso 4] Backend extrae CIRCUITO[], MUNICIPIO[] de los datos anteriores
    ├── SAC.MUNICIPIOS      WHERE MUNICIPIO IN (...)           ← cacheable
    ├── SAC.CIRCUITOS       WHERE CIRCUITO IN (...)            ← cacheable
    └── SAC.REV_NOTIFICACIONES WHERE NUMERO_REVISION IN (chunk 900)
        │
        ▼
[Paso 5] Backend construye Maps en memoria:
    Map<CLIENTE_ID   → ClienteRow>
    Map<TRAFO_ID     → TransformadorRow>
    Map<MUNICIPIO    → string>         ← descripción
    Map<CIRCUITO     → string>         ← subestación
    Map<key_multitabla → string>       ← descripciones catálogos
        │
        ▼
[Paso 6] Backend ensambla cada revisión:
    revisions.map(r => ({
      ...r,
      cliente:    clienteMap.get(r.CLIENTE_ID),
      trafo:      trafoMap.get(cliTecnicoMap.get(r.CLIENTE_ID)),
      municipio:  municipioMap.get(cliente.MUNICIPIO),
      motivo:     multitabla('REV_MOTIVO', r.MOTIVO),
      tipoResultado: classifyTipoResultado(r.OBSERVACION),
      frentes:    calcularFrentes(notificacionesByRevision.get(r.NUMERO_REVISION))
    }))
        │
        ▼
[Paso 7] Paginación, filtros adicionales en memoria y respuesta al frontend
```

---

## 6. Buenas prácticas para no sobrecargar la BD

| Práctica | Descripción |
|----------|-------------|
| **Filtro inicial obligatorio** | Siempre filtrar `FECHA_SISTEMA` en `SAC.REVISIONES` antes de cualquier otra operación. Es el cuello de botella principal. |
| **Chunks de 900** | Las cláusulas `IN (...)` de Oracle tienen límite de 1000 elementos. Usar chunks de 900 con lógica `OR` entre grupos si supera ese límite. |
| **Caché en catálogos estáticos** | `MULTITABLA`, `MUNICIPIOS`, `CIRCUITOS` cambian muy poco — cachear con `CACHE_MANAGER` (TTL: 1 hora mínimo). |
| **Solo columnas necesarias** | Nunca usar `SELECT *`. Especificar solo las columnas que el frontend va a consumir. |
| **`ROWNUM = 1` en sub-datos** | Para `CLI_FACTURACION` y `CLI_LECTURAS`, siempre limitar a 1 fila por cliente. |
| **`FETCH FIRST n ROWS`** | Paginación en la query de `REVISIONES` para no traer miles de filas de golpe. |
| **`Promise.all` para paralelos** | Las queries de paso 2 son independientes — ejecutarlas en paralelo reduce el tiempo de respuesta. |
| **Sin lógica compleja en SQL** | Toda clasificación (`TIPO_RESULTADO`, `PROGRAMA`, `FRENTES`) se calcula en TypeScript, no en la query. |

---

## 7. Requinte / Pérdidas de Energía

### ¿Qué es?

El **requinte** (o **pérdidas**) es la diferencia entre la energía que **entra al transformador** (medida por el macromedidor) y la energía que los usuarios **efectivamente pagan** (suma de consumos facturados). A mayor diferencia, mayor pérdida — indica fraude, hurto o problemas técnicos en el circuito.

$$\text{Pérdidas (kWh)} = \text{kWh Macromedidor} - \sum \text{kWh Usuarios}$$

$$\text{\% Pérdidas} = \frac{\text{Pérdidas (kWh)}}{\text{kWh Macromedidor}} \times 100$$

---

### Estado actual en el sistema (jun 2026)

El cálculo de **Requinte** (kWh entrada − kWh facturados) está **implementado y operativo** en `calcPerdidasKpis()` dentro de `diagnosticos.service.ts`. Los campos que el frontend ya muestra son:

| Campo | Fuente | Estado |
|---|---|---|
| kWh Entrada (macro) | `SAC.CLI_FACTURACION` (macromedidor) | ✅ Activo |
| kWh Facturados | `SAC.CLI_FACTURACION` (usuarios normales) | ✅ Activo |
| kWh Estimado Aforo | `SAC.AFOROS` | ✅ Activo |
| % Pérdidas | Calculado en backend | ✅ Activo |
| Requinte | = kWh Entrada − kWh Facturados | ✅ Activo |
| Fecha Ejecución | `MAX(FECHA_SISTEMA)` del filtro activo | ✅ Activo |
| Pérdidas actuales | HANA | ⏳ N/D — gancho `getPerdidasActualesFromHana()` |
| E. Operativa | HANA | ⏳ N/D |
| E. Administrada | HANA | ⏳ N/D |
| E. Identificada | HANA | ⏳ N/D |

El frente **"Pérdidas"** sigue pendiente de parametrización (el umbral `% pérdidas > X%` debe ser definido con el equipo operativo).

---

### El macromedidor — clave del cálculo

El macromedidor es un **cliente especial** con `CLASE_SERVICIO = '9'` asociado al mismo transformador. Se puede obtener de dos formas:

```sql
-- Forma 1: campo directo en TRANSFORMADORES
SELECT MACROMEDIDOR_PRINCIPAL
FROM SAC.TRANSFORMADORES
WHERE TRANSFORMADOR_ID = :trafoId

-- Forma 2: buscarlo como cliente de clase 9 en el mismo trafo
-- (usado en reportes_consultas.sql original de Power BI)
SELECT MAX(C2.CLIENTE_ID) AS MACRO
FROM SAC.CLIENTES C2, SAC.CLI_TECNICO L2
WHERE C2.CLASE_SERVICIO = '9'
  AND C2.CLIENTE_ID = L2.CLIENTE_ID
  AND L2.TRANSFORMADOR_ID = :trafoId
```

---

### Tablas involucradas

No se necesitan tablas nuevas. Todo el cálculo usa tablas ya inventariadas:

| Dato | Tabla | Columna | Descripción |
|------|-------|---------|-------------|
| ID del macromedidor | `SAC.TRANSFORMADORES` | `MACROMEDIDOR_PRINCIPAL` | Cliente especial del trafo |
| Consumo del macro (entrada kWh) | `SAC.CLI_FACTURACION` | `CONSUMO_ACTIVA` donde `CLIENTE_ID = MACRO` | Energía que entra al trafo |
| Consumo de usuarios (salida kWh) | `SAC.CLI_FACTURACION` | `SUM(CONSUMO_ACTIVA)` de todos los clientes del trafo | Energía registrada/facturada |
| Promedio histórico del macro | `SAC.CLI_LECTURAS` | `PROMEDIO` donde `CLIENTE_ID = MACRO` | Tendencia / baseline histórico |
| Estimado por aforo (inspección) | `SAC.AFOROS` | `CARGA × FACTOR_HORAS × 30 × CANTIDAD / 1000` | kWh estimados en campo |
| Clientes del trafo | `SAC.CLI_TECNICO` | `CLIENTE_ID` donde `TRANSFORMADOR_ID = :trafoId` | Para sumar sus consumos |
| Separar macro vs usuarios | `SAC.CLIENTES` | `CLASE_SERVICIO = '9'` → macro; resto → usuarios | Identificar quién es quién |

---

### Flujo de cálculo en el Backend (sin JOINs)

```
[Paso 1] Obtener ID del macromedidor
  SAC.TRANSFORMADORES WHERE TRANSFORMADOR_ID = :trafoId
  → campo MACROMEDIDOR_PRINCIPAL

[Paso 2] Obtener todos los clientes del trafo
  SAC.CLI_TECNICO WHERE TRANSFORMADOR_ID = :trafoId
  → lista de CLIENTE_ID[]

[Paso 3] Obtener clase de servicio de cada cliente
  SAC.CLIENTES WHERE CLIENTE_ID IN (chunk 900)
  → separar: macros (CLASE_SERVICIO = '9') vs usuarios normales

[Paso 4] En paralelo (Promise.all):
  ├── SAC.CLI_FACTURACION WHERE CLIENTE_ID = MACRO AND ROWNUM = 1
  │   → kWh_entrada (consumo del macromedidor)
  └── SAC.CLI_FACTURACION WHERE CLIENTE_ID IN (usuarios_normales, chunk 900)
      → suma en backend = kWh_facturados

[Paso 5] Backend calcula:
  const perdidas_kwh   = kWh_entrada - kWh_facturados;
  const porcentaje     = (perdidas_kwh / kWh_entrada) * 100;
  const requinte       = perdidas_kwh;  // término operativo en campo
```

---

### Regla sugerida para el Frente "Pérdidas" (pendiente de parametrizar)

| ID | Frente | Condición trigger | Umbral |
|----|--------|-------------------|--------|
| `PER_01` | 📉 Pérdidas | `% pérdidas > X%` (macro vs suma usuarios) | **A definir con operativo** |
| `PER_02` | 📉 Pérdidas | Aforo (`SAC.AFOROS`) vs consumo facturado supera umbral | **A definir con operativo** |

---

## 8. Integración SAP HANA (pendiente)

### Contexto

En Power BI la fuente `Resultados` leía el archivo `Perdidas_Hana.xlsx` de un recurso de red corporativo. Ese archivo es un export manual de SAP HANA con el balance histórico de pérdidas por trafo y período. El sistema web no debe leer ese Excel; debe conectarse directamente a HANA.

### Campos que proviene de HANA

| Campo backend | Campo en la UI | Descripción |
|---|---|---|
| `perdidasActuales` | Pérdidas actuales | Diferencia histórica validada de pérdidas reales |
| `energiaOperativa` | E. Ope. | Energía recuperada por frente operativo (campo) |
| `energiaAdministrada` | E. Adm. | Energía gestionada administrativamente |
| `energiaIdentificada` | E. Iden. | Energía identificada como pérdida no técnica |

### Pasos para conectar (cuando se tenga acceso)

1. Instalar driver: `npm install @sap/hana-client` en `backend/`.
2. Crear `backend/src/database/hana.service.ts`:
   ```typescript
   @Injectable()
   export class HanaService {
     private pool: any;
     async onModuleInit() {
       const hana = await import('@sap/hana-client');
       this.pool = hana.createConnection();
       await this.pool.connect({
         host: process.env.HANA_HOST,
         port: parseInt(process.env.HANA_PORT || '443'),
         uid:  process.env.HANA_USER,
         pwd:  process.env.HANA_PASSWORD,
       });
     }
     async executeQuery<T>(sql: string, params?: any[]): Promise<T[]> {
       return new Promise((resolve, reject) => {
         this.pool.exec(sql, params, (err: any, rows: T[]) => {
           if (err) reject(err);
           else resolve(rows);
         });
       });
     }
   }
   ```
3. Registrar `HanaService` en `DiagnosticosModule`.
4. Inyectar y completar `getPerdidasActualesFromHana()` en `diagnosticos.service.ts`:
   ```typescript
   private async getPerdidasActualesFromHana(trafoId?: string, periodo?: string): Promise<number | null> {
     // TODO: ajustar query al esquema real de HANA
     const rows = await this.hanaService.executeQuery<{ PERDIDAS: number }>(
       `SELECT PERDIDAS FROM CRPE.VW_PERDIDAS_TRAFO WHERE TRAFO = ? AND PERIODO = ?`,
       [trafoId, periodo]
     );
     return rows[0]?.PERDIDAS ?? null;
   }
   ```
5. Agregar los 4 campos al tipo de retorno de `getStats()` y poblarlos desde HANA.
6. Actualizar el frontend para mostrar los valores en la tablita de resumen energético.

### Variables de entorno requeridas (agregar a `.env`)

```env
HANA_HOST=your-hana-host.example.com
HANA_PORT=443
HANA_USER=CRPE_USER
HANA_PASSWORD=secret
```

---

## 9. Resumen de equivalencias Power BI → Aplicativo Web

| Elemento Power BI | Equivalente en Aplicativo |
|-------------------|--------------------------|
| Dataset `RCP_DIAGNOSTICOS` | Resultado del Paso 6 para TIPO=36 |
| Dataset `Ordenes2` / `RCP_REVISIONES` | Resultado del Paso 6 para TIPO IN (9,19) |
| Dataset `RCP_NOTIF` | `SAC.REV_NOTIFICACIONES` enriquecido con MULTITABLA TNTRV/ITERV |
| Tabla `Condicionales Frentes` | `FRENTE_RULES[]` en `diagnosticos.service.ts` |
| Medida DAX `Recuento cierre Ordenes` | `countBy(ordenes, 'TIPO_RESULTADO')` en backend |
| Medida DAX `Observaciones frentes txt` | `buildFrenteObservaciones(reportes, frente, trafo)` en backend |
| Filtros de slicer (fecha, trafo, regional…) | Query params → `DiagnosticoFilters` / `RevisionesFilters` TypeScript types |
| Páginas/pestañas del reporte | Rutas del frontend: `/diagnosticos`, `/revisiones`, `/spard`, `/suministros` |
| Mapa Power BI con GPS | Componente de mapa en React con coordenadas de `CLIENTES` y `TRANSFORMADORES` |
| CROSSJOIN + FILTER DAX | `filter()` + `Array.find()` en TypeScript sobre los Maps construidos |
