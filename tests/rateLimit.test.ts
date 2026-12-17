import request from 'supertest';
import { app, closeAll, reset } from './helpers';
import { config } from '../src/config';

beforeEach(reset);
afterAll(closeAll);

it('returns 429 after the per-client limit within the window', async () => {
  for (let i = 0; i < config.rateLimitMax; i++) await request(app).get('/jobs').expect(200);
  const blocked = await request(app).get('/jobs').expect(429);
  expect(blocked.headers['retry-after']).toBeDefined();
});
