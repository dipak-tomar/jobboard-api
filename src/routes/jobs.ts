import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { pool } from '../lib/db';
import { redis } from '../lib/redis';
import { authenticate, requireRole } from '../middleware/auth';

export const jobsRouter = Router();

const CACHE_PREFIX = 'jobs:list:';

/** Every write bumps the namespace version, which invalidates all cached list pages at once. */
async function listKey(query: Record<string, unknown>): Promise<string> {
  const version = (await redis.get('jobs:version')) ?? '0';
  return `${CACHE_PREFIX}${version}:${Buffer.from(JSON.stringify(query)).toString('base64url')}`;
}
const invalidate = () => redis.incr('jobs:version');

const jobBody = z.object({
  title: z.string().min(3).max(200),
  description: z.string().min(10),
  location: z.string().min(2).max(120),
  minSalary: z.number().int().nonnegative().optional(),
  maxSalary: z.number().int().nonnegative().optional(),
});

const listQuery = z.object({
  q: z.string().min(2).optional(),
  location: z.string().optional(),
  minSalary: z.coerce.number().int().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

// Public listing: cache-aside in Redis (X-Cache: HIT | MISS), MySQL FULLTEXT search for ?q=
jobsRouter.get('/', async (req, res) => {
  const parsed = listQuery.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'invalid_query' });
  const { q, location, minSalary, page, pageSize } = parsed.data;
  const key = await listKey(parsed.data);
  const cached = await redis.get(key);
  if (cached) {
    res.setHeader('X-Cache', 'HIT');
    return res.json(JSON.parse(cached));
  }
  const where = ["status = 'open'"];
  const params: unknown[] = [];
  if (q) { where.push('MATCH(title, description) AGAINST (? IN NATURAL LANGUAGE MODE)'); params.push(q); }
  if (location) { where.push('location = ?'); params.push(location); }
  if (minSalary !== undefined) { where.push('max_salary >= ?'); params.push(minSalary); }
  const [rows] = await pool.query<any[]>(
    `SELECT id, employer_id AS employerId, title, location, min_salary AS minSalary, max_salary AS maxSalary, created_at AS createdAt
     FROM jobs WHERE ${where.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  const body = { page, pageSize, items: rows };
  await redis.set(key, JSON.stringify(body), 'EX', config.jobsCacheTtlSeconds);
  res.setHeader('X-Cache', 'MISS');
  res.json(body);
});

jobsRouter.post('/', authenticate, requireRole('employer'), async (req, res) => {
  const parsed = jobBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'invalid_body' });
  const b = parsed.data;
  const [r] = await pool.execute<any>(
    'INSERT INTO jobs (employer_id, title, description, location, min_salary, max_salary) VALUES (?, ?, ?, ?, ?, ?)',
    [req.user!.id, b.title, b.description, b.location, b.minSalary ?? null, b.maxSalary ?? null],
  );
  await invalidate();
  res.status(201).json({ id: r.insertId });
});

jobsRouter.delete('/:id', authenticate, requireRole('employer'), async (req, res) => {
  const [r] = await pool.execute<any>('DELETE FROM jobs WHERE id = ? AND employer_id = ?', [req.params.id, req.user!.id]);
  if (!r.affectedRows) return res.status(404).json({ error: 'not_found' });
  await invalidate();
  res.status(204).end();
});

// Candidates apply once per job; the UNIQUE (job_id, candidate_id) key enforces it in the database.
jobsRouter.post('/:id/apply', authenticate, requireRole('candidate'), async (req, res) => {
  const note = z.object({ coverNote: z.string().max(2000).optional() }).safeParse(req.body ?? {});
  if (!note.success) return res.status(400).json({ error: 'invalid_body' });
  const [jobs] = await pool.execute<any[]>("SELECT id FROM jobs WHERE id = ? AND status = 'open'", [req.params.id]);
  if (!jobs[0]) return res.status(404).json({ error: 'not_found' });
  try {
    const [r] = await pool.execute<any>('INSERT INTO applications (job_id, candidate_id, cover_note) VALUES (?, ?, ?)',
      [req.params.id, req.user!.id, note.data.coverNote ?? null]);
    res.status(201).json({ id: r.insertId });
  } catch (e: any) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'already_applied' });
    throw e;
  }
});

// Employers see applications only for their own jobs.
jobsRouter.get('/:id/applications', authenticate, requireRole('employer'), async (req, res) => {
  const [rows] = await pool.execute<any[]>(
    `SELECT a.id, a.candidate_id AS candidateId, a.cover_note AS coverNote, a.created_at AS createdAt
     FROM applications a JOIN jobs j ON j.id = a.job_id WHERE a.job_id = ? AND j.employer_id = ? ORDER BY a.created_at DESC`,
    [req.params.id, req.user!.id],
  );
  res.json({ items: rows });
});
