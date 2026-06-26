/*
Consulta para obtener los reportes ingresados por el revisor de transformadores.
*/

SELECT RN.NUMERO_REVISION AS NUMERO_REVISION, RN.NOTIFICACION_ID AS NOTIFICACION, M1.DESCRIPCION AS DESC_NOTIFICACION, 
RN.ITEM_ID AS ITEM_ID, M2.DESCRIPCION AS DESC_ITEM_ID, RN.LISTA_ID AS LISTA_ID, RN.DESCRIPCION AS DESC_LISTA_ID, 
RN1.ITEM_ID AS ITEM_ID_HIJO, RN1.LISTA_ID AS LISTA_ID_HIJO, RN1.DESCRIPCION AS DESC_ITEM_ID_HIJO
FROM SAC.REV_NOTIFICACIONES RN
JOIN SAC.MULTITABLA M1 ON M1.TABLA = 'TNTRV' AND M1.CODIGO_CAR = RN.NOTIFICACION_ID
LEFT JOIN SAC.REV_NOTIFICACIONES RN1 ON RN1.ITEM_ID_PADRE = RN.ITEM_ID AND RN1.LISTA_ID_PADRE = RN.LISTA_ID 
    AND RN1.NUMERO_REVISION = RN.NUMERO_REVISION
LEFT JOIN SAC.MULTITABLA M2 ON M2.TABLA = 'ITERV' AND M2.CODIGO_CAR = RN.ITEM_ID
JOIN SAC.REVISIONES R ON RN.NUMERO_REVISION=R.NUMERO_REVISION AND R.TIPO=36 AND R.ESTADO='F'
WHERE NOT EXISTS ( SELECT 1
        FROM SAC.REV_NOTIFICACIONES RNH
        WHERE RNH.ITEM_ID = RN.ITEM_ID
          AND RNH.NUMERO_REVISION = RN.NUMERO_REVISION
          AND RNH.ITEM_ID_PADRE IS NOT NULL
    )
ORDER BY RN.NUMERO_REVISION, RN.NOTIFICACION_ID, RN.ITEM_ID

/*
Resumen:
Lista reportes/observaciones del revisor por numero de revision. Parte de
REV_NOTIFICACIONES, agrega descripciones de catalogos y relaciona items padre
con items hijo del mismo numero de revision. Solo incluye revisiones tipo 36
y en estado final ('F'), excluyendo items que ya son hijos.

Cómo lo hace:
1) Parte de REV_NOTIFICACIONES (RN).
2) Une MULTITABLA para traducir notificaciones (TNTRV) y items (ITERV).
3) LEFT JOIN a REV_NOTIFICACIONES (RN1) para obtener el item hijo si existe.
4) Filtra con REVISIONES para restringir a tipo 36 y estado F.
5) Excluye registros que ya tengan item_padre (NOT EXISTS).
6) Ordena por revision, notificacion e item.
*/