import 'express-async-errors';
import express, { NextFunction, Request, Response } from 'express';
import { rateLimit } from './middleware/rateLimit';
import { authRouter } from './routes/auth';
import { jobsRouter } from './routes/jobs';

export function createApp() {
  const app = express();
  app.use(express.json());
  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.use(rateLimit);
  app.use('/auth', authRouter);
  app.use('/jobs', jobsRouter);
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  });
  return app;
}
