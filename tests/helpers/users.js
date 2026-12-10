import bcrypt from 'bcrypt';
import request from 'supertest';
import { expect } from 'vitest';
import app from '../../app.js';
import { Role } from '../../src/models/schemas/roles.js';
import { User } from '../../src/models/schemas/users.js';

// Every test user has this password. It is only used in the temporary test database.
export const TEST_PASSWORD = 'TestPassw0rd!';

// The hash is created once, with a low cost, so creating many users stays fast.
// (The application itself uses a higher cost when a person registers.)
const TEST_PASSWORD_HASH = await bcrypt.hash(TEST_PASSWORD, 4);

// The roles (customer and admin) come from the starter data that is restored before each test.
const getRoleIds = async () => {
  const roles = await Role.find({});

  return Object.fromEntries(roles.map((role) => [role.name, role._id]));
};

/**
 * Creates several users in the temporary database.
 * Each item needs a username, display_name, email, and (optionally) a role name. The default role is customer.
 * Returns the saved users in the same order.
 */
export const createTestUsers = async (people) => {
  const roleIds = await getRoleIds();

  return User.insertMany(
    people.map(({ username, display_name, email, role = 'customer' }) => ({
      username,
      display_name,
      email,
      role: roleIds[role],
      passwordHash: TEST_PASSWORD_HASH
    }))
  );
};

export const createTestUser = async (person) => {
  const [user] = await createTestUsers([person]);

  return user;
};

/**
 * Signs in through the real login route and returns a Supertest agent that keeps the session cookie.
 * Use the agent for requests that need a signed-in user.
 */
export const loginAs = async (user) => {
  const agent = request.agent(app);
  const response = await agent
    .post('/login')
    .type('form')
    .send({ email: user.email, password: TEST_PASSWORD });

  // A successful login redirects to a dashboard. A failed login shows the login page again.
  expect(response.status).toBe(302);
  expect(response.headers.location).not.toBe('/login');

  return agent;
};

// The database is dropped before each test, which also removes the unique indexes.
// Call this in tests that depend on them, such as duplicate email and username checks.
export const ensureUserIndexes = async () => {
  await User.createIndexes();
};
