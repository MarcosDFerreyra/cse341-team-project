import { beforeEach, describe, expect, test } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../app.js';
import { createTestUsers, loginAs } from './helpers/users.js';

const PUBLIC_USER_FIELDS = ['display_name', 'email', 'id', 'role', 'username'];

describe('test database safety', () => {
  test('runs against the temporary test database, not the database from .env', () => {
    expect(mongoose.connection.name).toBe('kizuna-rail-test');
    expect(mongoose.connection.host).toBe('127.0.0.1');
  });
});

describe('GET /api/users', () => {
  let admin;
  let customer;
  let ada;

  beforeEach(async () => {
    [admin, customer, ada] = await createTestUsers([
      { username: 'admin01', display_name: 'Admin 01', email: 'admin01@example.com', role: 'admin' },
      { username: 'customer01', display_name: 'Customer 01', email: 'customer01@example.com', role: 'customer' },
      { username: 'ada', display_name: 'Ada Lovelace', email: 'ada@analytical.example', role: 'customer' }
    ]);
  });

  test('returns 401 when nobody is signed in', async () => {
    const response = await request(app).get('/api/users');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Authentication required' });
  });

  test('returns 403 when a standard (customer) user is signed in', async () => {
    const agent = await loginAs(customer);

    const response = await agent.get('/api/users');

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ message: 'Forbidden' });
    expect(response.body).not.toHaveProperty('data');
  });

  test('returns 200 and a JSON list of the users for an administrator', async () => {
    const agent = await loginAs(admin);

    const response = await agent.get('/api/users');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.data).toBeInstanceOf(Array);
    expect(response.body.data).toHaveLength(3);
    expect(response.body.data.map((user) => user.username)).toEqual(['ada', 'admin01', 'customer01']);
  });

  test('returns each user with only the public fields', async () => {
    const agent = await loginAs(admin);

    const response = await agent.get('/api/users');

    for (const user of response.body.data) {
      expect(Object.keys(user).sort()).toEqual(PUBLIC_USER_FIELDS);
    }
  });

  test('returns the saved values and the role name for each user', async () => {
    const agent = await loginAs(admin);

    const response = await agent.get('/api/users');

    expect(response.body.data).toEqual(
      expect.arrayContaining([
        {
          id: ada._id.toString(),
          display_name: 'Ada Lovelace',
          username: 'ada',
          email: 'ada@analytical.example',
          role: 'customer'
        },
        {
          id: admin._id.toString(),
          display_name: 'Admin 01',
          username: 'admin01',
          email: 'admin01@example.com',
          role: 'admin'
        }
      ])
    );
  });

  test('does not expose password hashes or other private authentication data', async () => {
    const agent = await loginAs(admin);

    const response = await agent.get('/api/users');
    const bodyText = JSON.stringify(response.body);

    expect(response.status).toBe(200);

    for (const user of response.body.data) {
      expect(user).not.toHaveProperty('passwordHash');
      expect(user).not.toHaveProperty('password');
      expect(user).not.toHaveProperty('_id');
      expect(user).not.toHaveProperty('__v');
    }

    expect(bodyText).not.toContain('passwordHash');
    expect(bodyText).not.toContain(admin.passwordHash);
    expect(bodyText).not.toMatch(/\$2[aby]\$/);
  });

  test('does not expose password hashes when the list is searched or filtered', async () => {
    const agent = await loginAs(admin);

    const response = await agent.get('/api/users').query({ q: 'ada', role: 'customer' });

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(JSON.stringify(response.body)).not.toMatch(/\$2[aby]\$/);
  });
});
