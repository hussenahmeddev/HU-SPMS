import 'reflect-metadata';
import type { Express, NextFunction, Request, Response } from 'express';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const express = require('express') as typeof import('express');

const server: Express = express();

let initPromise: Promise<void> | null = null;
let initError: Error | null = null;

function formatSafeError(err: unknown): string {
  if (err instanceof Error) {
    return `${err.name}: ${err.message}`;
  }
  return String(err || 'Unknown initialization error');
}

async function ensureInitialized(): Promise<void> {
  if (initError) {
    initPromise = null;
    initError = null;
  }

  if (!initPromise) {
    initPromise = (async () => {
      // Static string requires keep @vercel/nft tracing intact while allowing
      // top-level module errors to be caught and returned as structured JSON.
      require('reflect-metadata');
      require('class-transformer');
      require('mysql2');

      const { NestFactory } = require('@nestjs/core') as typeof import('@nestjs/core');
      const { ExpressAdapter } =
        require('@nestjs/platform-express') as typeof import('@nestjs/platform-express');
      const { AppModule } = require('./app.module') as typeof import('./app.module');
      const { configureNestApp } = require('./bootstrap') as typeof import('./bootstrap');

      const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
        abortOnError: false,
        logger: ['error', 'warn', 'log'],
      });
      configureNestApp(app);
      await app.init();
    })().catch((err: unknown) => {
      initError = err instanceof Error ? err : new Error(String(err));
      console.error('HU-SPMS NestJS serverless bootstrap failed:', initError);
      throw initError;
    });
  }

  return initPromise;
}

server.use(async (req: Request, res: Response, next: NextFunction) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        statusCode: 500,
        message: `Server startup error: ${formatSafeError(err)}`,
        path: req.url,
        timestamp: new Date().toISOString(),
      });
    }
  }
});

export = server;
