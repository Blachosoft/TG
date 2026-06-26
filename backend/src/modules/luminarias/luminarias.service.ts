import { Injectable, Inject, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { OracleService } from '@/database/oracle.service';

type CliTecnicoRow = { CLIENTE_ID: string; TRANSFORMADOR_ID: string };
type TransformadorRow = {
  TRANSFORMADOR_ID: string;
  CODIGO_UBIC_TRANSFORMADOR: string;
};
type AforoRawRow = {
  CLIENTE_ID: string;
  NUMERO_REVISION: number;
  CODIGO: string;
  CANTIDAD: number;
  CARGA: number;
  FACTOR_HORAS: number;
};
type PrmAforoRow = { CODIGO: string; DESCRIPCION: string };
type GtechConectividadRow = {
  G3E_FID: string;
  NODO_TRANSFORM_V: string;
  ESTADO: string;
  G3E_FNO: number;
};
type GtechComunRow = {
  G3E_FID: string;
  ESTADO: string;
  G3E_FNO: number;
  MUNICIPIO: string;
  CLASIFICACION_MERCADO: string;
  UBICACION: string;
};
type GtechLuminariaRow = {
  G3E_FID: string;
  TIPO_FUENTE_LUMINICA: string;
  POTENCIA: number;
  MEDIDA: string | null;
};

export type LuminariaSacOut = {
  clienteId: string;
  numeroRevision: number;
  descripcion: string;
  cantidad: number;
  carga: number;
  factorHoras: number;
  trafo: string;
  kwhAforo: number;
};

export type LuminariaGtechOut = {
  trafo: string;
  tecnologia: string;
  potencia: number;
  potenciaLimpia: number;
  cantidad: number;
  tipo: string;
  municipio: string | null;
  clasificacionMercado: string | null;
  ubicacion: string | null;
};

export type BaseTrafoFinalOut = {
  trafo: string;
  potencia: number;
  cantidadGtech: number;
  cantidadAforo: number;
  diferencia: number;
  /** Acción calculada (no viene de BD): Adicionar | Desasociar | OK */
  estado: 'Adicionar' | 'Desasociar' | 'OK' | 'SIN_DATOS';
  criterio: 'OK' | 'ACTUALIZAR' | 'SIN_DATOS';
};

export type LuminariasStats = {
  filasComparativa: number;
  potenciasOk: number;
  potenciasActualizar: number;
  cantidadGtechTotal: number;
  cantidadAforoTotal: number;
  estadoTrafo: 'OK' | 'ACTUALIZAR' | 'SIN_DATOS';
  gtechDisponible: boolean;
  fechaActualizacion: string;
};

export type LuminariasOverviewStats = {
  totalTrafos: number;
  trafosFrenteLum: number;
  trafosActualizados: number;
  trafosDesactualizados: number;
  gtechDisponible: boolean;
  fechaActualizacion: string;
};

export type RevisionLuminariaRow = {
  trafo: string;
  numeroMacro: string;
  numeroRevision: number;
  fechaSolicitud: string | null;
  fechaRevision: string | null;
  anio: number | null;
  mes: number | null;
  estadoFinal: 'OK' | 'ACTUALIZAR' | 'SIN_DATOS';
};

export type LuminariasOverviewFilters = {
  trafo?: string;
  estadoLuminarias?: 'OK' | 'ACTUALIZAR' | 'SIN_DATOS';
  regional?: string;
  criterio?: 'OK' | 'ACTUALIZAR' | 'SIN_DATOS';
  anoSolicitud?: number;
  mesSolicitud?: number;
  pageComparativa?: number;
  pageRevisiones?: number;
  pageSize?: number;
};

export type LuminariasOverviewResponse = {
  comparativa: {
    data: BaseTrafoFinalOut[];
    total: number;
    page: number;
    pageSize: number;
  };
  revisiones: {
    data: RevisionLuminariaRow[];
    total: number;
    page: number;
    pageSize: number;
  };
  stats: LuminariasOverviewStats;
};

@Injectable()
export class LuminariasService {
  private readonly logger = new Logger(LuminariasService.name);

  constructor(
    private readonly oracleService: OracleService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  private normalizeRow<T = any>(row: any): T {
    if (!row || Array.isArray(row)) return row as T;
    const out: Record<string, any> = {};
    for (const key of Object.keys(row)) out[key.toUpperCase()] = row[key];
    return out as T;
  }

  private normalizeRows<T = any>(rows: any[]): T[] {
    return rows.map((r) => this.normalizeRow<T>(r));
  }

  private chunkArray<T>(arr: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
    return chunks;
  }

  private async queryByIn<T>(
    baseQuery: string,
    column: string,
    values: any[],
    bindPrefix: string,
    chunkSize = 900,
  ): Promise<T[]> {
    if (!values.length) return [];
    const results: T[] = [];
    for (const chunk of this.chunkArray(values, chunkSize)) {
      const binds: Record<string, any> = {};
      const placeholders = chunk.map((v, i) => {
        binds[`${bindPrefix}${i}`] = v;
        return `:${bindPrefix}${i}`;
      });
      const rows = await this.oracleService.executeQuery<T>(
        `${baseQuery} AND ${column} IN (${placeholders.join(', ')})`,
        binds,
      );
      results.push(...this.normalizeRows<T>(rows));
    }
    return results;
  }

  private potenciaLimpia(potencia: number): number {
    const entero = Math.floor(potencia);
    const decimal = (potencia - entero) * 10;
    return entero + (decimal > 5 ? 1 : 0);
  }

  private async getClienteIdsByTrafo(trafoId: string) {
    const transformadores = this.normalizeRows<TransformadorRow>(
      await this.oracleService.executeQuery(
        `SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR
           FROM SAC.TRANSFORMADORES@SAC
          WHERE CODIGO_UBIC_TRANSFORMADOR = :trafo`,
        { trafo: trafoId },
      ),
    );
    if (!transformadores.length) {
      return { clienteIds: [] as string[], trafoByCliente: new Map<string, string>() };
    }

    const cliTecnico = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      transformadores.map((r) => r.TRANSFORMADOR_ID),
      'tr',
    );

    const trafoById = new Map(
      transformadores.map((r) => [r.TRANSFORMADOR_ID, r.CODIGO_UBIC_TRANSFORMADOR]),
    );
    const trafoByCliente = new Map(
      cliTecnico.map((r) => [r.CLIENTE_ID, trafoById.get(r.TRANSFORMADOR_ID) ?? trafoId]),
    );

    return { clienteIds: cliTecnico.map((r) => r.CLIENTE_ID), trafoByCliente };
  }

  /**
   * Aforos SAC de la última revisión por cliente (Luminarias_SAC del BI).
   * SELECTs separados; MaxRevision resuelto en Node.
   */
  async getLuminariasSac(trafoId: string): Promise<LuminariaSacOut[]> {
    const cacheKey = `luminarias:sac:${trafoId}`;
    const cached = await this.cacheManager.get<LuminariaSacOut[]>(cacheKey);
    if (cached) return cached;

    const { clienteIds, trafoByCliente } = await this.getClienteIdsByTrafo(trafoId);
    if (!clienteIds.length) return [];

    const clientesAlumbrado = await this.queryByIn<{ CLIENTE_ID: string }>(
      'SELECT CLIENTE_ID FROM SAC.CLIENTES@SAC WHERE CLASE_SERVICIO = 9 AND 1=1',
      'CLIENTE_ID',
      clienteIds,
      'cli',
    );
    const alumbradoIds = clientesAlumbrado.map((r) => r.CLIENTE_ID);
    if (!alumbradoIds.length) return [];

    const revisiones36 = await this.queryByIn<{ CLIENTE_ID: string }>(
      'SELECT DISTINCT CLIENTE_ID FROM SAC.REVISIONES@SAC WHERE TIPO = 36 AND 1=1',
      'CLIENTE_ID',
      alumbradoIds,
      'rev',
    );
    const validClientes = revisiones36.map((r) => r.CLIENTE_ID);
    if (!validClientes.length) return [];

    const aforos = await this.queryByIn<AforoRawRow>(
      `SELECT CLIENTE_ID, NUMERO_REVISION, CODIGO, CANTIDAD, CARGA, FACTOR_HORAS
         FROM SAC.AFOROS@SAC WHERE 1=1`,
      'CLIENTE_ID',
      validClientes,
      'aforo',
    );
    if (!aforos.length) return [];

    const codigos = [...new Set(aforos.map((r) => r.CODIGO).filter(Boolean))];
    const prmAforos = await this.queryByIn<PrmAforoRow>(
      `SELECT CODIGO, DESCRIPCION FROM SAC.PRM_AFOROS@SAC WHERE ACTIVO = 'S' AND 1=1`,
      'CODIGO',
      codigos,
      'prm',
    );
    const descByCodigo = new Map(prmAforos.map((r) => [r.CODIGO, r.DESCRIPCION]));

    const maxRevByCliente = new Map<string, number>();
    for (const row of aforos) {
      const cur = maxRevByCliente.get(row.CLIENTE_ID) ?? -Infinity;
      if (row.NUMERO_REVISION > cur) maxRevByCliente.set(row.CLIENTE_ID, row.NUMERO_REVISION);
    }

    const result: LuminariaSacOut[] = aforos
      .filter((row) => maxRevByCliente.get(row.CLIENTE_ID) === row.NUMERO_REVISION)
      .map((row) => ({
        clienteId: row.CLIENTE_ID,
        numeroRevision: row.NUMERO_REVISION,
        descripcion: descByCodigo.get(row.CODIGO) ?? '',
        cantidad: Number(row.CANTIDAD) || 0,
        carga: Number(row.CARGA) || 0,
        factorHoras: Number(row.FACTOR_HORAS) || 0,
        trafo: trafoByCliente.get(row.CLIENTE_ID) ?? trafoId,
        kwhAforo: Math.round(
          ((Number(row.CARGA) || 0) *
            (Number(row.FACTOR_HORAS) || 0) *
            30 *
            (Number(row.CANTIDAD) || 0)) /
            1000,
        ),
      }));

    await this.cacheManager.set(cacheKey, result, 180);
    return result;
  }

  /**
   * Luminarias GTech — misma consulta que Luminarias_GTech del BI (join CCOMUN + conectividad + ELUMINAR).
   */
  async getLuminariasGtech(trafoId: string): Promise<{ data: LuminariaGtechOut[]; disponible: boolean }> {
    const cacheKey = `luminarias:gtech:v3:${trafoId}`;
    const cached = await this.cacheManager.get<{ data: LuminariaGtechOut[]; disponible: boolean }>(cacheKey);
    if (cached) return cached;

    try {
      const rows = this.normalizeRows<{
        TRAFO: string;
        TECNOLOGIA: string;
        POTENCIA: number;
        CANTIDAD: number;
        TIPO: string;
        MUNICIPIO: string | null;
        CLASIFICACION_MERCADO: string | null;
        UBICACION: string | null;
      }>(
        await this.oracleService.executeQuery(
          `SELECT A.NODO_TRANSFORM_V AS TRAFO,
                  A.TECNOLOGIA,
                  A.POTENCIA,
                  A.CANTIDAD,
                  A.TIPO,
                  B.MUNICIPIO,
                  B.CLASIFICACION_MERCADO,
                  B.UBICACION
             FROM (
                   SELECT z.NODO_TRANSFORM_V,
                          AP.TIPO_FUENTE_LUMINICA AS TECNOLOGIA,
                          AP.POTENCIA,
                          COUNT(AP.G3E_FID) AS CANTIDAD,
                          CASE
                            WHEN AP.TIPO_FUENTE_LUMINICA IN ('LED') THEN 'LED'
                            ELSE 'CONVENCIONAL'
                          END AS TIPO,
                          ap.medida
                     FROM CCOMUN@GTECH C
                     JOIN cconectividad_e@GTECH z ON c.G3E_FID = z.G3E_FID
                     JOIN ELUMINAR_AT@GTECH AP ON c.G3E_FID = AP.G3E_FID
                    WHERE C.ESTADO IN ('OPERACION')
                      AND TRIM(z.NODO_TRANSFORM_V) = TRIM(:trafo)
                    GROUP BY z.NODO_TRANSFORM_V, AP.TIPO_FUENTE_LUMINICA, AP.POTENCIA, ap.medida
                  ) A,
                  (
                   SELECT MUNICIPIO, CLASIFICACION_MERCADO, UBICACION, NODO_TRANSFORM_V AS NODO2
                     FROM CCOMUN@GTECH com, cconectividad_e@GTECH con
                    WHERE com.g3e_fid = con.g3e_FID
                      AND com.g3e_fno = 20400
                      AND com.ESTADO IN ('OPERACION')
                  ) B
            WHERE A.NODO_TRANSFORM_V = B.NODO2
              AND (A.medida IS NULL OR A.medida = 'NO')
            ORDER BY B.MUNICIPIO`,
          { trafo: trafoId },
        ),
      );

      const data: LuminariaGtechOut[] = rows.map((row) => {
        const potencia = Number(row.POTENCIA) || 0;
        return {
          trafo: row.TRAFO?.trim() ?? trafoId,
          tecnologia: row.TECNOLOGIA ?? '',
          potencia,
          potenciaLimpia: this.potenciaLimpia(potencia),
          cantidad: Number(row.CANTIDAD) || 0,
          tipo: row.TIPO ?? 'CONVENCIONAL',
          municipio: row.MUNICIPIO ?? null,
          clasificacionMercado: row.CLASIFICACION_MERCADO ?? null,
          ubicacion: row.UBICACION ?? null,
        };
      });

      const result = { data, disponible: true };
      await this.cacheManager.set(cacheKey, result, 180);
      return result;
    } catch (error) {
      this.logger.warn(`GTech no disponible para trafo ${trafoId}: ${error.message}`);
      return { data: [], disponible: false };
    }
  }

  /**
   * BaseTrafo_Final: SUM(GTech por POT LIMPIA) vs MAX(Aforo SAC por CARGA).
   * Diferencia = GTech − Aforo; Estado = Adicionar | Desasociar | OK.
   */
  buildBaseTrafoFinal(
    sac: LuminariaSacOut[],
    gtech: LuminariaGtechOut[],
    trafoId: string,
  ): BaseTrafoFinalOut[] {
    const map = new Map<string, { cantidadGtech: number; cantidadAforo: number }>();
    const keyOf = (trafo: string, potencia: number) => `${trafo}|${potencia}`;

    for (const row of gtech) {
      const key = keyOf(row.trafo || trafoId, row.potenciaLimpia);
      const cur = map.get(key) ?? { cantidadGtech: 0, cantidadAforo: 0 };
      cur.cantidadGtech += row.cantidad;
      map.set(key, cur);
    }

    for (const row of sac) {
      const potencia = Number(row.carga) || 0;
      const key = keyOf(row.trafo || trafoId, potencia);
      const cur = map.get(key) ?? { cantidadGtech: 0, cantidadAforo: 0 };
      cur.cantidadAforo = Math.max(cur.cantidadAforo, Number(row.cantidad) || 0);
      map.set(key, cur);
    }

    return [...map.entries()]
      .map(([key, values]) => {
        const [trafo, potenciaRaw] = key.split('|');
        const potencia = Number(potenciaRaw);
        const diferencia = values.cantidadGtech - values.cantidadAforo;

        let estado: BaseTrafoFinalOut['estado'] = 'SIN_DATOS';
        let criterio: BaseTrafoFinalOut['criterio'] = 'SIN_DATOS';

        if (values.cantidadGtech > 0 || values.cantidadAforo > 0) {
          if (diferencia === 0) {
            estado = 'OK';
            criterio = 'OK';
          } else if (diferencia < 0) {
            estado = 'Adicionar';
            criterio = 'ACTUALIZAR';
          } else {
            estado = 'Desasociar';
            criterio = 'ACTUALIZAR';
          }
        }

        return {
          trafo,
          potencia,
          cantidadGtech: values.cantidadGtech,
          cantidadAforo: values.cantidadAforo,
          diferencia,
          estado,
          criterio,
        };
      })
      .sort((a, b) => a.potencia - b.potencia);
  }

  async getComparativa(trafoId: string): Promise<BaseTrafoFinalOut[]> {
    const cacheKey = `luminarias:comparativa:v3:${trafoId}`;
    const cached = await this.cacheManager.get<BaseTrafoFinalOut[]>(cacheKey);
    if (cached) return cached;

    const [sac, gtechResult] = await Promise.all([
      this.getLuminariasSac(trafoId),
      this.getLuminariasGtech(trafoId),
    ]);

    const result = this.buildBaseTrafoFinal(sac, gtechResult.data, trafoId);
    await this.cacheManager.set(cacheKey, result, 180);
    return result;
  }

  /** Trafos con aforos de alumbrado público (Luminarias_SAC del BI) — una query por lote. */
  async resolveTrafosConLuminarias(trafoCodes: string[]): Promise<Set<string>> {
    const unique = [...new Set(trafoCodes.map((t) => t?.trim()).filter(Boolean))];
    if (!unique.length) {
      return new Set();
    }

    const allLuminarias = await this.getAllTrafosConLuminarias();
    return new Set(unique.filter((code) => allLuminarias.has(code)));
  }

  /** Catálogo global de trafos con luminarias (cacheado). */
  private async getAllTrafosConLuminarias(): Promise<Set<string>> {
    const cacheKey = 'luminarias:trafos:all';
    const cached = await this.cacheManager.get<string[]>(cacheKey);
    if (cached) {
      return new Set(cached);
    }

    const rows = this.normalizeRows<{ TRAFO: string }>(
      await this.oracleService.executeQuery(
        `SELECT DISTINCT T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO
         FROM SAC.TRANSFORMADORES@SAC T
         JOIN SAC.CLI_TECNICO@SAC L ON L.TRANSFORMADOR_ID = T.TRANSFORMADOR_ID
         JOIN SAC.CLIENTES@SAC C ON C.CLIENTE_ID = L.CLIENTE_ID AND C.CLASE_SERVICIO = 9
         JOIN SAC.REVISIONES@SAC R ON R.CLIENTE_ID = C.CLIENTE_ID AND R.TIPO = 36
         JOIN SAC.AFOROS@SAC I ON I.CLIENTE_ID = C.CLIENTE_ID
         JOIN SAC.PRM_AFOROS@SAC A ON A.CODIGO = I.CODIGO AND A.ACTIVO = 'S'`,
      ),
    );

    const out = new Set<string>();
    for (const row of rows) {
      const code = row.TRAFO?.toString().trim();
      if (code) {
        out.add(code);
      }
    }

    await this.cacheManager.set(cacheKey, [...out], 600);
    return out;
  }

  /** Texto para Obs frente — comparativa SAC vs GTech (equivalente Respaldo Luminarias BI). */
  async buildObservacionFrente(trafoId: string): Promise<string> {
    const comparativa = await this.getComparativa(trafoId);
    if (comparativa.length) {
      return comparativa
        .map(
          (row) =>
            `Potencia ${row.potencia} W -- GTech ${row.cantidadGtech} | Aforo ${row.cantidadAforo} | Dif ${row.diferencia} | ${row.estado}`,
        )
        .join('\n----------------------\n');
    }

    const sac = await this.getLuminariasSac(trafoId);
    if (!sac.length) {
      return '--';
    }

    return sac
      .map(
        (row) =>
          `${row.descripcion || 'Luminaria'} -- Cantidad ${row.cantidad} | Carga ${row.carga} W | ${row.kwhAforo} kWh/mes`,
      )
      .join('\n----------------------\n');
  }

  async getStats(trafoId: string): Promise<LuminariasStats> {
    const cacheKey = `luminarias:stats:v3:${trafoId}`;
    const cached = await this.cacheManager.get<LuminariasStats>(cacheKey);
    if (cached) return cached;

    const [sac, gtechResult, comparativa] = await Promise.all([
      this.getLuminariasSac(trafoId),
      this.getLuminariasGtech(trafoId),
      this.getComparativa(trafoId),
    ]);

    const potenciasOk = comparativa.filter((r) => r.criterio === 'OK').length;
    const potenciasActualizar = comparativa.filter((r) => r.criterio === 'ACTUALIZAR').length;
    const cantidadGtechTotal = gtechResult.data.reduce((sum, r) => sum + r.cantidad, 0);
    const cantidadAforoTotal = sac.reduce((sum, r) => sum + r.cantidad, 0);

    let estadoTrafo: LuminariasStats['estadoTrafo'] = 'SIN_DATOS';
    if (potenciasActualizar > 0) estadoTrafo = 'ACTUALIZAR';
    else if (potenciasOk > 0) estadoTrafo = 'OK';

    const result: LuminariasStats = {
      filasComparativa: comparativa.length,
      potenciasOk,
      potenciasActualizar,
      cantidadGtechTotal,
      cantidadAforoTotal,
      estadoTrafo,
      gtechDisponible: gtechResult.disponible,
      fechaActualizacion: new Date().toISOString(),
    };

    await this.cacheManager.set(cacheKey, result, 180);
    return result;
  }

  private readonly REGIONAL_TRAFO_PREFIX: Record<string, string> = {
    CUCUTA: '1T',
    PAMPLONA: '2T',
    OCANA: '3T',
    TIBU: '4T',
    AGUACHICA: '5T',
  };

  private normalizeText(value?: string) {
    return (value || '')
      .toString()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
  }

  private getRegionalTrafoPrefix(regional?: string): string | null {
    if (!regional?.trim()) return null;
    return this.REGIONAL_TRAFO_PREFIX[this.normalizeText(regional)] ?? null;
  }

  private parseDate(value: Date | string | null | undefined): Date | null {
    if (!value) return null;
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private formatDateEs(value: Date | string | null | undefined): string | null {
    const parsed = this.parseDate(value);
    if (!parsed) return null;
    return new Intl.DateTimeFormat('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(parsed);
  }

  private trafoCriterio(rows: BaseTrafoFinalOut[]): 'OK' | 'ACTUALIZAR' | 'SIN_DATOS' {
    if (!rows.length) return 'SIN_DATOS';
    if (rows.some((row) => row.criterio === 'ACTUALIZAR')) return 'ACTUALIZAR';
    if (rows.some((row) => row.criterio === 'OK')) return 'OK';
    return 'SIN_DATOS';
  }

  private async getAllDiagnosticTrafos(): Promise<Set<string>> {
    const cacheKey = 'luminarias:trafos:diagnosticos:v1';
    const cached = await this.cacheManager.get<string[]>(cacheKey);
    if (cached) return new Set(cached);

    const rows = this.normalizeRows<{ TRAFO: string }>(
      await this.oracleService.executeQuery(
        `SELECT DISTINCT T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO
           FROM SAC.TRANSFORMADORES@SAC T
           JOIN SAC.CLI_TECNICO@SAC L ON L.TRANSFORMADOR_ID = T.TRANSFORMADOR_ID
           JOIN SAC.REVISIONES@SAC R ON R.CLIENTE_ID = L.CLIENTE_ID AND R.TIPO = 36`,
      ),
    );

    const out = rows.map((row) => row.TRAFO?.toString().trim()).filter(Boolean) as string[];
    await this.cacheManager.set(cacheKey, out, 600);
    return new Set(out);
  }

  private async getGlobalSacLuminarias(): Promise<LuminariaSacOut[]> {
    const cacheKey = 'luminarias:overview:sac:global:v1';
    const cached = await this.cacheManager.get<LuminariaSacOut[]>(cacheKey);
    if (cached) return cached;

    const aforos = this.normalizeRows<AforoRawRow & { TRAFO: string }>(
      await this.oracleService.executeQuery(
        `SELECT A.CLIENTE_ID,
                A.NUMERO_REVISION,
                A.CODIGO,
                A.CANTIDAD,
                A.CARGA,
                A.FACTOR_HORAS,
                T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO
           FROM SAC.AFOROS@SAC A
           JOIN SAC.CLIENTES@SAC C ON C.CLIENTE_ID = A.CLIENTE_ID AND C.CLASE_SERVICIO = 9
           JOIN SAC.REVISIONES@SAC R ON R.CLIENTE_ID = C.CLIENTE_ID AND R.TIPO = 36
           JOIN SAC.CLI_TECNICO@SAC CT ON CT.CLIENTE_ID = C.CLIENTE_ID
           JOIN SAC.TRANSFORMADORES@SAC T ON T.TRANSFORMADOR_ID = CT.TRANSFORMADOR_ID
           JOIN SAC.PRM_AFOROS@SAC P ON P.CODIGO = A.CODIGO AND P.ACTIVO = 'S'`,
      ),
    );

    if (!aforos.length) return [];

    const codigos = [...new Set(aforos.map((row) => row.CODIGO).filter(Boolean))];
    const prmAforos = await this.queryByIn<PrmAforoRow>(
      `SELECT CODIGO, DESCRIPCION FROM SAC.PRM_AFOROS@SAC WHERE ACTIVO = 'S' AND 1=1`,
      'CODIGO',
      codigos,
      'prmG',
    );
    const descByCodigo = new Map(prmAforos.map((row) => [row.CODIGO, row.DESCRIPCION]));

    const maxRevByCliente = new Map<string, number>();
    for (const row of aforos) {
      const cur = maxRevByCliente.get(row.CLIENTE_ID) ?? -Infinity;
      if (row.NUMERO_REVISION > cur) maxRevByCliente.set(row.CLIENTE_ID, row.NUMERO_REVISION);
    }

    const result: LuminariaSacOut[] = aforos
      .filter((row) => maxRevByCliente.get(row.CLIENTE_ID) === row.NUMERO_REVISION)
      .map((row) => ({
        clienteId: row.CLIENTE_ID,
        numeroRevision: row.NUMERO_REVISION,
        descripcion: descByCodigo.get(row.CODIGO) ?? '',
        cantidad: Number(row.CANTIDAD) || 0,
        carga: Number(row.CARGA) || 0,
        factorHoras: Number(row.FACTOR_HORAS) || 0,
        trafo: row.TRAFO?.trim() ?? '',
        kwhAforo: Math.round(
          ((Number(row.CARGA) || 0) *
            (Number(row.FACTOR_HORAS) || 0) *
            30 *
            (Number(row.CANTIDAD) || 0)) /
            1000,
        ),
      }));

    await this.cacheManager.set(cacheKey, result, 300);
    return result;
  }

  private async getGlobalGtechLuminarias(): Promise<{
    data: LuminariaGtechOut[];
    disponible: boolean;
  }> {
    const cacheKey = 'luminarias:overview:gtech:global:v1';
    const cached = await this.cacheManager.get<{ data: LuminariaGtechOut[]; disponible: boolean }>(
      cacheKey,
    );
    if (cached) return cached;

    try {
      const rows = this.normalizeRows<{
        TRAFO: string;
        TECNOLOGIA: string;
        POTENCIA: number;
        CANTIDAD: number;
        TIPO: string;
        MUNICIPIO: string | null;
        CLASIFICACION_MERCADO: string | null;
        UBICACION: string | null;
      }>(
        await this.oracleService.executeQuery(
          `SELECT A.NODO_TRANSFORM_V AS TRAFO,
                  A.TECNOLOGIA,
                  A.POTENCIA,
                  A.CANTIDAD,
                  A.TIPO,
                  B.MUNICIPIO,
                  B.CLASIFICACION_MERCADO,
                  B.UBICACION
             FROM (
                   SELECT z.NODO_TRANSFORM_V,
                          AP.TIPO_FUENTE_LUMINICA AS TECNOLOGIA,
                          AP.POTENCIA,
                          COUNT(AP.G3E_FID) AS CANTIDAD,
                          CASE
                            WHEN AP.TIPO_FUENTE_LUMINICA IN ('LED') THEN 'LED'
                            ELSE 'CONVENCIONAL'
                          END AS TIPO,
                          ap.medida
                     FROM CCOMUN@GTECH C
                     JOIN cconectividad_e@GTECH z ON c.G3E_FID = z.G3E_FID
                     JOIN ELUMINAR_AT@GTECH AP ON c.G3E_FID = AP.G3E_FID
                    WHERE C.ESTADO IN ('OPERACION')
                    GROUP BY z.NODO_TRANSFORM_V, AP.TIPO_FUENTE_LUMINICA, AP.POTENCIA, ap.medida
                  ) A,
                  (
                   SELECT MUNICIPIO, CLASIFICACION_MERCADO, UBICACION, NODO_TRANSFORM_V AS NODO2
                     FROM CCOMUN@GTECH com, cconectividad_e@GTECH con
                    WHERE com.g3e_fid = con.g3e_FID
                      AND com.g3e_fno = 20400
                      AND com.ESTADO IN ('OPERACION')
                  ) B
            WHERE A.NODO_TRANSFORM_V = B.NODO2
              AND (A.medida IS NULL OR A.medida = 'NO')`,
        ),
      );

      const data: LuminariaGtechOut[] = rows.map((row) => {
        const potencia = Number(row.POTENCIA) || 0;
        return {
          trafo: row.TRAFO?.trim() ?? '',
          tecnologia: row.TECNOLOGIA ?? '',
          potencia,
          potenciaLimpia: this.potenciaLimpia(potencia),
          cantidad: Number(row.CANTIDAD) || 0,
          tipo: row.TIPO ?? 'CONVENCIONAL',
          municipio: row.MUNICIPIO ?? null,
          clasificacionMercado: row.CLASIFICACION_MERCADO ?? null,
          ubicacion: row.UBICACION ?? null,
        };
      });

      const result = { data, disponible: true };
      await this.cacheManager.set(cacheKey, result, 300);
      return result;
    } catch (error) {
      this.logger.warn(`GTech global no disponible: ${error.message}`);
      return { data: [], disponible: false };
    }
  }

  private async getGlobalOverviewData(): Promise<{
    comparativa: BaseTrafoFinalOut[];
    revisiones: RevisionLuminariaRow[];
    trafosDiagnostico: Set<string>;
    trafosConLuminarias: Set<string>;
    criterioByTrafo: Map<string, 'OK' | 'ACTUALIZAR' | 'SIN_DATOS'>;
    gtechDisponible: boolean;
  }> {
    const cacheKey = 'luminarias:overview:global:v1';
    const cached = await this.cacheManager.get<{
      comparativa: BaseTrafoFinalOut[];
      revisiones: RevisionLuminariaRow[];
      trafosDiagnostico: string[];
      trafosConLuminarias: string[];
      criterioByTrafo: Record<string, 'OK' | 'ACTUALIZAR' | 'SIN_DATOS'>;
      gtechDisponible: boolean;
    }>(cacheKey);
    if (cached) {
      return {
        comparativa: cached.comparativa,
        revisiones: cached.revisiones,
        trafosDiagnostico: new Set(cached.trafosDiagnostico),
        trafosConLuminarias: new Set(cached.trafosConLuminarias),
        criterioByTrafo: new Map(Object.entries(cached.criterioByTrafo)),
        gtechDisponible: cached.gtechDisponible,
      };
    }

    const [sac, gtechResult, trafosDiagnostico, trafosConLuminarias] = await Promise.all([
      this.getGlobalSacLuminarias(),
      this.getGlobalGtechLuminarias(),
      this.getAllDiagnosticTrafos(),
      this.getAllTrafosConLuminarias(),
    ]);

    const sacByTrafo = new Map<string, LuminariaSacOut[]>();
    for (const row of sac) {
      const trafo = row.trafo?.trim();
      if (!trafo) continue;
      if (!sacByTrafo.has(trafo)) sacByTrafo.set(trafo, []);
      sacByTrafo.get(trafo)!.push(row);
    }

    const gtechByTrafo = new Map<string, LuminariaGtechOut[]>();
    for (const row of gtechResult.data) {
      const trafo = row.trafo?.trim();
      if (!trafo) continue;
      if (!gtechByTrafo.has(trafo)) gtechByTrafo.set(trafo, []);
      gtechByTrafo.get(trafo)!.push(row);
    }

    const trafoCodes = new Set<string>([
      ...trafosConLuminarias,
      ...sacByTrafo.keys(),
      ...gtechByTrafo.keys(),
    ]);

    const comparativa: BaseTrafoFinalOut[] = [];
    const criterioByTrafo = new Map<string, 'OK' | 'ACTUALIZAR' | 'SIN_DATOS'>();

    for (const trafo of trafoCodes) {
      const rows = this.buildBaseTrafoFinal(
        sacByTrafo.get(trafo) ?? [],
        gtechByTrafo.get(trafo) ?? [],
        trafo,
      );
      if (!rows.length) continue;
      comparativa.push(...rows);
      criterioByTrafo.set(trafo, this.trafoCriterio(rows));
    }

    const revisionRows = this.normalizeRows<{
      TRAFO: string;
      MACRO: string;
      NUMERO_REVISION: number;
      FECHA_SOLICITUD: Date | string | null;
      FECHA_REVISION: Date | string | null;
    }>(
      await this.oracleService.executeQuery(
        `SELECT T.CODIGO_UBIC_TRANSFORMADOR AS TRAFO,
                R.CLIENTE_ID AS MACRO,
                R.NUMERO_REVISION,
                R.FECHA_SOLICITUD,
                R.FECHA_REVISION
           FROM SAC.REVISIONES@SAC R
           JOIN SAC.CLIENTES@SAC C ON C.CLIENTE_ID = R.CLIENTE_ID AND C.CLASE_SERVICIO = 9
           JOIN SAC.CLI_TECNICO@SAC CT ON CT.CLIENTE_ID = C.CLIENTE_ID
           JOIN SAC.TRANSFORMADORES@SAC T ON T.TRANSFORMADOR_ID = CT.TRANSFORMADOR_ID
          WHERE R.TIPO = 36`,
      ),
    );

    const revisiones: RevisionLuminariaRow[] = revisionRows
      .filter((row) => trafoCodes.has(row.TRAFO?.trim()))
      .map((row) => {
        const trafo = row.TRAFO?.trim() ?? '';
        const parsed = this.parseDate(row.FECHA_SOLICITUD ?? row.FECHA_REVISION);
        const estadoFinal = criterioByTrafo.get(trafo) ?? 'SIN_DATOS';
        return {
          trafo,
          numeroMacro: String(row.MACRO ?? ''),
          numeroRevision: row.NUMERO_REVISION,
          fechaSolicitud: this.formatDateEs(row.FECHA_SOLICITUD),
          fechaRevision: this.formatDateEs(row.FECHA_REVISION),
          anio: parsed ? parsed.getFullYear() : null,
          mes: parsed ? parsed.getMonth() + 1 : null,
          estadoFinal,
        };
      })
      .sort((a, b) => b.numeroRevision - a.numeroRevision);

    await this.cacheManager.set(
      cacheKey,
      {
        comparativa,
        revisiones,
        trafosDiagnostico: [...trafosDiagnostico],
        trafosConLuminarias: [...trafosConLuminarias],
        criterioByTrafo: Object.fromEntries(criterioByTrafo),
        gtechDisponible: gtechResult.disponible,
      },
      300,
    );

    return {
      comparativa,
      revisiones,
      trafosDiagnostico,
      trafosConLuminarias,
      criterioByTrafo,
      gtechDisponible: gtechResult.disponible,
    };
  }

  private applyOverviewScope(
    trafosDiagnostico: Set<string>,
    trafosConLuminarias: Set<string>,
    filters: LuminariasOverviewFilters,
  ) {
    const trafoFilter = filters.trafo?.replace(/\s+/g, '').toUpperCase() || '';
    const regionalPrefix = this.getRegionalTrafoPrefix(filters.regional);

    let scopedDiagnostic = [...trafosDiagnostico];
    let scopedLuminarias = [...trafosConLuminarias];

    if (regionalPrefix) {
      scopedDiagnostic = scopedDiagnostic.filter((trafo) =>
        trafo.toUpperCase().startsWith(regionalPrefix),
      );
      scopedLuminarias = scopedLuminarias.filter((trafo) =>
        trafo.toUpperCase().startsWith(regionalPrefix),
      );
    }

    if (trafoFilter) {
      scopedDiagnostic = scopedDiagnostic.filter((trafo) =>
        trafo.toUpperCase().includes(trafoFilter),
      );
      scopedLuminarias = scopedLuminarias.filter((trafo) =>
        trafo.toUpperCase().includes(trafoFilter),
      );
    }

    return {
      scopedDiagnostic: new Set(scopedDiagnostic),
      scopedLuminarias: new Set(scopedLuminarias),
    };
  }

  private buildOverviewStats(
    comparativa: BaseTrafoFinalOut[],
    criterioByTrafo: Map<string, 'OK' | 'ACTUALIZAR' | 'SIN_DATOS'>,
    scopedDiagnostic: Set<string>,
    scopedLuminarias: Set<string>,
    gtechDisponible: boolean,
  ): LuminariasOverviewStats {
    const trafosEnComparativa = new Set(comparativa.map((row) => row.trafo));
    const trafosFrenteLum = new Set(
      [...scopedLuminarias].filter((trafo) => trafosEnComparativa.has(trafo)),
    );

    let trafosActualizados = 0;
    let trafosDesactualizados = 0;
    for (const trafo of trafosFrenteLum) {
      const criterio = criterioByTrafo.get(trafo) ?? 'SIN_DATOS';
      if (criterio === 'OK') trafosActualizados += 1;
      else if (criterio === 'ACTUALIZAR') trafosDesactualizados += 1;
    }

    return {
      totalTrafos: scopedDiagnostic.size,
      trafosFrenteLum: trafosFrenteLum.size,
      trafosActualizados,
      trafosDesactualizados,
      gtechDisponible,
      fechaActualizacion: new Date().toISOString(),
    };
  }

  async getOverview(filters: LuminariasOverviewFilters = {}): Promise<LuminariasOverviewResponse> {
    const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 50));
    const pageComparativa = Math.max(1, filters.pageComparativa ?? 1);
    const pageRevisiones = Math.max(1, filters.pageRevisiones ?? 1);

    const global = await this.getGlobalOverviewData();
    const { scopedDiagnostic, scopedLuminarias } = this.applyOverviewScope(
      global.trafosDiagnostico,
      global.trafosConLuminarias,
      filters,
    );

    const scopedTrafoSet = new Set([...scopedDiagnostic, ...scopedLuminarias]);

    let comparativa = global.comparativa.filter((row) => scopedTrafoSet.has(row.trafo));
    if (filters.criterio) {
      comparativa = comparativa.filter((row) => row.criterio === filters.criterio);
    }
    if (filters.estadoLuminarias) {
      comparativa = comparativa.filter(
        (row) => global.criterioByTrafo.get(row.trafo) === filters.estadoLuminarias,
      );
    }

    let revisiones = global.revisiones.filter((row) => scopedTrafoSet.has(row.trafo));
    if (filters.estadoLuminarias) {
      revisiones = revisiones.filter((row) => row.estadoFinal === filters.estadoLuminarias);
    }
    if (filters.anoSolicitud) {
      revisiones = revisiones.filter((row) => row.anio === filters.anoSolicitud);
    }
    if (filters.mesSolicitud) {
      revisiones = revisiones.filter((row) => row.mes === filters.mesSolicitud);
    }

    const stats = this.buildOverviewStats(
      comparativa,
      global.criterioByTrafo,
      scopedDiagnostic,
      scopedLuminarias,
      global.gtechDisponible,
    );

    const compStart = (pageComparativa - 1) * pageSize;
    const revStart = (pageRevisiones - 1) * pageSize;

    return {
      comparativa: {
        data: comparativa.slice(compStart, compStart + pageSize),
        total: comparativa.length,
        page: pageComparativa,
        pageSize,
      },
      revisiones: {
        data: revisiones.slice(revStart, revStart + pageSize),
        total: revisiones.length,
        page: pageRevisiones,
        pageSize,
      },
      stats,
    };
  }
}
