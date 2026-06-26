import { Module } from '@nestjs/common';
import { RevisionesController } from './revisiones.controller';
import { RevisionesService } from './revisiones.service';
import { DiagnosticosModule } from '@/modules/diagnosticos/diagnosticos.module';

@Module({
  imports: [DiagnosticosModule],
  controllers: [RevisionesController],
  providers: [RevisionesService],
  exports: [RevisionesService],
})
export class RevisionesModule {}
