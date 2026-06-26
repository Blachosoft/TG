# Descripción funcional — Sistema de diagnósticos y revisiones de dispositivos

**Última actualización:** 18 jun 2026

---

## 1. Contexto y propósito

El software reemplaza los reportes de Power BI (`VISUALIZADOR_TG_1`) que se usaban para analizar diagnósticos y revisiones en campo de **transformadores ("Trafos")**. El objetivo es registrar, consolidar y analizar lo hallado durante las visitas para decidir acciones posteriores (apertura de frentes, seguimientos, regularizaciones).

El sistema consulta **Oracle SAC** en modo solo lectura. No ejecuta JOINs en la base de datos; toda la lógica relacional se resuelve en memoria en el backend (NestJS).

> **SAP HANA** es la fuente de datos históricos de pérdidas y energía clasificada. Aún no está conectada; los campos que dependen de ella muestran `N/D` hasta que se habilite el acceso.

---

## 2. Actores y conceptos clave

- **Revisor**: persona que inspecciona un Trafo en campo y registra hallazgos en Oracle.
- **Trafo (Transformador)**: activo priorizado para revisión. Se identifica por `CODIGO_UBIC_TRANSFORMADOR`.
- **Usuario asociado al Trafo**: cliente/servicio vinculado al Trafo vía `SAC.CLI_TECNICO`.
- **Diagnóstico**: revisión de TIPO 36. Contiene resultado, frentes activados y observaciones del revisor.
- **Revisión**: inspección de TIPO 9 o 19. Incluye análisis usuario por usuario (fraude / anomalía).
- **Frentes**: líneas de trabajo especializadas que se activan según las reglas `FRENTE_RULES` del backend.
- **Macromedidor**: cliente especial (`CLASE_SERVICIO = 9` o campo `MACROMEDIDOR_PRINCIPAL` en Transformadores). Mide la energía total que entra al circuito.
- **Requinte**: diferencia entre kWh entrada (macro) y kWh facturados a usuarios. Representa las pérdidas detectables desde Oracle.
- **Pérdidas actuales** *(pendiente HANA)*: pérdidas reales validadas con el histórico de HANA, que incluye energía operativa, administrada e identificada.

---

## 3. Flujo general de trabajo

1. **Selección de dispositivos a revisar**: la organización determina qué Trafos requieren visita.
2. **Revisión en campo**: el Revisor inspecciona el Trafo y registra hallazgos + acciones en Oracle.
3. **Carga de datos**: el sistema lee REVISIONES (TIPO 36/9/19), cruza clientes, trafos, aforos y facturación en memoria, y presenta los KPIs actualizados.
4. **Análisis**: el sistema aplica `FRENTE_RULES` para determinar qué frentes activar y muestra el balance energético del circuito.
5. **Energía real** *(pendiente)*: cuando HANA esté conectada, se mostrarán pérdidas actuales, energía operativa, administrada e identificada.

---

## 4. Funcionalidades implementadas

### 4.1 Diagnósticos (TIPO 36)

- Listado paginado con filtros: trafo, regional, frente, resultado, estado, rango de fechas.
- Detalle de cada diagnóstico: frentes activados, observaciones por frente, revisor, fechas.
- KPIs del filtro activo: trafos, total órdenes, recuento cierre (normal / fraude / anomalía / no ejecutada), fecha de ejecución.
- Balance energético: kWh entrada (macro), kWh facturados, kWh estimado por aforo, % pérdidas, Requinte.
- Tablita resumen: Requinte · Perd. Act. (N/D hasta HANA) · E. Ope. · E. Adm. · E. Iden. · Total.
- Mapa Leaflet: trafos + usuarios clasificados por estado, líneas de conexión.
- Exportación a Excel (.xlsx).

### 4.2 Revisiones (TIPO 9 / 19)

- Listado con filtros similares a Diagnósticos.
- Mapa de usuarios: fraude (rojo), anomalía (amarillo), normal (azul).
- Datos de medidor, aforo, consumo y promedio de lectura por usuario.

### 4.3 Asociaciones SPARD

- Visualización de asociaciones/desasociaciones de usuarios a trafos.
- Basado en `SAC.REV_NOTIFICACIONES` cruzado con `SAC.MULTITABLA (TNTRV / ITERV)`.

### 4.4 Nuevos Suministros

- Clasificación por estado: legalizados / por legalizar / no legalizados.
- Información de luminarias SAC (kWh aforo).

---

## 5. Fuentes de datos

| Fuente | Estado | Uso |
|---|---|---|
| Oracle SAC (`P_CENS01STB`) | ✅ Activo | Revisiones, clientes, trafos, facturación, aforos, catálogos |
| Oracle CIM (`@GTECH`) | ⚠️ No integrado aún | Luminarias GIS, red eléctrica |
| SAP HANA | ⏳ Pendiente conexión | Pérdidas actuales, energía operativa / administrada / identificada |

---

## 6. Cómo se hacía antes

Los análisis se realizaban en Power BI (`VISUALIZADOR_TG_1`) con consultas SQL con múltiples JOINs y medidas DAX. El archivo Excel `Perdidas_Hana.xlsx` (recurso de red) era la fuente de los datos de pérdidas. Este sistema reemplaza toda esa lógica con un backend web que consulta Oracle directamente y aplica la lógica en memoria, eliminando la dependencia del archivo Excel y de Power BI.



---

## 2) Actores y conceptos clave

- **Revisor**: persona enviada a campo para inspeccionar un Trafo y su entorno asociado.
- **Trafo (Dispositivo)**: activo que se selecciona y prioriza para revisión.
- **Usuario asociado al Trafo**: cliente/servicio ligado al Trafo (pueden existir asociaciones incorrectas).
- **Diagnóstico (Reporte)**: registro que el Revisor carga a la base de datos con los hallazgos del análisis del Trafo.
- **Actividades / Órdenes / Acciones ejecutadas (Reporte)**: evidencias y registros de las actividades realizadas en campo; también se almacenan en la base de datos.
- **Frentes**: equipos o líneas de trabajo especializadas que se **activan/abren** según el caso (pueden corresponder a situaciones detectadas automáticamente por datos del diagnóstico o a recomendaciones explícitas del Revisor).

---

## 3) Flujo general de trabajo

1. **Selección de dispositivos a revisar**: la organización determina qué Trafos requieren visita (por ahora, es requisito que se envíe un Revisor a verificar).
2. **Revisión en campo**: el Revisor inspecciona el Trafo, identifica condiciones/hallazgos y ejecuta:
   - **Actividades inmediatas** (se realizan en la visita).
   - **Actividades pendientes** (quedan registradas para gestión posterior).
3. **Carga de información a la base de datos**:
   - Se registra el **Diagnóstico** (hallazgos y análisis del Trafo).
   - Se registran las **Órdenes/Acciones ejecutadas** asociadas a las actividades realizadas.
4. **Análisis posterior**: a partir de los datos del Diagnóstico (y sus evidencias), el sistema habilita decisiones operativas, como la apertura de frentes de trabajo.

---

## 4) Funcionalidades principales

### 4.1 Diagnósticos

**Objetivo:** analizar los diagnósticos cargados para **determinar la apertura de frentes**.

- El sistema toma los **Diagnósticos** y evalúa los campos/valores consignados por el Revisor.
- Con base en esos datos, se define si se deben **abrir/activar frentes** (equipos especializados por tipo de caso).
- La activación de frentes se rige por una **tabla de reglas**, que relaciona:
  - Condiciones del diagnóstico (datos reportados)
  - Frente(s) a activar
  - Criterios/umbrales aplicables (cuando correspondan)

Resultado esperado: diagnósticos clasificados y frentes sugeridos/abiertos conforme a las reglas.

---

### 4.2 Revisiones

**Objetivo:** soportar la revisión del Trafo como parte de un servicio, incluyendo el análisis de los **usuarios asociados**.

- Un Trafo tiene asociados **usuarios** (clientes/servicios).
- Durante la visita, el Revisor analiza **usuario por usuario**, por ejemplo:
  - **Fraude**: manipulación del medidor del usuario.
  - **Anomalía**: daño o condición irregular del medidor del usuario.
- El sistema debe permitir:
  - **Ubicar en un mapa** el Trafo y los usuarios asociados.
  - **Identificar y visualizar** cuáles usuarios presentan fraude y cuáles presentan anomalías (según lo determinado en la revisión).

Resultado esperado: una vista consolidada del Trafo + usuarios, con clasificación clara de fraude/anomalía y georreferenciación.

---

### 4.3 Asociación/Desasociación SPARD de usuarios

**Objetivo:** corregir asociaciones incorrectas de usuarios a un Trafo.

- En algunos casos, un Trafo tiene **usuarios mal asociados**.
- Se requiere soportar dos operaciones:
  - **Asocio**: agregar usuarios faltantes que sí corresponden al Trafo.
  - **Desasocio**: retirar usuarios que no se encontraron o no corresponden al Trafo.

Resultado esperado: relación Trafo–Usuarios depurada y consistente con lo verificado en campo.

---

### 4.4 Nuevos suministros

**Objetivo:** gestionar casos en los que existen personas que consumen el servicio del Trafo pero **no están registradas** en la red de clientes (no pagan).

Al detectarse un nuevo suministro, se contemplan tres escenarios:

- **Legalizados**: se formaliza el registro como nuevo cliente y la persona acepta pagar el servicio en adelante.
- **Por legalizar**: quedan **pendientes** de gestión/regularización.
- **No legalizados**: casos que no se regularizan.

Resultado esperado: clasificación y trazabilidad de nuevos suministros por estado (legalizado / por legalizar / no legalizado).

# Nota
Faltan mucho mas funcionalidades pero actualmente no se tienen parametrizadas o estandarizadas.

# Como se hacía antes?
Antes lo hacían por medio de Power BI, por medio de muchas consultas y medidas. Además hay demasiadas pestañas, lo que se requiere es llevar la funcionalidad y la dinamicidad de las vistas de power bi a este nuevo aplicativo.