import { Module } from '@nestjs/common';
import { CruceController } from './cruce.controller';
import { CruceService } from './cruce.service';
import { DiagnosticosModule } from '../diagnosticos/diagnosticos.module';
import { AsociacionesModule } from '../asociaciones/asociaciones.module';
import { LuminariasModule } from '../luminarias/luminarias.module';
import { SuministrosModule } from '../suministros/suministros.module';
import { RevisionesModule } from '../revisiones/revisiones.module';

@Module({
  imports: [
    DiagnosticosModule,
    AsociacionesModule,
    LuminariasModule,
    SuministrosModule,
    RevisionesModule,
  ],
  controllers: [CruceController],
  providers: [CruceService],
})
export class CruceModule {}
