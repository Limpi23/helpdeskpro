import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getAllowedOrigins } from './config/cors';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Configurar CORS dinámicamente según el entorno (incluye orígenes Tauri)
  const allowedOrigins = getAllowedOrigins();

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  // Prefijo global para API
  app.setGlobalPrefix('api');

  // Puerto dinámico para Railway
  const port = process.env.PORT || 3001;
  await app.listen(port, '0.0.0.0');

  console.log(`🚀 Servidor corriendo en puerto ${port}`);
  console.log(`🌐 CORS habilitado para: ${allowedOrigins.join(', ')}`);
  console.log(`🔗 API disponible en: http://localhost:${port}/api`);
}
bootstrap();
