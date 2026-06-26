import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AppService } from './app.service';
import { OracleService } from './database/oracle.service';
import { AppCacheService } from './cache/app-cache.service';

@ApiTags('health')
@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly oracleService: OracleService,
    private readonly appCacheService: AppCacheService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Health check' })
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  @ApiOperation({ summary: 'Verificar estado del sistema' })
  healthCheck() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'TG-CRPE Backend',
    };
  }

  @Get('health/oracle')
  @ApiOperation({ summary: 'Verificar estado de Oracle' })
  async healthOracle() {
    const start = Date.now();
    try {
      await this.oracleService.executeQuery('SELECT 1 AS OK FROM DUAL', [], { skipCache: true });
      return {
        status: 'ok',
        latencyMs: Date.now() - start,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        status: 'error',
        latencyMs: Date.now() - start,
        message: error?.message || 'Oracle connection failed',
        timestamp: new Date().toISOString(),
      };
    }
  }

  @Get('health/cache')
  @ApiOperation({ summary: 'Estado de la capa de caché' })
  healthCache() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      ...this.appCacheService.getStats(),
      oraclePool: this.oracleService.getPoolStatus(),
    };
  }
}
