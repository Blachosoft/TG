import { Controller, Get, Query, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { DiagnosticosService } from './diagnosticos.service';

@ApiTags('diagnosticos')
@Controller('diagnosticos')
export class DiagnosticosController {
  constructor(private readonly diagnosticosService: DiagnosticosService) {}

  @Get('trafos')
  @ApiOperation({ summary: 'Listar transformadores disponibles' })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'regional', required: false, type: String })
  async listTrafos(@Query('search') search?: string, @Query('regional') regional?: string) {
    return this.diagnosticosService.listTrafos(search, regional);
  }

  @Get('frentes')
  @ApiOperation({ summary: 'Listar frentes disponibles' })
  @ApiQuery({ name: 'search', required: false, type: String })
  async listFrentes(@Query('search') search?: string) {
    return this.diagnosticosService.listFrentes(search);
  }

  @Get('resultados')
  @ApiOperation({ summary: 'Listar resultados disponibles' })
  @ApiQuery({ name: 'search', required: false, type: String })
  async listResultados(@Query('search') search?: string) {
    return this.diagnosticosService.listResultados(search);
  }

  @Get('revisores')
  @ApiOperation({ summary: 'Listar revisores disponibles' })
  @ApiQuery({ name: 'search', required: false, type: String })
  async listRevisores(@Query('search') search?: string) {
    return this.diagnosticosService.listRevisores(search);
  }

  @Get('estados')
  @ApiOperation({ summary: 'Listar estados de revision disponibles' })
  async listEstados() {
    return this.diagnosticosService.listEstados();
  }

  @Get('stats')
  @ApiOperation({ summary: 'Obtener estadisticas de diagnosticos' })
  @ApiQuery({ name: 'fechaDesde', required: false, type: String })
  @ApiQuery({ name: 'fechaHasta', required: false, type: String })
  @ApiQuery({ name: 'estado', required: false, type: String })
  @ApiQuery({ name: 'trafo', required: false, type: String })
  @ApiQuery({ name: 'frente', required: false, type: String })
  @ApiQuery({ name: 'regional', required: false, type: String })
  @ApiQuery({ name: 'descResultado', required: false, type: String })
  @ApiQuery({ name: 'revisor', required: false, type: String })
  @ApiQuery({ name: 'anoSolicitud', required: false, type: String })
  @ApiQuery({ name: 'mesSolicitud', required: false, type: String })
  async getStats(
    @Query('fechaDesde') fechaDesde?: string,
    @Query('fechaHasta') fechaHasta?: string,
    @Query('estado') estado?: string,
    @Query('trafo') trafo?: string,
    @Query('frente') frente?: string,
    @Query('regional') regional?: string,
    @Query('descResultado') descResultado?: string,
    @Query('revisor') revisor?: string,
    @Query('anoSolicitud') anoSolicitud?: string,
    @Query('mesSolicitud') mesSolicitud?: string,
  ) {
    return this.diagnosticosService.getStats({
      fechaDesde,
      fechaHasta,
      estado,
      trafo,
      frente,
      regional,
      descResultado,
      revisor,
      anoSolicitud,
      mesSolicitud,
    });
  }

  @Get()
  @ApiOperation({ 
    summary: 'Listar diagnósticos',
    description: 'Obtiene diagnósticos con opción de paginación y filtros'
  })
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
  @ApiQuery({ name: 'anoSolicitud', required: false, type: String })
  @ApiQuery({ name: 'mesSolicitud', required: false, type: String })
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
    @Query('anoSolicitud') anoSolicitud?: string,
    @Query('mesSolicitud') mesSolicitud?: string,
    @Query('municipio') municipio?: string,
    @Query('barrio') barrio?: string,
    @Query('circuito') circuito?: string,
    @Query('sucursal') sucursal?: string,
    @Query('resultado') resultado?: string,
    @Query('sector') sector?: string,
  ) {
    return this.diagnosticosService.findAll({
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
      anoSolicitud,
      mesSolicitud,
      municipio,
      barrio,
      circuito,
      sucursal,
      resultado,
      sector,
    });
  }

  @Get('metadata/columns')
  @ApiOperation({ summary: 'Obtener columnas reales de una tabla Oracle' })
  @ApiQuery({ name: 'owner', required: true, type: String })
  @ApiQuery({ name: 'table', required: true, type: String })
  async getColumns(
    @Query('owner') owner: string,
    @Query('table') table: string,
  ) {
    return this.diagnosticosService.getTableColumns(owner, table);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener un diagnóstico por ID' })
  async findOne(@Param('id') id: string) {
    return this.diagnosticosService.findOne(id);
  }

  @Get(':id/frentes')
  @ApiOperation({ 
    summary: 'Analizar frentes de trabajo',
    description: 'Determina qué frentes deben abrirse según el diagnóstico'
  })
  async analizarFrente(@Param('id') id: string) {
    return this.diagnosticosService.analizarFrente(id);
  }
}
