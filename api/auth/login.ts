import type { Request, Response } from 'express';
import { handleApiRequest } from '../../src/serverless-handler.ts';

export default function handler(req: Request, res: Response) {
  return handleApiRequest(req, res);
}
