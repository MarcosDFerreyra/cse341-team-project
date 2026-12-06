// Booking admin page (EJS) tests. The API tests are in:
// bookings-read.test.js, bookings-write.test.js and bookings-pagination.test.js
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { signInAdmin, signInYuki } from './helpers/bookings.js';

describe('GET /admin/bookings page', () => {
    test('redirects to /login when signed out', async () => {
        const response = await request(app).get('/admin/bookings');

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/login');
    });

    test('renders the page for a signed-in user', async () => {
        const customer = await signInYuki();
        const response = await customer.get('/admin/bookings');

        expect(response.status).toBe(200);
        expect(response.text).toContain('Booking admin');
        expect(response.text).toContain('/js/booking-admin.js');
    });

    test('the admin dashboard links to the booking admin page', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/admin');

        expect(response.status).toBe(200);
        expect(response.text).toContain('href="/admin/bookings"');
    });
});
