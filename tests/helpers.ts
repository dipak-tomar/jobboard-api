import request from 'supertest';
import { createApp } from '../src/app';
import { pool } from '../src/lib/db';
import { redis } from '../src/lib/redis';

export const app = createApp();

export async function reset() {
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of ['applications', 'jobs', 'users']) await pool.query(`TRUNCATE TABLE ${t}`);
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');
  await redis.flushdb();
}

export async function signup(email: string, role: 'employer' | 'candidate') {
  await request(app).post('/auth/register').send({ email, password: 'password123', role }).expect(201);
  const res = await request(app).post('/auth/login').send({ email, password: 'password123' }).expect(200);
  return res.body.token as string;
}

export async function closeAll() {
  await pool.end();
  redis.disconnect();
}
