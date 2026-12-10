import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { createTestUsers, loginAs } from './helpers/users.js';

// The 25 test users: 3 admins and 22 customers.
// Sorted by username, the order is: ada, admin01-admin03, customer01-customer20, grace.
const numberedCustomers = Array.from({ length: 20 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');

  return {
    username: `customer${number}`,
    display_name: `Customer ${number}`,
    email: `customer${number}@example.com`,
    role: 'customer'
  };
});

const testPeople = [
  { username: 'admin01', display_name: 'Admin 01', email: 'admin01@example.com', role: 'admin' },
  { username: 'admin02', display_name: 'Admin 02', email: 'admin02@example.com', role: 'admin' },
  { username: 'admin03', display_name: 'Admin 03', email: 'admin03@example.com', role: 'admin' },
  { username: 'ada', display_name: 'Ada Lovelace', email: 'ada@analytical.example', role: 'customer' },
  { username: 'grace', display_name: 'Grace Hopper', email: 'grace@navy.example', role: 'customer' },
  ...numberedCustomers
];

const customerUsernames = (from, to) => {
  return numberedCustomers.slice(from - 1, to).map((person) => person.username);
};

const usernamesOf = (response) => response.body.data.map((user) => user.username);

describe('GET /api/users pagination, role filter, and keyword search', () => {
  let agent;

  beforeEach(async () => {
    const users = await createTestUsers(testPeople);

    agent = await loginAs(users[0]);
  });

  describe('pagination', () => {
    test('returns the first 10 users sorted by username, with the default metadata', async () => {
      const response = await agent.get('/api/users');

      expect(response.status).toBe(200);
      expect(usernamesOf(response)).toEqual(['ada', 'admin01', 'admin02', 'admin03', ...customerUsernames(1, 6)]);
      expect(response.body.query).toEqual({ q: null, role: null, sort: 'username', order: 'asc' });
      expect(response.body.pagination).toEqual({
        page: 1,
        limit: 10,
        totalItems: 25,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: false
      });
    });

    test('returns different users on the second page and reports a previous page', async () => {
      const firstPage = await agent.get('/api/users').query({ page: 1 });
      const secondPage = await agent.get('/api/users').query({ page: 2 });

      expect(usernamesOf(secondPage)).toEqual(customerUsernames(7, 16));
      expect(usernamesOf(secondPage).filter((name) => usernamesOf(firstPage).includes(name))).toEqual([]);
      expect(secondPage.body.pagination).toEqual({
        page: 2,
        limit: 10,
        totalItems: 25,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true
      });
    });

    test('returns only the remaining users on the last page and no next page', async () => {
      const response = await agent.get('/api/users').query({ page: 3 });

      expect(usernamesOf(response)).toEqual([...customerUsernames(17, 20), 'grace']);
      expect(response.body.pagination.hasNextPage).toBe(false);
      expect(response.body.pagination.hasPreviousPage).toBe(true);
    });

    test('shows every user exactly once when all the pages are read', async () => {
      const allUsernames = [];

      for (const page of [1, 2, 3]) {
        const response = await agent.get('/api/users').query({ page });

        allUsernames.push(...usernamesOf(response));
      }

      expect(allUsernames).toHaveLength(25);
      expect(new Set(allUsernames).size).toBe(25);
    });

    test('uses the requested page size', async () => {
      const response = await agent.get('/api/users').query({ page: 2, limit: 5 });

      expect(usernamesOf(response)).toEqual(customerUsernames(2, 6));
      expect(response.body.pagination).toEqual({
        page: 2,
        limit: 5,
        totalItems: 25,
        totalPages: 5,
        hasNextPage: true,
        hasPreviousPage: true
      });
    });

    test('accepts the largest allowed page size of 50', async () => {
      const response = await agent.get('/api/users').query({ limit: 50 });

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(25);
      expect(response.body.pagination.totalPages).toBe(1);
      expect(response.body.pagination.hasNextPage).toBe(false);
    });

    test('returns 200 with an empty list when the page is past the last page', async () => {
      const response = await agent.get('/api/users').query({ page: 99 });

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual([]);
      expect(response.body.pagination.totalItems).toBe(25);
      expect(response.body.pagination.totalPages).toBe(3);
    });

    test('sorts by email in descending order when asked', async () => {
      const response = await agent.get('/api/users').query({ sort: 'email', order: 'desc' });

      expect(response.status).toBe(200);
      expect(usernamesOf(response).slice(0, 3)).toEqual(['grace', 'customer20', 'customer19']);
      expect(response.body.query.sort).toBe('email');
      expect(response.body.query.order).toBe('desc');
    });

    test('sorts by display name in descending order when asked', async () => {
      const response = await agent.get('/api/users').query({ sort: 'display_name', order: 'desc' });

      expect(usernamesOf(response).slice(0, 2)).toEqual(['grace', 'customer20']);
    });
  });

  describe('role filter', () => {
    test('returns only administrators when role is admin', async () => {
      const response = await agent.get('/api/users').query({ role: 'admin' });

      expect(response.status).toBe(200);
      expect(usernamesOf(response)).toEqual(['admin01', 'admin02', 'admin03']);
      expect(response.body.data.every((user) => user.role === 'admin')).toBe(true);
      expect(response.body.query.role).toBe('admin');
      expect(response.body.pagination).toEqual({
        page: 1,
        limit: 10,
        totalItems: 3,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false
      });
    });

    test('returns only customers when role is customer, and counts only customers', async () => {
      const response = await agent.get('/api/users').query({ role: 'customer' });

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(10);
      expect(response.body.data.every((user) => user.role === 'customer')).toBe(true);
      expect(response.body.pagination.totalItems).toBe(22);
      expect(response.body.pagination.totalPages).toBe(3);
    });

    test('pages through the filtered users', async () => {
      const response = await agent.get('/api/users').query({ role: 'customer', page: 3 });

      expect(usernamesOf(response)).toEqual(['customer20', 'grace']);
      expect(response.body.pagination.hasNextPage).toBe(false);
      expect(response.body.pagination.hasPreviousPage).toBe(true);
    });
  });

  describe('keyword search', () => {
    test('finds a user by part of the display name, ignoring capital letters', async () => {
      const response = await agent.get('/api/users').query({ q: 'lovelace' });

      expect(response.status).toBe(200);
      expect(usernamesOf(response)).toEqual(['ada']);
      expect(response.body.query.q).toBe('lovelace');
    });

    test('finds a user by username, ignoring capital letters', async () => {
      const response = await agent.get('/api/users').query({ q: 'GRACE' });

      expect(usernamesOf(response)).toEqual(['grace']);
    });

    test('finds a user by part of the email address', async () => {
      const response = await agent.get('/api/users').query({ q: 'navy' });

      expect(usernamesOf(response)).toEqual(['grace']);
    });

    test('finds users whose username or email contains the text', async () => {
      const response = await agent.get('/api/users').query({ q: 'customer1' });

      expect(usernamesOf(response)).toEqual(customerUsernames(10, 19));
      expect(response.body.pagination.totalItems).toBe(10);
    });

    test('ignores spaces around the search text', async () => {
      const response = await agent.get('/api/users').query({ q: '  grace  ' });

      expect(usernamesOf(response)).toEqual(['grace']);
      expect(response.body.query.q).toBe('grace');
    });

    test('counts only the matching users in the pagination metadata', async () => {
      const firstPage = await agent.get('/api/users').query({ q: 'customer', limit: 5 });
      const lastPage = await agent.get('/api/users').query({ q: 'customer', limit: 5, page: 4 });

      expect(usernamesOf(firstPage)).toEqual(customerUsernames(1, 5));
      expect(firstPage.body.pagination).toEqual({
        page: 1,
        limit: 5,
        totalItems: 20,
        totalPages: 4,
        hasNextPage: true,
        hasPreviousPage: false
      });
      expect(usernamesOf(lastPage)).toEqual(customerUsernames(16, 20));
      expect(lastPage.body.pagination.hasNextPage).toBe(false);
    });

    test('combines the search with the role filter', async () => {
      const response = await agent.get('/api/users').query({ q: 'admin', role: 'admin' });

      expect(usernamesOf(response)).toEqual(['admin01', 'admin02', 'admin03']);
      expect(response.body.query).toEqual({ q: 'admin', role: 'admin', sort: 'username', order: 'asc' });
    });

    test('searches for special characters as plain text, not as a pattern', async () => {
      const wildcardSearch = await agent.get('/api/users').query({ q: 'customer.*' });
      const dotSearch = await agent.get('/api/users').query({ q: 'analytical.example' });

      expect(wildcardSearch.status).toBe(200);
      expect(wildcardSearch.body.data).toEqual([]);
      expect(usernamesOf(dotSearch)).toEqual(['ada']);
    });
  });

  describe('requests that match no users', () => {
    test('returns 200 with an empty list and zero totals when the keyword matches nobody', async () => {
      const response = await agent.get('/api/users').query({ q: 'zzzzzz' });

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual([]);
      expect(response.body.query.q).toBe('zzzzzz');
      expect(response.body.pagination).toEqual({
        page: 1,
        limit: 10,
        totalItems: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false
      });
    });

    test('returns 200 with an empty list when the keyword matches only users with another role', async () => {
      const response = await agent.get('/api/users').query({ q: 'admin', role: 'customer' });

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual([]);
      expect(response.body.pagination.totalItems).toBe(0);
    });
  });

  describe('invalid query parameters', () => {
    const invalidRequests = [
      { description: 'page is not a number', query: 'page=abc', field: 'page' },
      { description: 'page is 0', query: 'page=0', field: 'page' },
      { description: 'page is negative', query: 'page=-1', field: 'page' },
      { description: 'limit is 0', query: 'limit=0', field: 'limit' },
      { description: 'limit is above the maximum of 50', query: 'limit=51', field: 'limit' },
      { description: 'limit is not a number', query: 'limit=abc', field: 'limit' },
      { description: 'sort is a field that is not allowed', query: 'sort=password', field: 'sort' },
      { description: 'sort asks for the password hash', query: 'sort=passwordHash', field: 'sort' },
      { description: 'order is not asc or desc', query: 'order=up', field: 'order' },
      { description: 'role is not supported', query: 'role=superuser', field: 'role' },
      { description: 'role has the wrong capital letters', query: 'role=ADMIN', field: 'role' },
      { description: 'q is empty', query: 'q=', field: 'q' },
      { description: 'q is only spaces', query: 'q=%20%20%20', field: 'q' },
      { description: 'q is repeated', query: 'q=a&q=b', field: 'q' },
      { description: 'q is longer than 100 characters', query: `q=${'a'.repeat(101)}`, field: 'q' }
    ];

    for (const { description, query, field } of invalidRequests) {
      test(`returns 400 listing ${field} when ${description}`, async () => {
        const response = await agent.get(`/api/users?${query}`);

        expect(response.status).toBe(400);
        expect(response.body.error).toBe('Invalid query parameters');
        expect(response.body.errors.map((item) => item.field)).toContain(field);
        expect(response.body).not.toHaveProperty('data');
      });
    }

    test('lists every invalid parameter at once', async () => {
      const response = await agent.get('/api/users?page=0&limit=0&sort=x&order=y&q=&role=x');

      expect(response.status).toBe(400);
      expect(response.body.errors.map((item) => item.field)).toEqual(['page', 'limit', 'sort', 'order', 'q', 'role']);
    });
  });

  describe('access', () => {
    test('returns 401 for a search when nobody is signed in', async () => {
      const response = await request(app).get('/api/users').query({ q: 'ada' });

      expect(response.status).toBe(401);
    });

    test('returns 403 for a search when a standard user is signed in', async () => {
      const customerAgent = await loginAs((await createTestUsers([
        { username: 'visitor', display_name: 'Visitor', email: 'visitor@example.com', role: 'customer' }
      ]))[0]);

      const response = await customerAgent.get('/api/users').query({ q: 'ada', role: 'customer' });

      expect(response.status).toBe(403);
      expect(response.body).not.toHaveProperty('data');
    });
  });
});

describe('GET /api/users sorting', () => {
  test('sorts usernames without caring about capital letters', async () => {
    const users = await createTestUsers([
      { username: 'moderator', display_name: 'Moderator', email: 'moderator@example.com', role: 'admin' },
      { username: 'Zed', display_name: 'Zed', email: 'zed@example.com', role: 'customer' },
      { username: 'adam', display_name: 'Adam', email: 'adam@example.com', role: 'customer' },
      { username: 'Bob', display_name: 'Bob', email: 'bob@example.com', role: 'customer' }
    ]);
    const agent = await loginAs(users[0]);

    const response = await agent.get('/api/users');

    expect(response.body.data.map((user) => user.username)).toEqual(['adam', 'Bob', 'moderator', 'Zed']);
  });
});
