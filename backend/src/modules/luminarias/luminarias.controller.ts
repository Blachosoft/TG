import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { LuminariasService } from './luminarias.service';

@ApiTags('luminarias')
@Controller('luminarias')
export class LuminariasController {
  constructor(private readonly luminariasService: LuminariasService) {}

  @Get('overview')
  @ApiOperation({
    summary: 'Vista general de luminarias',
    description:
      'Comparativa SAC vs GTech, revisiones y KPIs globales. Equivale al tablero Power BI de Luminarias.',
  })
  @ApiQuery({ name: 'trafo', required: false, type: String })
  @ApiQuery({ name: 'estadoLuminarias', required: false, enum: ['OK', 'ACTUALIZAR', 'SIN_DATOS'] })
  @ApiQuery({ name: 'regional', required: false, type: String })
  @ApiQuery({ name: 'criterio', required: false, enum: ['OK', 'ACTUALIZAR', 'SIN_DATOS'] })
  @ApiQuery({ name: 'anoSolicitud', required: false, type: Number })
  @ApiQuery({ name: 'mesSolicitud', required: false, type: Number })
  @ApiQuery({ name: 'pageComparativa', required: false, type: Number })
  @ApiQuery({ name: 'pageRevisiones', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  async getOverview(
    @Query('trafo') trafo?: string,
    @Query('estadoLuminarias') estadoLuminarias?: 'OK' | 'ACTUALIZAR' | 'SIN_DATOS',
    @Query('regional') regional?: string,
    @Query('criterio') criterio?: 'OK' | 'ACTUALIZAR' | 'SIN_DATOS',
    @Query('anoSolicitud') anoSolicitud?: string,
    @Query('mesSolicitud') mesSolicitud?: string,
    @Query('pageComparativa') pageComparativa?: string,
    @Query('pageRevisiones') pageRevisiones?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.luminariasService.getOverview({
      trafo,
      estadoLuminarias,
      regional,
      criterio,
      anoSolicitud: anoSolicitud ? Number(anoSolicitud) : undefined,
      mesSolicitud: mesSolicitud ? Number(mesSolicitud) : undefined,
      pageComparativa: pageComparativa ? Number(pageComparativa) : undefined,
      pageRevisiones: pageRevisiones ? Number(pageRevisiones) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get('trafo/:trafoId/stats')
  @ApiOperation({
    summary: 'Estadísticas de luminarias por trafo',
    description: 'Comparativa SAC vs GTech. Equivale a TrafosActualizados / TrafosDesactualizados del BI.',
  })
  async getStats(@Param('trafoId') trafoId: string) {
    return this.luminariasService.getStats(trafoId);
  }

  @Get('trafo/:trafoId/comparativa')
  @ApiOperation({
    summary: 'BaseTrafo_Final por trafo',
    description: 'Comparativa por potencia: cantidad GTech vs cantidad aforo SAC.',
  })
  async getComparativa(@Param('trafoId') trafoId: string) {
    return this.luminariasService.getComparativa(trafoId);
  }

  @Get('trafo/:trafoId/sac')
  @ApiOperation({
    summary: 'Luminarias SAC (aforos)',
    description: 'Equivale a la tabla Luminarias_SAC del Power BI.',
  })
  async getSac(@Param('trafoId') trafoId: string) {
    return this.luminariasService.getLuminariasSac(trafoId);
  }

  @Get('trafo/:trafoId/gtech')
  @ApiOperation({
    summary: 'Luminarias GTech',
    description: 'Equivale a la tabla Luminarias_GTech del Power BI.',
  })
  async getGtech(@Param('trafoId') trafoId: string) {
    return this.luminariasService.getLuminariasGtech(trafoId);
  }
}
