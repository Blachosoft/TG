import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { BullModule } from '@nestjs/bull';
import { redisStore } from 'cache-manager-redis-store';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { DiagnosticosModule } from './modules/diagnosticos/diagnosticos.module';
import { RevisionesModule } from './modules/revisiones/revisiones.module';
import { AsociacionesModule } from './modules/asociaciones/asociaciones.module';
import { SuministrosModule } from './modules/suministros/suministros.module';
import { LuminariasModule } from './modules/luminarias/luminarias.module';
import { OrdenesModule } from './modules/ordenes/ordenes.module';
import { CruceModule } from './modules/cruce/cruce.module';
import { AppCacheModule } from './cache/cache.module';

@Module({
  imports: [
    // Configuración global
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Cache con Redis (o memoria si USE_REDIS=false)
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: async () => {
        const ttl = parseInt(process.env.REDIS_TTL || '3600', 10);
        const useRedis = process.env.USE_REDIS === 'true';

        if (!useRedis) {
          return { ttl } as any;
        }

        const host = process.env.REDIS_HOST || 'localhost';
        const port = parseInt(process.env.REDIS_PORT || '6379', 10);
        const password = process.env.REDIS_PASSWORD || undefined;
        const db = parseInt(process.env.REDIS_DB || '0', 10);

        return {
          store: await redisStore({
            socket: { host, port },
            password,
            database: db,
            ttl,
          }),
        } as any;
      },
    }),

    AppCacheModule,

    // Bull para colas de trabajos
    BullModule.forRoot({
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
      },
    }),

    // Módulos de la aplicación
    DatabaseModule,
    DiagnosticosModule,
    RevisionesModule,
    AsociacionesModule,
    SuministrosModule,
    LuminariasModule,
    OrdenesModule,
    CruceModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
