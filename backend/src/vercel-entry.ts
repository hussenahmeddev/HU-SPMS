import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express = require('express');
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { configureNestApp } from './bootstrap';

const server = express();
let initPromise: Promise<void> | null = null;
let initError: Error | null = null;

async function ensureInitialized(): Promise<void> {
  if (initError) {
    initPromise = null;
    initError = null;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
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
    const safeMessage =
      err instanceof Error ? err.message : 'Backend initialization failed';
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        statusCode: 500,
        message: `Server startup error: ${safeMessage}`,
        path: req.url,
        timestamp: new Date().toISOString(),
      });
    }
  }
});

export = server;
