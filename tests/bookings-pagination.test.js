// W06 Feature Set 3, task 3: pagination and filter tests for GET /api/bookings.
import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { signInAdmin, signInYuki, passenger, bookingFor, insertBookings } from './helpers/bookings.js';

const CLASSES = ['standard', 'premium', 'first'];

// 25 bookings, one per day from Nov 1 to Nov 25, 2026 (JRB01 is the oldest, JRB25 the newest).
// - ticket class rotates standard, premium, first: 9 standard, 8 premium, 8 first
// - they use the seeded schedules 1 (alpine-panorama) and 3 (coastal-breeze)
// - Yuki is the passenger on every 5th booking: JRB01, JRB06, JRB11, JRB16, JRB21
const makeBookings = async () => {
    const bookings = [];
    for (let index = 0; index < 25; index += 1) {
        const day = String(index + 1).padStart(2, '0');
        const isYuki = index % 5 === 0;
        bookings.push(await bookingFor({
            id: `JRB${day}`,
            scheduleId: index % 2 === 0 ? 1 : 3,
            createdAt: `2026-11-${day}T10:00:00.000Z`,
            ticketClass: CLASSES[index % 3],
            passengers: [isYuki
                ? passenger('Yuki', 'Tanaka', 'yuki@example.com')
                : passenger('James', 'Smith', 'james@example.com')]
        }));
    }
    return bookings;
};

const ids = (response) => response.body.data.map((booking) => booking.id);
const range = (from, to) => {
    const step = from <= to ? 1 : -1;
    const list = [];
    for (let n = from; step > 0 ? n <= to : n >= to; n += step) {
        list.push(`JRB${String(n).padStart(2, '0')}`);
    }
    return list;
};

beforeEach(async () => {
    await insertBookings(await makeBookings());
});

describe('GET /api/bookings pagination', () => {
    test('the first page has 10 bookings, newest first, and the right metadata', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(ids(response)).toEqual(range(25, 16));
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

    test('a middle page has both a next and a previous page', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?page=2');

        expect(ids(response)).toEqual(range(15, 6));
        expect(response.body.pagination).toMatchObject({ page: 2, hasNextPage: true, hasPreviousPage: true });
    });

    test('the last page has fewer bookings than the limit', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?page=3');

        expect(ids(response)).toEqual(range(5, 1));
        expect(response.body.pagination).toMatchObject({ page: 3, totalItems: 25, hasNextPage: false, hasPreviousPage: true });
    });

    test('walking through all pages returns every booking once, in order', async () => {
        const admin = await signInAdmin();
        const all = [];
        for (const page of [1, 2, 3]) {
            all.push(...ids(await admin.get(`/api/bookings?page=${page}`)));
        }

        expect(all).toEqual(range(25, 1));
    });

    test('a custom limit changes the page size and the number of pages', async () => {
        const admin = await signInAdmin();
        const first = await admin.get('/api/bookings?limit=7');
        const last = await admin.get('/api/bookings?limit=7&page=4');

        expect(first.body.data).toHaveLength(7);
        expect(first.body.pagination).toMatchObject({ limit: 7, totalPages: 4 });
        expect(ids(last)).toEqual(range(4, 1));
    });

    test('order=asc returns the oldest bookings first', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?order=asc&limit=3');

        expect(ids(response)).toEqual(['JRB01', 'JRB02', 'JRB03']);
        expect(response.body.query.order).toBe('asc');
    });

    test('sort=id sorts by the confirmation code', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?sort=id&order=desc&limit=2');

        expect(ids(response)).toEqual(['JRB25', 'JRB24']);
        expect(response.body.query).toEqual({ sort: 'id', order: 'desc' });
    });

    test('a page after the last page returns 200 with an empty list', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?page=4');

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
        expect(response.body.pagination).toMatchObject({ page: 4, totalItems: 25, totalPages: 3, hasNextPage: false });
    });

    test('a customer\'s pages only count their own bookings', async () => {
        const yuki = await signInYuki();
        const response = await yuki.get('/api/bookings?limit=2&page=3');

        expect(ids(response)).toEqual(['JRB01']);
        expect(response.body.pagination).toMatchObject({ totalItems: 5, totalPages: 3, hasNextPage: false });
    });

    test.each([
        ['page=abc', 'page'],
        ['page=0', 'page'],
        ['page=1.5', 'page'],
        ['limit=0', 'limit'],
        ['limit=51', 'limit'],
        ['sort=passengers.email', 'sort'],
        ['order=up', 'order']
    ])('returns 400 for %s', async (queryString, field) => {
        const admin = await signInAdmin();
        const response = await admin.get(`/api/bookings?${queryString}`);

        expect(response.status).toBe(400);
        expect(response.body.errors.map((e) => e.field)).toContain(field);
    });
});

describe('GET /api/bookings filters', () => {
    test('ticketClass returns only that class, and the metadata counts only matches', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?ticketClass=premium');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(8);
        response.body.data.forEach((booking) => expect(booking.ticketClass).toBe('premium'));
        expect(response.body.query).toEqual({ ticketClass: 'premium', sort: 'createdAt', order: 'desc' });
        expect(response.body.pagination).toMatchObject({ totalItems: 8, totalPages: 1 });
    });

    test('filtered results are split into pages too', async () => {
        const admin = await signInAdmin();
        // 9 standard bookings, 5 per page: page 2 has the last 4.
        const response = await admin.get('/api/bookings?ticketClass=standard&limit=5&page=2');

        expect(ids(response)).toEqual(['JRB10', 'JRB07', 'JRB04', 'JRB01']);
        expect(response.body.pagination).toEqual({
            page: 2,
            limit: 5,
            totalItems: 9,
            totalPages: 2,
            hasNextPage: false,
            hasPreviousPage: true
        });
    });

    test('the booking date range includes the first and the last day', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?createdAfter=2026-11-10&createdBefore=2026-11-19');

        expect(ids(response)).toEqual(range(19, 10));
        expect(response.body.query).toMatchObject({ createdAfter: '2026-11-10', createdBefore: '2026-11-19' });
        expect(response.body.pagination.totalItems).toBe(10);
    });

    test('ticket class and date range work together', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?ticketClass=first&createdAfter=2026-11-10&createdBefore=2026-11-20');

        expect(ids(response)).toEqual(['JRB18', 'JRB15', 'JRB12']);
        expect(response.body.pagination.totalItems).toBe(3);
    });

    test('no matching bookings returns 200 with an empty list and zero totals', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?ticketClass=first&createdAfter=2026-12-01');

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
        expect(response.body.query).toMatchObject({ ticketClass: 'first', createdAfter: '2026-12-01' });
        expect(response.body.pagination).toMatchObject({ totalItems: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false });
    });

    test('a customer using a filter still sees only their own bookings', async () => {
        const yuki = await signInYuki();
        const response = await yuki.get('/api/bookings?ticketClass=first');

        expect(ids(response)).toEqual(['JRB21', 'JRB06']);
        expect(response.body.pagination.totalItems).toBe(2);
    });

    test('empty filter values mean no filter', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings?ticketClass=&createdAfter=&createdBefore=');

        expect(response.status).toBe(200);
        expect(response.body.pagination.totalItems).toBe(25);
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
        const admin = await signInAdmin();
        const response = await admin.get(`/api/bookings?${queryString}`);

        expect(response.status).toBe(400);
        expect(response.body.errors.map((e) => e.field)).toContain(field);
    });

    test('returns 401 when the user is not signed in, even with valid filters', async () => {
        const response = await request(app).get('/api/bookings?ticketClass=premium&page=1');

        expect(response.status).toBe(401);
    });
});
