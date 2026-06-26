import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { OracleService } from '@/database/oracle.service';
import { LuminariasService } from '@/modules/luminarias/luminarias.service';

type DiagnosticoFilters = {
  page?: number;
  pageSize?: number;
  fechaDesde?: string;
  fechaHasta?: string;
  estado?: string;
  numeroRevision?: string;
  trafo?: string;
  revisor?: string;
  frente?: string;
  regional?: string;
  descResultado?: string;
  anoSolicitud?: string;
  mesSolicitud?: string;
  municipio?: string;
  barrio?: string;
  circuito?: string;
  sucursal?: string;
  resultado?: string;
  sector?: string;
  /** Override the TIPO filter (default [36]). Use [9, 19] for Revisiones. */
  _tipos?: number[];
  /** When true, adds `programa` and `tipoResultado` fields to each result row. */
  _includePrograma?: boolean;
};

type RevisionRow = {
  NUMERO_REVISION: number;
  CLIENTE_ID: string;
  ESTADO: string;
  TIPO: string;
  MOTIVO: string;
  FECHA_SOLICITUD: Date;
  FECHA_REVISION: Date;
  FECHA_SISTEMA: Date;
  OBSERVACION: string;
  REVISOR: string;
  RESPONSABLE: string;
  NUMERO_PROCESO: string;
  GLOSA: string;
};

type MedidorRow = {
  CLIENTE_ID: string;
  LOCALIZACION: string;
};

type AccionMedidorRow = {
  NUMERO_PROCESO: string;
  ACCION_MEDIDOR: string;
  NUMERO_MEDIDOR: string;
  MED_ACCION_ID: string;
};

type FacturacionRow = {
  CLIENTE_ID: string;
  CONSUMO_ACTIVA: number;
};

type LecturaRow = {
  CLIENTE_ID: string;
  PROMEDIO: number;
};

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
  CIRCUITO: string;
  CODIGO_UBIC_TRANSFORMADOR: string;
  MACROMEDIDOR_PRINCIPAL?: string;
};

type MultitablaRow = {
  TABLA: string;
  CODIGO_NUM: string;
  CODIGO_CAR: string;
  DESCRIPCION: string;
  VALOR_1?: string;
  VALOR_2?: string;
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

type FrenteRule = {
  id: string;
  frente: string;
  descNotificacion: string;
  descListaId: string;
  descItemId: string;
};

const FRENTE_RULES: FrenteRule[] = [
  { id: 'ASO_01', frente: 'Asocia SPARD Usuarios', descNotificacion: 'Asociar', descListaId: 'Nodo', descItemId: 'Asocio' },
  { id: 'ASO_02', frente: 'Asocia SPARD Usuarios', descNotificacion: 'Asociar', descListaId: 'kWh/mes', descItemId: 'Asocio' },
  { id: 'ASO_03', frente: 'Asocia SPARD Usuarios', descNotificacion: 'Asociar', descListaId: 'Usuario', descItemId: 'Asocio' },
  { id: 'ASO_04', frente: 'Asocia SPARD Usuarios', descNotificacion: 'Desasociar', descListaId: 'Transformador', descItemId: 'Desasocio' },
  { id: 'ASO_05', frente: 'Asocia SPARD Usuarios', descNotificacion: 'Desasociar', descListaId: 'kWh/mes', descItemId: 'Desasocio' },
  { id: 'ASO_06', frente: 'Asocia SPARD Usuarios', descNotificacion: 'Desasociar', descListaId: 'Usuario', descItemId: 'Desasocio' },
  { id: 'CON_01', frente: 'Control', descNotificacion: 'Estado de los elementos', descListaId: 'Suspendido con medidor', descItemId: 'Irregularidades' },
  { id: 'CON_02', frente: 'Control', descNotificacion: 'Estado de los elementos', descListaId: 'Cortado pero tiene servicio sin medidor', descItemId: 'Irregularidades' },
  { id: 'COO_01', frente: 'Coordinacion', descNotificacion: 'Usuarios a Normalizar', descListaId: 'kWh/mes- Servicios provisionales', descItemId: 'Servicios provisionales' },
  { id: 'GES_01', frente: 'Gestion Social', descNotificacion: 'Estado Circuito', descListaId: 'Orden publico', descItemId: 'Grupo 0 Acceso y transformador' },
  { id: 'MAC_01', frente: 'Macromedidor', descNotificacion: 'Estado Circuito', descListaId: 'Carcamos sellados', descItemId: 'Grupo 1 Puntos de conexion' },
  { id: 'MAC_02', frente: 'Macromedidor', descNotificacion: 'Estado Circuito', descListaId: 'Carcamos vulnerables', descItemId: 'Grupo 1 Puntos de conexion' },
  { id: 'MAC_03', frente: 'Macromedidor', descNotificacion: 'Estado Circuito', descListaId: 'Colillas o conectores descubiertos', descItemId: 'Grupo 1 Puntos de conexion' },
  { id: 'MAC_04', frente: 'Macromedidor', descNotificacion: 'Estado Circuito', descListaId: 'L.D. de caja bornera o carcamo', descItemId: 'Grupo 1 Puntos de conexion' },
  { id: 'NSU_01', frente: 'Nuevos Suministros', descNotificacion: 'Usuarios a Normalizar', descListaId: 'kWh/mes- Energia legalizada', descItemId: 'Energia legalizada' },
  { id: 'NSU_02', frente: 'Nuevos Suministros', descNotificacion: 'Usuarios a Normalizar', descListaId: 'kWh/mes- Energia No legalizada', descItemId: 'Energia no legalizada' },
  { id: 'NSU_03', frente: 'Nuevos Suministros', descNotificacion: 'Usuarios a Normalizar', descListaId: 'kWh/mes- Energia por legalizar', descItemId: 'Energia por Legalizar' },
  { id: 'NSU_04', frente: 'Nuevos Suministros', descNotificacion: 'Usuarios a Normalizar', descListaId: 'Cantidad', descItemId: 'Energia legalizada' },
  { id: 'NSU_05', frente: 'Nuevos Suministros', descNotificacion: 'Usuarios a Normalizar', descListaId: 'Cantidad', descItemId: 'Energia no legalizada' },
  { id: 'NSU_06', frente: 'Nuevos Suministros', descNotificacion: 'Usuarios a Normalizar', descListaId: 'Cantidad', descItemId: 'Energia por Legalizar' },
  { id: 'RED_01', frente: 'Redes', descNotificacion: 'Estado Circuito', descListaId: 'Amerita remodelacion', descItemId: 'Grupo 2 Red de distribucion' },
  { id: 'RED_02', frente: 'Redes', descNotificacion: 'Estado Circuito', descListaId: 'Empalmes descubiertos', descItemId: 'Grupo 2 Red de distribucion' },
  { id: 'RED_03', frente: 'Redes', descNotificacion: 'Estado Circuito', descListaId: 'L. D. de la trenza', descItemId: 'Grupo 2 Red de distribucion' },
  { id: 'RED_04', frente: 'Redes', descNotificacion: 'Estado Circuito', descListaId: 'L. D. del alumbrado publico', descItemId: 'Grupo 2 Red de distribucion' },
  { id: 'RED_05', frente: 'Redes', descNotificacion: 'Estado Circuito', descListaId: 'Red cerca a balcon-terraza o arbol', descItemId: 'Grupo 2 Red de distribucion' },
  { id: 'RED_06', frente: 'Redes', descNotificacion: 'Estado Circuito', descListaId: 'Red encerrada', descItemId: 'Grupo 2 Red de distribucion' },
  { id: 'RED_07', frente: 'Redes', descNotificacion: 'Estado Circuito', descListaId: 'Red subterranea', descItemId: 'Grupo 2 Red de distribucion' },
  { id: 'RED_08', frente: 'Redes', descNotificacion: 'Estado Circuito', descListaId: 'Secundaria en linea abierta', descItemId: 'Grupo 2 Red de distribucion' },
  { id: 'RED_09', frente: 'Redes', descNotificacion: 'Estado Circuito', descListaId: 'Trenza picada', descItemId: 'Grupo 2 Red de distribucion' },
  { id: 'REV_01', frente: 'Revisiones', descNotificacion: 'Posibles Irregularidades', descListaId: 'kWh a recuperar', descItemId: 'Irregularidad' },
  { id: 'REV_02', frente: 'Revisiones', descNotificacion: 'Posibles Irregularidades', descListaId: 'Listado de cierres', descItemId: 'Irregularidad' },
  { id: 'REV_03', frente: 'Revisiones', descNotificacion: 'Posibles Irregularidades', descListaId: 'Codigo Usuario', descItemId: 'Irregularidad' },
];

/** Frente especial del BI: no viene de reportes_revisor, sino de Luminarias_SAC por trafo. */
const FRENTE_LUMINARIAS = 'Asocia SPARD (Luminarias)';

@Injectable()
export class DiagnosticosService {
  constructor(
    private readonly oracleService: OracleService,
    private readonly luminariasService: LuminariasService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  private statsCacheTtl(): number {
    return parseInt(process.env.CACHE_STATS_TTL || '1800', 10);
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

  private readonly MESES_SOLICITUD: Record<string, number> = {
    ENERO: 1,
    FEBRERO: 2,
    MARZO: 3,
    ABRIL: 4,
    MAYO: 5,
    JUNIO: 6,
    JULIO: 7,
    AGOSTO: 8,
    SEPTIEMBRE: 9,
    OCTUBRE: 10,
    NOVIEMBRE: 11,
    DICIEMBRE: 12,
  };

  private resolveMesSolicitudNumero(mes?: string): number | null {
    if (!mes?.trim() || mes === 'TODOS') {
      return null;
    }
    const asNumber = parseInt(mes, 10);
    if (!Number.isNaN(asNumber) && asNumber >= 1 && asNumber <= 12) {
      return asNumber;
    }
    return this.MESES_SOLICITUD[this.normalizeText(mes)] ?? null;
  }

  private appendFechaSolicitudFilters(
    baseQuery: string,
    baseBinds: Record<string, any>,
    filters: DiagnosticoFilters,
  ): string {
    let query = baseQuery;
    if (filters.anoSolicitud && filters.anoSolicitud !== 'TODOS') {
      const ano = parseInt(filters.anoSolicitud, 10);
      if (!Number.isNaN(ano)) {
        query += ' AND EXTRACT(YEAR FROM FECHA_SOLICITUD) = :anoSolicitud';
        baseBinds.anoSolicitud = ano;
      }
    }
    const mesNum = this.resolveMesSolicitudNumero(filters.mesSolicitud);
    if (mesNum) {
      query += ' AND EXTRACT(MONTH FROM FECHA_SOLICITUD) = :mesSolicitud';
      baseBinds.mesSolicitud = mesNum;
    }
    return query;
  }

  private async appendRevisorFilter(
    baseQuery: string,
    baseBinds: Record<string, any>,
    revisor?: string,
  ): Promise<{ query: string; empty: boolean }> {
    if (!revisor) {
      return { query: baseQuery, empty: false };
    }
    const isNumeric = /^\d+$/.test(revisor);
    if (isNumeric) {
      return {
        query: `${baseQuery} AND REVISOR = :revisor`,
        empty: false,
      };
    }
    const revisorRows = this.normalizeRows<MultitablaRow>(
      await this.oracleService.executeQuery<MultitablaRow>(
        `SELECT CODIGO_NUM
         FROM SAC.MULTITABLA@SAC
         WHERE TABLA = 'REVISORES'
           AND UPPER(DESCRIPCION) = :revisorNombre`,
        { revisorNombre: revisor.trim().toUpperCase() },
      ),
    );
    const revisorIds = revisorRows.map((row) => row.CODIGO_NUM).filter(Boolean);
    if (!revisorIds.length) {
      return { query: baseQuery, empty: true };
    }
    const clause = this.buildInClauseChunked('REVISOR', revisorIds, 'revisorId', baseBinds);
    return {
      query: `${baseQuery} AND ${clause}`,
      empty: false,
    };
  }

  private chunkArray<T>(values: T[], size: number) {
    const chunks: T[][] = [];
    for (let i = 0; i < values.length; i += size) {
      chunks.push(values.slice(i, i + size));
    }
    return chunks;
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

  private toKey(value: any) {
    return value === null || value === undefined ? '' : String(value);
  }

  private buildInClause(column: string, values: any[], bindPrefix: string, binds: Record<string, any>) {
    const placeholders = values.map((value, index) => {
      const key = `${bindPrefix}${index}`;
      binds[key] = value;
      return `:${key}`;
    });
    return `${column} IN (${placeholders.join(', ')})`;
  }

  private buildInClauseChunked(
    column: string,
    values: any[],
    bindPrefix: string,
    binds: Record<string, any>,
    chunkSize: number = 900,
  ) {
    if (values.length <= chunkSize) {
      return this.buildInClause(column, values, bindPrefix, binds);
    }

    const chunks = this.chunkArray(values, chunkSize);
    const clauses = chunks.map((chunk, index) =>
      this.buildInClause(column, chunk, `${bindPrefix}${index}_`, binds),
    );
    return `(${clauses.join(' OR ')})`;
  }

  private async queryByIn<T>(
    baseQuery: string,
    column: string,
    values: any[],
    bindPrefix: string,
    extraBinds: Record<string, any> = {},
    chunkSize: number = 900,
  ) {
    if (!values.length) {
      return [] as T[];
    }
    const chunks = this.chunkArray(values, chunkSize);
    const results: T[] = [];
    for (const chunk of chunks) {
      const binds: Record<string, any> = { ...extraBinds };
      const clause = this.buildInClause(column, chunk, bindPrefix, binds);
      const query = `${baseQuery} AND ${clause}`;
      const rows = await this.oracleService.executeQuery<T>(query, binds);
      results.push(...this.normalizeRows<T>(rows));
    }
    return results;
  }

  private formatDateInput(date?: string) {
    if (!date) {
      return undefined;
    }
    return date;
  }

  private formatDate(value?: Date) {
    if (!value) {
      return '';
    }
    const day = String(value.getDate()).padStart(2, '0');
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const year = value.getFullYear();
    return `${day}/${month}/${year}`;
  }

  private cleanGlosa(value?: string) {
    if (!value) {
      return '';
    }
    return value
      .toUpperCase()
      .replace(/[\x1C\x1D\x13\x0A\x0D\x09]/g, '')
      .replace(/;/g, '')
      .replace(/"/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private buildObservacionesTexto(reportes: ReporteRow[]) {
    const salt = '\n';
    const byDescItem = new Map<string, ReporteRow[]>();
    for (const row of reportes) {
      const key = row.DESC_ITEM_ID || 'Sin tema';
      if (!byDescItem.has(key)) {
        byDescItem.set(key, []);
      }
      byDescItem.get(key)!.push(row);
    }

    const sections: string[] = [];
    for (const [descItem, rows] of byDescItem.entries()) {
      const byItem = new Map<string, ReporteRow[]>();
      for (const row of rows) {
        const itemKey = row.ITEM_ID || 'Sin item';
        if (!byItem.has(itemKey)) {
          byItem.set(itemKey, []);
        }
        byItem.get(itemKey)!.push(row);
      }

      const blocks: string[] = [];
      for (const [itemId, blockRows] of byItem.entries()) {
        const ordered = [...blockRows].sort((a, b) => {
          const aVal = parseInt(a.LISTA_ID || '0', 10);
          const bVal = parseInt(b.LISTA_ID || '0', 10);
          return aVal - bVal;
        });
        const lines = ordered.map((row) => {
          const lista = row.DESC_LISTA_ID || '';
          const hijo = row.DESC_ITEM_ID_HIJO || '';
          return hijo ? `${lista} -- ${hijo}` : lista;
        });
        blocks.push(lines.join(salt));
      }

      sections.push(
        [
          descItem,
          '======================',
          blocks.join(`${salt}----------------------${salt}`),
          '======================',
        ].join(salt),
      );
    }

    return sections.join(`${salt}======================${salt}`);
  }

  private buildFrentes(reportes: ReporteRow[]) {
    const frentesMap = new Map<string, ReporteRow[]>();
    for (const row of reportes) {
      for (const rule of FRENTE_RULES) {
        const matchesNotificacion =
          this.normalizeText(row.DESC_NOTIFICACION) === this.normalizeText(rule.descNotificacion);
        const matchesItem =
          !rule.descItemId ||
          this.normalizeText(row.DESC_ITEM_ID) === this.normalizeText(rule.descItemId);
        const matchesLista =
          !rule.descListaId ||
          this.normalizeText(row.DESC_LISTA_ID) === this.normalizeText(rule.descListaId);

        if (matchesNotificacion && matchesItem && matchesLista) {
          if (!frentesMap.has(rule.frente)) {
            frentesMap.set(rule.frente, []);
          }
          frentesMap.get(rule.frente)!.push(row);
        }
      }
    }

    const frentes = Array.from(frentesMap.keys());
    const observacionesPorFrente = frentes.map((frente) => {
      const rows = frentesMap.get(frente) ?? [];
      return {
        frente,
        texto: this.buildObservacionesTexto(rows),
      };
    });

    return { frentes, observacionesPorFrente };
  }

  private appendFrenteLuminarias(
    frentes: string[],
    observacionesPorFrente: Array<{ frente: string; texto: string }>,
    trafoCode: string | null | undefined,
    trafosConLuminarias: Set<string>,
    obsLuminariasByTrafo: Map<string, string>,
  ) {
    if (!trafoCode || !trafosConLuminarias.has(trafoCode)) {
      return { frentes, observacionesPorFrente };
    }

    const nextFrentes = frentes.includes(FRENTE_LUMINARIAS)
      ? frentes
      : [...frentes, FRENTE_LUMINARIAS];

    const hasObs = observacionesPorFrente.some((entry) => entry.frente === FRENTE_LUMINARIAS);
    const nextObs = hasObs
      ? observacionesPorFrente
      : [
          ...observacionesPorFrente,
          {
            frente: FRENTE_LUMINARIAS,
            texto: obsLuminariasByTrafo.get(trafoCode) ?? '--',
          },
        ];

    return { frentes: nextFrentes, observacionesPorFrente: nextObs };
  }

  async findAll(filters: DiagnosticoFilters = {}): Promise<{ data: any[]; total: number; page: number; pageSize: number; rawPageCount?: number }> {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 100;
    const cacheKey = `diagnosticos:list:v8:${JSON.stringify({ ...filters, page, pageSize })}`;
    // #region agent log
    const perfStart = Date.now();
    // #endregion

    const cached = await this.cacheManager.get<{ data: any[]; total: number; page: number; pageSize: number; rawPageCount?: number }>(cacheKey);
    if (cached) {
      // #region agent log
      fetch('http://127.0.0.1:7923/ingest/9cc6544f-3061-4c84-b595-6647caea81c6',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'42039a'},body:JSON.stringify({sessionId:'42039a',runId:'perf-initial',hypothesisId:'H2',location:'diagnosticos.service.ts:findAll',message:'cache hit',data:{page,pageSize,totalMs:Date.now()-perfStart,filters:{trafo:filters.trafo,regional:filters.regional,estado:filters.estado}},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      return cached;
    }

    const hasDateFilter = Boolean(filters.fechaDesde || filters.fechaHasta);
    const today = new Date();

    const fechaDesde = hasDateFilter
      ? this.formatDateInput(filters.fechaDesde) || '1900-01-01'
      : undefined;
    const fechaHasta = hasDateFilter
      ? this.formatDateInput(filters.fechaHasta) ||
        `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      : undefined;

    const _tipos = filters._tipos?.length ? filters._tipos : [36];
    const baseBinds: Record<string, any> = {};
    if (_tipos.length === 1) {
      baseBinds.tipo = _tipos[0];
    } else {
      _tipos.forEach((t, i) => { baseBinds[`tipo${i}`] = t; });
    }

    if (hasDateFilter && fechaDesde && fechaHasta) {
      baseBinds.fechaDesde = new Date(`${fechaDesde}T00:00:00`);
      baseBinds.fechaHasta = new Date(`${fechaHasta}T23:59:59`);
    }

    let clienteIdsFilter: string[] = [];
    let clienteIdsFromClientes: string[] = [];
    let clienteIdsFromTrafo: string[] = [];

    const hasClienteFilters = Boolean(filters.municipio || filters.barrio || filters.sucursal || filters.sector);

    if (hasClienteFilters) {
      const clienteQuery = `
        SELECT CLIENTE_ID, ZONA, CICLO, DEPTO, MUNICIPIO, BARRIO, ESTADO_CLIENTE, CLASE_SERVICIO, TARIFA
        FROM SAC.CLIENTES@SAC
        WHERE 1=1
      `;

      const clienteBinds: Record<string, any> = {};
      const clienteConditions: string[] = [];

      if (filters.municipio) {
        clienteConditions.push('MUNICIPIO = :municipio');
        clienteBinds.municipio = filters.municipio;
      }
      if (filters.barrio) {
        clienteConditions.push('BARRIO = :barrio');
        clienteBinds.barrio = filters.barrio;
      }
      if (filters.sector) {
        clienteConditions.push('CICLO = :sector');
        clienteBinds.sector = filters.sector;
      }
      if (filters.sucursal) {
        const sucursalNum = parseInt(filters.sucursal, 10);
        if (!Number.isNaN(sucursalNum)) {
          clienteConditions.push('ZONA = :zona');
          clienteBinds.zona = Math.floor(sucursalNum / 1000);
        }
      }

      const query = `${clienteQuery} ${clienteConditions.length ? `AND ${clienteConditions.join(' AND ')}` : ''}`;
      const clientes = this.normalizeRows<ClienteRow>(
        await this.oracleService.executeQuery<ClienteRow>(query, clienteBinds),
      );
      clienteIdsFromClientes = clientes.map((row) => row.CLIENTE_ID);
    }

    let transformadorIdsByFilter: string[] = [];
    if (filters.trafo || filters.circuito) {
      const transformadorQuery = `
        SELECT TRANSFORMADOR_ID, CIRCUITO, CODIGO_UBIC_TRANSFORMADOR
        FROM SAC.TRANSFORMADORES@SAC
        WHERE 1=1
      `;
      const transformadorBinds: Record<string, any> = {};
      const transformadorConditions: string[] = [];

      if (filters.trafo) {
        transformadorConditions.push('CODIGO_UBIC_TRANSFORMADOR = :trafo');
        transformadorBinds.trafo = filters.trafo;
      }
      if (filters.circuito) {
        transformadorConditions.push('CIRCUITO = :circuito');
        transformadorBinds.circuito = filters.circuito;
      }

      const query = `${transformadorQuery} ${transformadorConditions.length ? `AND ${transformadorConditions.join(' AND ')}` : ''}`;
      const transformadores = this.normalizeRows<TransformadorRow>(
        await this.oracleService.executeQuery<TransformadorRow>(query, transformadorBinds),
      );
      transformadorIdsByFilter = transformadores.map((row) => row.TRANSFORMADOR_ID);
    }

    const transformadorIds: string[] = transformadorIdsByFilter;

    if ((filters.trafo || filters.circuito) && !transformadorIds.length) {
      return { data: [], total: 0, page, pageSize };
    }

    if (transformadorIds.length) {
      const cliTecnicoRows = await this.queryByIn<CliTecnicoRow>(
        'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
        'TRANSFORMADOR_ID',
        transformadorIds,
        'trafoId',
      );
      clienteIdsFromTrafo = cliTecnicoRows.map((row) => row.CLIENTE_ID);
    }

    if (clienteIdsFromClientes.length && clienteIdsFromTrafo.length) {
      const setB = new Set(clienteIdsFromTrafo);
      clienteIdsFilter = clienteIdsFromClientes.filter((id) => setB.has(id));
    } else if (clienteIdsFromClientes.length) {
      clienteIdsFilter = clienteIdsFromClientes;
    } else if (clienteIdsFromTrafo.length) {
      clienteIdsFilter = clienteIdsFromTrafo;
    }

    if (filters.regional) {
      const prefix = this.getRegionalTrafoPrefix(filters.regional);
      if (!prefix) {
        return { data: [], total: 0, page, pageSize, rawPageCount: 0 };
      }
    }

    let descResultadoIds: string[] = [];
    if (filters.descResultado) {
      const revTipoRows = this.normalizeRows<MultitablaRow>(
        await this.oracleService.executeQuery<MultitablaRow>(
          `SELECT CODIGO_CAR
           FROM SAC.MULTITABLA@SAC
           WHERE TABLA = 'REV_TIPO'
             AND CODIGO_NUM = :tipo`,
          { tipo: _tipos[0] },
        ),
      );
      const revTipoCar = revTipoRows[0]?.CODIGO_CAR;
      if (revTipoCar) {
        const obsRows = this.normalizeRows<MultitablaRow>(
          await this.oracleService.executeQuery<MultitablaRow>(
            `SELECT CODIGO_NUM
            FROM SAC.MULTITABLA@SAC
             WHERE TABLA = 'REV_OBSERVACION'
               AND CODIGO_CAR = :tipoCar
               AND UPPER(DESCRIPCION) = :descResultado`,
            {
              tipoCar: revTipoCar,
              descResultado: filters.descResultado.trim().toUpperCase(),
            },
          ),
        );
        descResultadoIds = obsRows.map((row) => row.CODIGO_NUM).filter(Boolean);
      }

      if (!descResultadoIds.length) {
        return { data: [], total: 0, page, pageSize };
      }
    }

    const tipoWhereClause = _tipos.length === 1
      ? 'TIPO = :tipo'
      : `TIPO IN (${_tipos.map((_, i) => `:tipo${i}`).join(', ')})`;

    let baseQuery = `
      SELECT NUMERO_REVISION, CLIENTE_ID, ESTADO, TIPO, MOTIVO,
             FECHA_SOLICITUD, FECHA_REVISION, FECHA_SISTEMA, OBSERVACION, REVISOR,
             RESPONSABLE, NUMERO_PROCESO, GLOSA
      FROM SAC.REVISIONES@SAC
      WHERE ${tipoWhereClause}
    `;

    if (hasDateFilter) {
      baseQuery += ' AND TRUNC(FECHA_SISTEMA) BETWEEN :fechaDesde AND :fechaHasta';
    }

    if (filters.estado) {
      baseQuery += ' AND ESTADO = :estado';
      baseBinds.estado = filters.estado;
    }

    baseQuery = this.appendFechaSolicitudFilters(baseQuery, baseBinds, filters);

    if (filters.revisor) {
      const isNumeric = /^\d+$/.test(filters.revisor);
      if (isNumeric) {
        baseQuery += ' AND REVISOR = :revisor';
        baseBinds.revisor = filters.revisor;
      } else {
        const revisorRows = this.normalizeRows<MultitablaRow>(
          await this.oracleService.executeQuery<MultitablaRow>(
            `SELECT CODIGO_NUM
             FROM SAC.MULTITABLA@SAC
             WHERE TABLA = 'REVISORES'
               AND UPPER(DESCRIPCION) = :revisorNombre`,
            { revisorNombre: filters.revisor.trim().toUpperCase() },
          ),
        );
        const revisorIds = revisorRows.map((row) => row.CODIGO_NUM).filter(Boolean);
        if (!revisorIds.length) {
          return { data: [], total: 0, page, pageSize };
        }
        const clause = this.buildInClauseChunked('REVISOR', revisorIds, 'revisorId', baseBinds);
        baseQuery += ` AND ${clause}`;
      }
    }

    if (filters.numeroRevision) {
      baseQuery += ' AND NUMERO_REVISION = :numeroRevision';
      baseBinds.numeroRevision = filters.numeroRevision;
    }

    if (filters.resultado) {
      baseQuery += ' AND OBSERVACION = :resultado';
      baseBinds.resultado = filters.resultado;
    }

    if (descResultadoIds.length) {
      const clause = this.buildInClauseChunked('OBSERVACION', descResultadoIds, 'descObs', baseBinds);
      baseQuery += ` AND ${clause}`;
    }

    if (clienteIdsFilter.length) {
      const clause = this.buildInClauseChunked('CLIENTE_ID', clienteIdsFilter, 'cliente', baseBinds);
      baseQuery += ` AND ${clause}`;
    }

    if (filters.regional) {
      const prefix = this.getRegionalTrafoPrefix(filters.regional)!;
      baseQuery += ` AND CLIENTE_ID IN (
        SELECT CLIENTE_ID FROM SAC.CLI_TECNICO@SAC
        WHERE TRANSFORMADOR_ID IN (
          SELECT TRANSFORMADOR_ID FROM SAC.TRANSFORMADORES@SAC
          WHERE CODIGO_UBIC_TRANSFORMADOR IS NOT NULL
            AND UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE :regionalTrafoPrefix
        )
      )`;
      baseBinds.regionalTrafoPrefix = `${prefix}%`;
    }

    baseQuery += ' ORDER BY NUMERO_REVISION DESC';

    const baseResult = await this.oracleService.executeQueryPaginated<RevisionRow>(
      baseQuery,
      baseBinds,
      page,
      pageSize,
      { skipCount: true },
    );
    // #region agent log
    const afterBaseMs = Date.now() - perfStart;
    // #endregion

    const revisions = this.normalizeRows<RevisionRow>(baseResult.data as any[]);
    if (!revisions.length) {
      return { data: [], total: 0, page, pageSize };
    }

    const clienteIds = Array.from(new Set(revisions.map((row) => row.CLIENTE_ID)));
    const revisionIds = revisions.map((row) => row.NUMERO_REVISION);
    const revisoresIds = Array.from(new Set(revisions.map((row) => row.REVISOR).filter(Boolean)));
    const observacionIds = Array.from(new Set(revisions.map((row) => row.OBSERVACION).filter(Boolean)));
    const tipoIds = Array.from(new Set(revisions.map((row) => row.TIPO).filter(Boolean)));

    const clientes = await this.queryByIn<ClienteRow>(
      'SELECT CLIENTE_ID, ZONA, CICLO, DEPTO, MUNICIPIO, BARRIO, ESTADO_CLIENTE, CLASE_SERVICIO, TARIFA FROM SAC.CLIENTES@SAC WHERE 1=1',
      'CLIENTE_ID',
      clienteIds,
      'clienteId',
    );

    const cliTecnico = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'CLIENTE_ID',
      clienteIds,
      'cliTec',
    );

    const transformadorIdsForPage = Array.from(new Set(cliTecnico.map((row) => row.TRANSFORMADOR_ID)));
    const transformadores = await this.queryByIn<TransformadorRow>(
      'SELECT TRANSFORMADOR_ID, CIRCUITO, CODIGO_UBIC_TRANSFORMADOR FROM SAC.TRANSFORMADORES@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      transformadorIdsForPage,
      'trafoId',
    );

    const deptoIds = Array.from(new Set(clientes.map((row) => row.DEPTO).filter(Boolean)));
    const municipioIds = Array.from(new Set(clientes.map((row) => row.MUNICIPIO).filter(Boolean)));
    const barrioIds = Array.from(new Set(clientes.map((row) => row.BARRIO).filter(Boolean)));
    const estadoClienteIds = Array.from(new Set(clientes.map((row) => row.ESTADO_CLIENTE).filter(Boolean)));
    const claseServicioIds = Array.from(new Set(clientes.map((row) => row.CLASE_SERVICIO).filter(Boolean)));
    const tarifaIds = Array.from(new Set(clientes.map((row) => row.TARIFA).filter(Boolean)));

    const municipios = this.normalizeRows<MultitablaRow>(
      await this.oracleService.executeQuery<MultitablaRow>(
      `SELECT DEPTO as CODIGO_CAR, MUNICIPIO as CODIGO_NUM, DESCRIPCION
      FROM SAC.MUNICIPIOS@SAC
       WHERE DEPTO IN (${deptoIds.map((_, index) => `:depto${index}`).join(', ') || 'NULL'})
         AND MUNICIPIO IN (${municipioIds.map((_, index) => `:mun${index}`).join(', ') || 'NULL'})`,
      Object.fromEntries([
        ...deptoIds.map((val, index) => [`depto${index}`, val]),
        ...municipioIds.map((val, index) => [`mun${index}`, val]),
      ]),
    ));

    const multiDeptos = await this.queryByIn<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'DEPTOS'`,
      'CODIGO_NUM',
      deptoIds,
      'depto',
    );

    const multiEstadosCliente = await this.queryByIn<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'CLI_ESTADO'`,
      'CODIGO_NUM',
      estadoClienteIds,
      'estadoCli',
    );

    const multiClaseServicio = await this.queryByIn<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'CLASE_SERVICIO'`,
      'CODIGO_NUM',
      claseServicioIds,
      'claseSrv',
    );

    const multiTarifas = await this.queryByIn<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'TARIFAS'`,
      'CODIGO_NUM',
      tarifaIds,
      'tarifa',
    );

    const multiRevTipo = await this.queryByIn<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'REV_TIPO'`,
      'CODIGO_NUM',
      tipoIds,
      'revTipo',
    );

    const revTipoCodigos = Array.from(new Set(multiRevTipo.map((row) => row.CODIGO_CAR).filter(Boolean)));
    const multiRevObservacion = this.normalizeRows<MultitablaRow>(
      await this.oracleService.executeQuery<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC
       WHERE TABLA = 'REV_OBSERVACION'
         AND CODIGO_NUM IN (${observacionIds.map((_, index) => `:revObs${index}`).join(', ') || 'NULL'})
         AND CODIGO_CAR IN (${revTipoCodigos.map((_, index) => `:revObsCar${index}`).join(', ') || 'NULL'})`,
      Object.fromEntries([
        ...observacionIds.map((val, index) => [`revObs${index}`, val]),
        ...revTipoCodigos.map((val, index) => [`revObsCar${index}`, val]),
      ]),
    ));

    const multiBarrios = this.normalizeRows<MultitablaRow>(
      await this.oracleService.executeQuery<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC
       WHERE TABLA = 'BARRIOS'
         AND CODIGO_NUM IN (${barrioIds.map((_, index) => `:bar${index}`).join(', ') || 'NULL'})
         AND CODIGO_CAR IN (${municipioIds.map((_, index) => `:barMun${index}`).join(', ') || 'NULL'})`,
      Object.fromEntries([
        ...barrioIds.map((val, index) => [`bar${index}`, val]),
        ...municipioIds.map((val, index) => [`barMun${index}`, val]),
      ]),
    ));

    const multiRevisores = await this.queryByIn<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION, VALOR_1, VALOR_2 FROM SAC.MULTITABLA@SAC WHERE TABLA = 'REVISORES'`,
      'CODIGO_NUM',
      revisoresIds,
      'revisor',
    );

    const contratistaCodes = Array.from(
      new Set(multiRevisores.map((row) => row.VALOR_2).filter(Boolean)),
    );
    const allowedContratistas = ['4600', '4500', '4400', '15', '1', '0'];
    const contratistaFiltered = contratistaCodes.filter((code) => allowedContratistas.includes(code));
    const multiContratistas = await this.queryByIn<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'REV_CONTRATISTA'`,
      'CODIGO_NUM',
      contratistaFiltered,
      'contratista',
    );

    const clientesById = new Map(clientes.map((row) => [this.toKey(row.CLIENTE_ID), row]));
    const cliTecByCliente = new Map(cliTecnico.map((row) => [this.toKey(row.CLIENTE_ID), row]));
    const trafoById = new Map(transformadores.map((row) => [this.toKey(row.TRANSFORMADOR_ID), row]));
    const deptoById = new Map(multiDeptos.map((row) => [this.toKey(row.CODIGO_NUM), row.DESCRIPCION]));
    const estadoClienteById = new Map(multiEstadosCliente.map((row) => [this.toKey(row.CODIGO_NUM), row.DESCRIPCION]));
    const claseServicioById = new Map(multiClaseServicio.map((row) => [this.toKey(row.CODIGO_NUM), row.DESCRIPCION]));
    const tarifaById = new Map(multiTarifas.map((row) => [this.toKey(row.CODIGO_NUM), row.DESCRIPCION]));
    const revTipoById = new Map(multiRevTipo.map((row) => [this.toKey(row.CODIGO_NUM), row]));
    const revObsByKey = new Map(
      multiRevObservacion.map((row) => [`${this.toKey(row.CODIGO_NUM)}|${this.toKey(row.CODIGO_CAR)}`, row.DESCRIPCION]),
    );
    const barrioByKey = new Map(
      multiBarrios.map((row) => [`${this.toKey(row.CODIGO_NUM)}|${this.toKey(row.CODIGO_CAR)}`, row.DESCRIPCION]),
    );
    const revisorById = new Map(multiRevisores.map((row) => [this.toKey(row.CODIGO_NUM), row]));
    const contratistaById = new Map(multiContratistas.map((row) => [this.toKey(row.CODIGO_NUM), row.DESCRIPCION]));

    const revisionsForReportes = revisions
      .filter((row) => row.ESTADO === 'F')
      .map((row) => row.NUMERO_REVISION);
    const reportes = this.normalizeRows<ReporteRow>(await this.buildReportesRevisor(revisionsForReportes));
    const reportesByRevision = new Map<number, ReporteRow[]>();
    for (const row of reportes) {
      if (!reportesByRevision.has(row.NUMERO_REVISION)) {
        reportesByRevision.set(row.NUMERO_REVISION, []);
      }
      reportesByRevision.get(row.NUMERO_REVISION)!.push(row);
    }

    const municipioByKey = new Map(
      municipios.map((row) => [`${this.toKey(row.CODIGO_NUM)}|${this.toKey(row.CODIGO_CAR)}`, row.DESCRIPCION]),
    );

    const trafoCodesOnPage = new Set<string>();
    for (const revision of revisions) {
      const cliente = clientesById.get(this.toKey(revision.CLIENTE_ID));
      const cliTec = cliente ? cliTecByCliente.get(this.toKey(cliente.CLIENTE_ID)) : undefined;
      const trafoRow = cliTec ? trafoById.get(this.toKey(cliTec.TRANSFORMADOR_ID)) : undefined;
      const code = trafoRow?.CODIGO_UBIC_TRANSFORMADOR?.toString().trim();
      if (code) {
        trafoCodesOnPage.add(code);
      }
    }

    const trafosConLuminarias = await this.luminariasService.resolveTrafosConLuminarias([
      ...trafoCodesOnPage,
    ]);

    let data = revisions.map((revision) => {
      const cliente = clientesById.get(this.toKey(revision.CLIENTE_ID));
      const cliTec = cliente ? cliTecByCliente.get(this.toKey(cliente.CLIENTE_ID)) : undefined;
      const trafo = cliTec ? trafoById.get(this.toKey(cliTec.TRANSFORMADOR_ID)) : undefined;
      const revTipo = revTipoById.get(this.toKey(revision.TIPO));
      const barrioKey = cliente ? `${this.toKey(cliente.BARRIO)}|${this.toKey(cliente.MUNICIPIO)}` : '';
      const revObsKey = revTipo ? `${this.toKey(revision.OBSERVACION)}|${this.toKey(revTipo.CODIGO_CAR)}` : '';
      const revisor = revisorById.get(this.toKey(revision.REVISOR));

      const reportesRows = reportesByRevision.get(revision.NUMERO_REVISION) ?? [];
      const builtFrentes = this.buildFrentes(reportesRows);
      const trafoCode = trafo?.CODIGO_UBIC_TRANSFORMADOR?.toString().trim() || null;
      const { frentes, observacionesPorFrente } = this.appendFrenteLuminarias(
        builtFrentes.frentes,
        builtFrentes.observacionesPorFrente,
        trafoCode,
        trafosConLuminarias,
        new Map(),
      );

      const nombreRevisor = revisor?.DESCRIPCION || '';
      const cedulaRevisor = revisor?.VALOR_1 || '';
      const contratista = revisor?.VALOR_2 ? contratistaById.get(revisor.VALOR_2) : '';

      return {
        numeroRevision: revision.NUMERO_REVISION,
        clienteId: revision.CLIENTE_ID,
        sucursal: cliente?.ZONA ? cliente.ZONA * 1000 : null,
        sector: cliente?.CICLO || null,
        tarifa: cliente ? tarifaById.get(cliente.TARIFA) : null,
        estadoCliente: cliente ? estadoClienteById.get(cliente.ESTADO_CLIENTE) : null,
        servicio: cliente ? claseServicioById.get(cliente.CLASE_SERVICIO) : null,
        motivo: revision.MOTIVO || null,
        departamento: cliente ? deptoById.get(this.toKey(cliente.DEPTO)) : null,
        municipio: cliente ? municipioByKey.get(`${this.toKey(cliente.MUNICIPIO)}|${this.toKey(cliente.DEPTO)}`) : null,
        barrio: barrioByKey ? barrioByKey.get(barrioKey) : null,
        fechaSolicitud: this.formatDate(revision.FECHA_SOLICITUD),
        fechaRevision: this.formatDate(revision.FECHA_REVISION),
        fechaSistema: this.formatDate(revision.FECHA_SISTEMA),
        resultado: revision.OBSERVACION || null,
        descResultado: revObsKey ? revObsByKey.get(revObsKey) : null,
        circuito: trafo?.CIRCUITO || null,
        trafo: trafo?.CODIGO_UBIC_TRANSFORMADOR || null,
        macro: revision.CLIENTE_ID || null,
        codContratista: revisor?.VALOR_2 || null,
        contratista,
        cedulaRevisor,
        nombreRevisor,
        responsable: revision.RESPONSABLE || null,
        numeroProceso: revision.NUMERO_PROCESO || null,
        estadoRevision: revision.ESTADO,
        observacionResultado: this.cleanGlosa(revision.GLOSA),
        frentes,
        observacionesPorFrente,
        tipoResultado: this.computeTipoResultado(revision.OBSERVACION),
        ...(filters._includePrograma && {
          programa: this.computePrograma(trafo?.CIRCUITO || '', revision.MOTIVO),
        }),
      };
    });

    // ── R-8 a R-14: datos exclusivos del módulo Revisiones (TIPO IN (9,19)) ──────
    if (filters._includePrograma && data.length) {
      const allClienteIds = Array.from(new Set(data.map((r) => String(r.clienteId)).filter(Boolean)));
      const numeroProcesosAll = Array.from(new Set(data.map((r) => r.numeroProceso).filter(Boolean)));
      const revisionIdsAll = Array.from(new Set(data.map((r) => r.numeroRevision).filter(Number.isFinite)));

      // R-8: medidor activo (ESTADO='I', excluir tipos basura)
      // R-9: acciones sobre medidor por NUMERO_PROCESO
      // R-10: aforo energético por revisión
      // R-11: último consumo facturado por cliente
      // R-12: promedio histórico de lecturas por cliente
      // R-13: catálogo ubicación medidor (REV_UBIELEM)
      // R-14: catálogo actividad económica (COD_SIE)
      const [medidores, accionesMedidor, aforos, facturacion, lecturas, ubielem, codSie] = await Promise.all([
        // R-8
        this.queryByIn<MedidorRow>(
          `SELECT CLIENTE_ID, LOCALIZACION FROM SAC.MEDIDORES@SAC
           WHERE ESTADO = 'I' AND TIPO_MEDIDOR NOT IN ('0','BR','2','B') AND 1=1`,
          'CLIENTE_ID',
          allClienteIds,
          'medCli',
        ),
        // R-9
        numeroProcesosAll.length
          ? this.queryByIn<AccionMedidorRow>(
              `SELECT NUMERO_PROCESO, ACCION_MEDIDOR, NUMERO_MEDIDOR, MED_ACCION_ID
               FROM SAC.V_MED_ACCIONES_IUD@SAC
               WHERE ACCION_MEDIDOR IN ('R','I') AND 1=1`,
              'NUMERO_PROCESO',
              numeroProcesosAll,
              'acPrc',
            )
          : Promise.resolve([] as AccionMedidorRow[]),
        // R-10
        revisionIdsAll.length
          ? this.queryByIn<{ NUMERO_REVISION: number; CARGA: number; FACTOR_HORAS: number; CANTIDAD: number }>(
              `SELECT NUMERO_REVISION, CARGA, FACTOR_HORAS, CANTIDAD FROM SAC.AFOROS@SAC WHERE 1=1`,
              'NUMERO_REVISION',
              revisionIdsAll,
              'afRev',
            )
          : Promise.resolve([] as any[]),
        // R-11
        this.queryByIn<FacturacionRow>(
          `SELECT CLIENTE_ID, CONSUMO_ACTIVA FROM SAC.CLI_FACTURACION@SAC WHERE ROWNUM <= 1 AND 1=1`,
          'CLIENTE_ID',
          allClienteIds,
          'facCli',
        ),
        // R-12
        this.queryByIn<LecturaRow>(
          `SELECT CLIENTE_ID, PROMEDIO FROM SAC.CLI_LECTURAS@SAC
           WHERE TIPO_LECTURA NOT IN ('U1','R1','S5','W1','V5')
             AND CONSUMO_FACTURADO IS NOT NULL AND ROWNUM <= 1 AND 1=1`,
          'CLIENTE_ID',
          allClienteIds,
          'lecCli',
        ),
        // R-13
        this.oracleService.executeQuery<{ CODIGO_NUM: string; DESCRIPCION: string }>(
          `SELECT CODIGO_NUM, DESCRIPCION FROM SAC.MULTITABLA@SAC
           WHERE TABLA = 'REV_UBIELEM' AND CODIGO_CAR = 'ME'`,
          {},
        ),
        // R-14
        this.oracleService.executeQuery<{ CODIGO_CAR: string; DESCRIPCION: string }>(
          `SELECT CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'COD_SIE'`,
          {},
        ),
      ]);

      // Build lookup maps
      const medidorByCliente = new Map<string, string>();
      for (const row of this.normalizeRows<MedidorRow>(medidores)) {
        if (!medidorByCliente.has(this.toKey(row.CLIENTE_ID))) {
          medidorByCliente.set(this.toKey(row.CLIENTE_ID), this.toKey(row.LOCALIZACION));
        }
      }

      const accionesByProceso = new Map<string, AccionMedidorRow[]>();
      for (const row of this.normalizeRows<AccionMedidorRow>(accionesMedidor)) {
        const key = this.toKey(row.NUMERO_PROCESO);
        if (!accionesByProceso.has(key)) accionesByProceso.set(key, []);
        accionesByProceso.get(key)!.push(row);
      }

      const kwhByRevision = new Map<number, number>();
      for (const row of this.normalizeRows<{ NUMERO_REVISION: number; CARGA: number; FACTOR_HORAS: number; CANTIDAD: number }>(aforos)) {
        const prev = kwhByRevision.get(row.NUMERO_REVISION) ?? 0;
        const kwh = Math.round((row.CARGA ?? 0) * (row.FACTOR_HORAS ?? 0) * 30 * (row.CANTIDAD ?? 0) / 1000 * 100) / 100;
        kwhByRevision.set(row.NUMERO_REVISION, prev + kwh);
      }

      const consumoByCliente = new Map<string, number>();
      for (const row of this.normalizeRows<FacturacionRow>(facturacion)) {
        if (!consumoByCliente.has(this.toKey(row.CLIENTE_ID))) {
          consumoByCliente.set(this.toKey(row.CLIENTE_ID), row.CONSUMO_ACTIVA ?? 0);
        }
      }

      const promedioByCliente = new Map<string, number>();
      for (const row of this.normalizeRows<LecturaRow>(lecturas)) {
        if (!promedioByCliente.has(this.toKey(row.CLIENTE_ID))) {
          promedioByCliente.set(this.toKey(row.CLIENTE_ID), row.PROMEDIO ?? 0);
        }
      }

      const ubielemap = new Map<string, string>();
      for (const row of this.normalizeRows<{ CODIGO_NUM: string; DESCRIPCION: string }>(ubielem)) {
        ubielemap.set(this.toKey(row.CODIGO_NUM), row.DESCRIPCION);
      }

      const codSieMap = new Map<string, string>();
      for (const row of this.normalizeRows<{ CODIGO_CAR: string; DESCRIPCION: string }>(codSie)) {
        codSieMap.set(this.toKey(row.CODIGO_CAR), row.DESCRIPCION);
      }

      // Merge into each row
      data = data.map((item) => {
        const localizacion = medidorByCliente.get(this.toKey(item.clienteId));
        return {
          ...item,
          ubicacionMedidor: localizacion ? ubielemap.get(localizacion) ?? localizacion : null,
          accionesMedidor: item.numeroProceso ? (accionesByProceso.get(this.toKey(item.numeroProceso)) ?? []) : [],
          kwhAforo: kwhByRevision.get(item.numeroRevision) ?? null,
          consumoActiva: consumoByCliente.get(this.toKey(item.clienteId)) ?? null,
          promedioConsumo: promedioByCliente.get(this.toKey(item.clienteId)) ?? null,
          actividadEconomica: item.clienteId ? codSieMap.get(this.toKey(item.clienteId)) ?? null : null,
        };
      });
    }

    if (filters.regional) {
      const target = this.normalizeText(filters.regional);
      const regionalByPrefix: Record<string, string> = {
        '1T': 'Cucuta',
        '2T': 'Pamplona',
        '3T': 'Ocana',
        '4T': 'Tibu',
        '5T': 'Aguachica',
      };

      data = data.filter((item) => {
        const trafoCode = this.normalizeText(item.trafo);
        const prefix = trafoCode.slice(0, 2);
        const regional = regionalByPrefix[prefix] || '';
        return this.normalizeText(regional) === target;
      });
    }

    if (filters.frente) {
      const targets = filters.frente
        .split(',')
        .map((value) => this.normalizeText(value))
        .filter(Boolean);
      data = data.filter((item) =>
        item.frentes.some((frente: string) => targets.includes(this.normalizeText(frente))),
      );
    }

    if (filters.descResultado) {
      const target = this.normalizeText(filters.descResultado);
      data = data.filter((item) => this.normalizeText(item.descResultado) === target);
    }

    // #region agent log
    fetch('http://127.0.0.1:7923/ingest/9cc6544f-3061-4c84-b595-6647caea81c6',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'42039a'},body:JSON.stringify({sessionId:'42039a',runId:'perf-initial',hypothesisId:'H2-H5',location:'diagnosticos.service.ts:findAll',message:'findAll complete',data:{page,pageSize,baseQueryMs:afterBaseMs,totalMs:Date.now()-perfStart,rawRevisions:revisions.length,finalCount:data.length,filteredOut:revisions.length-data.length,filters:{trafo:filters.trafo,frente:filters.frente,regional:filters.regional,descResultado:filters.descResultado,estado:filters.estado,revisor:filters.revisor}},timestamp:Date.now()})}).catch(()=>{});
    fetch('http://127.0.0.1:7923/ingest/9cc6544f-3061-4c84-b595-6647caea81c6',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'31ce9a'},body:JSON.stringify({sessionId:'31ce9a',runId:'post-fix',hypothesisId:'H2',location:'diagnosticos.service.ts:findAll',message:'post-filter result',data:{page,pageSize,rawRevisions:revisions.length,finalCount:data.length,filters:{trafo:filters.trafo,frente:filters.frente,regional:filters.regional,descResultado:filters.descResultado,estado:filters.estado,revisor:filters.revisor}},timestamp:Date.now()})}).catch(()=>{});
    // #endregion

    const result = {
      data,
      total: data.length,
      rawPageCount: revisions.length,
      page,
      pageSize,
    };

    await this.cacheManager.set(cacheKey, result, 300);
    return result;
  }

  async getTableColumns(owner: string, table: string) {
    const query = `
      SELECT COLUMN_NAME, DATA_TYPE, DATA_LENGTH, NULLABLE
      FROM ALL_TAB_COLUMNS
      WHERE OWNER = :ownerName
        AND TABLE_NAME = :tableName
      ORDER BY COLUMN_ID
    `;

    return this.oracleService.executeQuery(query, {
      ownerName: owner?.toUpperCase(),
      tableName: table?.toUpperCase(),
    });
  }

  private computePrograma(circuito: string, motivo: number | string | null): string {
    const c = (circuito || '').trim().toUpperCase();
    const m = Number(motivo);
    const isRI = [87, 88, 92, 90, 91].includes(m);
    const isBase = [54, 78].includes(m);

    const groups: Array<{ circuits: string[]; base: string; ri: string; alt: string }> = [
      { circuits: ['ATAC86','ATAC87','ATAC88','INSC76','INSC91','INSC92','INSC93','INSC94'], base: 'P1 - GA - C1', ri: 'P1 - GA - C1 - RI', alt: 'P2 - GA - C1' },
      { circuits: ['SEVC11','SEVC16','SEVC17','SEVC19','SEVC3','SEVC4','SEVC5','SEVC6','SEVC7'], base: 'P1 - GA - C2', ri: 'P1 - GA - C2 - RI', alt: 'P2 - GA - C2' },
      { circuits: ['BELC21','BELC22','BELC23','BELC24','BELC27','BELC28','BELC29','BELC30','BELC31','BELC33','BELC35','BELC36','BELC38'], base: 'P1 - GA - C3', ri: 'P1 - GA - C3 - RI', alt: 'P2 - GA - C3' },
      { circuits: ['ESCC61','ESCC62','ESCC63','SANC51','SANC52','SANC53','SANC54','SANC55','SANC56','SANOL15'], base: 'P3 - GB - C4', ri: 'P3 - GB - C4 - RI', alt: 'P4 - GB - C4' },
      { circuits: ['PATIOS','SANC46','SANC48','SANC49','SANC58','SANC59'], base: 'P3 - GB - C5', ri: 'P3 - GB - C5 - RI', alt: 'P4 - GB - C4' },
      { circuits: ['ELSC68','ELSC69','SANC43','SANC45','SANC57','SANOL45'], base: 'P3 - GB - C6', ri: 'P3 - GB - C6 - RI', alt: 'P4 - GB - C6' },
      { circuits: ['PALBOCHALEMA','PALCHINACOTA','PALDONJUNA','PALRAGONVALIA','PAMC2','PAMC3','PAMC4'], base: 'P5 - GC - C10', ri: 'P5 - GC - C10 - RI', alt: 'P6 - GC - C10' },
      { circuits: ['SAMSAMORE','TOLECOP','TOLLABATECA','TOLTOLEDO'], base: 'P5 - GC - C11', ri: 'P5 - GC - C11 - RI', alt: 'P6 - GC - C11' },
      { circuits: ['CORC1','CORC2','CORC3','ZULC1','ZULC2','ZULC3','SALC1','SALC2','SALC3','SALC4'], base: 'P5 - GC - C7', ri: 'P5 - GC - C7 - RI', alt: 'P6 - GC - C7' },
      { circuits: ['CULC1','CULC2','PLZ263B1','PLZ283B1','SARC1','SARC2','GRAC1','GRAC2','GRAC3'], base: 'P5 - GC - C8', ri: 'P5 - GC - C8 - RI', alt: 'P6 - GC - C8' },
      { circuits: ['LA_GABARRA','ORU','TIBECP','TIBG11','TIBO11','TIBPOZOS','TIBPRINCIPAL','TIBPUEBLOS','TIBTIBU1','TIBTIBU2'], base: 'P5 - GC - C9', ri: 'P5 - GC - C9 - RI', alt: 'P6 - GC - C9' },
      { circuits: ['ABRC1','ABRC2','OCAGONZALES','OCALA_PLAYA','OCAOCANA1','OCAOCANA2','OCAOCANA3'], base: 'P7 - GD - C12', ri: 'P7 - GD - C12 - RI', alt: 'P8 - GD - C12' },
      { circuits: ['SANPABLO','CONS75','CONSAL_CARME','CONSAL_CONVE','CONSAL_TEORA','EL_TARRA'], base: 'P7 - GD - C13', ri: 'P7 - GD - C13 - RI', alt: 'P8 - GD - C13' },
      { circuits: ['AGUC2','AGUC3','AGUC4','AGUC5','AGUC7','AGUC8','AGUIG5','MONTESITOS','BUTC1','BUTC2','BUTC3','BUTC4'], base: 'P9 - GE - C15', ri: 'P9 - GE - C15  RI', alt: 'P10 - GE - C15' },
      { circuits: ['AYAA31','AYAC1','AYAC2','LAMATA','PELC2'], base: 'P9 - GE - C14', ri: 'P9 - GE - C14 - RI', alt: 'P10 - GE - C14' },
      { circuits: ['CACHIRA','LA_MIEL','LOS_ALPES','SAN_ANTONIO','SANALBERTO','LOS_MANGOS'], base: 'P9 - GE - C16', ri: 'P9 - GE - C16 - RI', alt: 'P10 - GE - C16' },
    ];

    for (const group of groups) {
      if (group.circuits.includes(c)) {
        if (isRI) return group.ri;
        if (isBase) return group.base;
        return group.alt;
      }
    }
    return 'VERIFICA';
  }

  private readonly REGIONAL_TRAFO_PREFIX: Record<string, string> = {
    CUCUTA: '1T',
    PAMPLONA: '2T',
    OCANA: '3T',
    TIBU: '4T',
    AGUACHICA: '5T',
  };

  private getRegionalTrafoPrefix(regional?: string): string | null {
    if (!regional?.trim()) {
      return null;
    }
    return this.REGIONAL_TRAFO_PREFIX[this.normalizeText(regional)] ?? null;
  }

  private intersectClienteIds(existing: string[], constraint: string[]): string[] {
    if (!constraint.length) {
      return [];
    }
    if (!existing.length) {
      return constraint;
    }
    const allowed = new Set(constraint);
    return existing.filter((id) => allowed.has(id));
  }

  private async getClienteIdsByRegional(regional: string): Promise<string[]> {
    const prefix = this.getRegionalTrafoPrefix(regional);
    if (!prefix) {
      return [];
    }

    const transformadores = this.normalizeRows<TransformadorRow>(
      await this.oracleService.executeQuery<TransformadorRow>(
        `SELECT TRANSFORMADOR_ID
         FROM SAC.TRANSFORMADORES@SAC
         WHERE CODIGO_UBIC_TRANSFORMADOR IS NOT NULL
           AND UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE :prefix`,
        { prefix: `${prefix}%` },
      ),
    );

    const trafoIds = transformadores.map((row) => row.TRANSFORMADOR_ID).filter(Boolean);
    if (!trafoIds.length) {
      return [];
    }

    const cliTecnico = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      trafoIds,
      'regTrafo',
    );

    return Array.from(new Set(cliTecnico.map((row) => row.CLIENTE_ID).filter(Boolean)));
  }

  private computeTipoResultado(observacion: number | string | null): string {
    const obs = Number(observacion);
    if ([8,9,10,11,13,15,16,61,92,99,158,172,174,175,177,178,193,444,450,449,2,465].includes(obs)) return 'ANOMALIA';
    if ([31,90,121,159,160,161,162,163,164,165,166,169,170,171,173,176,179,191,192,287,288,289,456,435].includes(obs)) return 'FRAUDE';
    if ([12,27,53,77,85,107,108,109,150,185,417,418,421,424,427,428,430,433,434,435,436,437,438,443,290].includes(obs)) return 'NO EJECUTADA';
    return 'NORMAL';
  }

  async listTrafos(search?: string, regional?: string): Promise<{ data: string[] }> {
    // #region agent log
    const perfStart = Date.now();
    // #endregion
    const hasSearch = Boolean(search?.trim());
    const prefix = regional ? this.getRegionalTrafoPrefix(regional) : null;
    const binds: Record<string, any> = { tipo: 36 };

    const revisionTrafoSubquery = `
      SELECT TRANSFORMADOR_ID
      FROM SAC.CLI_TECNICO@SAC
      WHERE CLIENTE_ID IN (
        SELECT CLIENTE_ID
        FROM SAC.REVISIONES@SAC
        WHERE TIPO = :tipo
      )
    `;

    const regionalLikeClause = `
      (
        UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE '1T%'
        OR UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE '2T%'
        OR UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE '3T%'
        OR UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE '4T%'
        OR UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE '5T%'
      )
    `;

    let query: string;

    if (!hasSearch && !prefix) {
      query = `
        SELECT CODIGO_UBIC_TRANSFORMADOR
        FROM (
          SELECT
            CODIGO_UBIC_TRANSFORMADOR,
            ROW_NUMBER() OVER (
              PARTITION BY SUBSTR(UPPER(CODIGO_UBIC_TRANSFORMADOR), 1, 2)
              ORDER BY CODIGO_UBIC_TRANSFORMADOR
            ) AS rn
          FROM SAC.TRANSFORMADORES@SAC
          WHERE CODIGO_UBIC_TRANSFORMADOR IS NOT NULL
            AND ${regionalLikeClause}
            AND TRANSFORMADOR_ID IN (${revisionTrafoSubquery})
        )
        WHERE rn <= 15
        ORDER BY CODIGO_UBIC_TRANSFORMADOR
      `;
    } else {
      query = `
        SELECT DISTINCT CODIGO_UBIC_TRANSFORMADOR
        FROM SAC.TRANSFORMADORES@SAC
        WHERE CODIGO_UBIC_TRANSFORMADOR IS NOT NULL
          AND TRANSFORMADOR_ID IN (${revisionTrafoSubquery})
      `;

      if (prefix) {
        query += ' AND UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE :prefix';
        binds.prefix = `${prefix}%`;
      }

      if (hasSearch) {
        query += ' AND UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE :search';
        binds.search = `%${search!.trim().toUpperCase()}%`;
      }

      query += ' ORDER BY CODIGO_UBIC_TRANSFORMADOR FETCH FIRST 100 ROWS ONLY';
    }

    const rows = this.normalizeRows<TransformadorRow>(
      await this.oracleService.executeQuery<TransformadorRow>(query, binds),
    );

    const data = rows
      .map((row) => row.CODIGO_UBIC_TRANSFORMADOR)
      .filter((value) => Boolean(value));

    // #region agent log
    fetch('http://127.0.0.1:7923/ingest/9cc6544f-3061-4c84-b595-6647caea81c6',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'42039a'},body:JSON.stringify({sessionId:'42039a',runId:'perf-initial',hypothesisId:'H4',location:'diagnosticos.service.ts:listTrafos',message:'listTrafos complete',data:{trafoCount:data.length,totalMs:Date.now()-perfStart,hasSearch,hasRegional:Boolean(prefix)},timestamp:Date.now()})}).catch(()=>{});
    // #endregion

    return { data };
  }

  async listFrentes(search?: string): Promise<{ data: string[] }> {
    const normalizedSearch = this.normalizeText(search);
    const unique = Array.from(new Set([...FRENTE_RULES.map((rule) => rule.frente), FRENTE_LUMINARIAS]));
    const data = unique
      .filter((frente) => !normalizedSearch || this.normalizeText(frente).includes(normalizedSearch))
      .sort();

    return { data };
  }

  async listResultados(search?: string): Promise<{ data: string[] }> {
    const normalizedSearch = search?.trim().toUpperCase() || '';
    const cacheKey = `diagnosticos:resultados:v2:${normalizedSearch}`;
    const cached = await this.cacheManager.get<{ data: string[] }>(cacheKey);
    if (cached) {
      return cached;
    }

    const revTipoRows = this.normalizeRows<MultitablaRow>(
      await this.oracleService.executeQuery<MultitablaRow>(
        `SELECT CODIGO_CAR
         FROM SAC.MULTITABLA@SAC
         WHERE TABLA = 'REV_TIPO'
           AND CODIGO_NUM = :tipo`,
        { tipo: 36 },
      ),
    );

    const revTipoCar = revTipoRows[0]?.CODIGO_CAR;
    if (!revTipoCar) {
      const emptyResult = { data: [] };
      await this.cacheManager.set(cacheKey, emptyResult, 300);
      return emptyResult;
    }

    const binds: Record<string, any> = { tipoCar: revTipoCar };
    let query = `
      SELECT DESCRIPCION
      FROM SAC.MULTITABLA@SAC
      WHERE TABLA = 'REV_OBSERVACION'
        AND CODIGO_CAR = :tipoCar
        AND DESCRIPCION IS NOT NULL
    `;

    if (normalizedSearch) {
      query += ' AND UPPER(DESCRIPCION) LIKE :search';
      binds.search = `%${normalizedSearch}%`;
    }

    query += ' ORDER BY DESCRIPCION FETCH FIRST 200 ROWS ONLY';

    const rows = this.normalizeRows<MultitablaRow>(
      await this.oracleService.executeQuery<MultitablaRow>(query, binds),
    );

    const data = Array.from(
      new Set(
        rows
          .map((row) => row.DESCRIPCION)
          .filter((value) => Boolean(value)),
      ),
    ).slice(0, 50);

    const result = { data };
    await this.cacheManager.set(cacheKey, result, 300);
    return result;
  }

  async listRevisores(search?: string): Promise<{ data: string[] }> {
    const normalizedSearch = search?.trim().toUpperCase() || '';
    const cacheKey = `diagnosticos:revisores:${normalizedSearch}`;
    const cached = await this.cacheManager.get<{ data: string[] }>(cacheKey);
    if (cached) return cached;

    const binds: Record<string, any> = {};
    let query = `
      SELECT DESCRIPCION
        FROM SAC.MULTITABLA@SAC
       WHERE TABLA = 'REVISORES'
         AND DESCRIPCION IS NOT NULL
    `;
    if (normalizedSearch) {
      query += ' AND UPPER(DESCRIPCION) LIKE :search';
      binds.search = `%${normalizedSearch}%`;
    }
    query += ' ORDER BY DESCRIPCION FETCH FIRST 100 ROWS ONLY';

    const rows = this.normalizeRows<MultitablaRow>(
      await this.oracleService.executeQuery<MultitablaRow>(query, binds),
    );
    const data = rows.map((row) => row.DESCRIPCION).filter(Boolean);
    const result = { data };
    await this.cacheManager.set(cacheKey, result, 300);
    return result;
  }

  async listEstados(): Promise<{ data: string[] }> {
    const rows = await this.oracleService.executeQuery<{ ESTADO: string }>(
      `SELECT DISTINCT ESTADO
      FROM SAC.REVISIONES@SAC
       WHERE TIPO = :tipo
         AND ESTADO IS NOT NULL`,
      { tipo: 36 },
    );
    const data = this.normalizeRows<{ ESTADO: string }>(rows)
      .map((row) => row.ESTADO)
      .filter((value) => Boolean(value) && value !== 'A')
      .sort();

    return { data };
  }

  /**
   * Calcula el balance energético del transformador (Requinte / Pérdidas).
   *
   * Fórmulas (Sección 7 del análisis de BD):
   *   Pérdidas (kWh) = kWh Macromedidor − ΣkWh Usuarios
   *   % Pérdidas     = Pérdidas / kWh Macromedidor × 100
   *
   * El macromedidor es un cliente especial con CLASE_SERVICIO = '9'.
   * Se busca primero en el campo MACROMEDIDOR_PRINCIPAL de TRANSFORMADORES;
   * como respaldo se usan los clientes del trafo con CLASE_SERVICIO = '9'.
   */
  private async getEtiquetasTrafo(trafoCode: string): Promise<string[]> {
    const transformadores = this.normalizeRows<TransformadorRow>(
      await this.oracleService.executeQuery(
        `SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR
           FROM SAC.TRANSFORMADORES@SAC
          WHERE CODIGO_UBIC_TRANSFORMADOR = :trafo`,
        { trafo: trafoCode },
      ),
    );
    if (!transformadores.length) return [];

    const transformadorIds = transformadores.map((r) => r.TRANSFORMADOR_ID);
    const variables = await this.queryByIn<{ TRANSFORMADOR_ID: string; VALOR_VARIABLE_LOV: string }>(
      `SELECT TRANSFORMADOR_ID, VALOR_VARIABLE_LOV
         FROM SAC.VARIABLES_RED@SAC
        WHERE 1=1`,
      'TRANSFORMADOR_ID',
      transformadorIds,
      'varTr',
    );
    const codigos = [...new Set(variables.map((r) => r.VALOR_VARIABLE_LOV).filter(Boolean))];
    if (!codigos.length) return [];

    const multitabla = await this.queryByIn<MultitablaRow>(
      `SELECT CODIGO_NUM, DESCRIPCION
         FROM SAC.MULTITABLA@SAC
        WHERE TABLA = 'RED_OBSTRAFO' AND 1=1`,
      'CODIGO_NUM',
      codigos,
      'etq',
    );
    return [...new Set(multitabla.map((r) => r.DESCRIPCION).filter(Boolean))];
  }

  private async calcPerdidasKpis(
    cliTecnico: CliTecnicoRow[],
    transformadores: TransformadorRow[],
    revisionIds: number[],
  ): Promise<{
    kwhEntrada: number | null;
    kwhFacturados: number | null;
    kwhEstimadoAforo: number | null;
    perdidasKwh: number | null;
    porcentajePerdidas: number | null;
    requinte: number | null;
    perdidasActuales: number | null;
    diferencia: number | null;
    fuenteDisponible: boolean;
  }> {
    const nullResult = {
      kwhEntrada: null,
      kwhFacturados: null,
      kwhEstimadoAforo: null,
      perdidasKwh: null,
      porcentajePerdidas: null,
      requinte: null,
      perdidasActuales: null,
      diferencia: null,
      fuenteDisponible: false,
    };

    const allClienteIds = Array.from(new Set(cliTecnico.map((r) => r.CLIENTE_ID).filter(Boolean)));
    if (!allClienteIds.length) return nullResult;

    // IDs de macromedidor declarados en el campo MACROMEDIDOR_PRINCIPAL
    const macroFromTrafo = Array.from(
      new Set(transformadores.map((r) => r.MACROMEDIDOR_PRINCIPAL).filter(Boolean) as string[]),
    );

    // [Paso 3] Separar clientes macro (CLASE_SERVICIO='9') de usuarios normales
    const clientes = await this.queryByIn<{ CLIENTE_ID: string; CLASE_SERVICIO: string }>(
      `SELECT CLIENTE_ID, CLASE_SERVICIO FROM SAC.CLIENTES@SAC WHERE 1=1`,
      'CLIENTE_ID',
      allClienteIds,
      'perCli',
    );

    const macroSet = new Set<string>(macroFromTrafo);
    for (const c of this.normalizeRows<{ CLIENTE_ID: string; CLASE_SERVICIO: string }>(clientes)) {
      if (String(c.CLASE_SERVICIO) === '9') macroSet.add(this.toKey(c.CLIENTE_ID));
    }

    const macroIds = Array.from(macroSet);
    const userIds = allClienteIds.filter((id) => !macroSet.has(id));

    if (!macroIds.length) return nullResult;

    // [Paso 4] En paralelo: consumo del macro + consumo de usuarios + aforo estimado
    const [macroFac, userFac, aforosRows] = await Promise.all([
      // kWh entrada: consumo del macromedidor
      this.queryByIn<{ CLIENTE_ID: string; CONSUMO_ACTIVA: number }>(
        `SELECT CLIENTE_ID, CONSUMO_ACTIVA FROM SAC.CLI_FACTURACION@SAC WHERE 1=1`,
        'CLIENTE_ID',
        macroIds,
        'macFac',
      ),
      // kWh salida: suma de consumo de usuarios normales
      userIds.length
        ? this.queryByIn<{ CLIENTE_ID: string; CONSUMO_ACTIVA: number }>(
            `SELECT CLIENTE_ID, CONSUMO_ACTIVA FROM SAC.CLI_FACTURACION@SAC WHERE 1=1`,
            'CLIENTE_ID',
            userIds,
            'usrFac',
          )
        : Promise.resolve([] as { CLIENTE_ID: string; CONSUMO_ACTIVA: number }[]),
      // kWh estimado por aforo (inspección de campo)
      revisionIds.length
        ? this.queryByIn<{ NUMERO_REVISION: number; CARGA: number; FACTOR_HORAS: number; CANTIDAD: number }>(
            `SELECT NUMERO_REVISION, CARGA, FACTOR_HORAS, CANTIDAD FROM SAC.AFOROS@SAC WHERE 1=1`,
            'NUMERO_REVISION',
            revisionIds,
            'perAfr',
          )
        : Promise.resolve([] as { NUMERO_REVISION: number; CARGA: number; FACTOR_HORAS: number; CANTIDAD: number }[]),
    ]);

    // [Paso 5] Cálculos en memoria
    const normalizedMacro = this.normalizeRows<{ CLIENTE_ID: string; CONSUMO_ACTIVA: number }>(macroFac);
    const normalizedUsers = this.normalizeRows<{ CLIENTE_ID: string; CONSUMO_ACTIVA: number }>(userFac);
    const normalizedAforos = this.normalizeRows<{ NUMERO_REVISION: number; CARGA: number; FACTOR_HORAS: number; CANTIDAD: number }>(aforosRows);

    // Consumo del macromedidor: deduplica por CLIENTE_ID (última fila por cliente)
    const macroConsumoById = new Map<string, number>();
    for (const r of normalizedMacro) {
      if (!macroConsumoById.has(this.toKey(r.CLIENTE_ID))) {
        macroConsumoById.set(this.toKey(r.CLIENTE_ID), r.CONSUMO_ACTIVA ?? 0);
      }
    }
    const kwhEntrada = Array.from(macroConsumoById.values()).reduce((a, b) => a + b, 0);

    // Consumo de usuarios normales: un registro por cliente
    const userConsumoById = new Map<string, number>();
    for (const r of normalizedUsers) {
      if (!userConsumoById.has(this.toKey(r.CLIENTE_ID))) {
        userConsumoById.set(this.toKey(r.CLIENTE_ID), r.CONSUMO_ACTIVA ?? 0);
      }
    }
    const kwhFacturados = Array.from(userConsumoById.values()).reduce((a, b) => a + b, 0);

    // kWh estimado por aforo (fórmula sección 4.4 del análisis)
    const kwhEstimadoAforo = normalizedAforos.length
      ? normalizedAforos.reduce(
          (sum, r) =>
            sum +
            Math.round(
              ((r.CARGA ?? 0) * (r.FACTOR_HORAS ?? 0) * 30 * (r.CANTIDAD ?? 0)) / 1000 * 100,
            ) /
              100,
          0,
        )
      : null;

    const perdidasKwh = kwhEntrada - kwhFacturados;
    const porcentajePerdidas =
      kwhEntrada > 0 ? Math.round((perdidasKwh / kwhEntrada) * 10000) / 100 : null;
    const perdidasActualesHana = await this.getPerdidasActualesFromHana();

    return {
      kwhEntrada,
      kwhFacturados,
      kwhEstimadoAforo,
      perdidasKwh,
      porcentajePerdidas,
      requinte: perdidasKwh,
      perdidasActuales: perdidasActualesHana,
      diferencia: null, // requiere fuente histórica (HANA) para comparar períodos
      fuenteDisponible: true,
    };
  }

  /**
   * Placeholder para futura integración con HANA.
   * Retorna null hasta que exista la conexión y consulta real.
   */
  private async getPerdidasActualesFromHana(): Promise<number | null> {
    return null;
  }

  private emptyStatsResult() {
    return {
      trafoCount: 0,
      totalOrdenes: 0,
      recuentoCierre: {} as Record<string, number>,
      porEstadoRevision: { A: 0, C: 0, F: 0, T: 0 },
      porRegional: {
        Cucuta: 0,
        Pamplona: 0,
        Ocana: 0,
        Tibu: 0,
        Aguachica: 0,
      },
      porFrente: {} as Record<string, number>,
      etiquetas: [] as string[],
      barrioSeleccionado: null as string | null,
      periodoPerdidas: null as string | null,
      fechaEjecucion: null,
      kwhEntrada: null,
      kwhFacturados: null,
      kwhEstimadoAforo: null,
      perdidasKwh: null,
      porcentajePerdidas: null,
      requinte: null,
      perdidasActuales: null,
      diferencia: null,
      fuenteDisponible: false,
    };
  }

  async getStats(filters: DiagnosticoFilters = {}): Promise<{
    trafoCount: number;
    totalOrdenes: number;
    recuentoCierre: Record<string, number>;
    porEstadoRevision: Record<string, number>;
    porRegional: Record<string, number>;
    porFrente: Record<string, number>;
    etiquetas: string[];
    barrioSeleccionado: string | null;
    periodoPerdidas: string | null;
    fechaEjecucion: string | null;
    kwhEntrada: number | null;
    kwhFacturados: number | null;
    kwhEstimadoAforo: number | null;
    perdidasKwh: number | null;
    porcentajePerdidas: number | null;
    requinte: number | null;
    perdidasActuales: number | null;
    diferencia: number | null;
    fuenteDisponible: boolean;
  }> {
    const cacheKey = `diagnosticos:stats:v7:${JSON.stringify(filters)}`;
    // #region agent log
    const perfStart = Date.now();
    // #endregion
    const cached = await this.cacheManager.get<{
      trafoCount: number;
      totalOrdenes: number;
      recuentoCierre: Record<string, number>;
      porEstadoRevision: Record<string, number>;
      porRegional: Record<string, number>;
      porFrente: Record<string, number>;
      etiquetas: string[];
      barrioSeleccionado: string | null;
      periodoPerdidas: string | null;
      fechaEjecucion: string | null;
      kwhEntrada: number | null;
      kwhFacturados: number | null;
      kwhEstimadoAforo: number | null;
      perdidasKwh: number | null;
      porcentajePerdidas: number | null;
      requinte: number | null;
      perdidasActuales: number | null;
      diferencia: number | null;
      fuenteDisponible: boolean;
    }>(cacheKey);
    if (cached) {
      // #region agent log
      fetch('http://127.0.0.1:7923/ingest/9cc6544f-3061-4c84-b595-6647caea81c6',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'42039a'},body:JSON.stringify({sessionId:'42039a',runId:'perf-initial',hypothesisId:'H3',location:'diagnosticos.service.ts:getStats',message:'cache hit',data:{totalMs:Date.now()-perfStart,filters:{trafo:filters.trafo,regional:filters.regional}},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      return cached;
    }

    const hasDateFilter = Boolean(filters.fechaDesde || filters.fechaHasta);
    const today = new Date();

    const fechaDesde = hasDateFilter
      ? this.formatDateInput(filters.fechaDesde) || '1900-01-01'
      : undefined;
    const fechaHasta = hasDateFilter
      ? this.formatDateInput(filters.fechaHasta) ||
        `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      : undefined;

    const _tipos = filters._tipos?.length ? filters._tipos : [36];
    const baseBinds: Record<string, any> = {};
    if (_tipos.length === 1) {
      baseBinds.tipo = _tipos[0];
    } else {
      _tipos.forEach((t, i) => { baseBinds[`tipo${i}`] = t; });
    }

    if (hasDateFilter && fechaDesde && fechaHasta) {
      baseBinds.fechaDesde = new Date(`${fechaDesde}T00:00:00`);
      baseBinds.fechaHasta = new Date(`${fechaHasta}T23:59:59`);
    }

    let clienteIdsFilter: string[] = [];
    let clienteIdsFromClientes: string[] = [];
    let clienteIdsFromTrafo: string[] = [];

    const hasClienteFilters = Boolean(filters.municipio || filters.barrio || filters.sucursal || filters.sector);

    if (hasClienteFilters) {
      const clienteQuery = `
        SELECT CLIENTE_ID, ZONA, CICLO, DEPTO, MUNICIPIO, BARRIO, ESTADO_CLIENTE, CLASE_SERVICIO, TARIFA
        FROM SAC.CLIENTES@SAC
        WHERE 1=1
      `;

      const clienteBinds: Record<string, any> = {};
      const clienteConditions: string[] = [];

      if (filters.municipio) {
        clienteConditions.push('MUNICIPIO = :municipio');
        clienteBinds.municipio = filters.municipio;
      }
      if (filters.barrio) {
        clienteConditions.push('BARRIO = :barrio');
        clienteBinds.barrio = filters.barrio;
      }
      if (filters.sector) {
        clienteConditions.push('CICLO = :sector');
        clienteBinds.sector = filters.sector;
      }
      if (filters.sucursal) {
        const sucursalNum = parseInt(filters.sucursal, 10);
        if (!Number.isNaN(sucursalNum)) {
          clienteConditions.push('ZONA = :zona');
          clienteBinds.zona = Math.floor(sucursalNum / 1000);
        }
      }

      const query = `${clienteQuery} ${clienteConditions.length ? `AND ${clienteConditions.join(' AND ')}` : ''}`;
      const clientes = this.normalizeRows<ClienteRow>(
        await this.oracleService.executeQuery<ClienteRow>(query, clienteBinds),
      );
      clienteIdsFromClientes = clientes.map((row) => row.CLIENTE_ID);
    }

    if (filters.trafo || filters.circuito) {
      const transformadorQuery = `
        SELECT TRANSFORMADOR_ID, CIRCUITO, CODIGO_UBIC_TRANSFORMADOR
        FROM SAC.TRANSFORMADORES@SAC
        WHERE 1=1
      `;
      const transformadorBinds: Record<string, any> = {};
      const transformadorConditions: string[] = [];

      if (filters.trafo) {
        transformadorConditions.push('CODIGO_UBIC_TRANSFORMADOR = :trafo');
        transformadorBinds.trafo = filters.trafo;
      }
      if (filters.circuito) {
        transformadorConditions.push('CIRCUITO = :circuito');
        transformadorBinds.circuito = filters.circuito;
      }

      const query = `${transformadorQuery} ${transformadorConditions.length ? `AND ${transformadorConditions.join(' AND ')}` : ''}`;
      const transformadores = this.normalizeRows<TransformadorRow>(
        await this.oracleService.executeQuery<TransformadorRow>(query, transformadorBinds),
      );
      const transformadorIds = transformadores.map((row) => row.TRANSFORMADOR_ID);
      const cliTecnicoRows = await this.queryByIn<CliTecnicoRow>(
        'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
        'TRANSFORMADOR_ID',
        transformadorIds,
        'trafoId',
      );
      clienteIdsFromTrafo = cliTecnicoRows.map((row) => row.CLIENTE_ID);
    }

    if (clienteIdsFromClientes.length && clienteIdsFromTrafo.length) {
      const setB = new Set(clienteIdsFromTrafo);
      clienteIdsFilter = clienteIdsFromClientes.filter((id) => setB.has(id));
    } else if (clienteIdsFromClientes.length) {
      clienteIdsFilter = clienteIdsFromClientes;
    } else if (clienteIdsFromTrafo.length) {
      clienteIdsFilter = clienteIdsFromTrafo;
    }

    let descResultadoIds: string[] = [];
    if (filters.descResultado) {
      const revTipoRows = this.normalizeRows<MultitablaRow>(
        await this.oracleService.executeQuery<MultitablaRow>(
          `SELECT CODIGO_CAR
           FROM SAC.MULTITABLA@SAC
           WHERE TABLA = 'REV_TIPO'
             AND CODIGO_NUM = :tipo`,
          { tipo: _tipos[0] },
        ),
      );
      const revTipoCar = revTipoRows[0]?.CODIGO_CAR;
      if (revTipoCar) {
        const obsRows = this.normalizeRows<MultitablaRow>(
          await this.oracleService.executeQuery<MultitablaRow>(
            `SELECT CODIGO_NUM
             FROM SAC.MULTITABLA@SAC
             WHERE TABLA = 'REV_OBSERVACION'
               AND CODIGO_CAR = :tipoCar
               AND UPPER(DESCRIPCION) = :descResultado`,
            {
              tipoCar: revTipoCar,
              descResultado: filters.descResultado.trim().toUpperCase(),
            },
          ),
        );
        descResultadoIds = obsRows.map((row) => row.CODIGO_NUM).filter(Boolean);
      }

      if (!descResultadoIds.length) {
        const emptyResult = this.emptyStatsResult();
        await this.cacheManager.set(cacheKey, emptyResult, this.statsCacheTtl());
        return emptyResult;
      }
    }

    const statsWhere = _tipos.length === 1
      ? 'TIPO = :tipo'
      : `TIPO IN (${_tipos.map((_, i) => `:tipo${i}`).join(', ')})`;

    let baseQuery = `
      SELECT NUMERO_REVISION, CLIENTE_ID, ESTADO, TIPO, OBSERVACION, FECHA_SISTEMA
      FROM SAC.REVISIONES@SAC
      WHERE ${statsWhere}
    `;

    if (hasDateFilter) {
      baseQuery += ' AND TRUNC(FECHA_SISTEMA) BETWEEN :fechaDesde AND :fechaHasta';
    }

    if (filters.estado) {
      baseQuery += ' AND ESTADO = :estado';
      baseBinds.estado = filters.estado;
    }

    baseQuery = this.appendFechaSolicitudFilters(baseQuery, baseBinds, filters);

    if (filters.revisor) {
      const revisorFilter = await this.appendRevisorFilter(baseQuery, baseBinds, filters.revisor);
      if (revisorFilter.empty) {
        const emptyResult = this.emptyStatsResult();
        await this.cacheManager.set(cacheKey, emptyResult, this.statsCacheTtl());
        return emptyResult;
      }
      baseQuery = revisorFilter.query;
      if (/^\d+$/.test(filters.revisor)) {
        baseBinds.revisor = filters.revisor;
      }
    }

    if (filters.resultado) {
      baseQuery += ' AND OBSERVACION = :resultado';
      baseBinds.resultado = filters.resultado;
    }

    if (clienteIdsFilter.length) {
      const clause = this.buildInClauseChunked('CLIENTE_ID', clienteIdsFilter, 'cliente', baseBinds);
      baseQuery += ` AND ${clause}`;
    }

    if (filters.regional) {
      const prefix = this.getRegionalTrafoPrefix(filters.regional);
      if (!prefix) {
        const emptyResult = this.emptyStatsResult();
        await this.cacheManager.set(cacheKey, emptyResult, this.statsCacheTtl());
        return emptyResult;
      }
      baseQuery += ` AND CLIENTE_ID IN (
        SELECT CLIENTE_ID FROM SAC.CLI_TECNICO@SAC
        WHERE TRANSFORMADOR_ID IN (
          SELECT TRANSFORMADOR_ID FROM SAC.TRANSFORMADORES@SAC
          WHERE CODIGO_UBIC_TRANSFORMADOR IS NOT NULL
            AND UPPER(CODIGO_UBIC_TRANSFORMADOR) LIKE :regionalTrafoPrefix
        )
      )`;
      baseBinds.regionalTrafoPrefix = `${prefix}%`;
    }

    if (descResultadoIds.length) {
      const clause = this.buildInClauseChunked('OBSERVACION', descResultadoIds, 'descObs', baseBinds);
      baseQuery += ` AND ${clause}`;
    }

    const revisions = this.normalizeRows<RevisionRow>(
      await this.oracleService.executeQuery<RevisionRow>(baseQuery, baseBinds),
    );

    if (!revisions.length) {
      const emptyResult = this.emptyStatsResult();
      await this.cacheManager.set(cacheKey, emptyResult, this.statsCacheTtl());
      return emptyResult;
    }

    if (filters.frente) {
      const targets = filters.frente
        .split(',')
        .map((value) => this.normalizeText(value))
        .filter(Boolean);
      const luminariasTarget = targets.includes(this.normalizeText(FRENTE_LUMINARIAS));

      const clienteIdsEarly = Array.from(new Set(revisions.map((row) => row.CLIENTE_ID)));
      const cliTecnicoEarly = await this.queryByIn<CliTecnicoRow>(
        'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
        'CLIENTE_ID',
        clienteIdsEarly,
        'cliTecF',
      );
      const trafoIdsEarly = Array.from(new Set(cliTecnicoEarly.map((row) => row.TRANSFORMADOR_ID)));
      const transformadoresEarly = trafoIdsEarly.length
        ? await this.queryByIn<TransformadorRow>(
            'SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR FROM SAC.TRANSFORMADORES@SAC WHERE 1=1',
            'TRANSFORMADOR_ID',
            trafoIdsEarly,
            'trafoF',
          )
        : [];
      const trafoByIdEarly = new Map(
        transformadoresEarly.map((row) => [this.toKey(row.TRANSFORMADOR_ID), row]),
      );
      const clienteToTrafoEarly = new Map<string, string>();
      for (const row of cliTecnicoEarly) {
        const trafo = trafoByIdEarly.get(this.toKey(row.TRANSFORMADOR_ID));
        const code = trafo?.CODIGO_UBIC_TRANSFORMADOR?.toString().trim();
        if (code) {
          clienteToTrafoEarly.set(row.CLIENTE_ID, code);
        }
      }

      const trafosConLuminariasFilter = luminariasTarget
        ? await this.luminariasService.resolveTrafosConLuminarias([
            ...new Set(clienteToTrafoEarly.values()),
          ])
        : new Set<string>();

      const revisionsForReportes = revisions
        .filter((row) => row.ESTADO === 'F')
        .map((row) => row.NUMERO_REVISION);
      const reportes = this.normalizeRows<ReporteRow>(await this.buildReportesRevisor(revisionsForReportes));
      const reportesByRevision = new Map<number, ReporteRow[]>();
      for (const row of reportes) {
        if (!reportesByRevision.has(row.NUMERO_REVISION)) {
          reportesByRevision.set(row.NUMERO_REVISION, []);
        }
        reportesByRevision.get(row.NUMERO_REVISION)!.push(row);
      }

      const revisionHasFrente = new Set<number>();
      for (const revision of revisions) {
        const trafoCode = clienteToTrafoEarly.get(revision.CLIENTE_ID);
        const reportesRows = reportesByRevision.get(revision.NUMERO_REVISION) ?? [];
        const { frentes } = this.buildFrentes(reportesRows);
        const hasReporteFrente = frentes.some((frente) => targets.includes(this.normalizeText(frente)));
        const hasLuminarias =
          luminariasTarget && trafoCode ? trafosConLuminariasFilter.has(trafoCode) : false;
        if (hasReporteFrente || hasLuminarias) {
          revisionHasFrente.add(revision.NUMERO_REVISION);
        }
      }

      const filteredRevisions = revisions.filter((revision) => revisionHasFrente.has(revision.NUMERO_REVISION));
      if (!filteredRevisions.length) {
        const emptyResult = this.emptyStatsResult();
        await this.cacheManager.set(cacheKey, emptyResult, this.statsCacheTtl());
        return emptyResult;
      }
      revisions.length = 0;
      revisions.push(...filteredRevisions);
    }

    const revisionIdsForStats = revisions.map((r) => r.NUMERO_REVISION);

    const clienteIds = Array.from(new Set(revisions.map((row) => row.CLIENTE_ID)));
    const cliTecnico = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'CLIENTE_ID',
      clienteIds,
      'cliTec',
    );

    const transformadorIds = Array.from(new Set(cliTecnico.map((row) => row.TRANSFORMADOR_ID)));
    const transformadores = await this.queryByIn<TransformadorRow>(
      'SELECT TRANSFORMADOR_ID, CIRCUITO, CODIGO_UBIC_TRANSFORMADOR, MACROMEDIDOR_PRINCIPAL FROM SAC.TRANSFORMADORES@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      transformadorIds,
      'trafoId',
    );

    const perdidasKpis = await this.calcPerdidasKpis(cliTecnico, transformadores, revisionIdsForStats);

    const trafoById = new Map(transformadores.map((row) => [this.toKey(row.TRANSFORMADOR_ID), row]));
    const regionalByPrefix: Record<string, string> = {
      '1T': 'Cucuta',
      '2T': 'Pamplona',
      '3T': 'Ocana',
      '4T': 'Tibu',
      '5T': 'Aguachica',
    };

    const porEstadoRevision = revisions.reduce(
      (acc, revision) => {
        const estado = (revision.ESTADO || '').toUpperCase();
        if (estado) {
          acc[estado] = (acc[estado] ?? 0) + 1;
        }
        return acc;
      },
      { A: 0, C: 0, F: 0, T: 0 } as Record<string, number>,
    );

    const revisionClienteIds = new Set(revisions.map((row) => row.CLIENTE_ID));
    const trafosPorRegional = new Map<string, Set<string>>(
      Object.values(regionalByPrefix).map((regional) => [regional, new Set<string>()]),
    );
    const clienteToTrafoCode = new Map<string, string>();

    for (const row of cliTecnico) {
      if (!revisionClienteIds.has(row.CLIENTE_ID)) {
        continue;
      }
      const trafo = trafoById.get(this.toKey(row.TRANSFORMADOR_ID));
      const code = trafo?.CODIGO_UBIC_TRANSFORMADOR?.toString().trim() || '';
      if (code) {
        clienteToTrafoCode.set(row.CLIENTE_ID, code);
      }
    }

    for (const revision of revisions) {
      const code = clienteToTrafoCode.get(revision.CLIENTE_ID);
      if (!code) {
        continue;
      }
      const prefix = code.toUpperCase().slice(0, 2);
      const regional = regionalByPrefix[prefix];
      if (regional) {
        trafosPorRegional.get(regional)?.add(code);
      }
    }

    const porRegional: Record<string, number> = {};
    for (const [regional, trafos] of trafosPorRegional) {
      porRegional[regional] = trafos.size;
    }

    const uniqueTrafos = new Set<string>();
    for (const row of cliTecnico) {
      const trafo = trafoById.get(this.toKey(row.TRANSFORMADOR_ID));
      const code = trafo?.CODIGO_UBIC_TRANSFORMADOR || '';
      if (!code) {
        continue;
      }
      if (filters.regional) {
        const prefix = code.toString().trim().toUpperCase().slice(0, 2);
        const regional = regionalByPrefix[prefix] || '';
        if (this.normalizeText(regional) !== this.normalizeText(filters.regional)) {
          continue;
        }
      }
      uniqueTrafos.add(code);
    }

    // Recuento cierre Órdenes (equivalente DAX `Recuento cierre Ordenes`)
    const recuentoCierre = revisions.reduce(
      (acc, r) => {
        const tipo = this.computeTipoResultado(r.OBSERVACION);
        acc[tipo] = (acc[tipo] ?? 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    const revisionsForReportes = revisions
      .filter((row) => row.ESTADO === 'F')
      .map((row) => row.NUMERO_REVISION);
    const reportesAll = revisionsForReportes.length
      ? this.normalizeRows<ReporteRow>(await this.buildReportesRevisor(revisionsForReportes))
      : [];
    const reportesByRevisionMap = new Map<number, ReporteRow[]>();
    for (const row of reportesAll) {
      if (!reportesByRevisionMap.has(row.NUMERO_REVISION)) {
        reportesByRevisionMap.set(row.NUMERO_REVISION, []);
      }
      reportesByRevisionMap.get(row.NUMERO_REVISION)!.push(row);
    }

    const trafosConLuminariasStats = await this.luminariasService.resolveTrafosConLuminarias([
      ...clienteToTrafoCode.values(),
    ]);

    const trafoPorFrente = new Map<string, Set<string>>();
    for (const revision of revisions.filter((row) => row.ESTADO === 'F')) {
      const code = clienteToTrafoCode.get(revision.CLIENTE_ID);
      if (!code) continue;
      const reportesRows = reportesByRevisionMap.get(revision.NUMERO_REVISION) ?? [];
      const built = this.buildFrentes(reportesRows);
      const { frentes } = this.appendFrenteLuminarias(
        built.frentes,
        built.observacionesPorFrente,
        code,
        trafosConLuminariasStats,
        new Map(),
      );
      for (const frente of frentes) {
        if (!trafoPorFrente.has(frente)) trafoPorFrente.set(frente, new Set());
        trafoPorFrente.get(frente)!.add(code);
      }
    }
    const porFrente: Record<string, number> = {};
    for (const [frente, trafos] of trafoPorFrente) {
      porFrente[frente] = trafos.size;
    }

    const now = new Date();
    const periodoPerdidas = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const etiquetas = filters.trafo ? await this.getEtiquetasTrafo(filters.trafo) : [];

    const latestFechaSistema = revisions.reduce<Date | null>((latest, current) => {
      if (!current.FECHA_SISTEMA) {
        return latest;
      }
      if (!latest || current.FECHA_SISTEMA.getTime() > latest.getTime()) {
        return current.FECHA_SISTEMA;
      }
      return latest;
    }, null);
    const fechaEjecucion = latestFechaSistema ? this.formatDate(latestFechaSistema) : null;

    const result = {
      trafoCount: uniqueTrafos.size,
      totalOrdenes: revisions.length,
      recuentoCierre,
      porEstadoRevision,
      porRegional,
      porFrente,
      etiquetas,
      barrioSeleccionado: null,
      periodoPerdidas,
      fechaEjecucion,
      kwhEntrada: perdidasKpis.kwhEntrada,
      kwhFacturados: perdidasKpis.kwhFacturados,
      kwhEstimadoAforo: perdidasKpis.kwhEstimadoAforo,
      perdidasKwh: perdidasKpis.perdidasKwh,
      porcentajePerdidas: perdidasKpis.porcentajePerdidas,
      requinte: perdidasKpis.requinte,
      perdidasActuales: perdidasKpis.perdidasActuales,
      diferencia: perdidasKpis.diferencia,
      fuenteDisponible: perdidasKpis.fuenteDisponible,
    };
    await this.cacheManager.set(cacheKey, result, this.statsCacheTtl());
    // #region agent log
    fetch('http://127.0.0.1:7923/ingest/9cc6544f-3061-4c84-b595-6647caea81c6',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'42039a'},body:JSON.stringify({sessionId:'42039a',runId:'perf-initial',hypothesisId:'H3',location:'diagnosticos.service.ts:getStats',message:'getStats complete',data:{totalMs:Date.now()-perfStart,totalOrdenes:result.totalOrdenes,trafoCount:result.trafoCount,filters:{trafo:filters.trafo,regional:filters.regional,estado:filters.estado}},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    return result;
  }

  async findOne(id: string): Promise<any | null> {
    const cacheKey = `diagnostico:${id}`;

    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.findAll({
      page: 1,
      pageSize: 1,
      numeroRevision: id,
      fechaDesde: '1900-01-01',
      fechaHasta: '2100-01-01',
    });
    const diagnostico = result.data[0];

    if (diagnostico) {
      if (
        diagnostico.trafo &&
        Array.isArray(diagnostico.frentes) &&
        diagnostico.frentes.includes(FRENTE_LUMINARIAS)
      ) {
        const obsTexto = await this.luminariasService.buildObservacionFrente(diagnostico.trafo);
        diagnostico.observacionesPorFrente = (diagnostico.observacionesPorFrente ?? []).map(
          (entry: { frente: string; texto: string }) =>
            entry.frente === FRENTE_LUMINARIAS ? { ...entry, texto: obsTexto } : entry,
        );
      }

      await this.cacheManager.set(cacheKey, diagnostico, 600);
      return diagnostico;
    }

    return null;
  }

  /**
   * Analiza un diagnóstico y determina qué frentes de trabajo deben abrirse
   * Basado en la tabla de reglas mencionada en el contexto
   */
  async analizarFrente(id: string) {
    const diagnostico = await this.findOne(id);

    if (!diagnostico) {
      throw new Error('Diagnostico no encontrado');
    }

    return {
      diagnosticoId: id,
      frentes: diagnostico.frentes || [],
      observacionesPorFrente: diagnostico.observacionesPorFrente || [],
      timestamp: new Date().toISOString(),
    };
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
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'TNTRV'`,
      'CODIGO_CAR',
      notificacionIds,
      'notif',
    );
    const multiItems = await this.queryByIn<MultitablaRow>(
      `SELECT TABLA, CODIGO_NUM, CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'ITERV'`,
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
}
