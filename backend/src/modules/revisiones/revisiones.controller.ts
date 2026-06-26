import { Controller, Get, Query, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { RevisionesService } from './revisiones.service';

@ApiTags('revisiones')
@Controller('revisiones')
export class RevisionesController {
  constructor(private readonly revisionesService: RevisionesService) {}

  @Get('trafos')
  @ApiOperation({ summary: 'Listar transformadores disponibles en revisiones' })
  @ApiQuery({ name: 'search', required: false, type: String })
  async listTrafos(@Query('search') search?: string) {
    return this.revisionesService.listTrafos(search);
  }

  @Get('frentes')
  @ApiOperation({ summary: 'Listar frentes disponibles en revisiones' })
  @ApiQuery({ name: 'search', required: false, type: String })
  async listFrentes(@Query('search') search?: string) {
    return this.revisionesService.listFrentes(search);
  }

  @Get('resultados')
  @ApiOperation({ summary: 'Listar resultados disponibles en revisiones' })
  @ApiQuery({ name: 'search', required: false, type: String })
  async listResultados(@Query('search') search?: string) {
    return this.revisionesService.listResultados(search);
  }

  @Get('estados')
  @ApiOperation({ summary: 'Listar estados de revisión disponibles' })
  async listEstados() {
    return this.revisionesService.listEstados();
  }

  @Get('dashboard/overview')
  @ApiOperation({ summary: 'Resumen ligero para Dashboard (visitas tipo 9 y 19)' })
  @ApiQuery({ name: 'fechaDesde', required: true, type: String })
  @ApiQuery({ name: 'fechaHasta', required: true, type: String })
  async getDashboardOverview(
    @Query('fechaDesde') fechaDesde: string,
    @Query('fechaHasta') fechaHasta: string,
  ) {
    return this.revisionesService.getDashboardOverview(fechaDesde, fechaHasta);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Obtener estadisticas de revisiones' })
  @ApiQuery({ name: 'fechaDesde', required: false, type: String })
  @ApiQuery({ name: 'fechaHasta', required: false, type: String })
  @ApiQuery({ name: 'estado', required: false, type: String })
  @ApiQuery({ name: 'trafo', required: false, type: String })
  @ApiQuery({ name: 'frente', required: false, type: String })
  @ApiQuery({ name: 'regional', required: false, type: String })
  @ApiQuery({ name: 'descResultado', required: false, type: String })
  async getStats(
    @Query('fechaDesde') fechaDesde?: string,
    @Query('fechaHasta') fechaHasta?: string,
    @Query('estado') estado?: string,
    @Query('trafo') trafo?: string,
    @Query('frente') frente?: string,
    @Query('regional') regional?: string,
    @Query('descResultado') descResultado?: string,
  ) {
    return this.revisionesService.getStats({
      fechaDesde,
      fechaHasta,
      estado,
      trafo,
      frente,
      regional,
      descResultado,
    });
  }

  @Get()
  @ApiOperation({ summary: 'Listar revisiones con filtros y paginación' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({ name: 'fechaDesde', required: false, type: String })
  @ApiQuery({ name: 'fechaHasta', required: false, type: String })
  @ApiQuery({ name: 'estado', required: false, type: String })
  @ApiQuery({ name: 'trafo', required: false, type: String })
  @ApiQuery({ name: 'revisor', required: false, type: String })
  @ApiQuery({ name: 'frente', required: false, type: String })
  @ApiQuery({ name: 'regional', required: false, type: String })
  @ApiQuery({ name: 'descResultado', required: false, type: String })
  @ApiQuery({ name: 'municipio', required: false, type: String })
  @ApiQuery({ name: 'barrio', required: false, type: String })
  @ApiQuery({ name: 'circuito', required: false, type: String })
  @ApiQuery({ name: 'sucursal', required: false, type: String })
  @ApiQuery({ name: 'resultado', required: false, type: String })
  @ApiQuery({ name: 'sector', required: false, type: String })
  async findAll(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('fechaDesde') fechaDesde?: string,
    @Query('fechaHasta') fechaHasta?: string,
    @Query('estado') estado?: string,
    @Query('trafo') trafo?: string,
    @Query('revisor') revisor?: string,
    @Query('frente') frente?: string,
    @Query('regional') regional?: string,
    @Query('descResultado') descResultado?: string,
    @Query('municipio') municipio?: string,
    @Query('barrio') barrio?: string,
    @Query('circuito') circuito?: string,
    @Query('sucursal') sucursal?: string,
    @Query('resultado') resultado?: string,
    @Query('sector') sector?: string,
  ) {
    return this.revisionesService.findAll({
      page,
      pageSize,
      fechaDesde,
      fechaHasta,
      estado,
      trafo,
      revisor,
      frente,
      regional,
      descResultado,
      municipio,
      barrio,
      circuito,
      sucursal,
      resultado,
      sector,
    });
  }

  @Get('mapa')
  @ApiOperation({ summary: 'Obtener datos georreferenciados para vista de mapa' })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({ name: 'estado', required: false, type: String })
  @ApiQuery({ name: 'trafo', required: false, type: String })
  @ApiQuery({ name: 'frente', required: false, type: String })
  @ApiQuery({ name: 'regional', required: false, type: String })
  @ApiQuery({ name: 'descResultado', required: false, type: String })
  async getMapaData(
    @Query('pageSize') pageSize?: number,
    @Query('estado') estado?: string,
    @Query('trafo') trafo?: string,
    @Query('frente') frente?: string,
    @Query('regional') regional?: string,
    @Query('descResultado') descResultado?: string,
  ) {
    return this.revisionesService.getMapaData({
      pageSize,
      estado,
      trafo,
      frente,
      regional,
      descResultado,
    });
  }

  @Get('trafo/:trafoId')
  @ApiOperation({ 
    summary: 'Obtener revisión completa de un transformador',
    description: 'Incluye el trafo, usuarios asociados, fraudes y anomalías'
  })
  async getRevisionCompleta(@Param('trafoId') trafoId: string) {
    return this.revisionesService.getRevisionCompleta(trafoId);
  }

  @Get('trafo/:trafoId/usuarios')
  @ApiOperation({ summary: 'Obtener usuarios asociados a un transformador' })
  async getUsuariosTrafo(@Param('trafoId') trafoId: string) {
    return this.revisionesService.getUsuariosTrafo(trafoId);
  }

  @Get('trafo/:trafoId/fraudes')
  @ApiOperation({ summary: 'Obtener usuarios con fraude en un transformador' })
  async getFraudesTrafo(@Param('trafoId') trafoId: string) {
    return this.revisionesService.getFraudesTrafo(trafoId);
  }

  @Get('trafo/:trafoId/anomalias')
  @ApiOperation({ summary: 'Obtener usuarios con anomalías en un transformador' })
  async getAnomaliasTrafo(@Param('trafoId') trafoId: string) {
    return this.revisionesService.getAnomaliasTrafo(trafoId);
  }

  @Get('trafo/:trafoId/mapa')
  @ApiOperation({ 
    summary: 'Obtener datos georreferenciados',
    description: 'Datos para visualización en mapa del trafo y usuarios'
  })
  async getDatosGeorreferenciados(@Param('trafoId') trafoId: string) {
    return this.revisionesService.getDatosGeorreferenciados(trafoId);
  }
}
