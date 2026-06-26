import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OracleService } from './oracle.service';

@Global()
@Module({
  providers: [
    {
      provide: 'ORACLE_CONNECTION',
      useFactory: async (configService: ConfigService) => {
        const oracledb = require('oracledb');
        
        // Configuración del pool de conexiones
        return await oracledb.createPool({
          user: configService.get('ORACLE_USER'),
          password: configService.get('ORACLE_PASSWORD'),
          connectString: configService.get('ORACLE_CONNECTION_STRING'),
          poolMin: parseInt(configService.get('ORACLE_POOL_MIN', '2')),
          poolMax: parseInt(configService.get('ORACLE_POOL_MAX', '10')),
          poolIncrement: parseInt(configService.get('ORACLE_POOL_INCREMENT', '1')),
        });
      },
      inject: [ConfigService],
    },
    OracleService,
  ],
  exports: ['ORACLE_CONNECTION', OracleService],
})
export class DatabaseModule {}
