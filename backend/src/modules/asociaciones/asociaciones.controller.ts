import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { AsociacionesService } from './asociaciones.service';

@ApiTags('asociaciones')
@Controller('asociaciones')
export class AsociacionesController {
  constructor(private readonly asociacionesService: AsociacionesService) {}

  @Get('overview')
  @ApiOperation({
    summary: 'Vista general de asociaciones',
    description:
      'Tabla unificada, estadísticas y filtros globales. Equivale al tablero Power BI de Asociaciones.',
  })
  @ApiQuery({ name: 'trafo', required: false, type: String })
  @ApiQuery({ name: 'trafoSac', required: false, type: String })
  @ApiQuery({ name: 'estadoSac', required: false, enum: ['Actualizado', 'Desactualizado'] })
  @ApiQuery({ name: 'regional', required: false, type: String })
  @ApiQuery({ name: 'actividad', required: false, enum: ['Asociar', 'Desasociar'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  async getOverview(
    @Query('trafo') trafo?: string,
    @Query('trafoSac') trafoSac?: string,
    @Query('estadoSac') estadoSac?: 'Actualizado' | 'Desactualizado',
    @Query('regional') regional?: string,
    @Query('actividad') actividad?: 'Asociar' | 'Desasociar',
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.asociacionesService.getOverview({
      trafo,
      trafoSac,
      estadoSac,
      regional,
      actividad,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  /**
   * Todas las notificaciones de una revisión cerrada para un trafo.
   * Equivale a la tabla RCP_NOTIF del Power BI filtrada al trafo.
   */
  @Get('trafo/:trafoId')
  @ApiOperation({
    summary: 'Notificaciones del trafo (RCP_NOTIF)',
    description: 'Todas las notificaciones de revisiones cerradas (tipo 36) para el transformador, con jerarquía padre/hijo resuelta en código.',
  })
  async getByTrafo(@Param('trafoId') trafoId: string) {
    return this.asociacionesService.getByTrafo(trafoId);
  }

  /**
   * Notificaciones Unificadas (pivot Asociar/Desasociar) por trafo.
   * Equivale a la tabla calculada DAX "Notificaciones Unificadas" del Power BI.
   */
  @Get('trafo/:trafoId/unificadas')
  @ApiOperation({
    summary: 'Notificaciones Unificadas (pivot Asociar/Desasociar)',
    description: 'Pivot por LISTA_ID (1=Usuario, 2=kWh/mes, 3=Nodo). Incluye TRAFO_SAC resuelto desde SAC.CLIENTES. Equivale a la tabla DAX "Notificaciones Unificadas".',
  })
  async getNotificacionesUnificadas(@Param('trafoId') trafoId: string) {
    return this.asociacionesService.getNotificacionesUnificadas(trafoId);
  }

  /**
   * Resumen tipo Banner Asocias del Power BI para un trafo.
   */
  @Get('trafo/:trafoId/stats')
  @ApiOperation({
    summary: 'Estadísticas de asociaciones por trafo',
    description: 'Total usuarios, actualizados/desactualizados y pendientes. Equivale al Banner Asocias del Power BI.',
  })
  async getStats(@Param('trafoId') trafoId: string) {
    return this.asociacionesService.getStats(trafoId);
  }

  /**
   * Usuarios que deben ASOCIARSE a este trafo.
   */
  @Get('trafo/:trafoId/pendientes-asocio')
  @ApiOperation({
    summary: 'Usuarios pendientes de asociar',
    description: 'Notificaciones unificadas filtradas a DESC_NOTIFICACION = "Asociar".',
  })
  async getPendientesAsocio(@Param('trafoId') trafoId: string) {
    return this.asociacionesService.getPendientesAsocio(trafoId);
  }

  /**
   * Usuarios que deben DESASOCIARSE de este trafo.
   */
  @Get('trafo/:trafoId/pendientes-desasocio')
  @ApiOperation({
    summary: 'Usuarios pendientes de desasociar',
    description: 'Notificaciones unificadas filtradas a DESC_NOTIFICACION = "Desasociar".',
  })
  async getPendientesDesasocio(@Param('trafoId') trafoId: string) {
    return this.asociacionesService.getPendientesDesasocio(trafoId);
  }

  /** @deprecated Usa GET /asociaciones/trafo/:trafoId */
  @Get('trafo/:trafoId/incorrectas')
  @ApiOperation({ summary: '[Deprecated] Usa GET trafo/:trafoId' })
  async getAsociacionesIncorrectas(@Param('trafoId') trafoId: string) {
    return this.asociacionesService.getByTrafo(trafoId);
  }
}
