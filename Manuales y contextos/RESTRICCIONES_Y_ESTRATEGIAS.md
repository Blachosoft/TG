# Restricciones Técnicas y Estrategias de Mitigación

## 📋 Documento de Arquitectura Técnica

Este documento describe las **restricciones críticas** del sistema y las **estrategias específicas** implementadas para garantizar estabilidad, rendimiento y escalabilidad.

---

## 🚨 Restricciones y Limitantes

### 1. Base de Datos Oracle

#### Restricción: NO usar JOINs en consultas
- **Motivo:** Con millones de registros, los JOINs generan carga masiva de CPU/memoria que puede **colapsar el servidor Oracle**
- **Impacto:** Las consultas relacionales tradicionales no son viables
- **Consecuencia:** Necesidad de arquitectura alternativa para relacionar datos

#### Restricción: Solo permisos de lectura (READ-ONLY)
- **Motivo:** El sistema no puede escribir, modificar ni crear estructuras en Oracle
- **Impacto:** 
  - No se pueden crear vistas materializadas
  - No se pueden crear índices adicionales
  - No se puede optimizar la estructura de datos
- **Consecuencia:** Debemos trabajar con la estructura existente tal cual está

#### Restricción: Millones de registros
- **Volumen:** Tablas con millones de filas activas
- **Impacto:** Consultas abiertas (SELECT * sin WHERE) son prohibitivas
- **Consecuencia:** Paginación y límites son obligatorios en todas las consultas

---

### 2. Caché (Redis)

#### Preocupación: Sobrecarga de memoria
- **Riesgo:** Cachear todo podría saturar Redis
- **Impacto:** Evicción descontrolada, pérdida de datos en caché críticos
- **Consecuencia:** Necesidad de estrategia inteligente de caché

#### Preocupación: Datos desactualizados
- **Riesgo:** Caché puede quedar obsoleto si los datos cambian
- **Impacto:** Usuarios ven información incorrecta
- **Consecuencia:** Necesidad de invalidación inteligente y TTLs apropiados

---

### 3. Infraestructura

#### Limitante: 10 usuarios concurrentes
- **Contexto:** Sistema interno, no millones de usuarios
- **Impacto positivo:** No se requiere arquitectura de microservicios
- **Estrategia:** Monolito modular es suficiente y más eficiente

#### Limitante: Sistema online únicamente
- **Contexto:** Sin funcionalidad offline
- **Impacto:** Dependencia total de conectividad Oracle + Redis
- **Estrategia:** Monitoreo robusto de conectividad

---

## ✅ Estrategias de Mitigación

### 🎯 Estrategia 1: Arquitectura de Datos Sin JOINs

#### Principio: "Divide y combina en memoria"

**Enfoque:**
1. Realizar múltiples queries **simples** a Oracle (sin JOINs)
2. Combinar los resultados **en memoria** (NestJS)
3. Cachear el resultado consolidado en Redis

**Ejemplo práctico:**

```typescript
// ❌ PROHIBIDO: Query con JOIN
SELECT t.*, u.* 
FROM trafos t 
JOIN usuarios u ON t.id = u.trafo_id  
-- Colapsa el servidor con millones de registros

// ✅ PERMITIDO: Queries separadas + combinación en memoria
@Injectable()
class TrafoService {
  async getTrafoWithUsers(trafoId: string): Promise<TrafoComplete> {
    // 1. Query simple a trafos
    const trafo = await this.db.query(
      'SELECT * FROM trafos WHERE id = :id',
      [trafoId]
    );
    
    // 2. Query simple a usuarios
    const usuarios = await this.db.query(
      'SELECT * FROM usuarios WHERE trafo_id = :id',
      [trafoId]
    );
    
    // 3. Combinar en memoria (NestJS)
    return {
      ...trafo[0],
      usuarios: usuarios
    };
  }
}
```

#### Herramientas clave:

**DataLoader** - Batching automático de queries para evitar N+1
```typescript
@Injectable()
class UsersByTrafoLoader {
  private loader = new DataLoader(async (trafoIds: string[]) => {
    // UNA query para múltiples trafos
    const usuarios = await this.db.query(
      'SELECT * FROM usuarios WHERE trafo_id IN (:...ids)',
      { ids: trafoIds }
    );
    
    // Agrupar por trafo_id
    const grouped = groupBy(usuarios, 'trafo_id');
    
    // Retornar en orden
    return trafoIds.map(id => grouped[id] || []);
  });
  
  load(trafoId: string) {
    return this.loader.load(trafoId);
  }
}
```

**Ventajas:**
- ✅ Queries simples = bajo impacto en Oracle
- ✅ Combinación rápida en memoria (milisegundos)
- ✅ DataLoader previene queries duplicadas

---

### 🎯 Estrategia 2: Caché Inteligente (Smart Caching)

#### Principio: "Cachear lo necesario, no todo"

#### 2.1 Lazy Loading (Cache-Aside Pattern)

**NO pre-cargar todo, cachear bajo demanda:**

```typescript
@Injectable()
class SmartCacheService {
  async get<T>(
    key: string,
    loader: () => Promise<T>,
    ttl: number
  ): Promise<T> {
    // 1. Intentar desde caché
    const cached = await this.redis.get(key);
    if (cached) {
      console.log(`Cache HIT: ${key}`);
      return JSON.parse(cached);
    }
    
    console.log(`Cache MISS: ${key}`);
    
    // 2. Cargar desde Oracle
    const data = await loader();
    
    // 3. Cachear para próxima vez
    await this.redis.setex(key, ttl, JSON.stringify(data));
    
    return data;
  }
}
```

**Resultado:** Solo se cachea lo que realmente se usa.

---

#### 2.2 TTL Estratificado (Hot/Warm/Cold Data)

**Diferentes tiempos de vida según popularidad:**

```typescript
const CACHE_TTL = {
  HOT: 3600,      // 1 hora - Datos muy consultados
  WARM: 7200,     // 2 horas - Datos ocasionales
  COLD: 1800,     // 30 minutos - Datos raros
  PERMANENT: -1   // Sin expiración - Datos inmutables
};

@Injectable()
class StratifiedCacheService {
  async cacheWithPopularity(key: string, data: any) {
    // Contar accesos
    const accessCount = await this.redis.incr(`access:${key}`);
    
    let ttl: number;
    if (accessCount > 50) {
      ttl = CACHE_TTL.HOT;    // Muy popular
    } else if (accessCount > 10) {
      ttl = CACHE_TTL.WARM;   // Popular
    } else {
      ttl = CACHE_TTL.COLD;   // Poco popular
    }
    
    await this.redis.setex(key, ttl, JSON.stringify(data));
  }
}
```

**Ventajas:**
- ✅ Datos populares permanecen más tiempo en caché
- ✅ Datos poco usados se evictan primero
- ✅ Uso eficiente de memoria

---

#### 2.3 Partial Caching (Caché Parcial)

**Cachear solo lo necesario, no objetos completos:**

```typescript
// ❌ MAL: Cachear objeto gigante
await redis.set('trafo:123:full', JSON.stringify({
  trafo: { ...50 campos },
  usuarios: [ ...1000 usuarios con 30 campos c/u ],
  diagnosticos: [ ...500 diagnósticos ]
})); 
// Ocupa ~5MB en Redis por trafo

// ✅ BIEN: Cachear por partes
await redis.set('trafo:123:basic', JSON.stringify({
  id, nombre, ubicacion, estado
})); // 500 bytes

await redis.set('trafo:123:stats', JSON.stringify({
  totalUsuarios: 1000,
  usuariosFraude: 45,
  usuariosAnomalia: 23
})); // 150 bytes

await redis.set('trafo:123:last-diagnostico', JSON.stringify({
  fecha, estado, revisor
})); // 200 bytes

// Total: ~850 bytes vs 5MB (mejora de 6000x)
```

**Estrategia por tipo de dato:**

| Tipo de dato | Estrategia | TTL | Tamaño estimado |
|--------------|-----------|-----|-----------------|
| Trafo básico | Lazy load | 2h | 500 bytes |
| Usuarios count | Partial cache | 1h | 50 bytes |
| Diagnóstico reciente | Lazy load | 30m | 1KB |
| Dashboard general | Cache warming | 15m | 10KB |
| Coordenadas (mapa) | Permanent | ∞ | 200 bytes |

---

#### 2.4 Cache Warming Selectivo

**Pre-cargar solo lo más usado, en horarios de baja demanda:**

```typescript
@Injectable()
class SelectiveCacheWarmingService {
  @Cron('0 2 * * *') // 2 AM diario
  async warmMostUsed() {
    // 1. Obtener TOP 100 trafos más consultados
    const topTrafos = await this.redis.zrevrange(
      'stats:trafo-access',
      0,
      99
    );
    
    console.log(`Warming cache for ${topTrafos.length} trafos`);
    
    // 2. Pre-cargar solo los TOP
    for (const trafoId of topTrafos) {
      await this.loadTrafoToCache(trafoId);
      await sleep(50); // Espaciar queries para no saturar Oracle
    }
  }
  
  private async loadTrafoToCache(trafoId: string) {
    const [trafo, usuarios, lastDiag] = await Promise.all([
      this.db.query('SELECT * FROM trafos WHERE id = :id', [trafoId]),
      this.db.query(
        'SELECT * FROM usuarios WHERE trafo_id = :id FETCH FIRST 100 ROWS ONLY',
        [trafoId]
      ),
      this.db.query(
        'SELECT * FROM diagnosticos WHERE trafo_id = :id ORDER BY fecha DESC FETCH FIRST 1 ROWS ONLY',
        [trafoId]
      )
    ]);
    
    await this.redis.setex(
      `trafo:${trafoId}:preloaded`,
      7200,
      JSON.stringify({ trafo: trafo[0], usuarios, lastDiag: lastDiag[0] })
    );
  }
}
```

**Ventajas:**
- ✅ Solo top 5-10% de datos más usados
- ✅ Ejecuta en horarios sin usuarios
- ✅ Espaciado para no saturar Oracle

---

#### 2.5 Cache Stampede Protection

**Problema:** Caché expira → 100 usuarios piden lo mismo → 100 queries simultáneas a Oracle

**Solución:**

```typescript
@Injectable()
class StampedeProtectionService {
  private loading = new Map<string, Promise<any>>();
  
  async getWithProtection<T>(
    key: string,
    loader: () => Promise<T>,
    ttl: number
  ): Promise<T> {
    // 1. Intentar desde caché
    const cached = await this.redis.get(key);
    if (cached) return JSON.parse(cached);
    
    // 2. Si ya se está cargando, esperar esa promesa
    if (this.loading.has(key)) {
      console.log(`Waiting for ongoing load of ${key}`);
      return this.loading.get(key)!;
    }
    
    // 3. Iniciar carga única
    const promise = (async () => {
      try {
        const data = await loader();
        await this.redis.setex(key, ttl, JSON.stringify(data));
        return data;
      } finally {
        this.loading.delete(key);
      }
    })();
    
    this.loading.set(key, promise);
    return promise;
  }
}
```

**Resultado:** 100 requests = 1 query a Oracle (las otras 99 esperan).

---

#### 2.6 Políticas de Evicción en Redis

**Configuración recomendada:**

```yaml
# redis.conf
maxmemory 2gb                    # Límite de memoria
maxmemory-policy allkeys-lfu     # Least Frequently Used

# allkeys-lfu: Elimina los datos MENOS FRECUENTEMENTE usados
# Mejor que LRU (Least Recently Used) para nuestro caso
```

**Ventajas:**
- ✅ Redis automáticamente elimina datos poco usados
- ✅ No requiere gestión manual
- ✅ Protege contra saturación de memoria

---

### 🎯 Estrategia 3: Protección de Oracle

#### Principio: "Rate limiting y consultas responsables"

#### 3.1 Rate Limiting por tipo de consulta

```typescript
@Injectable()
class OracleProtectionService {
  async canQuery(queryType: string): Promise<boolean> {
    const key = `oracle:rate:${queryType}`;
    const count = await this.redis.incr(key);
    
    if (count === 1) {
      await this.redis.expire(key, 60); // Ventana de 1 minuto
    }
    
    // Máximo 100 queries de este tipo por minuto
    return count <= 100;
  }
  
  async safeQuery(sql: string, params: any[], queryType: string) {
    if (!await this.canQuery(queryType)) {
      throw new TooManyRequestsException(
        'Oracle rate limit exceeded. Try again later.'
      );
    }
    
    return this.oracleService.query(sql, params);
  }
}
```

---

#### 3.2 LIMIT obligatorio en todas las consultas

```typescript
@Injectable()
class SafeQueryService {
  async query(sql: string, params: any[], maxLimit: number = 500) {
    // Validar que la query tenga LIMIT
    if (!sql.toUpperCase().includes('FETCH FIRST') && 
        !sql.toUpperCase().includes('ROWNUM')) {
      throw new Error('Queries must include LIMIT clause');
    }
    
    return this.db.query(sql, params);
  }
  
  async queryWithPagination(
    sql: string,
    page: number,
    limit: number = 50
  ) {
    // Forzar límite máximo
    const safeLimit = Math.min(limit, 500);
    const offset = (page - 1) * safeLimit;
    
    const paginatedSql = `
      ${sql}
      OFFSET :offset ROWS 
      FETCH FIRST :limit ROWS ONLY
    `;
    
    return this.db.query(paginatedSql, { offset, limit: safeLimit });
  }
}
```

**Regla:** Ninguna query sin LIMIT/FETCH FIRST.

---

#### 3.3 Monitoreo de carga en Oracle

```typescript
@Injectable()
class OracleHealthService {
  private queriesPerMinute = 0;
  private slowQueries = 0;
  
  @Cron('* * * * *') // Cada minuto
  async logMetrics() {
    const metrics = {
      queriesPerMinute: this.queriesPerMinute,
      slowQueries: this.slowQueries,
      cacheHitRate: await this.calculateCacheHitRate()
    };
    
    console.log('Oracle metrics:', metrics);
    
    // Alertas
    if (this.queriesPerMinute > 500) {
      console.error('⚠️ HIGH ORACLE LOAD: >500 queries/min');
    }
    
    if (this.slowQueries > 10) {
      console.warn('⚠️ Multiple slow queries detected');
    }
    
    if (metrics.cacheHitRate < 0.5) {
      console.warn('⚠️ Cache hit rate < 50%. Review strategy');
    }
    
    // Reset contadores
    this.queriesPerMinute = 0;
    this.slowQueries = 0;
  }
  
  trackQuery(duration: number) {
    this.queriesPerMinute++;
    if (duration > 2000) { // > 2 segundos
      this.slowQueries++;
    }
  }
}
```

---

### 🎯 Estrategia 4: Invalidación de Caché

#### Principio: "Actualizar caché cuando los datos cambian"

```typescript
@Injectable()
class CacheInvalidationService {
  // Cuando se carga un nuevo diagnóstico
  async onNewDiagnostico(diagnostico: Diagnostico) {
    const trafoId = diagnostico.trafo_id;
    
    // Invalidar cachés relacionados
    const keysToDelete = [
      `trafo:${trafoId}:summary`,
      `trafo:${trafoId}:last-diagnostico`,
      `trafo:${trafoId}:full`,
      `dashboard:recent-diagnosticos`,
      `stats:diagnosticos-count`
    ];
    
    await this.redis.del(...keysToDelete);
    
    console.log(`Invalidated ${keysToDelete.length} cache keys for trafo ${trafoId}`);
  }
  
  // Invalidar por patrón
  async invalidatePattern(pattern: string) {
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
      console.log(`Invalidated ${keys.length} keys matching ${pattern}`);
    }
  }
  
  // Invalidar todo (emergencia)
  async flushAll() {
    await this.redis.flushdb();
    console.warn('🚨 All cache flushed!');
  }
}
```

---

## 📊 Métricas y Monitoreo

### KPIs a monitorear constantemente:

```typescript
interface SystemMetrics {
  // Oracle
  oracleQueriesPerMinute: number;    // Target: < 300
  oracleAvgQueryTime: number;        // Target: < 500ms
  oracleSlowQueries: number;         // Target: < 5/min
  oracleActiveConnections: number;   // Target: < 20
  
  // Redis
  redisMemoryUsed: string;           // Target: < 90% of maxmemory
  redisCacheHitRate: number;         // Target: > 70%
  redisEvictedKeys: number;          // Monitor trends
  redisConnectedClients: number;     // Target: < 50
  
  // Aplicación
  activeUsers: number;               // Target: ~10
  avgResponseTime: number;           // Target: < 1000ms
  errorRate: number;                 // Target: < 1%
}
```

### Dashboard de monitoreo:

```typescript
@Injectable()
class MetricsService {
  @Cron('*/5 * * * *') // Cada 5 minutos
  async collectMetrics() {
    const metrics = await this.getAllMetrics();
    
    // Guardar para análisis histórico
    await this.saveMetrics(metrics);
    
    // Alertas automáticas
    await this.checkThresholds(metrics);
    
    return metrics;
  }
  
  private async checkThresholds(metrics: SystemMetrics) {
    const alerts: string[] = [];
    
    if (metrics.oracleQueriesPerMinute > 300) {
      alerts.push('🔴 Oracle queries/min > 300');
    }
    
    if (metrics.redisCacheHitRate < 0.7) {
      alerts.push('🟡 Cache hit rate < 70%');
    }
    
    if (metrics.redisMemoryUsed > 0.9) {
      alerts.push('🔴 Redis memory > 90%');
    }
    
    if (metrics.avgResponseTime > 1000) {
      alerts.push('🟡 Avg response time > 1s');
    }
    
    if (alerts.length > 0) {
      console.warn('⚠️ ALERTS:', alerts);
      // Aquí podrías enviar notificaciones
    }
  }
}
```

---

## 🎯 Reglas de Oro (Best Practices)

### Para consultas a Oracle:

1. ✅ **NUNCA usar JOINs** - Queries separadas + combinación en memoria
2. ✅ **SIEMPRE usar LIMIT/FETCH FIRST** - Máximo 500 registros por query
3. ✅ **Usar índices existentes** - WHERE en columnas indexadas
4. ✅ **DataLoader para batching** - Evitar N+1 queries
5. ✅ **Cachear resultados** - Reducir carga en Oracle

### Para caché en Redis:

1. ✅ **Lazy loading por defecto** - No pre-cargar todo
2. ✅ **TTL diferenciado** - Hot/Warm/Cold data
3. ✅ **Partial caching** - No objetos gigantes (< 1MB)
4. ✅ **LFU eviction policy** - Eliminar lo menos usado
5. ✅ **Stampede protection** - Evitar queries simultáneas
6. ✅ **Monitorear hit rate** - Target > 70%

### Para arquitectura:

1. ✅ **Monolito modular con NestJS** - No microservicios (overkill)
2. ✅ **TypeScript end-to-end** - Compartir tipos entre frontend/backend
3. ✅ **Bull queues para análisis pesados** - No bloquear requests HTTP
4. ✅ **Logging y métricas** - Visibilidad total del sistema
5. ✅ **Rate limiting** - Proteger Oracle de sobrecarga

---

## 📈 Proyección de Rendimiento

### Escenario: Dashboard con 100 trafos

#### ❌ Sin optimizaciones:
```
- 100 queries individuales a trafos (100 * 50ms = 5s)
- 100 queries individuales a usuarios (100 * 150ms = 15s)
- 100 queries individuales a diagnósticos (100 * 100ms = 10s)
Total: ~30 segundos + riesgo de colapso de Oracle
```

#### ✅ Con optimizaciones:
```
- Cache hit 80% → solo 20 trafos necesitan Oracle
- DataLoader agrupa queries:
  * 1 query trafos (20 ids) = 100ms
  * 1 query usuarios (20 trafo_ids) = 200ms  
  * 1 query diagnósticos (20 trafo_ids) = 150ms
- Combinación en memoria = 10ms
- Cache de resultado = 5ms

Total: ~465ms (64x más rápido)
Oracle: solo 3 queries en lugar de 300
```

---

## 🚀 Implementación por Fases

### Fase 1: Fundamentos (Semana 1-2)
- ✅ Setup NestJS + Oracle + Redis
- ✅ Implementar cache básico (lazy loading)
- ✅ Queries simples sin JOINs
- ✅ Paginación obligatoria

### Fase 2: Optimización (Semana 3-4)
- ✅ DataLoader para batching
- ✅ TTL estratificado (hot/warm/cold)
- ✅ Stampede protection
- ✅ Rate limiting

### Fase 3: Monitoreo (Semana 5)
- ✅ Métricas de Oracle
- ✅ Métricas de Redis
- ✅ Dashboard de monitoreo
- ✅ Alertas automáticas

### Fase 4: Refinamiento (Semana 6+)
- ✅ Cache warming selectivo
- ✅ Partial caching
- ✅ Optimización basada en métricas reales
- ✅ Ajuste de TTLs según uso

---

## 📚 Referencias Técnicas

### Librerías clave:

- **`dataloader`**: Batching y caching de queries
- **`ioredis`**: Cliente Redis de alto rendimiento
- **`node-oracledb`**: Cliente oficial Oracle para Node.js
- **`@nestjs/bull`**: Procesamiento asíncrono con colas
- **`@nestjs/schedule`**: Cron jobs para cache warming

### Configuraciones recomendadas:

```typescript
// redis.config.ts
export const REDIS_CONFIG = {
  maxmemory: '2gb',
  maxmemoryPolicy: 'allkeys-lfu',
  maxclients: 50,
  timeout: 300
};

// oracle.config.ts
export const ORACLE_CONFIG = {
  poolMin: 2,
  poolMax: 10,
  poolIncrement: 2,
  stmtCacheSize: 30,
  queueTimeout: 60000 // 60s
};
```

---

## ✅ Checklist de Validación

Antes de considerar el sistema listo:

- [ ] Ninguna query tiene JOINs
- [ ] Todas las queries tienen LIMIT/FETCH FIRST
- [ ] Cache hit rate > 70%
- [ ] Queries/min a Oracle < 300
- [ ] Avg query time < 500ms
- [ ] Redis memory < 90%
- [ ] Response time promedio < 1s
- [ ] Alertas configuradas y probadas
- [ ] DataLoader implementado en todas las relaciones
- [ ] Cache warming funcionando en horarios off-peak

---

**Documento actualizado:** 6 de febrero de 2026  
**Versión:** 1.0  
**Autor:** Arquitectura del Sistema TG-CRPE
