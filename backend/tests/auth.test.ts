import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from './helpers.js';

describe('Auth', () => {
  it('cadastra, faz login e devolve o usuário autenticado', async () => {
    const { app } = buildTestApp();

    const register = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ana', email: '  ANA@Example.com ', password: 'senhaForte1' })
      .expect(201);
    expect(register.body.user).toMatchObject({ name: 'Ana', email: 'ana@example.com' });
    expect(register.body.user).not.toHaveProperty('password_hash');

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ana@example.com', password: 'senhaForte1' })
      .expect(200);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`).expect(200);
    expect(me.body.user.email).toBe('ana@example.com');
  });

  it('não permite e-mail duplicado', async () => {
    const { app } = buildTestApp();
    const body = { name: 'Ana', email: 'ana@example.com', password: 'senhaForte1' };
    await request(app).post('/api/auth/register').send(body).expect(201);
    const res = await request(app).post('/api/auth/register').send(body).expect(409);
    expect(res.body.error.code).toBe('email_in_use');
  });

  it('valida os campos do cadastro', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'nao-e-email', password: 'curta' })
      .expect(400);
    expect(res.body.error.code).toBe('validation_error');
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('recusa senha errada com mensagem genérica', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/register').send({ name: 'Ana', email: 'ana@example.com', password: 'senhaForte1' });
    const wrong = await request(app).post('/api/auth/login').send({ email: 'ana@example.com', password: 'errada123' }).expect(401);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'ninguem@example.com', password: 'errada123' }).expect(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('recusa token inválido', async () => {
    const { app } = buildTestApp();
    await request(app).get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi').expect(401);
    await request(app).get('/api/auth/me').expect(401);
  });

  it('responde 400 para JSON malformado', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ')
      .expect(400);
    expect(res.body.error.code).toBe('invalid_json');
  });
});
