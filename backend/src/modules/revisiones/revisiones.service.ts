import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { AppCacheService } from '@/cache/app-cache.service';
import { OracleService } from '@/database/oracle.service';
import { DiagnosticosService } from '@/modules/diagnosticos/diagnosticos.service';

type RevisionesFilters = {
  page?: number;
  pageSize?: number;
  fechaDesde?: string;
  fechaHasta?: string;
  estado?: string;
  trafo?: string;
  revisor?: string;
  frente?: string;
  regional?: string;
  descResultado?: string;
  municipio?: string;
  barrio?: string;
  circuito?: string;
  sucursal?: string;
  resultado?: string;
  sector?: string;
};

type CliTecnicoRow = {
  CLIENTE_ID: string;
  TRANSFORMADOR_ID: string;
};

type TransformadorGeoRow = {
  TRANSFORMADOR_ID: string;
  CODIGO_UBIC_TRANSFORMADOR: string;
  MACROMEDIDOR_PRINCIPAL?: string;
  LATITUD?: number | string;
  LONGITUD?: number | string;
};

type ClienteGeoRow = {
  CLIENTE_ID: string;
  GPS_LATITUD?: number | string;
  GPS_LONGITUD?: number | string;
};

type ReporteRow = {
  NUMERO_REVISION: number;
  NOTIFICACION_ID: string;
  DESC_NOTIFICACION: string;
  ITEM_ID: string;
  DESC_ITEM_ID: string;
  LISTA_ID: string;
  DESC_LISTA_ID: string;
  ITEM_ID_HIJO?: string;
  LISTA_ID_HIJO?: string;
  DESC_ITEM_ID_HIJO?: string;
};

type MultitablaRow = {
  CODIGO_CAR: string;
  DESCRIPCION: string;
};

type DashboardOverviewResult = {
  trafoCount: number;
  totalOrdenes: number;
  porEstadoRevision: Record<string, number>;
  porRegional: Record<string, number>;
  recuentoCierre: Record<string, number>;
};

const OBS_ANOMALIA = [8, 9, 10, 11, 13, 15, 16, 61, 92, 99, 158, 172, 174, 175, 177, 178, 193, 444, 450, 449, 2, 465];

const OBS_FRAUDE = [31, 90, 121, 159, 160, 161, 162, 163, 164, 165, 166, 169, 170, 171, 173, 176, 179, 191, 192, 287, 288, 289, 456, 435];

const OBS_NO_EJECUTADA = [12, 27, 53, 77, 85, 107, 108, 109, 150, 185, 417, 418, 421, 424, 427, 428, 430, 433, 434, 435, 436, 437, 438, 443, 290];

const REGIONALES_DEFAULT = ['Cucuta', 'Pamplona', 'Ocana', 'Tibu', 'Aguachica'] as const;

@Injectable()
export class RevisionesService {
  constructor(
    private readonly oracleService: OracleService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private readonly appCache: AppCacheService,
    private readonly diagnosticosService: DiagnosticosService,
  ) {}

  private normalizeText(value?: string) {
    return (value || '')
      .toString()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
  }

  private normalizeRow<T = any>(row: any): T {
    if (!row || Array.isArray(row)) {
      return row as T;
    }
    const normalized: Record<string, any> = {};
    Object.keys(row).forEach((key) => {
      normalized[key.toUpperCase()] = row[key];
    });
    return normalized as T;
  }

  private normalizeRows<T = any>(rows: any[]): T[] {
    return rows.map((row) => this.normalizeRow<T>(row));
  }

  private chunkArray<T>(values: T[], size: number) {
    const chunks: T[][] = [];
    for (let index = 0; index < values.length; index += size) {
      chunks.push(values.slice(index, index + size));
    }
    return chunks;
  }

  private buildInClause(column: string, values: any[], bindPrefix: string, binds: Record<string, any>) {
    const placeholders = values.map((value, index) => {
      const key = `${bindPrefix}${index}`;
      binds[key] = value;
      return `:${key}`;
    });
    return `${column} IN (${placeholders.join(', ')})`;
  }

  private async queryByIn<T>(
    baseQuery: string,
    column: string,
    values: any[],
    bindPrefix: string,
    chunkSize: number = 900,
  ) {
    if (!values.length) {
      return [] as T[];
    }

    const chunks = this.chunkArray(values, chunkSize);
    const result: T[] = [];

    for (const chunk of chunks) {
      const binds: Record<string, any> = {};
      const inClause = this.buildInClause(column, chunk, bindPrefix, binds);
      const rows = await this.oracleService.executeQuery<T>(`${baseQuery} AND ${inClause}`, binds);
      result.push(...this.normalizeRows<T>(rows));
    }

    return result;
  }

  private toNumber(value?: string | number | null) {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    // Las coordenadas en SAC vienen como texto con coma decimal (ej. "7,89043").
    // Number("7,89") => NaN, por eso hay que cambiar la coma por punto antes de parsear.
    // Además se descartan separadores de miles improbables y espacios.
    const raw = typeof value === 'string' ? value.trim().replace(',', '.') : value;
    const numberValue = Number(raw);
    return Number.isFinite(numberValue) ? numberValue : null;
  }

  /**
   * Valida que un par de coordenadas caiga dentro de un rango plausible para
   * la zona de operación (Norte de Santander / Cesar, Colombia). Sirve para
   * descartar coordenadas en cero, invertidas (lat/lng cambiadas) o basura.
   */
  private coordValida(lat: number | null, lng: number | null): lat is number {
    if (lat === null || lng === null) {
      return false;
    }
    // Colombia continental aprox: lat 0..13, lng -80..-66. Se descarta (0,0).
    if (lat === 0 && lng === 0) {
      return false;
    }
    return lat > 0 && lat < 13 && lng > -80 && lng < -66;
  }

  private extractClienteId(raw?: string) {
    const match = (raw || '').toString().match(/\d{3,}/);
    return match ? match[0] : '';
  }

  private classifyEstado(raw?: string): 'FRAUDE' | 'ANOMALIA' | null {
    const normalized = this.normalizeText(raw);
    if (!normalized) {
      return null;
    }
    if (normalized.includes('ANOMAL')) {
      return 'ANOMALIA';
    }
    if (normalized.includes('FRAUD') || normalized.includes('IRREG')) {
      return 'FRAUDE';
    }
    return null;
  }

  async listTrafos(search?: string) {
    return this.diagnosticosService.listTrafos(search);
  }

  async listFrentes(search?: string) {
    return this.diagnosticosService.listFrentes(search);
  }

  async listResultados(search?: string) {
    return this.diagnosticosService.listResultados(search);
  }

  async listEstados() {
    return this.diagnosticosService.listEstados();
  }

  async getStats(filters: RevisionesFilters = {}) {
    return this.diagnosticosService.getStats({ ...filters, _tipos: [9, 19] });
  }

  private formatDateInput(value?: string): string | null {
    if (!value?.trim()) {
      return null;
    }
    const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
  }

  private buildRegionalCaseExpression(column: string): string {
    return `
      CASE
        WHEN UPPER(SUBSTR(${column}, 1, 2)) = '1T' THEN 'Cucuta'
        WHEN UPPER(SUBSTR(${column}, 1, 2)) = '2T' THEN 'Pamplona'
        WHEN UPPER(SUBSTR(${column}, 1, 2)) = '3T' THEN 'Ocana'
        WHEN UPPER(SUBSTR(${column}, 1, 2)) = '4T' THEN 'Tibu'
        WHEN UPPER(SUBSTR(${column}, 1, 2)) = '5T' THEN 'Aguachica'
      END
    `;
  }

  /** Filtro contratista CRPE — misma lógica que Ordenes.sql. */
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

  /** Resumen ligero para Dashboard: agregaciones SQL, sin pérdidas/reportes/luminarias. */
  async getDashboardOverview(fechaDesde: string, fechaHasta: string): Promise<DashboardOverviewResult> {
    const desde = this.formatDateInput(fechaDesde);
    const hasta = this.formatDateInput(fechaHasta);
    if (!desde || !hasta) {
      return {
        trafoCount: 0,
        totalOrdenes: 0,
        porEstadoRevision: { A: 0, C: 0, F: 0, T: 0 },
        porRegional: Object.fromEntries(REGIONALES_DEFAULT.map((r) => [r, 0])),
        recuentoCierre: {},
      };
    }

    const cacheKey = this.appCache.buildKey('revisiones', 'dashboard', 'overview', 'v2', desde, hasta);
    return this.appCache.getOrSet(cacheKey, this.appCache.ttl.dashboard, async () => {
      const binds = {
        fechaDesde: new Date(`${desde}T00:00:00`),
        fechaHasta: new Date(`${hasta}T23:59:59`),
      };

      const contratistaClause = this.buildOrdenesContratistaClause('R');
      const obsAnomalia = OBS_ANOMALIA.join(',');
      const obsFraude = OBS_FRAUDE.join(',');
      const obsNoEjec = OBS_NO_EJECUTADA.join(',');
      const obsAll = [...new Set([...OBS_ANOMALIA, ...OBS_FRAUDE, ...OBS_NO_EJECUTADA])].join(',');

      const summaryQuery = `
        SELECT
          COUNT(*) AS TOTAL_ORDENES,
          SUM(CASE WHEN R.ESTADO = 'A' THEN 1 ELSE 0 END) AS EST_A,
          SUM(CASE WHEN R.ESTADO = 'C' THEN 1 ELSE 0 END) AS EST_C,
          SUM(CASE WHEN R.ESTADO = 'F' THEN 1 ELSE 0 END) AS EST_F,
          SUM(CASE WHEN R.ESTADO = 'T' THEN 1 ELSE 0 END) AS EST_T,
          SUM(CASE WHEN R.OBSERVACION IN (${obsAnomalia}) THEN 1 ELSE 0 END) AS ANOMALIA,
          SUM(CASE WHEN R.OBSERVACION IN (${obsFraude}) THEN 1 ELSE 0 END) AS FRAUDE,
          SUM(CASE WHEN R.OBSERVACION IN (${obsNoEjec}) THEN 1 ELSE 0 END) AS NO_EJECUTADA,
          SUM(CASE WHEN R.OBSERVACION IS NULL OR R.OBSERVACION NOT IN (${obsAll}) THEN 1 ELSE 0 END) AS NORMAL
        FROM SAC.REVISIONES@SAC R
        WHERE R.TIPO IN (9, 19)
          AND TRUNC(R.FECHA_SISTEMA) BETWEEN :fechaDesde AND :fechaHasta
          AND ${contratistaClause}
      `;

      const regionalExpr = this.buildRegionalCaseExpression('T.CODIGO_UBIC_TRANSFORMADOR');
      const regionalQuery = `
        SELECT
          ${regionalExpr} AS REGIONAL,
          COUNT(DISTINCT T.CODIGO_UBIC_TRANSFORMADOR) AS TRAFOS
        FROM SAC.REVISIONES@SAC R
        INNER JOIN SAC.CLI_TECNICO@SAC CT ON CT.CLIENTE_ID = R.CLIENTE_ID
        INNER JOIN SAC.TRANSFORMADORES@SAC T ON T.TRANSFORMADOR_ID = CT.TRANSFORMADOR_ID
        WHERE R.TIPO IN (9, 19)
          AND TRUNC(R.FECHA_SISTEMA) BETWEEN :fechaDesde AND :fechaHasta
          AND T.CODIGO_UBIC_TRANSFORMADOR IS NOT NULL
          AND ${contratistaClause}
        GROUP BY ${regionalExpr}
      `;

      const trafoCountQuery = `
        SELECT COUNT(DISTINCT T.CODIGO_UBIC_TRANSFORMADOR) AS TRAFOS
        FROM SAC.REVISIONES@SAC R
        INNER JOIN SAC.CLI_TECNICO@SAC CT ON CT.CLIENTE_ID = R.CLIENTE_ID
        INNER JOIN SAC.TRANSFORMADORES@SAC T ON T.TRANSFORMADOR_ID = CT.TRANSFORMADOR_ID
        WHERE R.TIPO IN (9, 19)
          AND TRUNC(R.FECHA_SISTEMA) BETWEEN :fechaDesde AND :fechaHasta
          AND T.CODIGO_UBIC_TRANSFORMADOR IS NOT NULL
          AND ${contratistaClause}
      `;

      const [summaryRows, regionalRows, trafoCountRows] = await Promise.all([
        this.oracleService.executeQuery<{
          TOTAL_ORDENES: number;
          EST_A: number;
          EST_C: number;
          EST_F: number;
          EST_T: number;
          ANOMALIA: number;
          FRAUDE: number;
          NO_EJECUTADA: number;
          NORMAL: number;
        }>(summaryQuery, binds, { cacheKey: `dashboard:summary:${desde}:${hasta}` }),
        this.oracleService.executeQuery<{ REGIONAL: string; TRAFOS: number }>(regionalQuery, binds, {
          cacheKey: `dashboard:regional:${desde}:${hasta}`,
        }),
        this.oracleService.executeQuery<{ TRAFOS: number }>(trafoCountQuery, binds, {
          cacheKey: `dashboard:trafos:${desde}:${hasta}`,
        }),
      ]);

      const emptySummary = {
        TOTAL_ORDENES: 0,
        EST_A: 0,
        EST_C: 0,
        EST_F: 0,
        EST_T: 0,
        ANOMALIA: 0,
        FRAUDE: 0,
        NO_EJECUTADA: 0,
        NORMAL: 0,
      };
      const summary = summaryRows[0] ?? emptySummary;
      const porRegional: Record<string, number> = Object.fromEntries(
        REGIONALES_DEFAULT.map((regional) => [regional, 0]),
      );
      for (const row of regionalRows) {
        if (row.REGIONAL) {
          porRegional[row.REGIONAL] = Number(row.TRAFOS ?? 0);
        }
      }

      return {
        trafoCount: Number(trafoCountRows[0]?.TRAFOS ?? 0),
        totalOrdenes: Number(summary.TOTAL_ORDENES ?? 0),
        porEstadoRevision: {
          A: Number(summary.EST_A ?? 0),
          C: Number(summary.EST_C ?? 0),
          F: Number(summary.EST_F ?? 0),
          T: Number(summary.EST_T ?? 0),
        },
        porRegional,
        recuentoCierre: {
          ANOMALIA: Number(summary.ANOMALIA ?? 0),
          FRAUDE: Number(summary.FRAUDE ?? 0),
          'NO EJECUTADA': Number(summary.NO_EJECUTADA ?? 0),
          NORMAL: Number(summary.NORMAL ?? 0),
        },
      };
    });
  }

  async findAll(filters: RevisionesFilters = {}) {
    return this.diagnosticosService.findAll({ ...filters, _tipos: [9, 19], _includePrograma: true });
  }

  private async buildReportesRevisor(revisionIds: number[]) {
    if (!revisionIds.length) {
      return [] as ReporteRow[];
    }

    const rows = await this.queryByIn<any>(
            `SELECT NUMERO_REVISION, NOTIFICACION_ID, ITEM_ID, LISTA_ID, DESCRIPCION,
              ITEM_ID_PADRE, LISTA_ID_PADRE
             FROM SAC.REV_NOTIFICACIONES@SAC
             WHERE 1=1`,
      'NUMERO_REVISION',
      revisionIds,
      'revId',
    );

    const childrenMap = new Map<string, any[]>();
    const hasChild = new Set<string>();

    for (const row of rows) {
      if (row.ITEM_ID_PADRE) {
        const childKey = `${row.NUMERO_REVISION}|${row.ITEM_ID_PADRE}|${row.LISTA_ID_PADRE}`;
        if (!childrenMap.has(childKey)) {
          childrenMap.set(childKey, []);
        }
        childrenMap.get(childKey)!.push(row);
        hasChild.add(`${row.NUMERO_REVISION}|${row.ITEM_ID}`);
      }
    }

    const parentRows = rows.filter((row) => !hasChild.has(`${row.NUMERO_REVISION}|${row.ITEM_ID}`));

    const notificacionIds = Array.from(new Set(parentRows.map((row) => row.NOTIFICACION_ID).filter(Boolean)));
    const itemIds = Array.from(new Set(parentRows.map((row) => row.ITEM_ID).filter(Boolean)));

    const multiNotificaciones = await this.queryByIn<MultitablaRow>(
      `SELECT CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'TNTRV'`,
      'CODIGO_CAR',
      notificacionIds,
      'notif',
    );
    const multiItems = await this.queryByIn<MultitablaRow>(
      `SELECT CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'ITERV'`,
      'CODIGO_CAR',
      itemIds,
      'item',
    );

    const notifById = new Map(multiNotificaciones.map((row) => [row.CODIGO_CAR, row.DESCRIPCION]));
    const itemById = new Map(multiItems.map((row) => [row.CODIGO_CAR, row.DESCRIPCION]));

    const reportes: ReporteRow[] = [];
    for (const row of parentRows) {
      const childKey = `${row.NUMERO_REVISION}|${row.ITEM_ID}|${row.LISTA_ID}`;
      const children = childrenMap.get(childKey) || [null];

      for (const child of children) {
        reportes.push({
          NUMERO_REVISION: row.NUMERO_REVISION,
          NOTIFICACION_ID: row.NOTIFICACION_ID,
          DESC_NOTIFICACION: notifById.get(row.NOTIFICACION_ID) || '',
          ITEM_ID: row.ITEM_ID,
          DESC_ITEM_ID: itemById.get(row.ITEM_ID) || '',
          LISTA_ID: row.LISTA_ID,
          DESC_LISTA_ID: row.DESCRIPCION || '',
          ITEM_ID_HIJO: child?.ITEM_ID,
          LISTA_ID_HIJO: child?.LISTA_ID,
          DESC_ITEM_ID_HIJO: child?.DESCRIPCION,
        });
      }
    }

    return reportes;
  }

  async getMapaData(filters: RevisionesFilters = {}) {
    const cacheKey = `revisiones:mapa:v2:${JSON.stringify(filters)}`;
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      return cached;
    }

    const dataResult = await this.findAll({
      ...filters,
      page: 1,
      pageSize: Math.min(filters.pageSize ?? 400, 500),
    });

    const revisions = dataResult.data ?? [];
    if (!revisions.length) {
      const empty = {
        trafos: [],
        usuarios: [],
        resumen: {
          totalTrafos: 0,
          totalUsuarios: 0,
          fraudes: 0,
          anomalias: 0,
        },
      };
      await this.cacheManager.set(cacheKey, empty, 120);
      return empty;
    }

    const clienteIds = Array.from(
      new Set(
        revisions
          .map((row: any) => (row.clienteId ? String(row.clienteId) : ''))
          .filter(Boolean),
      ),
    );

    const revisionIds = Array.from(
      new Set(
        revisions
          .map((row: any) => Number(row.numeroRevision))
          .filter((value: number) => Number.isFinite(value)),
      ),
    );

    const cliTecnico = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'CLIENTE_ID',
      clienteIds,
      'cliTec',
    );

    const transformadorIds = Array.from(new Set(cliTecnico.map((row) => row.TRANSFORMADOR_ID).filter(Boolean)));

    const transformadores = await this.queryByIn<TransformadorGeoRow>(
      `SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR, MACROMEDIDOR_PRINCIPAL, LATITUD, LONGITUD
       FROM SAC.TRANSFORMADORES@SAC
       WHERE 1=1`,
      'TRANSFORMADOR_ID',
      transformadorIds,
      'trafo',
    );

    const clientesGeo = await this.queryByIn<ClienteGeoRow>(
      'SELECT CLIENTE_ID, GPS_LATITUD, GPS_LONGITUD FROM SAC.CLIENTES@SAC WHERE 1=1',
      'CLIENTE_ID',
      clienteIds,
      'cliente',
    );

    const reportes = this.normalizeRows<ReporteRow>(await this.buildReportesRevisor(revisionIds));

    const clienteByRevision = new Map<number, string>();
    for (const row of revisions) {
      clienteByRevision.set(Number(row.numeroRevision), String(row.clienteId || ''));
    }

    const estadosByCliente = new Map<string, 'FRAUDE' | 'ANOMALIA'>();
    const allowedLista = new Set([
      this.normalizeText('Código Usuario'),
      this.normalizeText('kWh a recuperar'),
      this.normalizeText('Listado de cierres'),
    ]);

    for (const row of reportes) {
      const matches =
        this.normalizeText(row.DESC_NOTIFICACION) === this.normalizeText('Posibles Irregularidades') &&
        this.normalizeText(row.DESC_ITEM_ID) === this.normalizeText('Irregularidad') &&
        allowedLista.has(this.normalizeText(row.DESC_LISTA_ID));

      if (!matches) {
        continue;
      }

      const detected = this.classifyEstado(row.DESC_ITEM_ID_HIJO) || 'FRAUDE';
      const rawCliente = this.extractClienteId(row.DESC_ITEM_ID_HIJO);
      const fallbackCliente = clienteByRevision.get(row.NUMERO_REVISION) || '';
      const clienteTarget = rawCliente || fallbackCliente;

      if (!clienteTarget) {
        continue;
      }

      const current = estadosByCliente.get(clienteTarget);
      if (!current || current === 'ANOMALIA') {
        estadosByCliente.set(clienteTarget, detected);
      }
    }

    const cliTecnicoByCliente = new Map(cliTecnico.map((row) => [String(row.CLIENTE_ID), row]));
    const trafoById = new Map(transformadores.map((row) => [String(row.TRANSFORMADOR_ID), row]));
    const clienteGeoById = new Map(clientesGeo.map((row) => [String(row.CLIENTE_ID), row]));

    const trafosMap = new Map<string, any>();
    const usuarios: any[] = [];

    for (const clienteId of clienteIds) {
      const cliTec = cliTecnicoByCliente.get(clienteId);
      const geo = clienteGeoById.get(clienteId);
      const lat = this.toNumber(geo?.GPS_LATITUD);
      const lng = this.toNumber(geo?.GPS_LONGITUD);

      if (!cliTec || !this.coordValida(lat, lng)) {
        continue;
      }

      const trafo = trafoById.get(String(cliTec.TRANSFORMADOR_ID));
      const estado = estadosByCliente.get(clienteId) || 'NORMAL';

      usuarios.push({
        clienteId,
        trafo: trafo?.CODIGO_UBIC_TRANSFORMADOR || null,
        lat,
        lng,
        estado,
      });

      const trafoLat = this.toNumber(trafo?.LATITUD);
      const trafoLng = this.toNumber(trafo?.LONGITUD);
      if (trafo && this.coordValida(trafoLat, trafoLng)) {
        const trafoCode = String(trafo.CODIGO_UBIC_TRANSFORMADOR || cliTec.TRANSFORMADOR_ID);
        trafosMap.set(trafoCode, {
          trafo: trafoCode,
          macro: trafo.MACROMEDIDOR_PRINCIPAL || null,
          lat: trafoLat,
          lng: trafoLng,
        });
      }
    }

    const fraudes = usuarios.filter((row) => row.estado === 'FRAUDE').length;
    const anomalias = usuarios.filter((row) => row.estado === 'ANOMALIA').length;

    const result = {
      trafos: Array.from(trafosMap.values()),
      usuarios,
      resumen: {
        totalTrafos: trafosMap.size,
        totalUsuarios: usuarios.length,
        fraudes,
        anomalias,
      },
    };

    await this.cacheManager.set(cacheKey, result, 120);
    return result;
  }

  async getRevisionCompleta(trafoId: string): Promise<any> {
    return this.getMapaData({ trafo: trafoId });
  }

  async getTrafoInfo(trafoId: string): Promise<any> {
    const mapa = await this.getMapaData({ trafo: trafoId });
    return mapa.trafos?.[0] || null;
  }

  async getUsuariosTrafo(trafoId: string): Promise<any[]> {
    const mapa = await this.getMapaData({ trafo: trafoId });
    return (mapa.usuarios || []).filter((row: any) => row.trafo === trafoId);
  }

  async getFraudesTrafo(trafoId: string): Promise<any[]> {
    const mapa = await this.getMapaData({ trafo: trafoId });
    return (mapa.usuarios || []).filter((row: any) => row.trafo === trafoId && row.estado === 'FRAUDE');
  }

  async getAnomaliasTrafo(trafoId: string): Promise<any[]> {
    const mapa = await this.getMapaData({ trafo: trafoId });
    return (mapa.usuarios || []).filter((row: any) => row.trafo === trafoId && row.estado === 'ANOMALIA');
  }

  async getDatosGeorreferenciados(trafoId: string): Promise<any> {
    return this.getMapaData({ trafo: trafoId });
  }
}
