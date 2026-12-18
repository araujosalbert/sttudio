import type { Express } from 'express';
import { createApp } from '../server.ts';

let appPromise: Promise<Express> | undefined;

export default async function handler(req: import('express').Request, res: import('express').Response) {
  try {
    appPromise ??= createApp();
    const app = await appPromise;
    return app(req, res);
  } catch (error) {
    console.error('STTUDIO serverless initialization failed:', error);
    return res.status(500).json({
      ok: false,
      error: 'Não foi possível iniciar a API. Verifique as variáveis de ambiente e o banco de dados.',
    });
  }
}
