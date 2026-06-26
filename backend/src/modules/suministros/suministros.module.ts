import { Module } from '@nestjs/common';
import { SuministrosController } from './suministros.controller';
import { SuministrosService } from './suministros.service';

@Module({
  controllers: [SuministrosController],
  providers: [SuministrosService],
  exports: [SuministrosService],
})
export class SuministrosModule {}
