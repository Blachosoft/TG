import { Injectable, Inject, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { AppCacheService } from '@/cache/app-cache.service';

export type OracleQueryOptions = {
  outFormat?: number;
  skipCache?: boolean;
  cacheTtl?: number;
  cacheKey?: string;
};

export type OraclePaginatedOptions = OracleQueryOptions & {
  skipCount?: boolean;
};

@Injectable()
export class OracleService {
  private readonly logger = new Logger(OracleService.name);
  private readonly maxCachedRows = parseInt(process.env.CACHE_ORACLE_MAX_ROWS || '8000', 10);

  constructor(
    @Inject('ORACLE_CONNECTION') private readonly pool: any,
    private readonly appCache: AppCacheService,
  ) {}

  private isOracleCacheEnabled(options: OracleQueryOptions): boolean {
    if (!this.appCache.isEnabled()) {
      return false;
    }
    if (process.env.CACHE_ORACLE_ENABLED === 'false') {
      return false;
    }
    if (options.skipCache) {
      return false;
    }
    const ttl = options.cacheTtl ?? this.appCache.ttl.oracle;
    return ttl > 0;
  }

  private hashQuery(
    query: string,
    params: any[] | Record<string, any>,
    extra?: string,
  ): string {
    const normalizedQuery = query.replace(/\s+/g, ' ').trim();
    const paramsKey = Array.isArray(params)
      ? JSON.stringify(params)
      : JSON.stringify(params, Object.keys(params as object).sort());
    const payload = `${normalizedQuery}|${paramsKey}|${extra ?? ''}`;
    return createHash('sha256').update(payload).digest('hex').slice(0, 40);
  }

  private buildOracleCacheKey(
    query: string,
    params: any[] | Record<string, any>,
    extra?: string,
    explicitKey?: string,
  ): string {
    if (explicitKey) {
      return this.appCache.buildKey('oracle', explicitKey);
    }
    return this.appCache.buildKey('oracle', 'v1', this.hashQuery(query, params, extra));
  }

  /**
   * Ejecutar una consulta SELECT (con caché opcional automático).
   */
  async executeQuery<T = any>(
    query: string,
    params: any[] | Record<string, any> = [],
    options: OracleQueryOptions = {},
  ): Promise<T[]> {
    if (!this.isOracleCacheEnabled(options)) {
      return this.executeQueryRaw<T>(query, params, options);
    }

    const ttl = options.cacheTtl ?? this.appCache.ttl.oracle;
    const cacheKey = this.buildOracleCacheKey(query, params, undefined, options.cacheKey);

    const cached = await this.appCache.get<T[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const rows = await this.executeQueryRaw<T>(query, params, options);
    if (rows.length <= this.maxCachedRows) {
      await this.appCache.set(cacheKey, rows, ttl);
    } else {
      this.logger.debug(
        `Sin caché: resultado grande (${rows.length} filas > ${this.maxCachedRows})`,
      );
    }
    return rows;
  }

  private async executeQueryRaw<T = any>(
    query: string,
    params: any[] | Record<string, any> = [],
    options: OracleQueryOptions = {},
  ): Promise<T[]> {
    let connection;
    try {
      connection = await this.pool.getConnection();
      const oracledb = require('oracledb');
      const result = await connection.execute(query, params, {
        outFormat: oracledb.OUT_FORMAT_OBJECT,
        ...options,
      });
      return result.rows;
    } catch (error) {
      this.logger.error(`Error ejecutando query: ${error.message}`);
      throw error;
    } finally {
      if (connection) {
        try {
          await connection.close();
        } catch (err) {
          this.logger.error(`Error cerrando conexión: ${err.message}`);
        }
      }
    }
  }

  /**
   * Ejecutar una consulta con paginación (caché por página).
   */
  async executeQueryPaginated<T = any>(
    query: string,
    params: any[] | Record<string, any> = [],
    page: number = 1,
    pageSize: number = 100,
    options: OraclePaginatedOptions = {},
  ): Promise<{ data: T[]; total: number; page: number; pageSize: number }> {
    const offset = (page - 1) * pageSize;

    const paginatedQuery = `
      SELECT * FROM (
        SELECT a.*, ROWNUM rnum FROM (
          ${query}
        ) a WHERE ROWNUM <= :maxrow
      ) WHERE rnum > :minrow
    `;

    const paginatedParams = Array.isArray(params)
      ? [...params, offset + pageSize, offset]
      : { ...params, maxrow: offset + pageSize, minrow: offset };

    const paginationExtra = `page=${page}|size=${pageSize}|skipCount=${options.skipCount ? 1 : 0}`;
    const pageCacheKey = options.cacheKey
      ? `${options.cacheKey}:p${page}:s${pageSize}`
      : undefined;

    const runPaginated = async () => {
      const data = await this.executeQuery<T>(paginatedQuery, paginatedParams, {
        ...options,
        cacheKey: pageCacheKey,
        cacheTtl: options.cacheTtl ?? this.appCache.ttl.list,
      });

      if (options.skipCount) {
        return {
          data,
          total: data.length,
          page,
          pageSize,
        };
      }

      const countQuery = `SELECT COUNT(*) as TOTAL FROM (${query})`;
      const countResult = await this.executeQuery<{ TOTAL: number }>(countQuery, params, {
        ...options,
        cacheKey: pageCacheKey ? `${pageCacheKey}:count` : undefined,
        cacheTtl: options.cacheTtl ?? this.appCache.ttl.list,
      });

      return {
        data,
        total: countResult[0]?.TOTAL || 0,
        page,
        pageSize,
      };
    };

    if (!this.isOracleCacheEnabled(options)) {
      return runPaginated();
    }

    const ttl = options.cacheTtl ?? this.appCache.ttl.list;
    const fullKey = this.buildOracleCacheKey(
      query,
      params,
      paginationExtra,
      pageCacheKey ? `${pageCacheKey}:full` : undefined,
    );

    return this.appCache.getOrSet(fullKey, ttl, runPaginated);
  }

  /**
   * Obtener el estado del pool de conexiones
   */
  getPoolStatus() {
    return {
      connectionsInUse: this.pool.connectionsInUse,
      connectionsOpen: this.pool.connectionsOpen,
      poolMax: this.pool.poolMax,
      poolMin: this.pool.poolMin,
    };
  }
}
