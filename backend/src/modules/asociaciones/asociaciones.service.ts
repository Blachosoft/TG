import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { OracleService } from '@/database/oracle.service';

// ─── Tipos de fila ────────────────────────────────────────────────────────────

type NotifRawRow = {
  NUMERO_REVISION: number;
  NOTIFICACION_ID: string;
  ITEM_ID: string;
  LISTA_ID: string;
  DESCRIPCION: string;
  ITEM_ID_PADRE: string | null;
  LISTA_ID_PADRE: string | null;
};

type MultitablaRow = {
  CODIGO_CAR: string;
  DESCRIPCION: string;
};

type ClienteRow = {
  CLIENTE_ID: string;
  ESTADO_CLIENTE: string;
};

type RevisionBaseRow = {
  NUMERO_REVISION: number;
  CLIENTE_ID: string;
};

type RevisionOverviewRow = {
  NUMERO_REVISION: number;
  CLIENTE_ID: string;
  FECHA_REVISION: Date | string | null;
  FECHA_SISTEMA: Date | string | null;
};

type CliTecnicoRow = {
  CLIENTE_ID: string;
  TRANSFORMADOR_ID: string;
};

type TransformadorRow = {
  TRANSFORMADOR_ID: string;
  CODIGO_UBIC_TRANSFORMADOR: string;
};

// ─── Tipo de salida de una fila de notificación ya decodificada ───────────────

export type NotificacionRow = {
  numeroRevision: number;
  trafo: string;
  notificacionId: string;
  descNotificacion: string;
  itemId: string;
  descItemId: string;
  listaId: string;
  descListaId: string;
  itemIdHijo: string | null;
  listaIdHijo: string | null;
  descItemIdHijo: string | null;
};

// ─── Tipo de salida de Notificaciones Unificadas (pivot por LISTA_ID) ─────────

export type NotificacionUnificada = {
  numeroRevision: number;
  trafo: string;
  trafoSac: string | null;
  notificacionId: string;
  descNotificacion: string;
  itemId: string;
  usuario: string | null;
  kwh: string | null;
  nodo: string | null;
  estado: 0 | 1;
  estadoFiltro: 'Actualizado' | 'Desactualizado';
};

export type AsociacionesStats = {
  totalTrafos: number;
  trafosFrenteAsocio: number;
  totalUsuarios: number;
  usuariosActualizados: number;
  usuariosDesactualizados: number;
  pendientesAsocio: number;
  pendientesDesasocio: number;
  fechaActualizacion: string;
};

export type NotificacionOverviewRow = NotificacionUnificada & {
  anio: number | null;
  mes: number | null;
  dia: number | null;
};

export type AsociacionesOverviewFilters = {
  trafo?: string;
  trafoSac?: string;
  estadoSac?: 'Actualizado' | 'Desactualizado';
  regional?: string;
  actividad?: 'Asociar' | 'Desasociar';
  page?: number;
  pageSize?: number;
};

export type AsociacionesOverviewResponse = {
  data: NotificacionOverviewRow[];
  total: number;
  page: number;
  pageSize: number;
  stats: AsociacionesStats;
};

@Injectable()
export class AsociacionesService {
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

  /** CLIENTE_ID en Oracle es numérico; valores no numéricos provocan ORA-01722. */
  private filterNumericIds(ids: string[]): string[] {
    return [...new Set(ids.map((id) => String(id).trim()).filter((id) => /^\d+$/.test(id)))];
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

  // ─── Paso 1: Resolver IDs de revisión (tipo 36, cerradas) para un trafo ─────

  private async getRevisionIdsByTrafo(trafoId: string): Promise<{ ids: number[]; trafoCode: string }> {
    const transformadores = this.normalizeRows<TransformadorRow>(
      await this.oracleService.executeQuery(
        `SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR
           FROM SAC.TRANSFORMADORES@SAC
          WHERE CODIGO_UBIC_TRANSFORMADOR = :trafo`,
        { trafo: trafoId },
      ),
    );

    if (!transformadores.length) return { ids: [], trafoCode: trafoId };

    const transformadorIds = transformadores.map((r) => r.TRANSFORMADOR_ID);

    const cliTecnico = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      transformadorIds,
      'tr',
    );

    if (!cliTecnico.length) return { ids: [], trafoCode: trafoId };

    const clienteIds = cliTecnico.map((r) => r.CLIENTE_ID);

    const revisiones = await this.queryByIn<RevisionBaseRow>(
      `SELECT NUMERO_REVISION, CLIENTE_ID
         FROM SAC.REVISIONES@SAC
        WHERE TIPO = 36 AND ESTADO = 'F' AND 1=1`,
      'CLIENTE_ID',
      clienteIds,
      'cli',
    );

    return {
      ids: revisiones.map((r) => r.NUMERO_REVISION),
      trafoCode: trafoId,
    };
  }

  // ─── Paso 2: Leer REV_NOTIFICACIONES y resolver jerarquía padre/hijo en código

  private async buildNotificaciones(
    revisionIds: number[],
    trafoByRevision: Map<number, string>,
  ): Promise<NotificacionRow[]> {
    if (!revisionIds.length) return [];

    // 2a) Traer todas las filas de REV_NOTIFICACIONES para estas revisiones
    const rawRows = await this.queryByIn<NotifRawRow>(
      `SELECT NUMERO_REVISION, NOTIFICACION_ID, ITEM_ID, LISTA_ID, DESCRIPCION,
              ITEM_ID_PADRE, LISTA_ID_PADRE
         FROM SAC.REV_NOTIFICACIONES@SAC
        WHERE 1=1`,
      'NUMERO_REVISION',
      revisionIds,
      'revId',
    );

    if (!rawRows.length) return [];

    // 2b) Construir mapa de hijos: clave = "revision|itemPadre|listaPadre"
    const childrenMap = new Map<string, NotifRawRow[]>();
    const isChild = new Set<string>();

    for (const row of rawRows) {
      if (row.ITEM_ID_PADRE !== null && row.ITEM_ID_PADRE !== undefined) {
        const key = `${row.NUMERO_REVISION}|${row.ITEM_ID_PADRE}|${row.LISTA_ID_PADRE}`;
        if (!childrenMap.has(key)) childrenMap.set(key, []);
        childrenMap.get(key)!.push(row);
        isChild.add(`${row.NUMERO_REVISION}|${row.ITEM_ID}`);
      }
    }

    // Los padres son los que no tienen ITEM_ID_PADRE (no aparecen como hijo de nadie)
    const parentRows = rawRows.filter((r) => !isChild.has(`${r.NUMERO_REVISION}|${r.ITEM_ID}`));

    // 2c) Decodificar descripciones desde MULTITABLA en código (sin JOIN en SQL)
    const notifIds = [...new Set(parentRows.map((r) => r.NOTIFICACION_ID).filter(Boolean))];
    const itemIds = [...new Set(parentRows.map((r) => r.ITEM_ID).filter(Boolean))];

    const [multiNotif, multiItem] = await Promise.all([
      this.queryByIn<MultitablaRow>(
        `SELECT CODIGO_CAR, DESCRIPCION FROM SAC.MULTITABLA@SAC WHERE TABLA = 'TNTRV'`,
        'CODIGO_CAR',
        notifIds,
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

    // 2d) Construir filas de salida: para cada padre, una fila por hijo (o una sin hijo)
    const result: NotificacionRow[] = [];

    for (const parent of parentRows) {
      const childKey = `${parent.NUMERO_REVISION}|${parent.ITEM_ID}|${parent.LISTA_ID}`;
      const children = childrenMap.get(childKey) ?? [null];
      const trafo = trafoByRevision.get(parent.NUMERO_REVISION) ?? '';

      for (const child of children) {
        result.push({
          numeroRevision: parent.NUMERO_REVISION,
          trafo,
          notificacionId: parent.NOTIFICACION_ID,
          descNotificacion: notifDesc.get(parent.NOTIFICACION_ID) ?? '',
          itemId: parent.ITEM_ID,
          descItemId: itemDesc.get(parent.ITEM_ID) ?? '',
          listaId: parent.LISTA_ID,
          descListaId: parent.DESCRIPCION ?? '',
          itemIdHijo: child?.ITEM_ID ?? null,
          listaIdHijo: child?.LISTA_ID ?? null,
          descItemIdHijo: child?.DESCRIPCION ?? null,
        });
      }
    }

    return result;
  }

  // ─── Paso 3: Pivot de "Notificaciones Unificadas" (lógica del DAX en TS) ────

  private computeEstado(row: {
    trafo: string;
    trafoSac: string | null;
    descNotificacion: string;
  }): { estado: 0 | 1; estadoFiltro: 'Actualizado' | 'Desactualizado' } {
    const trafoRev = (row.trafo ?? '').trim().toUpperCase();
    const trafoSac = (row.trafoSac ?? '').trim().toUpperCase();
    const desc = (row.descNotificacion ?? '').toUpperCase().trim();

    let actualizado = false;
    if (desc === 'ASOCIAR') {
      actualizado = trafoSac !== '' && trafoSac === trafoRev;
    } else if (desc === 'DESASOCIAR') {
      actualizado = trafoSac === '' || trafoSac !== trafoRev;
    }

    return {
      estado: actualizado ? 1 : 0,
      estadoFiltro: actualizado ? 'Actualizado' : 'Desactualizado',
    };
  }

  private async buildClienteTrafoMap(clienteIds: string[]): Promise<Map<string, string>> {
    const clienteTrafoMap = new Map<string, string>();
    const numericIds = this.filterNumericIds(clienteIds);
    if (!numericIds.length) return clienteTrafoMap;

    const clientes = await this.queryByIn<ClienteRow>(
      'SELECT CLIENTE_ID, ESTADO_CLIENTE FROM SAC.CLIENTES@SAC WHERE ESTADO_CLIENTE <> 20 AND 1=1',
      'CLIENTE_ID',
      numericIds,
      'cli',
    );
    const activeIds = clientes.map((c) => c.CLIENTE_ID);
    if (!activeIds.length) return clienteTrafoMap;

    const cliTec = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'CLIENTE_ID',
      activeIds,
      'ct',
    );
    if (!cliTec.length) return clienteTrafoMap;

    const transformadorIds = [...new Set(cliTec.map((r) => r.TRANSFORMADOR_ID))];
    const trafos = await this.queryByIn<TransformadorRow>(
      'SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR FROM SAC.TRANSFORMADORES@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      transformadorIds,
      'tr',
    );

    const trafoByTransformadorId = new Map(
      trafos.map((t) => [t.TRANSFORMADOR_ID, t.CODIGO_UBIC_TRANSFORMADOR]),
    );
    for (const row of cliTec) {
      const trafoCode = trafoByTransformadorId.get(row.TRANSFORMADOR_ID);
      if (trafoCode) clienteTrafoMap.set(String(row.CLIENTE_ID), trafoCode);
    }

    return clienteTrafoMap;
  }

  private pivotNotificacionesUnificadas(
    rows: NotificacionRow[],
    clienteTrafoMap: Map<string, string>,
  ): NotificacionUnificada[] {
    // Agrupar por revision + notificacion + item
    const groupMap = new Map<string, NotificacionRow[]>();

    for (const row of rows) {
      const key = `${row.numeroRevision}|${row.notificacionId}|${row.itemId}`;
      if (!groupMap.has(key)) groupMap.set(key, []);
      groupMap.get(key)!.push(row);
    }

    const result: NotificacionUnificada[] = [];

    for (const [, group] of groupMap) {
      const first = group[0];

      // Filtrar solo "Asociar" o "Desasociar" (replicando el FILTER del DAX)
      const desc = (first.descNotificacion ?? '').toUpperCase().trim();
      if (desc !== 'ASOCIAR' && desc !== 'DESASOCIAR') continue;

      // Pivot por LISTA_ID (1=Usuario, 2=kWh/mes, 3=Nodo)
      const getChildDesc = (listaId: string) =>
        group.find((r) => r.listaId === listaId)?.descItemIdHijo ?? null;

      const usuario = getChildDesc('1');
      const kwh = getChildDesc('2');
      const nodo = getChildDesc('3') ? (getChildDesc('3') ?? '').toUpperCase() : null;

      // TRAFO_SAC: buscar el TRAFO del cliente identificado como usuario
      const trafoSac = usuario ? (clienteTrafoMap.get(usuario.trim()) ?? null) : null;
      const { estado, estadoFiltro } = this.computeEstado({
        trafo: first.trafo,
        trafoSac,
        descNotificacion: first.descNotificacion,
      });

      result.push({
        numeroRevision: first.numeroRevision,
        trafo: first.trafo,
        trafoSac,
        notificacionId: first.notificacionId,
        descNotificacion: first.descNotificacion,
        itemId: first.itemId,
        usuario,
        kwh,
        nodo,
        estado,
        estadoFiltro,
      });
    }

    return result;
  }

  // ─── Métodos públicos ───────────────────────────────────────────────────────

  /**
   * Devuelve todas las notificaciones (jerarquía resuelta) para un trafo.
   * Equivale a la tabla RCP_NOTIF del Power BI filtrada al trafo.
   */
  async getByTrafo(trafoId: string): Promise<NotificacionRow[]> {
    const cacheKey = `asociaciones:raw:${trafoId}`;
    const cached = await this.cacheManager.get<NotificacionRow[]>(cacheKey);
    if (cached) return cached;

    const { ids } = await this.getRevisionIdsByTrafo(trafoId);
    if (!ids.length) return [];

    const trafoByRevision = new Map(ids.map((id) => [id, trafoId]));
    const rows = await this.buildNotificaciones(ids, trafoByRevision);

    await this.cacheManager.set(cacheKey, rows, 180);
    return rows;
  }

  /**
   * Devuelve las Notificaciones Unificadas pivotadas (Asociar / Desasociar)
   * para un trafo. Equivale a la tabla calculada DAX "Notificaciones Unificadas".
   */
  async getNotificacionesUnificadas(trafoId: string): Promise<NotificacionUnificada[]> {
    const cacheKey = `asociaciones:unificadas:${trafoId}`;
    const cached = await this.cacheManager.get<NotificacionUnificada[]>(cacheKey);
    if (cached) return cached;

    const rows = await this.getByTrafo(trafoId);
    if (!rows.length) return [];

    // Obtener mapa cliente → trafo para resolver TRAFO_SAC en código (sin JOIN en SQL)
    const posibleClientes = rows
      .filter((r) => r.listaId === '1' && r.descItemIdHijo)
      .map((r) => r.descItemIdHijo!.trim());
    const numericClientes = this.filterNumericIds(posibleClientes);

    const clienteTrafoMap = numericClientes.length
      ? await this.buildClienteTrafoMap(numericClientes)
      : new Map<string, string>();

    const result = this.pivotNotificacionesUnificadas(rows, clienteTrafoMap);
    await this.cacheManager.set(cacheKey, result, 180);
    return result;
  }

  /**
   * Resumen tipo Banner Asocias del Power BI para un trafo.
   */
  async getStats(trafoId: string): Promise<AsociacionesStats> {
    const cacheKey = `asociaciones:stats:${trafoId}`;
    const cached = await this.cacheManager.get<AsociacionesStats>(cacheKey);
    if (cached) return cached;

    const unificadas = await this.getNotificacionesUnificadas(trafoId);
    const pendientesAsocio = unificadas.filter(
      (r) => r.descNotificacion.toUpperCase().trim() === 'ASOCIAR',
    ).length;
    const pendientesDesasocio = unificadas.filter(
      (r) => r.descNotificacion.toUpperCase().trim() === 'DESASOCIAR',
    ).length;

    const stats: AsociacionesStats = {
      totalTrafos: 1,
      trafosFrenteAsocio: unificadas.length > 0 ? 1 : 0,
      totalUsuarios: unificadas.length,
      usuariosActualizados: unificadas.filter((r) => r.estado === 1).length,
      usuariosDesactualizados: unificadas.filter((r) => r.estado === 0).length,
      pendientesAsocio,
      pendientesDesasocio,
      fechaActualizacion: new Date().toISOString(),
    };

    await this.cacheManager.set(cacheKey, stats, 180);
    return stats;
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

  private parseRevisionDate(value: Date | string | null | undefined): Date | null {
    if (!value) return null;
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private async buildTrafoByClienteMap(clienteIds: string[]): Promise<Map<string, string>> {
    const trafoByCliente = new Map<string, string>();
    if (!clienteIds.length) return trafoByCliente;

    const cliTec = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'CLIENTE_ID',
      clienteIds,
      'cliMap',
    );
    if (!cliTec.length) return trafoByCliente;

    const transformadorIds = [...new Set(cliTec.map((row) => row.TRANSFORMADOR_ID))];
    const trafos = await this.queryByIn<TransformadorRow>(
      'SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR FROM SAC.TRANSFORMADORES@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      transformadorIds,
      'trMap',
    );
    const trafoByTransformadorId = new Map(
      trafos.map((row) => [row.TRANSFORMADOR_ID, row.CODIGO_UBIC_TRANSFORMADOR]),
    );

    for (const row of cliTec) {
      const trafo = trafoByTransformadorId.get(row.TRANSFORMADOR_ID);
      if (trafo) trafoByCliente.set(String(row.CLIENTE_ID), trafo);
    }

    return trafoByCliente;
  }

  private async getGlobalOverviewRows(): Promise<{
    rows: NotificacionOverviewRow[];
    trafosDiagnostico: Set<string>;
  }> {
    const cacheKey = 'asociaciones:overview:global:v1';
    const cached = await this.cacheManager.get<{
      rows: NotificacionOverviewRow[];
      trafosDiagnostico: string[];
    }>(cacheKey);
    if (cached) {
      return {
        rows: cached.rows,
        trafosDiagnostico: new Set(cached.trafosDiagnostico),
      };
    }

    const revisiones = this.normalizeRows<RevisionOverviewRow>(
      await this.oracleService.executeQuery(
        `SELECT NUMERO_REVISION, CLIENTE_ID, FECHA_REVISION, FECHA_SISTEMA
           FROM SAC.REVISIONES@SAC
          WHERE TIPO = 36
            AND ESTADO = 'F'`,
      ),
    );

    if (!revisiones.length) {
      return { rows: [], trafosDiagnostico: new Set() };
    }

    const revisionDateMap = new Map(revisiones.map((row) => [row.NUMERO_REVISION, row]));
    const clienteIds = [...new Set(revisiones.map((row) => row.CLIENTE_ID))];
    const trafoByCliente = await this.buildTrafoByClienteMap(clienteIds);

    const trafosDiagnostico = new Set<string>();
    const trafoByRevision = new Map<number, string>();

    for (const revision of revisiones) {
      const trafo = trafoByCliente.get(String(revision.CLIENTE_ID));
      if (!trafo) continue;
      trafosDiagnostico.add(trafo);
      trafoByRevision.set(revision.NUMERO_REVISION, trafo);
    }

    const revisionIds = [...trafoByRevision.keys()];
    if (!revisionIds.length) {
      return { rows: [], trafosDiagnostico };
    }

    const notifRows = await this.buildNotificaciones(revisionIds, trafoByRevision);
    const posibleClientes = notifRows
      .filter((row) => row.listaId === '1' && row.descItemIdHijo)
      .map((row) => row.descItemIdHijo!.trim());
    const numericClientes = this.filterNumericIds(posibleClientes);

    const clienteTrafoMap = numericClientes.length
      ? await this.buildClienteTrafoMap(numericClientes)
      : new Map<string, string>();

    const unificadas = this.pivotNotificacionesUnificadas(notifRows, clienteTrafoMap);
    const rows: NotificacionOverviewRow[] = unificadas.map((row) => {
      const revision = revisionDateMap.get(row.numeroRevision);
      const parsed = this.parseRevisionDate(revision?.FECHA_REVISION ?? revision?.FECHA_SISTEMA);
      return {
        ...row,
        anio: parsed ? parsed.getFullYear() : null,
        mes: parsed ? parsed.getMonth() + 1 : null,
        dia: parsed ? parsed.getDate() : null,
      };
    });

    await this.cacheManager.set(
      cacheKey,
      { rows, trafosDiagnostico: [...trafosDiagnostico] },
      300,
    );

    return { rows, trafosDiagnostico };
  }

  private applyOverviewFilters(
    rows: NotificacionOverviewRow[],
    trafosDiagnostico: Set<string>,
    filters: AsociacionesOverviewFilters,
  ): { filteredRows: NotificacionOverviewRow[]; totalTrafos: number } {
    const trafoFilter = filters.trafo?.replace(/\s+/g, '').toUpperCase() || '';
    const trafoSacFilter = filters.trafoSac?.replace(/\s+/g, '').toUpperCase() || '';
    const regionalPrefix = this.getRegionalTrafoPrefix(filters.regional);

    let scopedTrafos = [...trafosDiagnostico];
    if (regionalPrefix) {
      scopedTrafos = scopedTrafos.filter((trafo) =>
        trafo.toUpperCase().startsWith(regionalPrefix),
      );
    }
    if (trafoFilter) {
      scopedTrafos = scopedTrafos.filter((trafo) => trafo.toUpperCase().includes(trafoFilter));
    }

    const scopedTrafoSet = new Set(scopedTrafos.map((trafo) => trafo.toUpperCase()));

    const filteredRows = rows.filter((row) => {
      const trafo = (row.trafo ?? '').replace(/\s+/g, '').toUpperCase();
      if (scopedTrafoSet.size && !scopedTrafoSet.has(trafo)) return false;

      if (trafoSacFilter) {
        const trafoSac = (row.trafoSac ?? '').replace(/\s+/g, '').toUpperCase();
        if (!trafoSac.includes(trafoSacFilter)) return false;
      }

      if (filters.estadoSac && row.estadoFiltro !== filters.estadoSac) return false;

      if (filters.actividad) {
        const desc = (row.descNotificacion ?? '').toUpperCase().trim();
        if (desc !== filters.actividad.toUpperCase()) return false;
      }

      return true;
    });

    return { filteredRows, totalTrafos: scopedTrafoSet.size };
  }

  private buildOverviewStats(
    rows: NotificacionOverviewRow[],
    totalTrafos: number,
  ): AsociacionesStats {
    const trafosFrenteAsocio = new Set(rows.map((row) => row.trafo).filter(Boolean)).size;
    const pendientesAsocio = rows.filter(
      (row) => row.descNotificacion.toUpperCase().trim() === 'ASOCIAR',
    ).length;
    const pendientesDesasocio = rows.filter(
      (row) => row.descNotificacion.toUpperCase().trim() === 'DESASOCIAR',
    ).length;

    return {
      totalTrafos,
      trafosFrenteAsocio,
      totalUsuarios: rows.length,
      usuariosActualizados: rows.filter((row) => row.estado === 1).length,
      usuariosDesactualizados: rows.filter((row) => row.estado === 0).length,
      pendientesAsocio,
      pendientesDesasocio,
      fechaActualizacion: new Date().toISOString(),
    };
  }

  /**
   * Vista general de asociaciones (equivalente al tablero Power BI).
   */
  async getOverview(filters: AsociacionesOverviewFilters = {}): Promise<AsociacionesOverviewResponse> {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 50));

    const { rows, trafosDiagnostico } = await this.getGlobalOverviewRows();
    const { filteredRows, totalTrafos } = this.applyOverviewFilters(rows, trafosDiagnostico, filters);
    const stats = this.buildOverviewStats(filteredRows, totalTrafos);
    const start = (page - 1) * pageSize;

    return {
      data: filteredRows.slice(start, start + pageSize),
      total: filteredRows.length,
      page,
      pageSize,
      stats,
    };
  }

  /**
   * Usuarios que deben ASOCIARSE a este trafo.
   * (Notificaciones de tipo "Asociar")
   */
  async getPendientesAsocio(trafoId: string): Promise<NotificacionUnificada[]> {
    const all = await this.getNotificacionesUnificadas(trafoId);
    return all.filter((r) => r.descNotificacion.toUpperCase().trim() === 'ASOCIAR');
  }

  /**
   * Usuarios que deben DESASOCIARSE de este trafo.
   * (Notificaciones de tipo "Desasociar")
   */
  async getPendientesDesasocio(trafoId: string): Promise<NotificacionUnificada[]> {
    const all = await this.getNotificacionesUnificadas(trafoId);
    return all.filter((r) => r.descNotificacion.toUpperCase().trim() === 'DESASOCIAR');
  }

  /**
   * Trafos en diagnósticos que NO tienen ninguna notificación.
   * Equivale a la tabla calculada DAX "Trafos_sin_notificacion".
   */
  async getTrafosConNotificacion(trafoIds: string[]): Promise<Set<string>> {
    if (!trafoIds.length) return new Set();

    // Para cada trafo, comprobar si tiene revisiones cerradas con notificaciones
    const transformadorIds: string[] = [];
    for (const chunk of this.chunkArray(trafoIds, 900)) {
      const binds: Record<string, any> = {};
      const placeholders = chunk.map((v, i) => { binds[`t${i}`] = v; return `:t${i}`; });
      const rows = this.normalizeRows<TransformadorRow>(
        await this.oracleService.executeQuery(
          `SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR
             FROM SAC.TRANSFORMADORES@SAC
            WHERE CODIGO_UBIC_TRANSFORMADOR IN (${placeholders.join(', ')})`,
          binds,
        ),
      );
      transformadorIds.push(...rows.map((r) => r.TRANSFORMADOR_ID));
    }

    if (!transformadorIds.length) return new Set();

    const cliTec = await this.queryByIn<CliTecnicoRow>(
      'SELECT CLIENTE_ID, TRANSFORMADOR_ID FROM SAC.CLI_TECNICO@SAC WHERE 1=1',
      'TRANSFORMADOR_ID',
      transformadorIds,
      'trC',
    );
    if (!cliTec.length) return new Set();

    const clienteIds = cliTec.map((r) => r.CLIENTE_ID);
    const revisiones = await this.queryByIn<RevisionBaseRow>(
      `SELECT NUMERO_REVISION, CLIENTE_ID
         FROM SAC.REVISIONES@SAC
        WHERE TIPO = 36 AND ESTADO = 'F' AND 1=1`,
      'CLIENTE_ID',
      clienteIds,
      'cliR',
    );
    if (!revisiones.length) return new Set();

    const revisionIds = revisiones.map((r) => r.NUMERO_REVISION);
    const notifRows = await this.queryByIn<{ NUMERO_REVISION: number }>(
      'SELECT DISTINCT NUMERO_REVISION FROM SAC.REV_NOTIFICACIONES@SAC WHERE 1=1',
      'NUMERO_REVISION',
      revisionIds,
      'rn',
    );

    const revisionesConNotif = new Set(notifRows.map((r) => r.NUMERO_REVISION));
    const revByCliente = new Map<string, number[]>();
    for (const r of revisiones) {
      if (!revByCliente.has(r.CLIENTE_ID)) revByCliente.set(r.CLIENTE_ID, []);
      revByCliente.get(r.CLIENTE_ID)!.push(r.NUMERO_REVISION);
    }

    const trafoByTransformador = new Map(
      this.normalizeRows<TransformadorRow>(
        await this.queryByIn(
          'SELECT TRANSFORMADOR_ID, CODIGO_UBIC_TRANSFORMADOR FROM SAC.TRANSFORMADORES@SAC WHERE 1=1',
          'TRANSFORMADOR_ID',
          transformadorIds,
          'trFin',
        ),
      ).map((r) => [r.TRANSFORMADOR_ID, r.CODIGO_UBIC_TRANSFORMADOR]),
    );

    const transformadorByCliente = new Map(cliTec.map((r) => [r.CLIENTE_ID, r.TRANSFORMADOR_ID]));

    const trafosConNotif = new Set<string>();
    for (const clienteId of clienteIds) {
      const revIds = revByCliente.get(clienteId) ?? [];
      const tieneNotif = revIds.some((id) => revisionesConNotif.has(id));
      if (tieneNotif) {
        const transformadorId = transformadorByCliente.get(clienteId);
        if (transformadorId) {
          const trafo = trafoByTransformador.get(transformadorId);
          if (trafo) trafosConNotif.add(trafo);
        }
      }
    }

    return trafosConNotif;
  }

  // ─── Métodos que mantienen los endpoints del controlador original ───────────

  /** @deprecated - Use getByTrafo */
  async getAsociacionesIncorrectas(trafoId: string) {
    return this.getByTrafo(trafoId);
  }

  /** @deprecated - Use getPendientesAsocio */
  async getUsuariosPendientesAsocio(trafoId: string) {
    return this.getPendientesAsocio(trafoId);
  }

  /** @deprecated - Use getPendientesDesasocio */
  async getUsuariosPendientesDesasocio(trafoId: string) {
    return this.getPendientesDesasocio(trafoId);
  }
}
