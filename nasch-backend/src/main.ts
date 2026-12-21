// Must be the first import: Sentry's Nest integration patches modules as they
// load. Does nothing without a DSN.
import './instrument';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { createLogger } from './logging';
import { setupSwagger } from './swagger';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: createLogger(),
  });

  configureApp(app);
  // SIGTERM (a deploy, a container stop) closes the app: sweeps stop and the
  // database pool is released instead of being cut off mid-query.
  app.enableShutdownHooks();
  const docsPath = setupSwagger(app);

  const port = process.env.PORT ?? 5000;
  await app.listen(port);

  // Idle connections must live longer here than in any proxy or load balancer
  // in front of the API, or a request is sent down a socket Node is closing
  // and is answered with a 500 (Xecom F-73). Node's default is 5 s.
  const server = app.getHttpServer() as {
    keepAliveTimeout: number;
    headersTimeout: number;
  };
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000; // must exceed keepAliveTimeout

  const logger = new Logger('Bootstrap');
  logger.log(`Listening on port ${port}`);
  logger.log(
    docsPath
      ? `API documentation at /${docsPath}`
      : 'API documentation is disabled (set SWAGGER_ENABLED=true to publish it)',
  );
}
void bootstrap();
