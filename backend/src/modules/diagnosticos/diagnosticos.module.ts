import { Module } from '@nestjs/common';
import { DiagnosticosController } from './diagnosticos.controller';
import { DiagnosticosService } from './diagnosticos.service';
import { LuminariasModule } from '../luminarias/luminarias.module';

@Module({
  imports: [LuminariasModule],
  controllers: [DiagnosticosController],
  providers: [DiagnosticosService],
  exports: [DiagnosticosService],
})
export class DiagnosticosModule {}
