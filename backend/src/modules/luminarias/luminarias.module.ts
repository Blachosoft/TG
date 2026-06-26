import { Module } from '@nestjs/common';
import { LuminariasController } from './luminarias.controller';
import { LuminariasService } from './luminarias.service';

@Module({
  controllers: [LuminariasController],
  providers: [LuminariasService],
  exports: [LuminariasService],
})
export class LuminariasModule {}
