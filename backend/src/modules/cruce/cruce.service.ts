import { Injectable, BadRequestException } from '@nestjs/common';
import { DiagnosticosService } from '../diagnosticos/diagnosticos.service';
import { AsociacionesService } from '../asociaciones/asociaciones.service';
import { LuminariasService } from '../luminarias/luminarias.service';
import { SuministrosService } from '../suministros/suministros.service';
import { RevisionesService } from '../revisiones/revisiones.service';

export type CruceFuenteId =
  | 'diagnosticos'
  | 'asociaciones'
  | 'luminarias-comparativa'
  | 'luminarias-revisiones'
  | 'suministros'
  | 'revisiones';

export type CruceDateFilters = {
  fechaDesde?: string;
  fechaHasta?: string;
};

export type CruceFuenteMeta = {
  id: CruceFuenteId;
  label: string;
  descripcion: string;
  campoFecha: string;
};

export type CruceDatosResponse = {
  fuente: CruceFuenteId;
  label: string;
  total: number;
  fechaDesde: string | null;
  fechaHasta: string | null;
  rows: Record<string, unknown>[];
};

export type CruceExportResponse = {
  generadoEn: string;
  fechaDesde: string | null;
  fechaHasta: string | null;
  hojas: Array<{
    fuente: CruceFuenteId;
    label: string;
    total: number;
    rows: Record<string, unknown>[];
  }>;
};

const FUENTES: CruceFuenteMeta[] = [
  {
    id: 'diagnosticos',
    label: 'Diagnósticos',
    descripcion: 'Revisiones tipo 36 con trafo, fechas, estado y frentes.',
    campoFecha: 'fechaSolicitud',
  },
  {
    id: 'asociaciones',
    label: 'Asociaciones',
    descripcion: 'Notificaciones unificadas Asociar/Desasociar con estado SAC.',
    campoFecha: 'fechaRevision',
  },
  {
    id: 'luminarias-comparativa',
    label: 'Luminarias — Comparativa',
    descripcion: 'Comparativa SAC vs GTech por potencia y trafo.',
    campoFecha: '—',
  },
  {
    id: 'luminarias-revisiones',
    label: 'Luminarias — Revisiones',
    descripcion: 'Revisiones de alumbrado público por trafo.',
    campoFecha: 'fechaSolicitud',
  },
  {
    id: 'suministros',
    label: 'Nuevos suministros',
    descripcion: 'Órdenes tipo 8 / nuevos suministros por trafo.',
    campoFecha: 'fechaSolicitud',
  },
  {
    id: 'revisiones',
    label: 'Revisiones en campo',
    descripcion: 'Visitas tipo 9 y 19 con trafo, resultado y fechas.',
    campoFecha: 'fechaSolicitud',
  },
];

const ALL_FUENTE_IDS = FUENTES.map((f) => f.id);

@Injectable()
export class CruceService {
  constructor(
    private readonly diagnosticosService: DiagnosticosService,
    private readonly asociacionesService: AsociacionesService,
    private readonly luminariasService: LuminariasService,
    private readonly suministrosService: SuministrosService,
    private readonly revisionesService: RevisionesService,
  ) {}

  getFuentes(): CruceFuenteMeta[] {
    return FUENTES;
  }

  private parseBoundary(value?: string, endOfDay = false): Date | null {
    if (!value?.trim()) return null;
    const parsed = new Date(value.trim());
    if (Number.isNaN(parsed.getTime())) return null;
    if (endOfDay) parsed.setHours(23, 59, 59, 999);
    else parsed.setHours(0, 0, 0, 0);
    return parsed;
  }

  private parseRowDate(value: unknown): Date | null {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    const text = String(value).trim();
    if (!text) return null;

    const iso = new Date(text);
    if (!Number.isNaN(iso.getTime())) return iso;

    const dmy = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) {
      const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
      return Number.isNaN(d.getTime()) ? null : d;
    }

    return null;
  }

  private inDateRange(value: unknown, desde: Date | null, hasta: Date | null): boolean {
    if (!desde && !hasta) return true;
    const parsed = this.parseRowDate(value);
    if (!parsed) return false;
    if (desde && parsed < desde) return false;
    if (hasta && parsed > hasta) return false;
    return true;
  }

  private filterByDate(
    rows: Record<string, unknown>[],
    dateFields: string[],
    filters: CruceDateFilters,
  ): Record<string, unknown>[] {
    const desde = this.parseBoundary(filters.fechaDesde);
    const hasta = this.parseBoundary(filters.fechaHasta, true);
    if (!desde && !hasta) return rows;

    return rows.filter((row) =>
      dateFields.some((field) => this.inDateRange(row[field], desde, hasta)),
    );
  }

  private assertFuente(fuente: string): CruceFuenteId {
    if (!ALL_FUENTE_IDS.includes(fuente as CruceFuenteId)) {
      throw new BadRequestException(`Fuente no válida: ${fuente}`);
    }
    return fuente as CruceFuenteId;
  }

  private metaFor(fuente: CruceFuenteId): CruceFuenteMeta {
    return FUENTES.find((f) => f.id === fuente)!;
  }

  private async fetchAllDiagnosticos(filters: CruceDateFilters): Promise<Record<string, unknown>[]> {
    const pageSize = 500;
    let page = 1;
    let total = Infinity;
    const rows: Record<string, unknown>[] = [];

    while (rows.length < total) {
      const result = await this.diagnosticosService.findAll({
        page,
        pageSize,
        fechaDesde: filters.fechaDesde,
        fechaHasta: filters.fechaHasta,
      });
      total = result.total;
      for (const row of result.data) {
        rows.push({
          numeroRevision: row.numeroRevision,
          trafo: row.trafo,
          clienteId: row.clienteId,
          macro: row.macro,
          estadoRevision: row.estadoRevision,
          fechaSolicitud: row.fechaSolicitud,
          fechaRevision: row.fechaRevision,
          fechaSistema: row.fechaSistema,
          municipio: row.municipio,
          circuito: row.circuito,
          resultado: row.resultado,
          descResultado: row.descResultado,
          nombreRevisor: row.nombreRevisor,
          frentes: Array.isArray(row.frentes) ? row.frentes.join(', ') : row.frentes,
        });
      }
      if (!result.data.length) break;
      page += 1;
      if (page > 200) break;
    }

    return rows;
  }

  private async fetchAllAsociaciones(filters: CruceDateFilters): Promise<Record<string, unknown>[]> {
    const pageSize = 500;
    let page = 1;
    let total = Infinity;
    const rows: Record<string, unknown>[] = [];

    while (rows.length < total) {
      const result = await this.asociacionesService.getOverview({ page, pageSize });
      total = result.total;
      for (const row of result.data) {
        const fechaRevision =
          row.anio && row.mes && row.dia
            ? `${String(row.dia).padStart(2, '0')}/${String(row.mes).padStart(2, '0')}/${row.anio}`
            : null;
        rows.push({
          trafo: row.trafo,
          trafoSac: row.trafoSac,
          usuario: row.usuario,
          notificacion: row.descNotificacion,
          nodo: row.nodo,
          kwh: row.kwh,
          estadoSac: row.estadoFiltro,
          numeroRevision: row.numeroRevision,
          anio: row.anio,
          mes: row.mes,
          dia: row.dia,
          fechaRevision,
        });
      }
      if (!result.data.length) break;
      page += 1;
      if (page > 200) break;
    }

    return this.filterByDate(rows, ['fechaRevision'], filters);
  }

  private async fetchLuminariasComparativa(): Promise<Record<string, unknown>[]> {
    const pageSize = 500;
    let pageComparativa = 1;
    let total = Infinity;
    const rows: Record<string, unknown>[] = [];

    while (rows.length < total) {
      const result = await this.luminariasService.getOverview({ pageComparativa, pageSize });
      total = result.comparativa.total;
      for (const row of result.comparativa.data) {
        rows.push({
          trafo: row.trafo,
          potencia: row.potencia,
          cantidadAforo: row.cantidadAforo,
          cantidadGtech: row.cantidadGtech,
          diferencia: row.diferencia,
          estado: row.estado,
          criterio: row.criterio,
        });
      }
      if (!result.comparativa.data.length) break;
      pageComparativa += 1;
      if (pageComparativa > 200) break;
    }

    return rows;
  }

  private async fetchLuminariasRevisiones(filters: CruceDateFilters): Promise<Record<string, unknown>[]> {
    const pageSize = 500;
    let pageRevisiones = 1;
    let total = Infinity;
    const rows: Record<string, unknown>[] = [];

    while (rows.length < total) {
      const result = await this.luminariasService.getOverview({ pageRevisiones, pageSize });
      total = result.revisiones.total;
      for (const row of result.revisiones.data) {
        rows.push({
          trafo: row.trafo,
          numeroMacro: row.numeroMacro,
          numeroRevision: row.numeroRevision,
          fechaSolicitud: row.fechaSolicitud,
          fechaRevision: row.fechaRevision,
          anio: row.anio,
          mes: row.mes,
          estadoFinal: row.estadoFinal,
        });
      }
      if (!result.revisiones.data.length) break;
      pageRevisiones += 1;
      if (pageRevisiones > 200) break;
    }

    return this.filterByDate(rows, ['fechaSolicitud', 'fechaRevision'], filters);
  }

  private async fetchAllSuministros(filters: CruceDateFilters): Promise<Record<string, unknown>[]> {
    const pageSize = 500;
    let page = 1;
    let total = Infinity;
    const rows: Record<string, unknown>[] = [];

    while (rows.length < total) {
      const result = await this.suministrosService.getNuevosSuministros({
        fechaDesde: filters.fechaDesde,
        fechaHasta: filters.fechaHasta,
        page,
        pageSize,
      });
      total = result.total;
      for (const row of result.data) {
        rows.push({
          numeroRevision: row.numeroRevision,
          clienteId: row.clienteId,
          trafo: row.trafo,
          macromedidor: row.macromedidor,
          circuito: row.circuito,
          regional: row.regional,
          tarifa: row.tarifa,
          claseServicio: row.claseServicio,
          municipio: row.municipio,
          barrio: row.barrio,
          estado: row.estado,
          estadoLabel: row.estadoLabel,
          motivo: row.motivo,
          fechaSolicitud: row.fechaSolicitud,
          fechaSistema: row.fechaSistema,
        });
      }
      if (!result.data.length) break;
      page += 1;
      if (page > 200) break;
    }

    return rows;
  }

  private async fetchAllRevisiones(filters: CruceDateFilters): Promise<Record<string, unknown>[]> {
    const pageSize = 500;
    let page = 1;
    let total = Infinity;
    const rows: Record<string, unknown>[] = [];

    while (rows.length < total) {
      const result = await this.revisionesService.findAll({
        page,
        pageSize,
        fechaDesde: filters.fechaDesde,
        fechaHasta: filters.fechaHasta,
      });
      total = result.total;
      for (const row of result.data) {
        rows.push({
          numeroRevision: row.numeroRevision,
          trafo: row.trafo,
          clienteId: row.clienteId,
          estadoRevision: row.estadoRevision,
          fechaSolicitud: row.fechaSolicitud,
          fechaRevision: row.fechaRevision,
          fechaSistema: row.fechaSistema,
          municipio: row.municipio,
          circuito: row.circuito,
          resultado: row.resultado,
          descResultado: row.descResultado,
          nombreRevisor: row.nombreRevisor,
          frentes: Array.isArray(row.frentes) ? row.frentes.join(', ') : row.frentes,
        });
      }
      if (!result.data.length) break;
      page += 1;
      if (page > 200) break;
    }

    return rows;
  }

  async getDatos(fuente: string, filters: CruceDateFilters = {}): Promise<CruceDatosResponse> {
    const id = this.assertFuente(fuente);
    const meta = this.metaFor(id);

    let rows: Record<string, unknown>[] = [];
    switch (id) {
      case 'diagnosticos':
        rows = await this.fetchAllDiagnosticos(filters);
        break;
      case 'asociaciones':
        rows = await this.fetchAllAsociaciones(filters);
        break;
      case 'luminarias-comparativa':
        rows = await this.fetchLuminariasComparativa();
        break;
      case 'luminarias-revisiones':
        rows = await this.fetchLuminariasRevisiones(filters);
        break;
      case 'suministros':
        rows = await this.fetchAllSuministros(filters);
        break;
      case 'revisiones':
        rows = await this.fetchAllRevisiones(filters);
        break;
    }

    return {
      fuente: id,
      label: meta.label,
      total: rows.length,
      fechaDesde: filters.fechaDesde ?? null,
      fechaHasta: filters.fechaHasta ?? null,
      rows,
    };
  }

  async exportAll(options: {
    fuentes?: string[];
    fechaDesde?: string;
    fechaHasta?: string;
  }): Promise<CruceExportResponse> {
    const ids = (options.fuentes?.length ? options.fuentes : ALL_FUENTE_IDS).map((f) =>
      this.assertFuente(f),
    );

    const filters = { fechaDesde: options.fechaDesde, fechaHasta: options.fechaHasta };
    const hojas = [];

    for (const fuente of ids) {
      const datos = await this.getDatos(fuente, filters);
      hojas.push({
        fuente: datos.fuente,
        label: datos.label,
        total: datos.total,
        rows: datos.rows,
      });
    }

    return {
      generadoEn: new Date().toISOString(),
      fechaDesde: options.fechaDesde ?? null,
      fechaHasta: options.fechaHasta ?? null,
      hojas,
    };
  }
}
