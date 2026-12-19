import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureNestApp } from './bootstrap';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const { apiPrefix, port } = configureNestApp(app);

  await app.listen(port);
  console.log(`HU-SPMS Backend listening on http://localhost:${port}/${apiPrefix}`);
  if (!process.env.VERCEL) {
    console.log(`Swagger OpenAPI UI available at http://localhost:${port}/api/docs`);
  }
}

bootstrap();
