import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'TG-CRPE Backend API - Sistema de Diagnósticos y Revisiones';
  }
}
