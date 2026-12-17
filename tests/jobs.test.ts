import request from 'supertest';
import { app, closeAll, reset, signup } from './helpers';

const job = { title: 'Senior Node.js Developer', description: 'Build REST APIs with Express and MySQL.', location: 'Remote', minSalary: 1500000, maxSalary: 2500000 };

beforeEach(reset);
afterAll(closeAll);

describe('auth', () => {
  it('rejects duplicate emails and bad credentials', async () => {
    await signup('a@example.com', 'employer');
    await request(app).post('/auth/register').send({ email: 'a@example.com', password: 'password123', role: 'employer' }).expect(409);
    await request(app).post('/auth/login').send({ email: 'a@example.com', password: 'wrong-password' }).expect(401);
  });

  it('revokes a token on logout', async () => {
    const token = await signup('a@example.com', 'employer');
    await request(app).post('/jobs').set('authorization', `Bearer ${token}`).send(job).expect(201);
    await request(app).post('/auth/logout').set('authorization', `Bearer ${token}`).expect(204);
    await request(app).post('/jobs').set('authorization', `Bearer ${token}`).send(job).expect(401);
  });
});

describe('role-based access', () => {
  it('only employers can post jobs and only candidates can apply', async () => {
    const employer = await signup('e@example.com', 'employer');
    const candidate = await signup('c@example.com', 'candidate');
    await request(app).post('/jobs').set('authorization', `Bearer ${candidate}`).send(job).expect(403);
    const created = await request(app).post('/jobs').set('authorization', `Bearer ${employer}`).send(job).expect(201);
    await request(app).post(`/jobs/${created.body.id}/apply`).set('authorization', `Bearer ${employer}`).expect(403);
    await request(app).post('/jobs').send(job).expect(401);
  });

  it('lets a candidate apply once and shows applications only to the owning employer', async () => {
    const employer = await signup('e@example.com', 'employer');
    const other = await signup('other@example.com', 'employer');
    const candidate = await signup('c@example.com', 'candidate');
    const { body } = await request(app).post('/jobs').set('authorization', `Bearer ${employer}`).send(job).expect(201);
    await request(app).post(`/jobs/${body.id}/apply`).set('authorization', `Bearer ${candidate}`).send({ coverNote: 'Hi' }).expect(201);
    await request(app).post(`/jobs/${body.id}/apply`).set('authorization', `Bearer ${candidate}`).send({}).expect(409);
    const mine = await request(app).get(`/jobs/${body.id}/applications`).set('authorization', `Bearer ${employer}`).expect(200);
    expect(mine.body.items).toHaveLength(1);
    const theirs = await request(app).get(`/jobs/${body.id}/applications`).set('authorization', `Bearer ${other}`).expect(200);
    expect(theirs.body.items).toHaveLength(0);
  });
});

describe('job listing cache', () => {
  it('serves the second identical request from Redis and invalidates on write', async () => {
    const employer = await signup('e@example.com', 'employer');
    await request(app).post('/jobs').set('authorization', `Bearer ${employer}`).send(job).expect(201);

    const first = await request(app).get('/jobs?location=Remote').expect(200);
    expect(first.headers['x-cache']).toBe('MISS');
    expect(first.body.items).toHaveLength(1);
    const second = await request(app).get('/jobs?location=Remote').expect(200);
    expect(second.headers['x-cache']).toBe('HIT');

    await request(app).post('/jobs').set('authorization', `Bearer ${employer}`).send({ ...job, title: 'Frontend React Developer' }).expect(201);
    const third = await request(app).get('/jobs?location=Remote').expect(200);
    expect(third.headers['x-cache']).toBe('MISS');
    expect(third.body.items).toHaveLength(2);
  });

  it('supports full-text search and salary filter', async () => {
    const employer = await signup('e@example.com', 'employer');
    await request(app).post('/jobs').set('authorization', `Bearer ${employer}`).send(job).expect(201);
    await request(app).post('/jobs').set('authorization', `Bearer ${employer}`)
      .send({ title: 'React Native Engineer', description: 'Mobile apps with React Native and Redux.', location: 'Pune', maxSalary: 900000 }).expect(201);
    const search = await request(app).get('/jobs?q=mobile').expect(200);
    expect(search.body.items.map((j: any) => j.title)).toEqual(['React Native Engineer']);
    const pay = await request(app).get('/jobs?minSalary=2000000').expect(200);
    expect(pay.body.items.map((j: any) => j.title)).toEqual(['Senior Node.js Developer']);
  });
});
