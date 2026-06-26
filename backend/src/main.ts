import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
const swagger = require('@nestjs/swagger');
const { SwaggerModule, DocumentBuilder } = swagger;
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // Configuración de CORS
  app.enableCors({
    origin: configService.get('CORS_ORIGIN', 'http://localhost:5173'),
    credentials: true,
  });

  // Prefijo global de API
  const apiPrefix = configService.get('API_PREFIX', 'api');
  const apiVersion = configService.get('API_VERSION', 'v1');
  app.setGlobalPrefix(`${apiPrefix}/${apiVersion}`);

  // Validación global
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Documentación Swagger
  const config = new DocumentBuilder()
    .setTitle('TG-CRPE API')
    .setDescription('Sistema de Diagnósticos y Revisiones de Dispositivos')
    .setVersion('1.0')
    .addTag('diagnosticos', 'Gestión de diagnósticos de transformadores')
    .addTag('revisiones', 'Gestión de revisiones en campo')
    .addTag('asociaciones', 'Asociación/Desasociación de usuarios')
    .addTag('suministros', 'Gestión de nuevos suministros')
    .addTag('luminarias', 'Comparativa SAC vs GTech')
    .addTag('cruce', 'Cruce y exportación de información')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = configService.get('PORT', 3000);
  await app.listen(port);
  console.log(`🚀 Application is running on: http://localhost:${port}`);
  console.log(`📚 API Documentation: http://localhost:${port}/api/docs`);
}
bootstrap();
