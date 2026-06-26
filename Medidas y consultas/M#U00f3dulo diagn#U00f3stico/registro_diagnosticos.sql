/*
Consulta para obtener el registro de diagnósticos realizados.
Se incluyen detalles como la sucursal, cliente, número de revisión, estado de la revisión,sector, tarifa, estado del cliente, servicio, motivo, departamento, municipio, barrio, fechas relevantes, resultado y observaciones.
La consulta se une con varias tablas para obtener información adicional sobre el cliente, el técnico, el transformador, el municipio, el departamento, el estado del cliente, la clase de servicio, la tarifa, el tipo de revisión, los barrios y las observaciones de la revisión.
*/

SELECT 
    C.ZONA * 1000 AS SUCURSAL,
    R.CLIENTE_ID AS CLIENTE,
    R.NUMERO_REVISION AS NUMERO_REVISION,
    R.ESTADO AS ESTADO_REVISION,
    C.CICLO AS SECTOR,
    M5.DESCRIPCION AS TARIFA,
    G.DESCRIPCION AS ESTADO_CLIENTE,
    M4.DESCRIPCION AS SERVICIO,
    R.MOTIVO AS MOTIVO,
    D.DESCRIPCION AS DEPARTAMENTO,
    S.DESCRIPCION AS MUNICIPIO,
    X.DESCRIPCION AS BARRIO,
    TO_CHAR(R.FECHA_SOLICITUD, 'dd/mm/yyyy') AS FECHA_SOLICITUD,
    TO_CHAR(R.FECHA_REVISION, 'dd/mm/yyyy') AS FECHA_REVISION,
    TO_CHAR(R.FECHA_SISTEMA, 'dd/mm/yyyy') AS FECHA_SISTEMA,
    R.OBSERVACION AS RESULTADO,
    M8.DESCRIPCION AS DESC_RESULTADO,
    T.CIRCUITO AS CIRCUITO,
    T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO,
    M2.CODIGO_NUM AS COD_CONTRATISTA,
    M1.VALOR_1 AS CEDULA_REVISOR,
    M1.DESCRIPCION AS NOMBRE_REVISOR,
    REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(UPPER(R.GLOSA) ,CHR(28),''),CHR(29),''),CHR(19),''),CHR(10),''),CHR(13),''),CHR(9),''),CHR(59),''),CHR(34),''),'  ',' ') AS OBS_RESULTADO
FROM SAC.REVISIONES R
JOIN SAC.CLIENTES C ON C.CLIENTE_ID = R.CLIENTE_ID
JOIN SAC.CLI_TECNICO L ON L.CLIENTE_ID = R.CLIENTE_ID
JOIN SAC.TRANSFORMADORES T ON T.TRANSFORMADOR_ID = L.TRANSFORMADOR_ID
JOIN SAC.MUNICIPIOS S ON S.DEPTO = C.DEPTO AND S.MUNICIPIO = C.MUNICIPIO
JOIN SAC.MULTITABLA D ON D.TABLA = 'DEPTOS' AND D.CODIGO_NUM = C.DEPTO
JOIN SAC.MULTITABLA G ON G.TABLA = 'CLI_ESTADO' AND G.CODIGO_NUM = C.ESTADO_CLIENTE
JOIN SAC.MULTITABLA M4 ON M4.TABLA = 'CLASE_SERVICIO' AND M4.CODIGO_NUM = C.CLASE_SERVICIO
JOIN SAC.MULTITABLA M5 ON M5.TABLA = 'TARIFAS' AND M5.CODIGO_NUM = C.TARIFA
JOIN SAC.MULTITABLA M7 ON M7.TABLA = 'REV_TIPO' AND M7.CODIGO_NUM = R.TIPO
LEFT JOIN SAC.MULTITABLA X ON X.TABLA = 'BARRIOS' AND X.CODIGO_NUM = C.BARRIO AND X.CODIGO_CAR = C.MUNICIPIO
LEFT JOIN SAC.MULTITABLA M8 ON M8.TABLA = 'REV_OBSERVACION' AND M8.CODIGO_NUM = R.OBSERVACION AND M8.CODIGO_CAR = M7.CODIGO_CAR
LEFT JOIN SAC.MULTITABLA M1 ON M1.TABLA = 'REVISORES' AND M1.CODIGO_NUM = R.REVISOR
LEFT JOIN SAC.MULTITABLA M2 ON M2.TABLA = 'REV_CONTRATISTA' AND M2.CODIGO_NUM = M1.VALOR_2 AND M2.CODIGO_NUM IN ('4600', '4500', '4400', '15', '1', '0')
WHERE TRUNC(R.FECHA_SISTEMA) BETWEEN TO_DATE('01/05/2025', 'DD/MM/YYYY') AND SYSDATE
    AND R.TIPO IN (36)
ORDER BY 
    R.NUMERO_REVISION DESC;

/*
Resumen:
Devuelve diagnósticos de revisiones (tipo 36) en un rango de fechas. Parte de
SAC.REVISIONES y enriquece con datos de cliente, transformador, ubicación y
catálogos (MULTITABLA). La selección final expone fechas formateadas, estado,
frentes de negocio (tarifa/servicio), datos del revisor y una glosa limpiada
de caracteres de control.

Cómo lo hace:
1) Filtra REVISIONES por fecha_sistema y tipo.
2) Une CLIENTES y CLI_TECNICO para obtener el transformador asociado.
3) Une TRANSFORMADORES para circuito y código de trafo.
4) Resuelve municipio/departamento y varios catálogos en MULTITABLA.
5) Mantiene datos opcionales con LEFT JOIN (barrios, observaciones, revisores,
   contratista).
6) Ordena por número de revisión descendente.
*/