import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../lib/db';
import { redis } from '../lib/redis';
import { authenticate, signToken } from '../middleware/auth';

export const authRouter = Router();

const credentials = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['employer', 'candidate']).optional(),
});

authRouter.post('/register', async (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success || !parsed.data.role) return res.status(400).json({ error: 'invalid_body' });
  const { email, password, role } = parsed.data;
  try {
    const hash = await bcrypt.hash(password, 10);
    const [r] = await pool.execute<any>('INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)', [email, hash, role]);
    res.status(201).json({ id: r.insertId, email, role });
  } catch (e: any) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'email_taken' });
    throw e;
  }
});

authRouter.post('/login', async (req, res) => {
  const parsed = credentials.omit({ role: true }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'invalid_body' });
  const [rows] = await pool.execute<any[]>('SELECT id, password_hash, role FROM users WHERE email = ?', [parsed.data.email]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
    return res.status(401).json({ error: 'invalid_credentials' });
  }
  res.json({ token: signToken({ id: user.id, role: user.role }) });
});

/** Logout revokes the token: its jti is kept in Redis until the token would have expired anyway. */
authRouter.post('/logout', authenticate, async (req, res) => {
  const ttl = Math.max(1, (req.user!.exp ?? 0) - Math.floor(Date.now() / 1000));
  await redis.set(`revoked:${req.user!.jti}`, '1', 'EX', ttl);
  res.status(204).end();
});
