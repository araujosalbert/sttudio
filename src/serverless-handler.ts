import type { Request, Response } from 'express';
import type { Express } from 'express';
import { createApp } from '../server.ts';

let appPromise: Promise<Express> | undefined;

export async function handleApiRequest(req: Request, res: Response) {
  try {
    appPromise ??= createApp();
    const app = await appPromise;
    return app(req, res);
  } catch (error) {
    console.error('STTUDIO API initialization failed:', error);
    return res.status(500).json({
      ok: false,
      error: 'Falha ao iniciar a API. Verifique a configuração do banco de dados.',
    });
  }
}
