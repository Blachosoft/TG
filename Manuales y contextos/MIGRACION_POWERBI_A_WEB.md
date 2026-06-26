# Migración Power BI → Aplicativo Web (CRPE)

**Última actualización:** 18 jun 2026

> Documento de ingeniería inversa del modelo Power BI `VISUALIZADOR_TG_1`.
> Objetivo: extraer **toda la lógica de origen de datos** (consultas a la base de datos y
> transformaciones DAX) para reimplementarla en el backend web (NestJS + Oracle) y
> eliminar la dependencia de Power BI.

---

## 0. Estado de migración (jun 2026)

| Dataset / Funcionalidad PBI | Estado en el web | Módulo backend |
|---|---|---|
| RCP_DIAGNOSTICOS (TIPO 36) | ✅ Implementado | `diagnosticos` |
| RCP_NOTIF (Asociaciones SPARD) | ✅ Implementado | `asociaciones` |
| Ordenes (con/sin revisor UNION) | ✅ Implementado | `ordenes` |
| Clientes (cliente → trafo → macro) | ✅ Implementado (vía CLI_TECNICO) | `suministros` |
| Consulta1 (CLASE_SERVICIO=9, TIPO=36) | ✅ Implementado como filtro interno | `diagnosticos` |
| Ubicaciones (mapa GPS) | ✅ Implementado con Leaflet | `revisiones` |
| Condicionales Frentes (reglas) | ✅ Implementado como `FRENTE_RULES[]` | `diagnosticos` |
| Recuento cierre Ordenes (DAX) | ✅ Implementado en `getStats()` | `diagnosticos` |
| Mapa Power BI | ✅ Reemplazado con Leaflet + React | Frontend |
| Resultados / Pérdidas Hana (Excel) | ⏳ Pendiente conexión HANA | `diagnosticos` |
| ETIQUETAS_TRAFO (Variables red) | ⚠️ No integrado | `revisiones` |
| Luminarias SAC / GTech | ⚠️ No integrado | `suministros` |
| BaseTrafo / BaseTrafo_Final | ⚠️ No integrado | `suministros` |
| FechaActualizacion | ✅ Reemplazado por `fechaEjecucion` en stats | Backend |
| TipoConexionSAC/GTECH (parámetros) | ✅ Eliminados — pool único `oracledb` | Backend |

---

## 1. Orígenes de datos (conexiones)

| Conexión | Tipo en Power BI | Detalle real | Equivalente en el web |
|---|---|---|---|
| **CONEXION_SAC** | `Oracle.Database("P_CENS01STB", [HierarchicalNavigation=true])` | Base Oracle **SAC** (TNS `P_CENS01STB`). Es el origen del 90% de los datos. | Pool Oracle en `backend/src/database/oracle.service.ts`. Esquema `SAC`. |
| **GTECH / CIM** | `Oracle.Database("CIM", ...)` con tablas vía dblink `@GTECH` | Base GIS **CIM** (red eléctrica, luminarias). Acceso por *database link* `@GTECH`. | Segundo datasource Oracle (`CIM`) o consulta vía dblink desde el mismo pool. |
| **Excel Hana** | `Excel.Workbook(File.Contents("\\cens\administrativa\...\Perdidas_Hana.xlsx"))` | Archivo en red con resultados de pérdidas (origen SAP HANA exportado). | Idealmente conectar directo a HANA o cargar ese Excel a una tabla/staging. Evitar leer del recurso de red. |
| **TipoConexionGTECH / TipoConexionSAC** | Parámetros (`"Oracle"` / `"ODBC"`) | Parámetros que conmutan el driver (Oracle nativo vs ODBC). | No aplican: en el web se usa siempre el driver `oracledb`. **Se eliminan.** |

> ⚠️ **Seguridad:** en Power BI las credenciales quedan embebidas en el archivo. En el web,
> usuario/clave de Oracle deben ir en variables de entorno (`.env`), nunca en el código.

---

## 2. Tablas que se traen de la base de datos (Power Query / SQL nativo)

Estas son las consultas **reales** que se ejecutan contra Oracle. Cada una debe convertirse en
un método de servicio en su módulo NestJS correspondiente.

| # | Tabla PBI | Qué hace (negocio) | Cómo lo hace (técnica) | Origen / Tablas BD | Módulo web destino |
|---|---|---|---|---|---|
| 1 | **RCP_DIAGNOSTICOS** | Diagnósticos/revisiones tipo 36 desde 01/05/2025. Núcleo del tablero. | `Value.NativeQuery` SQL con 12 JOINs a `MULTITABLA` (descodificación de catálogos). | `SAC.REVISIONES`, `CLIENTES`, `CLI_TECNICO`, `TRANSFORMADORES`, `MUNICIPIOS`, `MULTITABLA` | `diagnosticos` |
| 2 | **RCP_NOTIF** | Notificaciones de revisión (asociar/desasociar) con jerarquía padre/hijo. | SQL con `NOT EXISTS` para traer solo el nodo más profundo + autojoin. | `SAC.REV_NOTIFICACIONES`, `MULTITABLA`, `REVISIONES` | `asociaciones` |
| 3 | **Ordenes** | Órdenes/inspecciones (con y sin revisor) unidas con `UNION`. | SQL `UNION` de dos consultas (revisor / responsable). | `SAC.REVISIONES`, `CLIENTES`, `CLI_TECNICO`, `TRANSFORMADORES`, `MULTITABLA` | `ordenes` |
| 4 | **Clientes** | Mapa cliente → trafo → macromedidor (activos). | SQL simple con 2 JOINs, filtra `ESTADO_CLIENTE <> 20`. | `SAC.CLIENTES`, `CLI_TECNICO`, `TRANSFORMADORES` | `suministros` / común |
| 5 | **Consulta1** | Revisiones tipo 36 de clase de servicio 9 (alumbrado) por trafo. | SQL con 3 JOINs, filtro `CLASE_SERVICIO=9` y `TIPO=36`. | `SAC.REVISIONES`, `CLIENTES`, `CLI_TECNICO`, `TRANSFORMADORES` | `revisiones` |
| 6 | **Ubicaciones** | Coordenadas GPS de cliente y trafo (para el mapa). | SQL + conversión de lat/lon a número. | `SAC.CLI_TECNICO`, `CLIENTES`, `TRANSFORMADORES` | `revisiones` (mapa) |
| 7 | **ETIQUETAS_TRAFO** | Obstáculos/etiquetas del trafo (variables de red). | SQL filtrando `MULTITABLA.TABLA='RED_OBSTRAFO'` + rename. | `SAC.VARIABLES_RED`, `MULTITABLA`, `TRANSFORMADORES` | `revisiones` |
| 8 | **Luminarias_SAC** | Aforo de luminarias (kWh) de la última revisión por cliente. | SQL con CTE `MaxRevision` + `SUM` de consumo. | `SAC.AFOROS`, `PRM_AFOROS`, `CLIENTES`, `REVISIONES`, `CLI_TECNICO`, `TRANSFORMADORES` | `suministros` |
| 9 | **Luminarias_GTech** | Luminarias en red GIS (tecnología, potencia, cantidad). | SQL contra `@GTECH` (CIM), subconsulta de nodos en operación. | `CCOMUN@GTECH`, `CCONECTIVIDAD_E@GTECH`, `ELUMINAR_AT@GTECH` | `suministros` |
| 10 | **Luminarias Unificadas** | Cruce SAC ⨝ GTECH de luminarias por trafo. | `Table.NestedJoin` (LeftOuter) en M, **no es SQL**. | Combina #8 y #9 | `suministros` (JOIN en SQL) |
| 11 | **Condicionales Frentes** | Tabla maestra de reglas (qué notificación → qué "frente"). | Datos embebidos en el .pbix (`Table.FromRows` comprimido). | Ninguno (hardcode) | Tabla de configuración propia |
| 12 | **Resultados** | Balance de pérdidas por trafo/periodo. | Lee Excel de red (`Perdidas_Hana.xlsx`). | Archivo SAP HANA exportado | `diagnosticos` (KPIs) |
| 13 | **FechaActualizacion** | Marca de tiempo del último refresco. | `DateTime.LocalNow()`. | Ninguno | Reemplazar por `updatedAt` del backend |

### SQL completo de las consultas clave

**RCP_DIAGNOSTICOS** (módulo diagnósticos):
```sql
SELECT
    C.ZONA * 1000 AS SUCURSAL,
    R.CLIENTE_ID AS CLIENTE,
    R.NUMERO_REVISION,
    R.ESTADO AS ESTADO_REVISION,
    C.CICLO AS SECTOR,
    M5.DESCRIPCION AS TARIFA,
    G.DESCRIPCION AS ESTADO_CLIENTE,
    M4.DESCRIPCION AS SERVICIO,
    R.MOTIVO,
    D.DESCRIPCION AS DEPARTAMENTO,
    S.DESCRIPCION AS MUNICIPIO,
    X.DESCRIPCION AS BARRIO,
    TO_CHAR(R.FECHA_SOLICITUD, 'dd/mm/yyyy') AS FECHA_SOLICITUD,
    TO_CHAR(R.FECHA_REVISION, 'dd/mm/yyyy') AS FECHA_REVISION,
    TO_CHAR(R.FECHA_SISTEMA, 'dd/mm/yyyy') AS FECHA_SISTEMA,
    R.OBSERVACION AS RESULTADO,
    M8.DESCRIPCION AS DESC_RESULTADO,
    T.CIRCUITO,
    T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO,
    M2.CODIGO_NUM AS COD_CONTRATISTA,
    M1.VALOR_1 AS CEDULA_REVISOR,
    M1.DESCRIPCION AS NOMBRE_REVISOR,
    REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
        UPPER(R.GLOSA),CHR(28),''),CHR(29),''),CHR(19),''),CHR(10),''),
        CHR(13),''),CHR(9),''),CHR(59),''),CHR(34),''),'  ',' ') AS OBS_RESULTADO
FROM SAC.REVISIONES R
JOIN SAC.CLIENTES C        ON C.CLIENTE_ID = R.CLIENTE_ID
JOIN SAC.CLI_TECNICO L     ON L.CLIENTE_ID = R.CLIENTE_ID
JOIN SAC.TRANSFORMADORES T ON T.TRANSFORMADOR_ID = L.TRANSFORMADOR_ID
JOIN SAC.MUNICIPIOS S      ON S.DEPTO = C.DEPTO AND S.MUNICIPIO = C.MUNICIPIO
JOIN SAC.MULTITABLA D      ON D.TABLA = 'DEPTOS'        AND D.CODIGO_NUM = C.DEPTO
JOIN SAC.MULTITABLA G      ON G.TABLA = 'CLI_ESTADO'    AND G.CODIGO_NUM = C.ESTADO_CLIENTE
JOIN SAC.MULTITABLA M4     ON M4.TABLA = 'CLASE_SERVICIO' AND M4.CODIGO_NUM = C.CLASE_SERVICIO
JOIN SAC.MULTITABLA M5     ON M5.TABLA = 'TARIFAS'      AND M5.CODIGO_NUM = C.TARIFA
JOIN SAC.MULTITABLA M7     ON M7.TABLA = 'REV_TIPO'     AND M7.CODIGO_NUM = R.TIPO
LEFT JOIN SAC.MULTITABLA X ON X.TABLA = 'BARRIOS'       AND X.CODIGO_NUM = C.BARRIO AND X.CODIGO_CAR = C.MUNICIPIO
LEFT JOIN SAC.MULTITABLA M8 ON M8.TABLA = 'REV_OBSERVACION' AND M8.CODIGO_NUM = R.OBSERVACION AND M8.CODIGO_CAR = M7.CODIGO_CAR
LEFT JOIN SAC.MULTITABLA M1 ON M1.TABLA = 'REVISORES'   AND M1.CODIGO_NUM = R.REVISOR
LEFT JOIN SAC.MULTITABLA M2 ON M2.TABLA = 'REV_CONTRATISTA' AND M2.CODIGO_NUM = M1.VALOR_2
    AND M2.CODIGO_NUM IN ('4600','4500','4400','15','1','0')
WHERE TRUNC(R.FECHA_SISTEMA) BETWEEN TO_DATE('01/05/2025','DD/MM/YYYY') AND SYSDATE
  AND R.TIPO IN (36)
ORDER BY R.NUMERO_REVISION DESC
```

**RCP_NOTIF** (módulo asociaciones):
```sql
SELECT RN.NUMERO_REVISION, RN.NOTIFICACION_ID AS NOTIFICACION, M1.DESCRIPCION AS DESC_NOTIFICACION,
       RN.ITEM_ID, M2.DESCRIPCION AS DESC_ITEM_ID, RN.LISTA_ID, RN.DESCRIPCION AS DESC_LISTA_ID,
       RN1.ITEM_ID AS ITEM_ID_HIJO, RN1.LISTA_ID AS LISTA_ID_HIJO, RN1.DESCRIPCION AS DESC_ITEM_ID_HIJO
FROM SAC.REV_NOTIFICACIONES RN
JOIN SAC.MULTITABLA M1 ON M1.TABLA = 'TNTRV' AND M1.CODIGO_CAR = RN.NOTIFICACION_ID
LEFT JOIN SAC.REV_NOTIFICACIONES RN1 ON RN1.ITEM_ID_PADRE = RN.ITEM_ID
    AND RN1.LISTA_ID_PADRE = RN.LISTA_ID AND RN1.NUMERO_REVISION = RN.NUMERO_REVISION
LEFT JOIN SAC.MULTITABLA M2 ON M2.TABLA = 'ITERV' AND M2.CODIGO_CAR = RN.ITEM_ID
JOIN SAC.REVISIONES R ON RN.NUMERO_REVISION = R.NUMERO_REVISION AND R.TIPO = 36 AND R.ESTADO = 'F'
WHERE NOT EXISTS (
    SELECT 1 FROM SAC.REV_NOTIFICACIONES RNH
    WHERE RNH.ITEM_ID = RN.ITEM_ID AND RNH.NUMERO_REVISION = RN.NUMERO_REVISION
      AND RNH.ITEM_ID_PADRE IS NOT NULL)
ORDER BY RN.NUMERO_REVISION, RN.NOTIFICACION_ID, RN.ITEM_ID
```

**Clientes:**
```sql
SELECT C.CLIENTE_ID AS CLIENTE, T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO, T.MACROMEDIDOR_PRINCIPAL AS MACRO
FROM SAC.CLIENTES C
JOIN SAC.CLI_TECNICO L     ON L.CLIENTE_ID = C.CLIENTE_ID
JOIN SAC.TRANSFORMADORES T ON T.TRANSFORMADOR_ID = L.TRANSFORMADOR_ID
WHERE C.ESTADO_CLIENTE <> 20
```

**Consulta1:**
```sql
SELECT T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO, C.CLIENTE_ID, R.FECHA_SOLICITUD, R.FECHA_SISTEMA, R.ESTADO
FROM SAC.REVISIONES R
JOIN SAC.CLIENTES C        ON R.CLIENTE_ID = C.CLIENTE_ID AND C.CLASE_SERVICIO = 9
JOIN SAC.CLI_TECNICO L     ON L.CLIENTE_ID = C.CLIENTE_ID
JOIN SAC.TRANSFORMADORES T ON T.TRANSFORMADOR_ID = L.TRANSFORMADOR_ID
WHERE R.TIPO = 36
```

**Ubicaciones:**
```sql
SELECT C.CLIENTE_ID AS CLIENTE,
       REPLACE(C.GPS_LATITUD,  ',', ',') AS CLIENTE_LATITUD,
       REPLACE(C.GPS_LONGITUD, ',', ',') AS CLIENTE_LONGITUD,
       T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO,
       REPLACE(T.LATITUD,  ',', ',') AS TRAFO_LATITUD,
       REPLACE(T.LONGITUD, ',', ',') AS TRAFO_LONGITUD,
       T.MACROMEDIDOR_PRINCIPAL AS MACRO
FROM SAC.CLI_TECNICO L
JOIN SAC.CLIENTES C        ON C.CLIENTE_ID = L.CLIENTE_ID
JOIN SAC.TRANSFORMADORES T ON T.TRANSFORMADOR_ID = L.TRANSFORMADOR_ID
```

**ETIQUETAS_TRAFO:**
```sql
SELECT T.TRANSFORMADOR_ID, T.CODIGO_UBIC_TRANSFORMADOR, M.CODIGO_NUM, M.DESCRIPCION, M.CODIGO_CAR, V.FECHA_FINAL
FROM SAC.VARIABLES_RED V
JOIN SAC.MULTITABLA M       ON V.VALOR_VARIABLE_LOV = M.CODIGO_NUM
JOIN SAC.TRANSFORMADORES T  ON V.TRANSFORMADOR_ID = T.TRANSFORMADOR_ID
WHERE M.TABLA = 'RED_OBSTRAFO'
```

**Luminarias_SAC (aforos):**
```sql
WITH MaxRevision AS (
    SELECT I.CLIENTE_ID AS CLIENTE, MAX(I.NUMERO_REVISION) AS MAX_REV
    FROM SAC.AFOROS I
    JOIN SAC.CLIENTES C   ON I.CLIENTE_ID = C.CLIENTE_ID AND C.CLASE_SERVICIO = 9
    JOIN SAC.REVISIONES R ON R.CLIENTE_ID = C.CLIENTE_ID AND R.TIPO = 36
    GROUP BY I.CLIENTE_ID
)
SELECT I.CLIENTE_ID, I.NUMERO_REVISION, A.DESCRIPCION, I.CANTIDAD, I.CARGA, I.FACTOR_HORAS,
       T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO,
       SUM(ROUND((NVL(I.CARGA,0)*NVL(I.FACTOR_HORAS,0)*30*NVL(I.CANTIDAD,0)/1000),0)) AS KWH_AFORO
FROM SAC.AFOROS I
JOIN SAC.PRM_AFOROS A      ON A.CODIGO = I.CODIGO
JOIN MaxRevision MR        ON I.NUMERO_REVISION = MR.MAX_REV
JOIN SAC.CLI_TECNICO L     ON L.CLIENTE_ID = I.CLIENTE_ID
JOIN SAC.TRANSFORMADORES T ON T.TRANSFORMADOR_ID = L.TRANSFORMADOR_ID
WHERE A.ACTIVO = 'S'
GROUP BY I.CLIENTE_ID, I.NUMERO_REVISION, A.DESCRIPCION, I.CANTIDAD, I.FACTOR_HORAS, I.CARGA, T.CODIGO_UBIC_TRANSFORMADOR
```

**Luminarias_GTech (red GIS / dblink @GTECH):**
```sql
SELECT nodo_transform_v, tecnologia, potencia, cantidad, tipo, municipio, clasificacion_mercado, ubicacion
FROM (
    SELECT z.NODO_TRANSFORM_V, ap.medida, AP.TIPO_FUENTE_LUMINICA AS TECNOLOGIA, AP.POTENCIA,
           COUNT(AP.G3E_FID) AS CANTIDAD,
           CASE WHEN AP.TIPO_FUENTE_LUMINICA IN ('LED') THEN 'LED' ELSE 'CONVENCIONAL' END TIPO
    FROM CCOMUN@GTECH C
    JOIN CCONECTIVIDAD_E@GTECH z ON c.G3E_FID = Z.G3E_FID
    JOIN ELUMINAR_AT@GTECH AP    ON c.G3E_FID = AP.G3E_FID
    WHERE C.ESTADO IN ('OPERACION')
      AND z.NODO_TRANSFORM_V IN (
          SELECT NODO_TRANSFORM_V FROM CCONECTIVIDAD_E@GTECH a, CCOMUN@GTECH b
          WHERE a.G3E_FID = b.G3E_FID AND A.G3E_FNO = 20400 AND A.ESTADO = 'OPERACION')
    GROUP BY Z.NODO_TRANSFORM_V, AP.TIPO_FUENTE_LUMINICA, AP.POTENCIA, ap.medida) A,
    (SELECT MUNICIPIO, CLASIFICACION_MERCADO, ubicacion, NODO_TRANSFORM_V AS nodo2
     FROM ccomun@GTECH com, cconectividad_e@GTECH con
     WHERE com.g3e_fid = con.g3e_FID AND com.g3e_fno = 20400 AND com.Estado IN ('OPERACION')) B
WHERE A.NODO_TRANSFORM_V = B.nodo2 AND (medida IS NULL OR medida = 'NO')
ORDER BY MUNICIPIO
```

**Ordenes** (UNION de dos consultas — con revisor y con responsable). Ver SQL completo en el modelo;
la primera mitad filtra `R.REVISOR IS NOT NULL` y la segunda `R.RESPONSABLE IN ('5200','5100','5300') AND R.REVISOR IS NULL`.

---

## 3. Tablas calculadas (DAX) → lógica de negocio a migrar al backend

Estas tablas **no consultan la BD**: derivan de las anteriores con DAX. Su lógica debe pasar a
SQL/servicio en el backend (son el verdadero "cerebro" del tablero).

| Tabla PBI | Qué calcula | Lógica DAX (resumen) | Cómo reimplementar en el web |
|---|---|---|---|
| **Notificaciones Unificadas** | Pivotea RCP_NOTIF: por revisión saca Usuario / kWh/mes / Nodo y resuelve el TRAFO_SAC del usuario. Filtra a "Asociar"/"Desasociar". | `SUMMARIZECOLUMNS` + `CALCULATE(MAX(...))` por `LISTA_ID`. | `GROUP BY` + `MAX(CASE WHEN LISTA_ID=...)` (pivot condicional) en SQL, o transformación en el servicio. |
| **NuevosSuministros** | Órdenes `TIPO=8` cuyo trafo está en diagnósticos. | `FILTER(Ordenes, TIPO IN {8} && TRAFO IN VALUES(RCP_DIAGNOSTICOS[TRAFO]))`. | `WHERE TIPO=8 AND TRAFO IN (SELECT TRAFO FROM diagnosticos)`. |
| **FrentesDiagnosticos** | Asigna "frentes" a cada trafo cruzando notificaciones con reglas (`Condicionales Frentes`) + luminarias. | `CROSSJOIN` filtrado + `UNION` + `DISTINCT`. | `JOIN` entre notificaciones y tabla de reglas con condiciones `IS NULL OR =`, `UNION`, `DISTINCT`. |
| **FrentesXTrafo** | Une los 3 frentes (Nuevos Suministros, Asocia Usuarios, Asocia Luminarias) por trafo. | `UNION(SELECTCOLUMNS(...))` x3. | `UNION ALL` de 3 SELECT con literal de frente. |
| **Trafos_sin_notificacion** | Trafos en diagnósticos pero sin notificación. | `EXCEPT(VALUES(DIAG[TRAFO]), VALUES(NOTIF[TRAFO]))`. | `SELECT TRAFO FROM diag WHERE TRAFO NOT IN (SELECT TRAFO FROM notif)`. |
| **Trafos_sin_frentes** | Trafos notificados sin frente asignado. | `EXCEPT(VALUES(NOTIF[TRAFO]), VALUES(FrentesDiagnosticos[TRAFO]))`. | `NOT IN` equivalente. |
| **MAPA** | Puntos geográficos (trafo + cliente) de trafos diagnosticados, sin nulos. | `FILTER` + `SELECTCOLUMNS` + `UNION` sobre Ubicaciones. | `SELECT ... UNION ALL ...` con `WHERE lat IS NOT NULL AND lon IS NOT NULL`. |
| **BaseTrafo** | Unifica luminarias GTECH y SAC (potencia, cantidades). | `UNION(SELECTCOLUMNS(GTECH...), SELECTCOLUMNS(SAC...))`. | `UNION ALL` en SQL. |
| **BaseTrafo_Final** | Consolidado final de luminarias por trafo (sobre BaseTrafo). | Agregación DAX. | `GROUP BY TRAFO` en SQL. |
| **AccionesDeCierre** | Catálogo fijo: NORMAL / ANOMALIA / FRAUDE. | `DATATABLE` (hardcode). | Constante/enum o tabla de catálogo. |
| **Condicionales Frentes** | Reglas notificación→frente (datos embebidos). | `Table.FromRows` (binario). | Tabla de configuración en BD o seed/JSON en el backend. |

---

## 4. Mejoras recomendadas para el aplicativo web

| Tema | En Power BI (actual) | Mejora en el web |
|---|---|---|
| **Filtros de fecha** | Fecha fija `'01/05/2025'` y `SYSDATE` hardcodeada en el SQL. | Parametrizar por `:fechaInicio` / `:fechaFin` con **bind variables** (`oracledb` binds), nunca concatenar. |
| **Inyección SQL** | No aplica (consulta estática). | Todo filtro de usuario debe ir con **bind parameters**, jamás string-concat. |
| **Decodificación MULTITABLA** | 10–12 JOINs repetidos a `MULTITABLA` en cada query. | Cachear catálogos (`TARIFAS`, `REV_TIPO`, etc.) en memoria/Redis y resolver descripciones en el backend, o crear vistas. |
| **Lógica DAX** | Tablas calculadas recalculadas en cada refresh. | Mover a SQL (`UNION ALL`, `NOT IN`, `GROUP BY`) o a servicios; evita duplicar datos. |
| **Cruce SAC⨝GTECH** | `Table.NestedJoin` en memoria de Power BI. | Hacer el `JOIN` en SQL (vía dblink `@GTECH`) o en el servicio, paginado. |
| **Excel de red (Resultados)** | Lee `\\cens\...\Perdidas_Hana.xlsx`. | Conectar directo a HANA o ingerir a una tabla; elimina dependencia de archivo de red. |
| **Refresco** | Manual/programado en Power BI; datos importados. | API en vivo con paginación + caché corta; `FechaActualizacion` = timestamp del backend. |
| **Performance** | Trae todo a memoria. | Agregar paginación (`OFFSET/FETCH`), índices en `FECHA_SISTEMA`, `TIPO`, `CLIENTE_ID`, `TRANSFORMADOR_ID`. |
| **Parámetros driver** | `TipoConexionSAC/GTECH` (Oracle/ODBC). | Eliminar; usar siempre el pool `oracledb` del backend. |
| **Seguridad credenciales** | Embebidas en el .pbix. | Variables de entorno + Oracle wallet/secret manager. |

---

## 5. Mapeo a los módulos NestJS existentes

| Módulo backend actual | Consultas que debe absorber |
|---|---|
| `diagnosticos` | RCP_DIAGNOSTICOS, Resultados (KPIs), Trafos_sin_notificacion, Trafos_sin_frentes |
| `asociaciones` | RCP_NOTIF, Notificaciones Unificadas, FrentesDiagnosticos, FrentesXTrafo, Condicionales Frentes |
| `ordenes` | Ordenes, NuevosSuministros |
| `revisiones` | Consulta1, Ubicaciones, ETIQUETAS_TRAFO, MAPA |
| `suministros` | Clientes, Luminarias_SAC, Luminarias_GTech, Luminarias Unificadas, BaseTrafo, BaseTrafo_Final |

> Cada servicio debe ejecutar su SQL vía `oracle.service.ts` con **bind variables**, exponer un
> endpoint REST y devolver JSON ya tipado para el frontend React.
