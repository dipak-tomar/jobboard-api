import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { config } from '../config';
import { redis } from '../lib/redis';

export type Role = 'employer' | 'candidate';
export interface AuthUser { id: number; role: Role; jti: string; exp: number }

declare module 'express-serve-static-core' {
  interface Request { user?: AuthUser }
}

export function signToken(user: { id: number; role: Role }): string {
  return jwt.sign({ sub: String(user.id), role: user.role }, config.jwtSecret, {
    expiresIn: config.accessTtlSeconds,
    jwtid: randomUUID(),
  });
}

/** Verifies the JWT and rejects tokens whose jti was revoked at logout (stored in Redis until expiry). */
export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.header('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'missing_token' });
  try {
    const p = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    if (await redis.exists(`revoked:${p.jti}`)) return res.status(401).json({ error: 'token_revoked' });
    req.user = { id: Number(p.sub), role: p.role as Role, jti: String(p.jti), exp: Number(p.exp) };
    next();
  } catch {
    res.status(401).json({ error: 'invalid_token' });
  }
}

/** Role-based access control. */
export const requireRole = (role: Role) => (req: Request, res: Response, next: NextFunction) =>
  req.user?.role === role ? next() : res.status(403).json({ error: 'forbidden' });
