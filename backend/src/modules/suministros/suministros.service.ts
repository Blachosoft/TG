import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { AppCacheService } from '@/cache/app-cache.service';
import { OracleService } from '@/database/oracle.service';

// ─── Tipos de fila ────────────────────────────────────────────────────────────

type ClienteRow = {
  CLIENTE_ID: string;
  ZONA: number;
  CICLO: string;
  DEPTO: string;
  MUNICIPIO: string;
  BARRIO: string;
  ESTADO_CLIENTE: string;
  CLASE_SERVICIO: string;
  TARIFA: string;
};

type CliTecnicoRow = {
  CLIENTE_ID: string;
  TRANSFORMADOR_ID: string;
};

type TransformadorRow = {
  TRANSFORMADOR_ID: string;
  CODIGO_UBIC_TRANSFORMADOR: string;
  MACROMEDIDOR_PRINCIPAL: string;
};

type MultitablaRow = {
  CODIGO_NUM: string;
  CODIGO_CAR: string;
  DESCRIPCION: string;
};

type AforoRow = {
  CLIENTE_ID: string;
  NUMERO_REVISION: number;
  CODIGO: string;
  DESCRIPCION: string;
  CANTIDAD: number;
  CARGA: number;
  FACTOR_HORAS: number;
  KWH_AFORO: number;
  TRAFO: string;
};

type RevisionOrdenRow = {
  NUMERO_REVISION: number;
  CLIENTE_ID: string;
  TIPO: number;
  ESTADO: string;
  MOTIVO: string;
  OBSERVACION: string;
  FECHA_SOLICITUD: Date;
  FECHA_SISTEMA: Date;
  REVISOR: string;
  RESPONSABLE: string;
};

type RevisionBaseRow = {
  NUMERO_REVISION: number;
  CLIENTE_ID: string;
};

type NotifRawRow = {
  NUMERO_REVISION: number;
  NOTIFICACION_ID: string;
  ITEM_ID: string;
  LISTA_ID: string;
  DESCRIPCION: string;
  ITEM_ID_PADRE: string | null;
  LISTA_ID_PADRE: string | null;
};

type ReporteRow = {
  NUMERO_REVISION: number;
  DESC_NOTIFICACION: string;
  DESC_ITEM_ID: string;
  DESC_LISTA_ID: string;
  DESC_ITEM_ID_HIJO: string | null;
};

const NSU_CANTIDAD_RULES = [
  { key: 'legalizados' as const, descItemId: 'Energia legalizada' },
  { key: 'noLegalizados' as const, descItemId: 'Energia no legalizada' },
  { key: 'porLegalizar' as const, descItemId: 'Energia por Legalizar' },
];

type MunicipioRow = {
  DEPTO: string;
  MUNICIPIO: string;
  DESCRIPCION: string;
};

export type NuevoSuministroOut = {
  numeroRevision: number;
  clienteId: string;
  trafo: string;
  macromedidor: string | null;
  circuito: string | null;
  regional: number | null;
  tarifa: string | null;
  claseServicio: string | null;
  municipio: string | null;
  barrio: string | null;
  estado: string;
  estadoLabel: string | null;
  motivo: string | null;
  fechaSolicitud: string;
  fechaSistema: string;
};

export type SuministrosStats = {
  legalizados: number;
  porLegalizar: number;
  noLegalizados: number;
  totalNuevosSuministros: number;
  fechaActualizacion: string;
};

export type LuminariaOut = {
  clienteId: string;
  numeroRevision: number;
  descripcion: string;
  cantidad: number;
  carga: number;
  factorHoras: number;
  kwhAforo: number;
  trafo: string;
};

export type ClienteTrafoOut = {
  clienteId: string;
  trafo: string;
  macromedidor: string | null;
};

@Injectable()
export class SuministrosService {
  constructor(
    private readonly oracleService: OracleService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private readonly appCache: AppCacheService,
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

  private normalizeText(value?: string) {
    return (value || '')
      .toString()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
  }

  private parseCantidad(value?: string | null): number {
    if (!value) return 0;
    const parsed = Number(String(value).replace(/[^\d.-]/g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private suministrosCacheTtl(): number {
    return this.appCache.ttl.stats;
  }

  /** Misma lógica que Ordenes.sql / tabla Ordenes del Power BI. */
  private buildOrdenesContratistaClause(alias = 'R'): string {
    return `(
      (
        ${alias}.REVISOR IS NOT NULL
        AND ${alias}.REVISOR IN (
          SELECT CODIGO_NUM
          FROM SAC.MULTITABLA@SAC
          WHERE TABLA = 'REVISORES'
            AND VALOR_2 IN ('5200', '5100', '5300')
        )
      )
      OR (
        ${alias}.REVISOR IS NULL
        AND ${alias}.RESPONSABLE IN ('5200', '5100', '5300')
      )
    )`;
  }

  /** Trafos con diagnóstico (RCP_DIAGNOSTICOS / tipo 36). */
  private buildDiagnosticTrafoSubquery(): string {
    return `
      SELECT DISTINCT T2.CODIGO_UBIC_TRANSFORMADOR
      FROM SAC.REVISIONES@SAC R2
      INNER JOIN SAC.CLI_TECNICO@SAC CT2 ON CT2.CLIENTE_ID = R2.CLIENTE_ID
      INNER JOIN SAC.TRANSFORMADORES@SAC T2 ON T2.TRANSFORMADOR_ID = CT2.TRANSFORMADOR_ID
      WHERE R2.TIPO = 36
        AND T2.CODIGO_UBIC_TRANSFORMADOR IS NOT NULL
    `;
  }

  private buildNuevosSuministrosParts(filters: {
    trafoId?: string;
    fechaDesde?: string;
    fechaHasta?: string;
    estado?: string;
    search?: string;
  }) {
    const binds: Record<string, any> = { tipo: 8 };
    const conditions: string[] = [
      'R.TIPO = :tipo',
      this.buildOrdenesContratistaClause('R'),
      `T.CODIGO_UBIC_TRANSFORMADOR IN (${this.buildDiagnosticTrafoSubquery()})`,
    ];

    if (filters.fechaDesde && filters.fechaHasta) {
      binds.fechaDesde = new Date(`${filters.fechaDesde}T00:00:00`);
      binds.fechaHasta = new Date(`${filters.fechaHasta}T23:59:59`);
      conditions.push('TRUNC(R.FECHA_SISTEMA) BETWEEN :fechaDesde AND :fechaHasta');
    }

    if (filters.estado) {
      binds.estado = filters.estado.toUpperCase();
      conditions.push('R.ESTADO = :estado');
    }

    if (filters.search?.trim()) {
      binds.search = `%${filters.search.trim()}%`;
      conditions.push('TO_CHAR(R.CLIENTE_ID) LIKE :search');
    }

    const fromClause = `
      FROM SAC.REVISIONES@SAC R
      INNER JOIN SAC.CLI_TECNICO@SAC CT ON CT.CLIENTE_ID = R.CLIENTE_ID
      INNER JOIN SAC.TRANSFORMADORES@SAC T ON T.TRANSFORMADOR_ID = CT.TRANSFORMADOR_ID
    `;

    if (filters.trafoId) {
      binds.trafo = filters.trafoId;
      conditions.push('T.CODIGO_UBIC_TRANSFORMADOR = :trafo');
    }

    return {
      fromClause,
      whereClause: conditions.join(' AND '),
      binds,
      selectList: `R.NUMERO_REVISION, R.CLIENTE_ID, R.TIPO, R.ESTADO, R.MOTIVO,
                     R.OBSERVACION, R.FECHA_SOLICITUD, R.FECHA_SISTEMA,
                     R.REVISOR, R.RESPONSABLE`,
    };
  }

  private buildNuevosSuministrosListQuery(filters: {
    trafoId?: string;
    fechaDesde?: string;
    fechaHasta?: string;
    estado?: string;
    search?: string;
  }) {
    const parts = this.buildNuevosSuministrosParts(filters);
    return {
      query: `
        SELECT ${parts.selectList}
        ${parts.fromClause}
        WHERE ${parts.whereClause}
        ORDER BY R.FECHA_SISTEMA DESC, R.NUMERO_REVISION DESC
      `,
      binds: parts.binds,
    };
  }

  private async countNuevosSuministros(filters: {
    trafoId?: string;
    fechaDesde?: string;
    fechaHasta?: string;
    estado?: string;
    search?: string;
  }): Promise<number> {
    const parts = this.buildNuevosSuministrosParts(filters);
    const cacheKey = this.appCache.buildKey('suministros', 'nuevos', 'count', 'v3', JSON.stringify(filters));

    return this.appCache.getOrSet(cacheKey, this.suministrosCacheTtl(), async () => {
      const rows = await this.oracleService.executeQuery<{ TOTAL: number }>(
        `SELECT COUNT(*) AS TOTAL ${parts.fromClause} WHERE ${parts.whereClause}`,
        parts.binds,
        { cacheKey: `${cacheKey}:oracle` },
      );
      return Number(rows[0]?.TOTAL ?? 0);
    });
  }

  private async enrichNuevosSuministrosPage(
    pageData: RevisionOrdenRow[],
    trafoId?: string,
  ): Promise<NuevoSuministroOut[]> {
    if (!pageData.length) return [];

    let trafoByCliente = new Map<string, string>();
    let macroByCliente = new Map<string, string | null>();

    const clienteIds = [...new Set(pageData.map((r) => r.CLIENTE_ID))];
    const estadoCodes = [...new Set(pageData.map((r) => r.ESTADO).filter(Boolean))];

    if (trafoId) {
      const resolved = await this.getClienteIdsByTrafo(trafoId);
      trafoByCliente = resolved.trafoByCliente;
      macroByCliente = resolved.macroByCliente;
    } else {
      const cliTec = await this.queryByIn<CliTecnicoRow>(
        'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
        'CLIENTE_ID',
        clienteIds,
        'cliT',
      );
      const trIds = [...new Set(cliTec.map((r) => r.TRANSFORMADOR_ID))];
      const trafos = await this.queryByIn<TransformadorRow>(
        `SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR, MACROMEDIDOR_PRINCIPAL
           FROM SAC.TRANSFORMADORES@SAC WHERE 1=1`,
        'TRANSFORMADOR_ID',
        trIds,
        'trN',
      );
      const trafoCodeById = new Map(trafos.map((r) => [r.TRANSFORMADOR_ID, r.CODIGO_UBIC_TRANSFORMADOR]));
      const macroById = new Map(trafos.map((r) => [r.TRANSFORMADOR_ID, r.MACROMEDIDOR_PRINCIPAL ?? null]));
      for (const r of cliTec) {
        trafoByCliente.set(r.CLIENTE_ID, trafoCodeById.get(r.TRANSFORMADOR_ID) ?? '');
        macroByCliente.set(r.CLIENTE_ID, macroById.get(r.TRANSFORMADOR_ID) ?? null);
      }
    }

    const clientes = await this.queryByIn<ClienteRow>(
      `SELECT CLIENTE_ID, ZONA, CICLO, DEPTO, MUNICIPIO, BARRIO, CLASE_SERVICIO, TARIFA
         FROM SAC.CLIENTES@SAC WHERE 1=1`,
      'CLIENTE_ID',
      clienteIds,
      'cliD',
    );

    const claseServicioIds = [...new Set(clientes.map((r) => r.CLASE_SERVICIO).filter(Boolean))];
    const tarifaIds = [...new Set(clientes.map((r) => r.TARIFA).filter(Boolean))];
    const deptoIds = [...new Set(clientes.map((r) => r.DEPTO).filter(Boolean))];
    const municipioIds = [...new Set(clientes.map((r) => r.MUNICIPIO).filter(Boolean))];

    const [multiClase, multiTarifa, multiMunicipios, multiEstados] = await Promise.all([
      this.queryByIn<MultitablaRow>(
        `SELECT CODIGO_NUM, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'CLASE_SERVICIO'`,
        'CODIGO_NUM',
        claseServicioIds,
        'cs',
      ),
      this.queryByIn<MultitablaRow>(
        `SELECT CODIGO_NUM, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'TARIFAS'`,
        'CODIGO_NUM',
        tarifaIds,
        'tar',
      ),
      deptoIds.length && municipioIds.length
        ? this.normalizeRows<MunicipioRow>(
            await this.oracleService.executeQuery(
              `SELECT DEPTO, MUNICIPIO, DESCRIPCION FROM SAC.MUNICIPIOS@SAC
                WHERE DEPTO IN (${deptoIds.map((_, i) => `:dep${i}`).join(', ')})
                  AND MUNICIPIO IN (${municipioIds.map((_, i) => `:mun${i}`).join(', ')})`,
              Object.fromEntries([
                ...deptoIds.map((v, i) => [`dep${i}`, v]),
                ...municipioIds.map((v, i) => [`mun${i}`, v]),
              ]),
            ),
          )
        : Promise.resolve([] as MunicipioRow[]),
      this.queryByIn<MultitablaRow>(
        `SELECT CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'REV_ESTADO'`,
        'CODIGO_CAR',
        estadoCodes,
        'est',
      ),
    ]);

    const clienteById = new Map(clientes.map((r) => [r.CLIENTE_ID, r]));
    const claseDesc = new Map(multiClase.map((r) => [r.CODIGO_NUM, r.DESCRIPCION]));
    const tarifaDesc = new Map(multiTarifa.map((r) => [r.CODIGO_NUM, r.DESCRIPCION]));
    const estadoDesc = new Map(multiEstados.map((r) => [r.CODIGO_CAR, r.DESCRIPCION]));
    const municipioDesc = new Map(
      (multiMunicipios as MunicipioRow[]).map((r) => [`${r.MUNICIPIO}|${r.DEPTO}`, r.DESCRIPCION]),
    );

    return pageData.map((rev) => {
      const cli = clienteById.get(rev.CLIENTE_ID);
      const munKey = cli ? `${cli.MUNICIPIO}|${cli.DEPTO}` : '';

      return {
        numeroRevision: rev.NUMERO_REVISION,
        clienteId: rev.CLIENTE_ID,
        trafo: trafoByCliente.get(rev.CLIENTE_ID) ?? '',
        macromedidor: macroByCliente.get(rev.CLIENTE_ID) ?? null,
        circuito: null,
        regional: cli ? cli.ZONA * 1000 : null,
        tarifa: cli ? (tarifaDesc.get(cli.TARIFA) ?? null) : null,
        claseServicio: cli ? (claseDesc.get(cli.CLASE_SERVICIO) ?? null) : null,
        municipio: cli ? (municipioDesc.get(munKey) ?? null) : null,
        barrio: cli?.BARRIO ?? null,
        estado: rev.ESTADO,
        estadoLabel: estadoDesc.get(rev.ESTADO) ?? rev.ESTADO,
        motivo: rev.MOTIVO ?? null,
        fechaSolicitud: this.formatDate(rev.FECHA_SOLICITUD),
        fechaSistema: this.formatDate(rev.FECHA_SISTEMA),
      };
    });
  }

  private async getRevisionIdsByTrafo(trafoId: string): Promise<number[]> {
    const transformadores = await this.resolveTrafo(trafoId);
    if (!transformadores.length) return [];

    const transformadorIds = transformadores.map((r) => r.TRANSFORMADOR_ID);
    const cliTecnico = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      transformadorIds,
      'trRev',
    );
    if (!cliTecnico.length) return [];

    const revisiones = await this.queryByIn<RevisionBaseRow>(
      `SELECT NUMERO_REVISION, CLIENTE_ID
         FROM SAC.REVISIONES@SAC
        WHERE TIPO = 36 AND ESTADO = 'F' AND 1=1`,
      'CLIENTE_ID',
      cliTecnico.map((r) => r.CLIENTE_ID),
      'cliRev',
    );
    return revisiones.map((r) => r.NUMERO_REVISION);
  }

  private async buildReportes(revisionIds: number[]): Promise<ReporteRow[]> {
    if (!revisionIds.length) return [];

    const rows = await this.queryByIn<NotifRawRow>(
      `SELECT NUMERO_REVISION, NOTIFICACION_ID, ITEM_ID, LISTA_ID, DESCRIPCION,
              ITEM_ID_PADRE, LISTA_ID_PADRE
         FROM SAC.REV_NOTIFICACIONES@SAC
        WHERE 1=1`,
      'NUMERO_REVISION',
      revisionIds,
      'revId',
    );
    if (!rows.length) return [];

    const childrenMap = new Map<string, NotifRawRow[]>();
    const hasChild = new Set<string>();
    for (const row of rows) {
      if (row.ITEM_ID_PADRE) {
        const childKey = `${row.NUMERO_REVISION}|${row.ITEM_ID_PADRE}|${row.LISTA_ID_PADRE}`;
        if (!childrenMap.has(childKey)) childrenMap.set(childKey, []);
        childrenMap.get(childKey)!.push(row);
        hasChild.add(`${row.NUMERO_REVISION}|${row.ITEM_ID}`);
      }
    }

    const parentRows = rows.filter((row) => !hasChild.has(`${row.NUMERO_REVISION}|${row.ITEM_ID}`));
    const notificacionIds = [...new Set(parentRows.map((r) => r.NOTIFICACION_ID).filter(Boolean))];
    const itemIds = [...new Set(parentRows.map((r) => r.ITEM_ID).filter(Boolean))];

    const [multiNotif, multiItem] = await Promise.all([
      this.queryByIn<MultitablaRow>(
        `SELECT CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'TNTRV'`,
        'CODIGO_CAR',
        notificacionIds,
        'n',
      ),
      this.queryByIn<MultitablaRow>(
        `SELECT CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'ITERV'`,
        'CODIGO_CAR',
        itemIds,
        'it',
      ),
    ]);

    const notifDesc = new Map(multiNotif.map((r) => [r.CODIGO_CAR, r.DESCRIPCION]));
    const itemDesc = new Map(multiItem.map((r) => [r.CODIGO_CAR, r.DESCRIPCION]));
    const reportes: ReporteRow[] = [];

    for (const row of parentRows) {
      const childKey = `${row.NUMERO_REVISION}|${row.ITEM_ID}|${row.LISTA_ID}`;
      const children = childrenMap.get(childKey) ?? [null];
      for (const child of children) {
        reportes.push({
          NUMERO_REVISION: row.NUMERO_REVISION,
          DESC_NOTIFICACION: notifDesc.get(row.NOTIFICACION_ID) ?? '',
          DESC_ITEM_ID: itemDesc.get(row.ITEM_ID) ?? '',
          DESC_LISTA_ID: row.DESCRIPCION ?? '',
          DESC_ITEM_ID_HIJO: child?.DESCRIPCION ?? null,
        });
      }
    }

    return reportes;
  }

  private computeLegalizacionFromReportes(reportes: ReporteRow[]) {
    const totals = { legalizados: 0, porLegalizar: 0, noLegalizados: 0 };

    for (const row of reportes) {
      if (this.normalizeText(row.DESC_NOTIFICACION) !== this.normalizeText('Usuarios a Normalizar')) {
        continue;
      }
      if (this.normalizeText(row.DESC_LISTA_ID) !== this.normalizeText('Cantidad')) {
        continue;
      }

      const rule = NSU_CANTIDAD_RULES.find(
        (item) => this.normalizeText(row.DESC_ITEM_ID) === this.normalizeText(item.descItemId),
      );
      if (!rule) continue;

      totals[rule.key] += this.parseCantidad(row.DESC_ITEM_ID_HIJO);
    }

    return totals;
  }

  // ─── Resolver IDs de transformador y clientes ───────────────────────────────

  private async resolveTrafo(trafoId: string) {
    const rows = this.normalizeRows<TransformadorRow>(
      await this.oracleService.executeQuery(
        `SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR, MACROMEDIDOR_PRINCIPAL
           FROM SAC.TRANSFORMADORES@SAC
          WHERE CODIGO_UBIC_TRANSFORMADOR = :trafo`,
        { trafo: trafoId },
      ),
    );
    return rows;
  }

  private async getClienteIdsByTrafo(trafoId: string): Promise<{
    clienteIds: string[];
    trafoByCliente: Map<string, string>;
    macroByCliente: Map<string, string | null>;
    transformadores: TransformadorRow[];
  }> {
    const transformadores = await this.resolveTrafo(trafoId);
    if (!transformadores.length) {
      return { clienteIds: [], trafoByCliente: new Map(), macroByCliente: new Map(), transformadores: [] };
    }

    const transformadorIds = transformadores.map((r) => r.TRANSFORMADOR_ID);

    const cliTecnico = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      transformadorIds,
      'tr',
    );

    const trafoCodeById = new Map(transformadores.map((r) => [r.TRANSFORMADOR_ID, r.CODIGO_UBIC_TRANSFORMADOR]));
    const macroById = new Map(transformadores.map((r) => [r.TRANSFORMADOR_ID, r.MACROMEDIDOR_PRINCIPAL ?? null]));

    const trafoByCliente = new Map(
      cliTecnico.map((r) => [r.CLIENTE_ID, trafoCodeById.get(r.TRANSFORMADOR_ID) ?? '']),
    );
    const macroByCliente = new Map(
      cliTecnico.map((r) => [r.CLIENTE_ID, macroById.get(r.TRANSFORMADOR_ID) ?? null]),
    );

    return {
      clienteIds: cliTecnico.map((r) => r.CLIENTE_ID),
      trafoByCliente,
      macroByCliente,
      transformadores,
    };
  }

  // ─── Clientes activos por trafo ─────────────────────────────────────────────

  /**
   * Clientes activos asociados a un transformador.
   * Equivale a la tabla `Clientes` del Power BI filtrada al trafo.
   */
  async getClientesByTrafo(trafoId: string): Promise<ClienteTrafoOut[]> {
    const cacheKey = `suministros:clientes:${trafoId}`;
    const cached = await this.cacheManager.get<ClienteTrafoOut[]>(cacheKey);
    if (cached) return cached;

    const { clienteIds, trafoByCliente, macroByCliente } = await this.getClienteIdsByTrafo(trafoId);
    if (!clienteIds.length) return [];

    // Traer clientes activos (ESTADO_CLIENTE <> 20) en código, sin JOIN al trafo
    const clientes = await this.queryByIn<ClienteRow>(
      `SELECT CLIENTE_ID, ZONA, CICLO, DEPTO, MUNICIPIO, BARRIO, ESTADO_CLIENTE, CLASE_SERVICIO, TARIFA
         FROM SAC.CLIENTES@SAC
        WHERE ESTADO_CLIENTE <> 20 AND 1=1`,
      'CLIENTE_ID',
      clienteIds,
      'cli',
    );

    const result: ClienteTrafoOut[] = clientes.map((r) => ({
      clienteId: r.CLIENTE_ID,
      trafo: trafoByCliente.get(r.CLIENTE_ID) ?? trafoId,
      macromedidor: macroByCliente.get(r.CLIENTE_ID) ?? null,
    }));

    await this.cacheManager.set(cacheKey, result, 180);
    return result;
  }

  // ─── Luminarias (aforos de la última revisión) ──────────────────────────────

  /**
   * Luminarias (aforos) del último número de revisión por cliente.
   * Equivale a la tabla `Luminarias_SAC` del Power BI.
   * La lógica del CTE MaxRevision se resuelve en código.
   */
  async getLuminarias(trafoId?: string): Promise<LuminariaOut[]> {
    const cacheKey = `suministros:luminarias:${trafoId ?? 'all'}`;
    const cached = await this.cacheManager.get<LuminariaOut[]>(cacheKey);
    if (cached) return cached;

    let clienteIds: string[] = [];
    let trafoByCliente = new Map<string, string>();

    if (trafoId) {
      const resolved = await this.getClienteIdsByTrafo(trafoId);
      clienteIds = resolved.clienteIds;
      trafoByCliente = resolved.trafoByCliente;
      if (!clienteIds.length) return [];
    }

    // 1) Todos los aforos de clase_servicio = 9 (alumbrado) con descripción del parámetro
    const aforos = trafoId
      ? await this.queryByIn<AforoRow>(
          `SELECT I.CLIENTE_ID, I.NUMERO_REVISION, I.CODIGO, A.DESCRIPCION,
                  I.CANTIDAD, I.CARGA, I.FACTOR_HORAS,
                  ROUND((NVL(I.CARGA,0)*NVL(I.FACTOR_HORAS,0)*30*NVL(I.CANTIDAD,0)/1000),0) AS KWH_AFORO,
                  '' AS TRAFO
             FROM SAC.AFOROS@SAC I
             JOIN SAC.PRM_AFOROS@SAC A ON A.CODIGO = I.CODIGO AND A.ACTIVO = 'S'
             JOIN SAC.CLIENTES@SAC C   ON I.CLIENTE_ID = C.CLIENTE_ID AND C.CLASE_SERVICIO = 9
            WHERE 1=1`,
          'I.CLIENTE_ID',
          clienteIds,
          'cliA',
        )
      : this.normalizeRows<AforoRow>(
          await this.oracleService.executeQuery(
            `SELECT I.CLIENTE_ID, I.NUMERO_REVISION, I.CODIGO, A.DESCRIPCION,
                    I.CANTIDAD, I.CARGA, I.FACTOR_HORAS,
                    ROUND((NVL(I.CARGA,0)*NVL(I.FACTOR_HORAS,0)*30*NVL(I.CANTIDAD,0)/1000),0) AS KWH_AFORO
               FROM SAC.AFOROS@SAC I
               JOIN SAC.PRM_AFOROS@SAC A ON A.CODIGO = I.CODIGO AND A.ACTIVO = 'S'
               JOIN SAC.CLIENTES@SAC C   ON I.CLIENTE_ID = C.CLIENTE_ID AND C.CLASE_SERVICIO = 9`,
          ),
        );

    if (!aforos.length) return [];

    // 2) MaxRevision en código: para cada cliente, quedarse solo con la revisión más alta
    const maxRevByCliente = new Map<string, number>();
    for (const row of aforos) {
      const cur = maxRevByCliente.get(row.CLIENTE_ID) ?? -Infinity;
      if (row.NUMERO_REVISION > cur) maxRevByCliente.set(row.CLIENTE_ID, row.NUMERO_REVISION);
    }

    const filtered = aforos.filter(
      (r) => maxRevByCliente.get(r.CLIENTE_ID) === r.NUMERO_REVISION,
    );

    // 3) Si no teníamos trafo por cliente, resolver ahora
    if (!trafoId) {
      const cliIds = [...new Set(filtered.map((r) => r.CLIENTE_ID))];
      const cliTec = await this.queryByIn<CliTecnicoRow>(
        'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
        'CLIENTE_ID',
        cliIds,
        'cliT',
      );
      const transformadorIds = [...new Set(cliTec.map((r) => r.TRANSFORMADOR_ID))];
      const trafos = await this.queryByIn<TransformadorRow>(
        'SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR FROM SAC.TRANSFORMADORES@SAC WHERE 1=1',
        'TRANSFORMADOR_ID',
        transformadorIds,
        'trA',
      );
      const trafoCodeById = new Map(trafos.map((r) => [r.TRANSFORMADOR_ID, r.CODIGO_UBIC_TRANSFORMADOR]));
      const cliTecByCliente = new Map(cliTec.map((r) => [r.CLIENTE_ID, r.TRANSFORMADOR_ID]));
      for (const cliId of cliIds) {
        const trId = cliTecByCliente.get(cliId);
        if (trId) trafoByCliente.set(cliId, trafoCodeById.get(trId) ?? '');
      }
    }

    const result: LuminariaOut[] = filtered.map((r) => ({
      clienteId: r.CLIENTE_ID,
      numeroRevision: r.NUMERO_REVISION,
      descripcion: r.DESCRIPCION,
      cantidad: r.CANTIDAD,
      carga: r.CARGA,
      factorHoras: r.FACTOR_HORAS,
      kwhAforo: r.KWH_AFORO,
      trafo: trafoByCliente.get(r.CLIENTE_ID) ?? '',
    }));

    await this.cacheManager.set(cacheKey, result, 180);
    return result;
  }

  // ─── Nuevos Suministros (órdenes TIPO=8) ────────────────────────────────────

  /**
   * Órdenes de tipo 8 (nuevos suministros).
   * Equivale a la tabla calculada DAX "NuevosSuministros" del Power BI.
   * Datos enriquecidos desde catálogos, sin JOINs pesados en SQL.
   */
  async getNuevosSuministros(filters: {
    trafoId?: string;
    fechaDesde?: string;
    fechaHasta?: string;
    estado?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {}): Promise<{ data: NuevoSuministroOut[]; total: number }> {
    const { trafoId, page = 1, pageSize = 100 } = filters;
    const cacheKey = this.appCache.buildKey('suministros', 'nuevos', 'v3', JSON.stringify(filters));

    return this.appCache.getOrSet(cacheKey, this.suministrosCacheTtl(), async () => {
      const { query, binds } = this.buildNuevosSuministrosListQuery(filters);
      const offset = (page - 1) * pageSize;

      const [pageRows, total] = await Promise.all([
        this.oracleService.executeQuery<RevisionOrdenRow>(
          `
            SELECT * FROM (
              SELECT a.*, ROWNUM rnum FROM (
                ${query}
              ) a WHERE ROWNUM <= :maxrow
            ) WHERE rnum > :minrow
          `,
          { ...binds, maxrow: offset + pageSize, minrow: offset },
          {
            cacheKey: this.appCache.buildKey(
              'suministros',
              'nuevos',
              'rows',
              JSON.stringify({ ...filters, page, pageSize }),
            ),
          },
        ),
        this.countNuevosSuministros(filters),
      ]);

      const pageData = this.normalizeRows<RevisionOrdenRow>(pageRows);
      const data = await this.enrichNuevosSuministrosPage(pageData, trafoId);
      return { data, total };
    });
  }

  // ─── Estadísticas generales ─────────────────────────────────────────────────

  /**
   * Stats tipo Banner NvoSuministros: legalizados / por legalizar / no legalizados
   * desde notificaciones NSU (Cantidad) del diagnóstico tipo 36.
   */
  async getStats(trafoId?: string): Promise<SuministrosStats> {
    const cacheKey = this.appCache.buildKey('suministros', 'stats', 'v3', trafoId ?? 'global');
    return this.appCache.getOrSet(cacheKey, this.suministrosCacheTtl(), async () => {
      const totalNuevosSuministros = await this.countNuevosSuministros(trafoId ? { trafoId } : {});

      let legalizacion = { legalizados: 0, porLegalizar: 0, noLegalizados: 0 };
      if (trafoId) {
        const revisionIds = await this.getRevisionIdsByTrafo(trafoId);
        const reportes = await this.buildReportes(revisionIds);
        legalizacion = this.computeLegalizacionFromReportes(reportes);
      }

      return {
        ...legalizacion,
        totalNuevosSuministros,
        fechaActualizacion: new Date().toISOString(),
      };
    });
  }

  async getEstadisticas(trafoId?: string): Promise<{
    totalClientes: number;
    totalLuminarias: number;
    kwhTotal: number;
    totalNuevosSuministros: number;
  }> {
    const cacheKey = `suministros:stats:${trafoId ?? 'global'}`;
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) return cached;

    const [clientes, luminarias, nuevos] = await Promise.all([
      trafoId ? this.getClientesByTrafo(trafoId) : Promise.resolve([]),
      trafoId ? this.getLuminarias(trafoId) : this.getLuminarias(),
      this.getNuevosSuministros(trafoId ? { trafoId } : {}),
    ]);

    const result = {
      totalClientes: clientes.length,
      totalLuminarias: luminarias.reduce((sum, r) => sum + (r.cantidad ?? 0), 0),
      kwhTotal: luminarias.reduce((sum, r) => sum + (r.kwhAforo ?? 0), 0),
      totalNuevosSuministros: nuevos.total,
    };

    await this.cacheManager.set(cacheKey, result, 300);
    return result;
  }

  // ─── Métodos que mantienen los endpoints del controlador original ───────────

  async getNuevosSuministrosLegacy(estado?: string) {
    const result = await this.getNuevosSuministros({});
    if (!estado) return result.data;
    return result.data.filter((r) => r.estado === estado);
  }

  async getNuevosSuministrosTrafo(trafoId: string) {
    return (await this.getNuevosSuministros({ trafoId })).data;
  }

  async getDetalleSuministro(clienteId: string) {
    const clientes = this.normalizeRows<ClienteRow>(
      await this.oracleService.executeQuery(
        `SELECT CLIENTE_ID, ZONA, CICLO, DEPTO, MUNICIPIO, BARRIO, ESTADO_CLIENTE, CLASE_SERVICIO, TARIFA
           FROM SAC.CLIENTES@SAC
          WHERE CLIENTE_ID = :clienteId`,
        { clienteId },
      ),
    );
    if (!clientes.length) return null;

    const [cliTec] = this.normalizeRows<CliTecnicoRow>(
      await this.oracleService.executeQuery(
        'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE CLIENTE_ID = :cli',
        { cli: clienteId },
      ),
    );

    let trafo: TransformadorRow | null = null;
    if (cliTec?.TRANSFORMADOR_ID) {
      const [t] = this.normalizeRows<TransformadorRow>(
        await this.oracleService.executeQuery(
          `SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR, MACROMEDIDOR_PRINCIPAL
             FROM SAC.TRANSFORMADORES@SAC WHERE TRANSFORMADOR_ID = :tr`,
          { tr: cliTec.TRANSFORMADOR_ID },
        ),
      );
      trafo = t ?? null;
    }

    return {
      ...clientes[0],
      trafo: trafo?.CODIGO_UBIC_TRANSFORMADOR ?? null,
      macromedidor: trafo?.MACROMEDIDOR_PRINCIPAL ?? null,
    };
  }
}
