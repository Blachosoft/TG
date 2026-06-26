import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { OracleService } from '@/database/oracle.service';

// ─── Tipos ────────────────────────────────────────────────────────────────────

type RevisionRow = {
  NUMERO_REVISION: number;
  CLIENTE_ID: string;
  NUMERO_PROCESO: string;
  TIPO: number;
  MOTIVO: string;
  ESTADO: string;
  USER_SISTEMA: string;
  USER_INSERT: string;
  FECHA_SOLICITUD: Date;
  FECHA_REVISION: Date;
  FECHA_SISTEMA: Date;
  REVISOR: string;
  RESPONSABLE: string;
  OBSERVACION: string;
  INGRESO: string;
};

type ClienteRow = {
  CLIENTE_ID: string;
  ZONA: number;
  TARIFA: string;
  CLASE_SERVICIO: string;
  NRO_MEDIDORES: number;
};

type CliTecnicoRow = {
  CLIENTE_ID: string;
  TRANSFORMADOR_ID: string;
};

type TransformadorRow = {
  TRANSFORMADOR_ID: string;
  CIRCUITO: string;
  CODIGO_UBIC_TRANSFORMADOR: string;
  MACROMEDIDOR_PRINCIPAL: string;
};

type MultitablaRow = {
  TABLA: string;
  CODIGO_NUM: string;
  CODIGO_CAR: string;
  DESCRIPCION: string;
  VALOR_1?: string;
  VALOR_2?: string;
};

export type OrdenOut = {
  numeroRevision: number;
  clienteId: string;
  numeroProceso: string;
  tipo: number;
  tipoOrden: string;
  motivoCodigo: string;
  motivo: string;
  estadoInspeccion: string;
  userSistema: string;
  userInsert: string;
  fechaSolicitud: string;
  fechaRevision: string;
  fechaSistema: string;
  regional: number | null;
  cedulaCuadrilla: string;
  cuadrilla: string;
  circuito: string;
  trafo: string;
  macromedidor: string | null;
  tarifa: string;
  claseServicio: string;
  contratista: string;
  aplicacionOrigen: string;
  cantMedidores: number;
  codigoCierre: string;
  descCierre: string;
};

export type OrdenesStatsResult = {
  anomalia: number;
  fraude: number;
  noEjecutada: number;
  normal: number;
  total: number;
};

type OrdenesFilters = {
  trafo?: string;
  fechaDesde?: string;
  fechaHasta?: string;
  tipo?: number;
  estado?: string;
  page?: number;
  pageSize?: number;
};

@Injectable()
export class OrdenesService {
  constructor(
    private readonly oracleService: OracleService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  // ─── Utilidades privadas ────────────────────────────────────────────────────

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

  private formatDate(value?: Date): string {
    if (!value) return '';
    const d = String(value.getDate()).padStart(2, '0');
    const m = String(value.getMonth() + 1).padStart(2, '0');
    return `${d}/${m}/${value.getFullYear()}`;
  }

  // ─── findAll: lista de órdenes con lógica UNION resuelta en código ──────────

  /**
   * Lista órdenes de inspección.
   * Replica la tabla `Ordenes` del Power BI:
   * - Rama 1: revisiones con REVISOR asignado que pertenece a contratistas 5200/5100/5300
   * - Rama 2: revisiones sin REVISOR donde RESPONSABLE IN ('5200','5100','5300')
   * El UNION y el enriquecimiento desde catálogos se hace en código (sin JOINs en el SQL base).
   */
  async findAll(filters: OrdenesFilters = {}): Promise<{ data: OrdenOut[]; total: number; page: number; pageSize: number }> {
    const { trafo, fechaDesde, fechaHasta, tipo, estado, page = 1, pageSize = 100 } = filters;
    const cacheKey = `ordenes:list:v2:${JSON.stringify(filters)}`;
    const cached = await this.cacheManager.get<{ data: OrdenOut[]; total: number; page: number; pageSize: number }>(cacheKey);
    if (cached) return cached;

    const binds: Record<string, any> = {};
    let dateClause = '';
    if (fechaDesde && fechaHasta) {
      binds.fechaDesde = new Date(`${fechaDesde}T00:00:00`);
      binds.fechaHasta = new Date(`${fechaHasta}T23:59:59`);
      dateClause = 'AND TRUNC(FECHA_SISTEMA) BETWEEN :fechaDesde AND :fechaHasta';
    } else if (fechaDesde) {
      binds.fechaDesde = new Date(`${fechaDesde}T00:00:00`);
      dateClause = 'AND TRUNC(FECHA_SISTEMA) >= :fechaDesde';
    } else if (fechaHasta) {
      binds.fechaHasta = new Date(`${fechaHasta}T23:59:59`);
      dateClause = 'AND TRUNC(FECHA_SISTEMA) <= :fechaHasta';
    }

    const tipoClause = tipo ? `AND TIPO = ${Number(tipo)}` : '';
    const estadoClause = estado ? `AND ESTADO = :estado` : '';
    if (estado) binds.estado = estado;

    // Resolver filtro de trafo en código (no en SQL)
    let clienteIdsFilter: string[] = [];
    if (trafo) {
      const transformadores = this.normalizeRows<TransformadorRow>(
        await this.oracleService.executeQuery(
          `SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR
             FROM SAC.TRANSFORMADORES@SAC
            WHERE CODIGO_UBIC_TRANSFORMADOR = :trafo`,
          { trafo },
        ),
      );
      if (!transformadores.length) return { data: [], total: 0, page, pageSize };
      const cliTec = await this.queryByIn<CliTecnicoRow>(
        'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
        'TRANSFORMADOR_ID',
        transformadores.map((r) => r.TRANSFORMADOR_ID),
        'trO',
      );
      clienteIdsFilter = cliTec.map((r) => r.CLIENTE_ID);
      if (!clienteIdsFilter.length) return { data: [], total: 0, page, pageSize };
    }

    // ── Rama 1: con REVISOR de contratistas conocidos ─────────────────────────
    const rama1BaseQuery = `
      SELECT NUMERO_REVISION, CLIENTE_ID, NUMERO_PROCESO, TIPO, MOTIVO, ESTADO,
             USER_SISTEMA, USER_INSERT, FECHA_SOLICITUD, FECHA_REVISION, FECHA_SISTEMA,
             REVISOR, NULL AS RESPONSABLE, OBSERVACION, INGRESO
        FROM SAC.REVISIONES@SAC
       WHERE REVISOR IS NOT NULL
         AND REVISOR IN (
               SELECT CODIGO_NUM FROM SAC.MULTITABLA@SAC
                WHERE TABLA = 'REVISORES' AND VALOR_2 IN ('5200','5100','5300')
             )
         ${dateClause} ${tipoClause} ${estadoClause}
    `;

    // ── Rama 2: sin REVISOR, con RESPONSABLE ──────────────────────────────────
    const rama2BaseQuery = `
      SELECT NUMERO_REVISION, CLIENTE_ID, NUMERO_PROCESO, TIPO, MOTIVO, ESTADO,
             USER_SISTEMA, USER_INSERT, FECHA_SOLICITUD, FECHA_REVISION, FECHA_SISTEMA,
             NULL AS REVISOR, RESPONSABLE, OBSERVACION, INGRESO
        FROM SAC.REVISIONES@SAC
       WHERE REVISOR IS NULL
         AND RESPONSABLE IN ('5200','5100','5300')
         ${dateClause} ${tipoClause} ${estadoClause}
    `;

    let [rama1Rows, rama2Rows] = await Promise.all([
      this.oracleService.executeQuery<RevisionRow>(rama1BaseQuery, binds),
      this.oracleService.executeQuery<RevisionRow>(rama2BaseQuery, binds),
    ]);

    let allRows = [...this.normalizeRows<RevisionRow>(rama1Rows), ...this.normalizeRows<RevisionRow>(rama2Rows)];

    // Deduplicar por NUMERO_REVISION (en caso de solape)
    const seen = new Set<number>();
    allRows = allRows.filter((r) => {
      if (seen.has(r.NUMERO_REVISION)) return false;
      seen.add(r.NUMERO_REVISION);
      return true;
    });

    // Aplicar filtro de trafo en código
    if (clienteIdsFilter.length) {
      const set = new Set(clienteIdsFilter);
      allRows = allRows.filter((r) => set.has(String(r.CLIENTE_ID)));
    }

    allRows.sort((a, b) => b.NUMERO_REVISION - a.NUMERO_REVISION);

    const total = allRows.length;
    const pageRows = allRows.slice((page - 1) * pageSize, page * pageSize);

    if (!pageRows.length) return { data: [], total, page, pageSize };

    // ── Enriquecer con catálogos en código ────────────────────────────────────

    const clienteIds = [...new Set(pageRows.map((r) => String(r.CLIENTE_ID)))];
    const revisorIds = [...new Set(pageRows.map((r) => r.REVISOR).filter((v) => v !== null && v !== undefined))].map(String);
    const tipoIds = [...new Set(pageRows.map((r) => r.TIPO).filter((v) => v !== null && v !== undefined))];
    const observacionIds = [...new Set(pageRows.map((r) => r.OBSERVACION).filter((v) => v !== null && v !== undefined))].map(String);
    const motivoIds = [...new Set(pageRows.map((r) => r.MOTIVO).filter((v) => v !== null && v !== undefined))].map(String);

    // Catálogos en paralelo para minimizar tiempo de espera
    const [clientes, cliTec, multiRevisores, multiTipos] = await Promise.all([
      this.queryByIn<ClienteRow>(
        `SELECT CLIENTE_ID, ZONA, TARIFA, CLASE_SERVICIO, NRO_MEDIDORES
           FROM SAC.CLIENTES@SAC WHERE 1=1`,
        'CLIENTE_ID',
        clienteIds,
        'cliE',
      ),
      this.queryByIn<CliTecnicoRow>(
        'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
        'CLIENTE_ID',
        clienteIds,
        'cliTe',
      ),
      revisorIds.length
        ? this.queryByIn<MultitablaRow>(
            `SELECT CODIGO_NUM, DESCRIPCION, VALOR_1, VALOR_2
               FROM SAC.MULTITABLA@SAC WHERE TABLA = 'REVISORES'`,
            'CODIGO_NUM',
            revisorIds,
            'rev',
          )
        : Promise.resolve([] as MultitablaRow[]),
      tipoIds.length
        ? this.queryByIn<MultitablaRow>(
            `SELECT CODIGO_NUM, CODIGO_CAR, DESCRIPCION
               FROM SAC.MULTITABLA@SAC WHERE TABLA = 'REV_TIPO'`,
            'CODIGO_NUM',
            tipoIds.map(String),
            'tipo',
          )
        : Promise.resolve([] as MultitablaRow[]),
    ]);

    // Transformadores para trafo/circuito/macro
    const transformadorIds = [...new Set(cliTec.map((r) => r.TRANSFORMADOR_ID))];
    const transformadores = await this.queryByIn<TransformadorRow>(
      `SELECT TRANSFORMADOR_ID, CIRCUITO, CODIGO_UBIC_TRANSFORMADOR, MACROMEDIDOR_PRINCIPAL
         FROM SAC.TRANSFORMADORES@SAC WHERE 1=1`,
      'TRANSFORMADOR_ID',
      transformadorIds,
      'trE',
    );

    // CODIGO_CAR de los tipos para cruzar en REV_OBSERVACION y REV_MOTIVO
    const tipoCarCodes = [...new Set(multiTipos.map((r) => r.CODIGO_CAR).filter(Boolean))];

    const [multiObs, multiMotivo, multiTarifas, multiClase] = await Promise.all([
      observacionIds.length && tipoCarCodes.length
        ? this.normalizeRows<MultitablaRow>(
            await this.oracleService.executeQuery(
              `SELECT CODIGO_NUM, CODIGO_CAR, DESCRIPCION
                 FROM SAC.MULTITABLA@SAC
                WHERE TABLA = 'REV_OBSERVACION'
                  AND CODIGO_NUM IN (${observacionIds.map((_, i) => `:obs${i}`).join(', ')})
                  AND CODIGO_CAR IN (${tipoCarCodes.map((_, i) => `:obsCar${i}`).join(', ')})`,
              Object.fromEntries([
                ...observacionIds.map((v, i) => [`obs${i}`, v]),
                ...tipoCarCodes.map((v, i) => [`obsCar${i}`, v]),
              ]),
            ),
          )
        : Promise.resolve([] as MultitablaRow[]),
      motivoIds.length && tipoCarCodes.length
        ? this.normalizeRows<MultitablaRow>(
            await this.oracleService.executeQuery(
              `SELECT CODIGO_NUM, CODIGO_CAR, DESCRIPCION
                 FROM SAC.MULTITABLA@SAC
                WHERE TABLA = 'REV_MOTIVO'
                  AND CODIGO_NUM IN (${motivoIds.map((_, i) => `:mot${i}`).join(', ')})
                  AND CODIGO_CAR IN (${tipoCarCodes.map((_, i) => `:motCar${i}`).join(', ')})`,
              Object.fromEntries([
                ...motivoIds.map((v, i) => [`mot${i}`, v]),
                ...tipoCarCodes.map((v, i) => [`motCar${i}`, v]),
              ]),
            ),
          )
        : Promise.resolve([] as MultitablaRow[]),
      this.queryByIn<MultitablaRow>(
        `SELECT CODIGO_NUM, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'TARIFAS'`,
        'CODIGO_NUM',
        [...new Set(clientes.map((r) => r.TARIFA).filter(Boolean))],
        'tar',
      ),
      this.queryByIn<MultitablaRow>(
        `SELECT CODIGO_NUM, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'CLASE_SERVICIO'`,
        'CODIGO_NUM',
        [...new Set(clientes.map((r) => r.CLASE_SERVICIO).filter(Boolean))],
        'cs',
      ),
    ]);

    // ── Mapas de lookup ───────────────────────────────────────────────────────
    const clienteById = new Map(clientes.map((r) => [String(r.CLIENTE_ID), r]));
    const cliTecByCliente = new Map(cliTec.map((r) => [String(r.CLIENTE_ID), r]));
    const trafoById = new Map(transformadores.map((r) => [String(r.TRANSFORMADOR_ID), r]));
    const revisorById = new Map(multiRevisores.map((r) => [String(r.CODIGO_NUM), r]));
    const tipoByNum = new Map(multiTipos.map((r) => [String(r.CODIGO_NUM), r]));
    const obsKey = (num: string, car: string) => `${num}|${car}`;
    const obsDesc = new Map(multiObs.map((r) => [obsKey(String(r.CODIGO_NUM), r.CODIGO_CAR), r.DESCRIPCION]));
    const motDesc = new Map(multiMotivo.map((r) => [obsKey(String(r.CODIGO_NUM), r.CODIGO_CAR), r.DESCRIPCION]));
    const tarifaDesc = new Map(multiTarifas.map((r) => [String(r.CODIGO_NUM), r.DESCRIPCION]));
    const claseDesc = new Map(multiClase.map((r) => [String(r.CODIGO_NUM), r.DESCRIPCION]));

    // ── Ensamblar salida en código ─────────────────────────────────────────────
    const data: OrdenOut[] = pageRows.map((rev) => {
      const cli = clienteById.get(String(rev.CLIENTE_ID));
      const cliT = cliTecByCliente.get(String(rev.CLIENTE_ID));
      const trafoRow = cliT ? trafoById.get(String(cliT.TRANSFORMADOR_ID)) : undefined;
      const revisor = revisorById.get(String(rev.REVISOR));
      const tipoRow = tipoByNum.get(String(rev.TIPO));
      const tipoCar = tipoRow?.CODIGO_CAR ?? '';

      // Contratista: puede venir de REVISOR.VALOR_2 (rama 1) o RESPONSABLE (rama 2)
      const contratistaCode = revisor?.VALOR_2 ?? String(rev.RESPONSABLE ?? '');
      // Cuadrilla: descripción del revisor; cédula de cuadrilla: VALOR_1
      const cuadrilla = revisor?.DESCRIPCION ?? '';
      const cedulaCuadrilla = revisor?.VALOR_1 ?? '';

      return {
        numeroRevision: rev.NUMERO_REVISION,
        clienteId: String(rev.CLIENTE_ID),
        numeroProceso: rev.NUMERO_PROCESO ?? '',
        tipo: rev.TIPO,
        tipoOrden: tipoRow?.DESCRIPCION ?? '',
        motivoCodigo: String(rev.MOTIVO ?? ''),
        motivo: rev.MOTIVO ? (motDesc.get(obsKey(String(rev.MOTIVO), tipoCar)) ?? '') : '',
        estadoInspeccion: rev.ESTADO ?? '',
        userSistema: rev.USER_SISTEMA ?? '',
        userInsert: rev.USER_INSERT ?? '',
        fechaSolicitud: this.formatDate(rev.FECHA_SOLICITUD),
        fechaRevision: this.formatDate(rev.FECHA_REVISION),
        fechaSistema: this.formatDate(rev.FECHA_SISTEMA),
        regional: cli ? cli.ZONA * 1000 : null,
        cedulaCuadrilla,
        cuadrilla,
        circuito: trafoRow?.CIRCUITO ?? '',
        trafo: trafoRow?.CODIGO_UBIC_TRANSFORMADOR ?? '',
        macromedidor: trafoRow?.MACROMEDIDOR_PRINCIPAL ?? null,
        tarifa: cli ? (tarifaDesc.get(cli.TARIFA) ?? '') : '',
        claseServicio: cli ? (claseDesc.get(cli.CLASE_SERVICIO) ?? '') : '',
        contratista: contratistaCode,
        aplicacionOrigen: rev.INGRESO ?? '',
        cantMedidores: cli?.NRO_MEDIDORES ?? 0,
        codigoCierre: String(rev.OBSERVACION ?? ''),
        descCierre: rev.OBSERVACION ? (obsDesc.get(obsKey(String(rev.OBSERVACION), tipoCar)) ?? '') : '',
      };
    });

    const result = { data, total, page, pageSize };
    await this.cacheManager.set(cacheKey, result, 180);
    return result;
  }

  // ─── getStats (ya existía) ────────────────────────────────────────────────

  async getStats(fechaDesde?: string, fechaHasta?: string): Promise<OrdenesStatsResult> {
    const cacheKey = `ordenes:stats:v1:${fechaDesde || ''}:${fechaHasta || ''}`;
    const cached = await this.cacheManager.get<OrdenesStatsResult>(cacheKey);
    if (cached) return cached;

    const binds: Record<string, any> = {};
    let dateClause = '';

    if (fechaDesde && fechaHasta) {
      binds.fechaDesde = new Date(`${fechaDesde}T00:00:00`);
      binds.fechaHasta = new Date(`${fechaHasta}T23:59:59`);
      dateClause = 'AND TRUNC(R.FECHA_REVISION) BETWEEN :fechaDesde AND :fechaHasta';
    } else if (fechaDesde) {
      binds.fechaDesde = new Date(`${fechaDesde}T00:00:00`);
      dateClause = 'AND TRUNC(R.FECHA_REVISION) >= :fechaDesde';
    } else if (fechaHasta) {
      binds.fechaHasta = new Date(`${fechaHasta}T23:59:59`);
      dateClause = 'AND TRUNC(R.FECHA_REVISION) <= :fechaHasta';
    }

    // Uses the same union-like logic from Ordenes.sql:
    // Branch 1: REVISOR assigned and belongs to contratistas 5200/5100/5300
    // Branch 2: REVISOR null and RESPONSABLE in 5200/5100/5300
    const query = `
      SELECT
        SUM(CASE WHEN R.OBSERVACION IN (8,9,10,11,13,15,16,61,92,99,158,172,174,175,177,178,193,444,450,449,2,465)
                 THEN 1 ELSE 0 END) AS ANOMALIA,
        SUM(CASE WHEN R.OBSERVACION IN (31,90,121,159,160,161,162,163,164,165,166,169,170,171,173,176,179,191,192,287,288,289,456,435)
                 THEN 1 ELSE 0 END) AS FRAUDE,
        SUM(CASE WHEN R.OBSERVACION IN (12,27,53,77,85,107,108,109,150,185,417,418,421,424,427,428,430,433,434,435,436,437,438,443,290)
                 THEN 1 ELSE 0 END) AS NO_EJECUTADA,
        COUNT(*) AS TOTAL
      FROM SAC.REVISIONES@SAC R
      WHERE R.TIPO = 9
        ${dateClause}
        AND (
          (
            R.REVISOR IS NOT NULL
            AND R.REVISOR IN (
              SELECT CODIGO_NUM
              FROM SAC.MULTITABLA@SAC
              WHERE TABLA = 'REVISORES'
                AND VALOR_2 IN ('5200', '5100', '5300')
            )
          )
          OR (
            R.REVISOR IS NULL
            AND R.RESPONSABLE IN ('5200', '5100', '5300')
          )
        )
    `;

    const rows = await this.oracleService.executeQuery<{
      ANOMALIA: number;
      FRAUDE: number;
      NO_EJECUTADA: number;
      TOTAL: number;
    }>(query, binds);

    const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    const anomalia = Number(row?.ANOMALIA ?? 0);
    const fraude = Number(row?.FRAUDE ?? 0);
    const noEjecutada = Number(row?.NO_EJECUTADA ?? 0);
    const total = Number(row?.TOTAL ?? 0);
    const normal = total - anomalia - fraude - noEjecutada;

    const result: OrdenesStatsResult = { anomalia, fraude, noEjecutada, normal: normal < 0 ? 0 : normal, total };
    await this.cacheManager.set(cacheKey, result, 300);
    return result;
  }
}
