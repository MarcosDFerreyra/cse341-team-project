import { beforeEach, describe, expect, test } from 'vitest';
import bcrypt from 'bcrypt';
import request from 'supertest';
import app from '../app.js';
import { User } from '../src/models/schemas/users.js';
import { createTestUser, ensureUserIndexes } from './helpers/users.js';

const validRegistration = {
  display_name: 'Ada Lovelace',
  username: 'ada',
  email: 'ada@example.com',
  password: 'CorrectHorse9!'
};

// The registration form posts form data, like a browser does.
const register = (data) => request(app).post('/register').type('form').send(data);

describe('GET /register', () => {
  test('shows the registration form', async () => {
    const response = await request(app).get('/register');

    expect(response.status).toBe(200);
    expect(response.text).toContain('action="/register"');
    expect(response.text).toContain('name="email"');
    expect(response.text).toContain('name="password"');
  });
});

describe('POST /register', () => {
  beforeEach(async () => {
    // Duplicate email and username checks depend on the unique indexes.
    await ensureUserIndexes();
  });

  describe('with valid information', () => {
    test('creates a customer account and redirects to the login page', async () => {
      const response = await register(validRegistration);

      expect(response.status).toBe(302);
      expect(response.headers.location).toBe('/login');

      const saved = await User.findOne({ email: 'ada@example.com' }).populate('role');

      expect(saved).not.toBeNull();
      expect(saved.display_name).toBe('Ada Lovelace');
      expect(saved.username).toBe('ada');
      expect(saved.role.name).toBe('customer');
      expect(await User.countDocuments()).toBe(1);
    });

    test('stores a bcrypt hash of the password and never the password itself', async () => {
      await register(validRegistration);

      const saved = await User.findOne({ email: 'ada@example.com' });

      expect(saved.passwordHash).not.toBe(validRegistration.password);
      expect(saved.passwordHash).toMatch(/^\$2[aby]\$12\$/);
      expect(await bcrypt.compare(validRegistration.password, saved.passwordHash)).toBe(true);
      expect(JSON.stringify(saved.toObject())).not.toContain(validRegistration.password);
    });

    test('saves the email address in lower case', async () => {
      await register({ ...validRegistration, email: 'Ada@Example.COM' });

      const saved = await User.findOne({ username: 'ada' });

      expect(saved.email).toBe('ada@example.com');
    });

    test('gives the new account the customer role even when the request asks for admin', async () => {
      const response = await register({ ...validRegistration, role: 'admin' });

      expect(response.status).toBe(302);

      const saved = await User.findOne({ email: 'ada@example.com' }).populate('role');

      expect(saved.role.name).toBe('customer');
    });

    test('lets the new customer log in and sends them to the standard dashboard', async () => {
      await register(validRegistration);

      const response = await request(app)
        .post('/login')
        .type('form')
        .send({ email: validRegistration.email, password: validRegistration.password });

      expect(response.status).toBe(302);
      expect(response.headers.location).toBe('/dashboard');
    });
  });

  describe('with missing information', () => {
    for (const missingField of ['display_name', 'username', 'email', 'password']) {
      test(`returns 400 and creates no user when ${missingField} is missing`, async () => {
        const data = { ...validRegistration };
        delete data[missingField];

        const response = await register(data);

        expect(response.status).toBe(400);
        expect(response.text).toContain('field missing');
        expect(await User.countDocuments()).toBe(0);
      });
    }

    test('returns 400 and creates no user when a field is empty', async () => {
      const response = await register({ ...validRegistration, username: '' });

      expect(response.status).toBe(400);
      expect(response.text).toContain('field missing');
      expect(await User.countDocuments()).toBe(0);
    });
  });

  describe('with an email or username that is already used', () => {
    let existingUser;

    beforeEach(async () => {
      existingUser = await createTestUser({
        username: 'ada',
        display_name: 'Original Ada',
        email: 'ada@example.com'
      });
    });

    test('returns 400, shows the duplicate message, and keeps the original account', async () => {
      const response = await register({ ...validRegistration, username: 'ada2', display_name: 'Second Ada' });

      expect(response.status).toBe(400);
      expect(response.text).toContain('That email has been used');
      expect(await User.countDocuments()).toBe(1);

      const saved = await User.findById(existingUser._id);

      expect(saved.display_name).toBe('Original Ada');
    });

    test('treats emails that only differ by capital letters as the same email', async () => {
      const response = await register({ ...validRegistration, username: 'ada2', email: 'ADA@EXAMPLE.COM' });

      expect(response.status).toBe(400);
      expect(await User.countDocuments()).toBe(1);
    });

    test('returns 400 and creates no second account when the username is already taken', async () => {
      const response = await register({ ...validRegistration, email: 'another@example.com' });

      expect(response.status).toBe(400);
      expect(await User.countDocuments()).toBe(1);
      expect(await User.findOne({ email: 'another@example.com' })).toBeNull();
    });

    test('does not show the submitted password on the error page', async () => {
      const response = await register(validRegistration);

      expect(response.status).toBe(400);
      expect(response.text).not.toContain(validRegistration.password);
    });
  });
});
