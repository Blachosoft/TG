import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { OrdenesService } from './ordenes.service';

@ApiTags('ordenes')
@Controller('ordenes')
export class OrdenesController {
  constructor(private readonly ordenesService: OrdenesService) {}

  /**
   * Lista completa de órdenes con lógica UNION (con/sin revisor) y
   * catálogos resueltos en código sin JOINs pesados en SQL.
   * Equivale a la tabla `Ordenes` del Power BI.
   */
  @Get()
  @ApiOperation({
    summary: 'Listar órdenes (tabla Ordenes del Power BI)',
    description:
      'Órdenes de contratistas 5200/5100/5300. Rama 1: REVISOR asignado. Rama 2: RESPONSABLE sin revisor. ' +
      'El UNION y la resolución de catálogos (MULTITABLA, CLIENTES, TRANSFORMADORES) se hace en código, sin JOINs en SQL.',
  })
  @ApiQuery({ name: 'trafo', required: false, description: 'Filtrar por código de transformador' })
  @ApiQuery({ name: 'fechaDesde', required: false, description: 'Fecha inicio (YYYY-MM-DD)' })
  @ApiQuery({ name: 'fechaHasta', required: false, description: 'Fecha fin (YYYY-MM-DD)' })
  @ApiQuery({ name: 'tipo', required: false, description: 'Tipo de revisión (ej. 9)' })
  @ApiQuery({ name: 'estado', required: false, description: 'Estado de la revisión' })
  @ApiQuery({ name: 'page', required: false, description: 'Página (default: 1)' })
  @ApiQuery({ name: 'pageSize', required: false, description: 'Registros por página (default: 100)' })
  async findAll(
    @Query('trafo') trafo?: string,
    @Query('fechaDesde') fechaDesde?: string,
    @Query('fechaHasta') fechaHasta?: string,
    @Query('tipo') tipo?: string,
    @Query('estado') estado?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.ordenesService.findAll({
      trafo,
      fechaDesde,
      fechaHasta,
      tipo: tipo ? parseInt(tipo, 10) : undefined,
      estado,
      page: page ? parseInt(page, 10) : 1,
      pageSize: pageSize ? parseInt(pageSize, 10) : 100,
    });
  }

  @Get('stats')
  @ApiOperation({
    summary: 'Estadísticas de cierre de órdenes',
    description: 'Cuenta cierres por tipo de resultado (ANOMALIA, FRAUDE, NO EJECUTADA, NORMAL) para revisiones tipo 9 de contratistas 5200/5100/5300',
  })
  @ApiQuery({ name: 'fechaDesde', required: false, description: 'Fecha inicio (YYYY-MM-DD)' })
  @ApiQuery({ name: 'fechaHasta', required: false, description: 'Fecha fin (YYYY-MM-DD)' })
  async getStats(
    @Query('fechaDesde') fechaDesde?: string,
    @Query('fechaHasta') fechaHasta?: string,
  ) {
    return this.ordenesService.getStats(fechaDesde, fechaHasta);
  }
}
