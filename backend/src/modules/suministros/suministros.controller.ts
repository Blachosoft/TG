import { Controller, Get, Query, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { SuministrosService } from './suministros.service';

@ApiTags('suministros')
@Controller('suministros')
export class SuministrosController {
  constructor(private readonly suministrosService: SuministrosService) {}

  /**
   * Nuevos suministros: órdenes TIPO=8 enriquecidas desde catálogos en código.
   * Equivale a la tabla calculada DAX "NuevosSuministros" del Power BI.
   */
  @Get('nuevos')
  @ApiOperation({
    summary: 'Nuevos suministros (órdenes TIPO=8)',
    description: 'Lista órdenes de tipo 8. Equivale a la tabla DAX "NuevosSuministros". Catálogos (tarifa, clase servicio, municipio) resueltos en código sin JOINs en SQL.',
  })
  @ApiQuery({ name: 'trafo', required: false, description: 'Código del transformador' })
  @ApiQuery({ name: 'fechaDesde', required: false, description: 'Fecha inicio (YYYY-MM-DD)' })
  @ApiQuery({ name: 'fechaHasta', required: false, description: 'Fecha fin (YYYY-MM-DD)' })
  @ApiQuery({ name: 'page', required: false, description: 'Página (default: 1)' })
  @ApiQuery({ name: 'pageSize', required: false, description: 'Registros por página (default: 100)' })
  @ApiQuery({ name: 'estado', required: false, description: 'Código de estado de revisión (A/C/F/T)' })
  @ApiQuery({ name: 'search', required: false, description: 'Buscar por ID de cliente' })
  async getNuevosSuministros(
    @Query('trafo') trafoId?: string,
    @Query('fechaDesde') fechaDesde?: string,
    @Query('fechaHasta') fechaHasta?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('estado') estado?: string,
    @Query('search') search?: string,
  ) {
    return this.suministrosService.getNuevosSuministros({
      trafoId,
      fechaDesde,
      fechaHasta,
      estado,
      search,
      page: page ? parseInt(page, 10) : 1,
      pageSize: pageSize ? parseInt(pageSize, 10) : 100,
    });
  }

  /**
   * Estadísticas de legalización (Banner NvoSuministros).
   */
  @Get('stats')
  @ApiOperation({
    summary: 'Estadísticas de nuevos suministros',
    description: 'Legalizados, por legalizar y no legalizados desde notificaciones NSU. Requiere trafo para conteos de legalización.',
  })
  @ApiQuery({ name: 'trafo', required: false })
  async getStats(@Query('trafo') trafoId?: string) {
    return this.suministrosService.getStats(trafoId);
  }

  /**
   * Clientes activos asociados a un transformador.
   * Equivale a la tabla `Clientes` del Power BI filtrada al trafo.
   */
  @Get('clientes')
  @ApiOperation({
    summary: 'Clientes activos por transformador',
    description: 'Clientes con ESTADO_CLIENTE <> 20 asociados al trafo (SAC.CLIENTES + CLI_TECNICO + TRANSFORMADORES). Equivale a la tabla "Clientes" del Power BI.',
  })
  @ApiQuery({ name: 'trafo', required: true, description: 'Código del transformador' })
  async getClientesByTrafo(@Query('trafo') trafoId: string) {
    return this.suministrosService.getClientesByTrafo(trafoId);
  }

  /**
   * Luminarias (aforos) de la última revisión por cliente.
   * Equivale a la tabla `Luminarias_SAC` del Power BI (MaxRevision resuelto en código).
   */
  @Get('luminarias')
  @ApiOperation({
    summary: 'Luminarias por trafo (aforos SAC)',
    description: 'Aforos de la última revisión por cliente (clase_servicio=9). Lógica MaxRevision del Power BI resuelta en código. Equivale a la tabla "Luminarias_SAC".',
  })
  @ApiQuery({ name: 'trafo', required: false, description: 'Código del transformador (opcional)' })
  async getLuminarias(@Query('trafo') trafoId?: string) {
    return this.suministrosService.getLuminarias(trafoId);
  }

  /**
   * Estadísticas de suministros para un trafo o global.
   */
  @Get('estadisticas')
  @ApiOperation({
    summary: 'Estadísticas de suministros',
    description: 'Totales de clientes, luminarias (kWh) y nuevos suministros.',
  })
  @ApiQuery({ name: 'trafo', required: false })
  async getEstadisticas(@Query('trafo') trafoId?: string) {
    return this.suministrosService.getEstadisticas(trafoId);
  }

  /** Detalle de un cliente por ID. */
  @Get(':id')
  @ApiOperation({ summary: 'Detalle de un cliente por ID' })
  async getDetalle(@Param('id') id: string) {
    return this.suministrosService.getDetalleSuministro(id);
  }
}
