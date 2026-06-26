import { Inject, Injectable, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

export type CacheTier = 'catalog' | 'list' | 'stats' | 'detail' | 'dashboard' | 'oracle';

@Injectable()
export class AppCacheService {
  private readonly logger = new Logger(AppCacheService.name);
  private hits = 0;
  private misses = 0;

  readonly ttl: Record<CacheTier, number>;

  constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {
    this.ttl = {
      catalog: parseInt(process.env.CACHE_CATALOG_TTL || '3600', 10),
      list: parseInt(process.env.CACHE_LIST_TTL || '300', 10),
      stats: parseInt(process.env.CACHE_STATS_TTL || '1800', 10),
      detail: parseInt(process.env.CACHE_DETAIL_TTL || '600', 10),
      dashboard: parseInt(process.env.CACHE_DASHBOARD_TTL || '1800', 10),
      oracle: parseInt(process.env.CACHE_ORACLE_TTL || '600', 10),
    };
  }

  isEnabled(): boolean {
    return process.env.CACHE_ENABLED !== 'false';
  }

  isRedis(): boolean {
    return process.env.USE_REDIS === 'true';
  }

  buildKey(...parts: Array<string | number | boolean | null | undefined>): string {
    return parts
      .filter((part) => part !== null && part !== undefined && part !== '')
      .map((part) => String(part))
      .join(':');
  }

  tierTtl(tier: CacheTier): number {
    return this.ttl[tier] ?? this.ttl.list;
  }

  async get<T>(key: string): Promise<T | undefined> {
    if (!this.isEnabled()) {
      return undefined;
    }
    const value = await this.cache.get<T>(key);
    if (value !== undefined && value !== null) {
      this.hits += 1;
      return value;
    }
    this.misses += 1;
    return undefined;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (!this.isEnabled()) {
      return;
    }
    await this.cache.set(key, value, ttlSeconds);
  }

  async getOrSet<T>(key: string, ttlSeconds: number, factory: () => Promise<T>): Promise<T> {
    if (!this.isEnabled()) {
      return factory();
    }

    const cached = await this.cache.get<T>(key);
    if (cached !== undefined && cached !== null) {
      this.hits += 1;
      return cached;
    }

    this.misses += 1;
    const value = await factory();
    await this.cache.set(key, value, ttlSeconds);
    return value;
  }

  async del(key: string): Promise<void> {
    await this.cache.del(key);
  }

  getStats() {
    const total = this.hits + this.misses;
    return {
      enabled: this.isEnabled(),
      backend: this.isRedis() ? 'redis' : 'memory',
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? Number((this.hits / total).toFixed(4)) : null,
      ttl: this.ttl,
    };
  }

  logStats() {
    const stats = this.getStats();
    this.logger.log(
      `cache ${stats.backend} hits=${stats.hits} misses=${stats.misses} hitRate=${stats.hitRate ?? 'n/a'}`,
    );
  }
}
