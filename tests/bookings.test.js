import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { User } from '../src/models/schemas/users.js';
import { Role } from '../src/models/schemas/roles.js';

const PASSWORD = 'test-password-123';

const sampleBookings = [
    {
        id: 'JRCUSTOMER1',
        createdAt: '2026-11-18T10:00:00.000Z',
        scheduleId: '1',
        tripId: 'alpine-panorama',
        ticketClass: 'standard',
        selectedDay: 'monday',
        // Capital letters on purpose: the email match must ignore case.
        passengers: [{ firstName: 'Yuki', lastName: 'Tanaka', email: 'Yuki@Example.com', phone: '+81 120-555-1234' }]
    },
    {
        id: 'JROTHER1',
        createdAt: '2026-11-19T10:00:00.000Z',
        scheduleId: '2',
        tripId: 'coastal-wonder',
        ticketClass: 'premium',
        selectedDay: 'friday',
        passengers: [{ firstName: 'James', lastName: 'Smith', email: 'james@example.com', phone: '+1 555-0100-1234' }]
    }
];

// Register a user through the real /register route, then log in with a
// supertest agent so the session cookie is kept between requests.
const signIn = async ({ email, username, role = 'customer' }) => {
    await request(app)
        .post('/register')
        .type('form')
        .send({ display_name: username, username, email, password: PASSWORD });

    if (role === 'admin') {
        const adminRole = await Role.findOne({ name: 'admin' });
        await User.updateOne({ email }, { role: adminRole._id });
    }

    const agent = request.agent(app);
    await agent.post('/login').type('form').send({ email, password: PASSWORD });
    return agent;
};

beforeEach(async () => {
    await User.deleteMany({});
    await getDb().collection('confirmations').insertMany(sampleBookings.map((b) => ({ ...b })));
});

describe('GET /api/bookings', () => {
    test('returns 401 when the user is not signed in', async () => {
        const response = await request(app).get('/api/bookings');
        expect(response.status).toBe(401);
    });

    test('an admin gets every booking without _id', async () => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.data.map((b) => b.id).sort()).toEqual(['JRCUSTOMER1', 'JROTHER1']);
        expect(response.body.data[0]).not.toHaveProperty('_id');
    });

    test('a customer gets only bookings where their email is a passenger', async () => {
        const customer = await signIn({ email: 'yuki@example.com', username: 'yuki' });
        const response = await customer.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].id).toBe('JRCUSTOMER1');
        expect(response.body.pagination.totalItems).toBe(1);
    });
});

// 23 extra bookings for the admin (25 in total with the sample bookings),
// one per day in October, so they are all older than the sample bookings.
const addManyBookings = async () => {
    const extra = Array.from({ length: 23 }, (_, index) => {
        const number = String(index + 1).padStart(2, '0');
        return {
            id: `JRPAGE${number}`,
            createdAt: `2026-10-${number}T09:00:00.000Z`,
            scheduleId: '1',
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'monday',
            passengers: [{ firstName: 'Page', lastName: 'Test', email: `page${number}@example.com`, phone: '' }]
        };
    });
    await getDb().collection('confirmations').insertMany(extra);
};

describe('GET /api/bookings pagination', () => {
    test('returns the first 10 bookings, newest first, with metadata', async () => {
        await addManyBookings();
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(10);
        expect(response.body.data[0].id).toBe('JROTHER1'); // Nov 19 is the newest date
        expect(response.body.query).toEqual({ sort: 'createdAt', order: 'desc' });
        expect(response.body.pagination).toEqual({
            page: 1,
            limit: 10,
            totalItems: 25,
            totalPages: 3,
            hasNextPage: true,
            hasPreviousPage: false
        });
    });

    test('the last page has the remaining bookings', async () => {
        await addManyBookings();
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get('/api/bookings?page=3');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(5);
        expect(response.body.data.at(-1).id).toBe('JRPAGE01'); // oldest booking is last
        expect(response.body.pagination).toMatchObject({ page: 3, hasNextPage: false, hasPreviousPage: true });
    });

    test('pages do not repeat or skip bookings', async () => {
        await addManyBookings();
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const ids = [];
        for (const page of [1, 2, 3]) {
            const response = await admin.get(`/api/bookings?page=${page}&limit=10`);
            ids.push(...response.body.data.map((b) => b.id));
        }

        expect(ids).toHaveLength(25);
        expect(new Set(ids).size).toBe(25);
    });

    test('limit and order=asc change the page size and the order', async () => {
        await addManyBookings();
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get('/api/bookings?limit=5&order=asc');

        expect(response.status).toBe(200);
        expect(response.body.data.map((b) => b.id)).toEqual(['JRPAGE01', 'JRPAGE02', 'JRPAGE03', 'JRPAGE04', 'JRPAGE05']);
        expect(response.body.pagination).toMatchObject({ limit: 5, totalPages: 5 });
    });

    test('a page after the last page returns 200 with an empty list', async () => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get('/api/bookings?page=9');

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
        expect(response.body.pagination).toMatchObject({ page: 9, totalItems: 2, totalPages: 1 });
    });

    test.each([
        ['page=abc', 'page'],
        ['page=0', 'page'],
        ['page=1.5', 'page'],
        ['limit=0', 'limit'],
        ['limit=51', 'limit'],
        ['limit=-5', 'limit'],
        ['sort=passengers.email', 'sort'],
        ['order=up', 'order']
    ])('returns 400 for %s', async (queryString, field) => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get(`/api/bookings?${queryString}`);

        expect(response.status).toBe(400);
        expect(response.body.errors.map((e) => e.field)).toContain(field);
    });
});

describe('GET /api/bookings filters', () => {
    test('filters by ticket class and shows the filter in the metadata', async () => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get('/api/bookings?ticketClass=premium');

        expect(response.status).toBe(200);
        expect(response.body.data.map((b) => b.id)).toEqual(['JROTHER1']);
        expect(response.body.query).toEqual({ ticketClass: 'premium', sort: 'createdAt', order: 'desc' });
        expect(response.body.pagination).toMatchObject({ totalItems: 1, totalPages: 1 });
    });

    test('the date range includes the first and the last day', async () => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get('/api/bookings?createdAfter=2026-11-18&createdBefore=2026-11-18');

        expect(response.status).toBe(200);
        expect(response.body.data.map((b) => b.id)).toEqual(['JRCUSTOMER1']);
        expect(response.body.query).toMatchObject({ createdAfter: '2026-11-18', createdBefore: '2026-11-18' });
    });

    test('filters work together with pagination', async () => {
        await addManyBookings();
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        // Oct 5 to Oct 14 = 10 standard bookings; 4 per page = 3 pages.
        const response = await admin.get(
            '/api/bookings?ticketClass=standard&createdAfter=2026-10-05&createdBefore=2026-10-14&limit=4&page=3'
        );

        expect(response.status).toBe(200);
        expect(response.body.data.map((b) => b.id)).toEqual(['JRPAGE06', 'JRPAGE05']);
        expect(response.body.pagination).toEqual({
            page: 3,
            limit: 4,
            totalItems: 10,
            totalPages: 3,
            hasNextPage: false,
            hasPreviousPage: true
        });
    });

    test('a customer still sees only their own bookings when using filters', async () => {
        const customer = await signIn({ email: 'yuki@example.com', username: 'yuki' });
        const response = await customer.get('/api/bookings?ticketClass=premium');

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
        expect(response.body.pagination).toMatchObject({ totalItems: 0, totalPages: 0 });
    });

    test('an empty filter value means no filter', async () => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get('/api/bookings?ticketClass=&createdAfter=');

        expect(response.status).toBe(200);
        expect(response.body.pagination.totalItems).toBe(2);
        expect(response.body.query).toEqual({ sort: 'createdAt', order: 'desc' });
    });

    test.each([
        ['ticketClass=gold', 'ticketClass'],
        ['createdAfter=yesterday', 'createdAfter'],
        ['createdAfter=2026-13-01', 'createdAfter'],
        ['createdBefore=2026-02-30', 'createdBefore'],
        ['createdBefore=20-11-2026', 'createdBefore'],
        ['createdAfter=2026-11-20&createdBefore=2026-11-01', 'createdAfter']
    ])('returns 400 for %s', async (queryString, field) => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get(`/api/bookings?${queryString}`);

        expect(response.status).toBe(400);
        expect(response.body.errors.map((e) => e.field)).toContain(field);
    });
});

describe('PUT /api/bookings/:id', () => {
    test('a customer can update their own booking', async () => {
        const customer = await signIn({ email: 'yuki@example.com', username: 'yuki' });
        const response = await customer
            .put('/api/bookings/JRCUSTOMER1')
            .send({ ticketClass: 'first', selectedDay: 'Saturday' });

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ id: 'JRCUSTOMER1', ticketClass: 'first', selectedDay: 'saturday' });
    });

    test('a customer gets 403 for a booking where they are not a passenger', async () => {
        const customer = await signIn({ email: 'yuki@example.com', username: 'yuki' });
        const response = await customer.put('/api/bookings/JROTHER1').send({ ticketClass: 'first' });

        expect(response.status).toBe(403);
        const unchanged = await getDb().collection('confirmations').findOne({ id: 'JROTHER1' });
        expect(unchanged.ticketClass).toBe('premium');
    });

    test('returns 400 for invalid data', async () => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin
            .put('/api/bookings/JROTHER1')
            .send({ ticketClass: 'gold', passengers: [{ firstName: '', lastName: 'Smith', email: 'not-an-email' }] });

        expect(response.status).toBe(400);
        expect(response.body.error).toBe('Invalid booking data');
        expect(response.body.details.length).toBeGreaterThanOrEqual(3);
    });

    test('returns 404 when the booking does not exist', async () => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.put('/api/bookings/JRNOPE').send({ ticketClass: 'first' });

        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: 'Booking not found' });
    });
});

describe('DELETE /api/bookings/:id', () => {
    test('a customer can delete their own booking', async () => {
        const customer = await signIn({ email: 'yuki@example.com', username: 'yuki' });
        const response = await customer.delete('/api/bookings/JRCUSTOMER1');

        expect(response.status).toBe(204);
        expect(await getDb().collection('confirmations').findOne({ id: 'JRCUSTOMER1' })).toBeNull();
    });

    test('a customer cannot delete another booking', async () => {
        const customer = await signIn({ email: 'yuki@example.com', username: 'yuki' });
        const response = await customer.delete('/api/bookings/JROTHER1');

        expect(response.status).toBe(403);
    });

    test('an admin can delete any booking', async () => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.delete('/api/bookings/JROTHER1');

        expect(response.status).toBe(204);
    });
});

describe('GET /admin/bookings page', () => {
    test('redirects to /login when signed out', async () => {
        const response = await request(app).get('/admin/bookings');

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/login');
    });

    test('renders the page for a signed-in user', async () => {
        const customer = await signIn({ email: 'yuki@example.com', username: 'yuki' });
        const response = await customer.get('/admin/bookings');

        expect(response.status).toBe(200);
        expect(response.text).toContain('Booking admin');
        expect(response.text).toContain('/js/booking-admin.js');
    });

    test('the admin dashboard links to the booking admin page', async () => {
        const admin = await signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
        const response = await admin.get('/admin');

        expect(response.status).toBe(200);
        expect(response.text).toContain('href="/admin/bookings"');
    });
});
