import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { CruceService } from './cruce.service';

@ApiTags('cruce')
@Controller('cruce')
export class CruceController {
  constructor(private readonly cruceService: CruceService) {}

  @Get('fuentes')
  @ApiOperation({ summary: 'Fuentes de datos disponibles para cruce' })
  getFuentes() {
    return this.cruceService.getFuentes();
  }

  @Get('datos')
  @ApiOperation({
    summary: 'Obtener datos planos de una fuente para exportación',
    description: 'Agrega datos de diagnósticos, asociaciones, luminarias, suministros o revisiones con filtro de fechas.',
  })
  @ApiQuery({
    name: 'fuente',
    required: true,
    enum: [
      'diagnosticos',
      'asociaciones',
      'luminarias-comparativa',
      'luminarias-revisiones',
      'suministros',
      'revisiones',
    ],
  })
  @ApiQuery({ name: 'fechaDesde', required: false, type: String })
  @ApiQuery({ name: 'fechaHasta', required: false, type: String })
  async getDatos(
    @Query('fuente') fuente: string,
    @Query('fechaDesde') fechaDesde?: string,
    @Query('fechaHasta') fechaHasta?: string,
  ) {
    return this.cruceService.getDatos(fuente, { fechaDesde, fechaHasta });
  }

  @Get('export')
  @ApiOperation({
    summary: 'Exportar múltiples fuentes en un solo payload',
    description: 'Devuelve un objeto con hojas por fuente seleccionada.',
  })
  @ApiQuery({ name: 'fuentes', required: false, type: String, description: 'CSV: diagnosticos,asociaciones,...' })
  @ApiQuery({ name: 'fechaDesde', required: false, type: String })
  @ApiQuery({ name: 'fechaHasta', required: false, type: String })
  async exportAll(
    @Query('fuentes') fuentes?: string,
    @Query('fechaDesde') fechaDesde?: string,
    @Query('fechaHasta') fechaHasta?: string,
  ) {
    const lista = fuentes
      ? fuentes.split(',').map((f) => f.trim()).filter(Boolean)
      : undefined;
    return this.cruceService.exportAll({ fuentes: lista, fechaDesde, fechaHasta });
  }
}
