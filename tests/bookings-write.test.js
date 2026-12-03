// W06 Feature Set 3, task 2: write tests for bookings (create, update, delete).
// Every write test reads the temporary database to prove the change really happened.
import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import {
    signInAdmin,
    signInYuki,
    signInJames,
    passenger,
    bookingFor,
    insertBookings,
    findSeededSchedule,
    findSavedBooking
} from './helpers/bookings.js';

// The same fields the booking form (src/views/trips/book.ejs) sends.
const bookingForm = (schedule, overrides = {}) => ({
    scheduleId: String(schedule.id),
    tripId: schedule.tripId,
    ticketClass: 'premium',
    selectedDay: 'tuesday',
    'passengers[0][firstName]': 'Yuki',
    'passengers[0][lastName]': 'Tanaka',
    'passengers[0][email]': 'yuki@example.com',
    'passengers[0][phone]': '+81 120-555-1234',
    ...overrides
});

// Sends the real booking form and returns the new confirmation code from the redirect.
const bookThroughForm = async (form) => {
    const response = await request(app).post('/trips/book').type('form').send(form);
    const id = response.headers.location?.split('/').pop();
    return { response, id };
};

describe('POST /trips/book (create a booking)', () => {
    test('creates a booking for a seeded schedule and redirects to its confirmation page', async () => {
        const schedule = await findSeededSchedule(1);
        const before = Date.now();
        const { response, id } = await bookThroughForm(bookingForm(schedule));

        expect(response.status).toBe(302);
        expect(response.headers.location).toMatch(/^\/trips\/confirmation\/JR[A-Z0-9]+$/);

        const saved = await findSavedBooking(id);
        expect(saved).toMatchObject({
            id,
            scheduleId: '1',
            tripId: 'alpine-panorama',
            ticketClass: 'premium',
            selectedDay: 'tuesday',
            passengers: [{ firstName: 'Yuki', lastName: 'Tanaka', email: 'yuki@example.com', phone: '+81 120-555-1234' }]
        });
        expect(new Date(saved.createdAt).getTime()).toBeGreaterThanOrEqual(before - 1000);
    });

    test('saves every passenger from the form', async () => {
        const schedule = await findSeededSchedule(3);
        const { id } = await bookThroughForm(bookingForm(schedule, {
            ticketClass: 'first',
            'passengers[1][firstName]': 'Hana',
            'passengers[1][lastName]': 'Ito',
            'passengers[1][email]': 'hana@example.com',
            'passengers[1][phone]': '+81 120-555-9876'
        }));

        const saved = await findSavedBooking(id);
        expect(saved.tripId).toBe('coastal-breeze');
        expect(saved.passengers.map((p) => p.email)).toEqual(['yuki@example.com', 'hana@example.com']);
    });

    test('two bookings get two different confirmation codes', async () => {
        const schedule = await findSeededSchedule(1);
        const first = await bookThroughForm(bookingForm(schedule));
        const second = await bookThroughForm(bookingForm(schedule));

        expect(first.id).not.toBe(second.id);
        expect(await findSavedBooking(first.id)).not.toBeNull();
        expect(await findSavedBooking(second.id)).not.toBeNull();
    });

    test('the confirmation page shows the new booking', async () => {
        const schedule = await findSeededSchedule(1);
        const { id } = await bookThroughForm(bookingForm(schedule));
        const page = await request(app).get(`/trips/confirmation/${id}`);

        expect(page.status).toBe(200);
        expect(page.text).toContain(id);
    });

    test('the passenger can see the new booking in the booking API', async () => {
        const schedule = await findSeededSchedule(1);
        const { id } = await bookThroughForm(bookingForm(schedule));
        const yuki = await signInYuki();
        const response = await yuki.get(`/api/bookings/${id}`);

        expect(response.status).toBe(200);
        expect(response.body.ticketClass).toBe('premium');
    });
});

// The update and delete tests save their bookings straight into the database,
// so they only test PUT and DELETE (they do not depend on the booking form).
beforeEach(async () => {
    await insertBookings([
        await bookingFor({
            id: 'JRYUKI01',
            scheduleId: 1,
            createdAt: '2026-11-10T09:00:00.000Z',
            ticketClass: 'standard',
            selectedDay: 'monday',
            passengers: [passenger('Yuki', 'Tanaka', 'yuki@example.com')]
        }),
        await bookingFor({
            id: 'JRJAMES1',
            scheduleId: 3,
            createdAt: '2026-11-12T09:00:00.000Z',
            ticketClass: 'premium',
            selectedDay: 'friday',
            passengers: [passenger('James', 'Smith', 'james@example.com')]
        })
    ]);
});

describe('PUT /api/bookings/:id (update a booking)', () => {
    test('a passenger can update their own booking, and the database changes', async () => {
        const yuki = await signInYuki();
        const response = await yuki.put('/api/bookings/JRYUKI01').send({ ticketClass: 'first', selectedDay: 'Saturday' });

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ id: 'JRYUKI01', ticketClass: 'first', selectedDay: 'saturday' });

        const saved = await findSavedBooking('JRYUKI01');
        expect(saved).toMatchObject({ ticketClass: 'first', selectedDay: 'saturday', tripId: 'alpine-panorama' });
    });

    test('a passenger can replace the passenger list', async () => {
        const yuki = await signInYuki();
        const response = await yuki.put('/api/bookings/JRYUKI01').send({
            passengers: [passenger('Yuki', 'Tanaka', 'YUKI@example.com'), passenger('Hana', 'Ito', 'hana@example.com')]
        });

        expect(response.status).toBe(200);
        const saved = await findSavedBooking('JRYUKI01');
        // Emails are saved in lowercase.
        expect(saved.passengers.map((p) => p.email)).toEqual(['yuki@example.com', 'hana@example.com']);
    });

    test('fields that users may not change (id, createdAt, tripId) are ignored', async () => {
        const yuki = await signInYuki();
        await yuki.put('/api/bookings/JRYUKI01').send({
            ticketClass: 'premium',
            id: 'HACKED',
            createdAt: '2000-01-01T00:00:00.000Z',
            tripId: 'romantic-gorge'
        });

        const saved = await findSavedBooking('JRYUKI01');
        expect(saved).toMatchObject({ id: 'JRYUKI01', createdAt: '2026-11-10T09:00:00.000Z', tripId: 'alpine-panorama', ticketClass: 'premium' });
        expect(await findSavedBooking('HACKED')).toBeNull();
    });

    test('a customer gets 403 for another person\'s booking, and the database does not change', async () => {
        const yuki = await signInYuki();
        const response = await yuki.put('/api/bookings/JRJAMES1').send({ ticketClass: 'first' });

        expect(response.status).toBe(403);
        expect((await findSavedBooking('JRJAMES1')).ticketClass).toBe('premium');
    });

    test('an admin can update any booking', async () => {
        const admin = await signInAdmin();
        const response = await admin.put('/api/bookings/JRJAMES1').send({ selectedDay: 'sunday' });

        expect(response.status).toBe(200);
        expect((await findSavedBooking('JRJAMES1')).selectedDay).toBe('sunday');
    });

    test('returns 400 with details for invalid data, and the database does not change', async () => {
        const admin = await signInAdmin();
        const response = await admin.put('/api/bookings/JRJAMES1').send({
            ticketClass: 'gold',
            passengers: [{ firstName: '', lastName: 'Smith', email: 'not-an-email' }]
        });

        expect(response.status).toBe(400);
        expect(response.body.error).toBe('Invalid booking data');
        expect(response.body.details.length).toBeGreaterThanOrEqual(3);
        expect(await findSavedBooking('JRJAMES1')).toMatchObject({ ticketClass: 'premium', passengers: [{ firstName: 'James' }] });
    });

    test('returns 401 when the user is not signed in, and the database does not change', async () => {
        const response = await request(app).put('/api/bookings/JRYUKI01').send({ ticketClass: 'first' });

        expect(response.status).toBe(401);
        expect((await findSavedBooking('JRYUKI01')).ticketClass).toBe('standard');
    });

    test('returns 404 when the booking does not exist', async () => {
        const admin = await signInAdmin();
        const response = await admin.put('/api/bookings/JRNOTREAL').send({ ticketClass: 'first' });

        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: 'Booking not found' });
    });
});

describe('DELETE /api/bookings/:id (delete a booking)', () => {
    test('a passenger can delete their own booking, and it is removed from the database', async () => {
        const yuki = await signInYuki();
        const response = await yuki.delete('/api/bookings/JRYUKI01');

        expect(response.status).toBe(204);
        expect(response.text).toBe('');
        expect(await findSavedBooking('JRYUKI01')).toBeNull();
    });

    test('a customer gets 403 for another person\'s booking, and it stays in the database', async () => {
        const yuki = await signInYuki();
        const response = await yuki.delete('/api/bookings/JRJAMES1');

        expect(response.status).toBe(403);
        expect(await findSavedBooking('JRJAMES1')).not.toBeNull();
    });

    test('an admin can delete any booking, and only that booking is removed', async () => {
        const admin = await signInAdmin();
        const response = await admin.delete('/api/bookings/JRJAMES1');

        expect(response.status).toBe(204);
        expect(await findSavedBooking('JRJAMES1')).toBeNull();
        expect(await findSavedBooking('JRYUKI01')).not.toBeNull();
    });

    test('returns 401 when the user is not signed in, and the booking stays', async () => {
        const response = await request(app).delete('/api/bookings/JRYUKI01');

        expect(response.status).toBe(401);
        expect(await findSavedBooking('JRYUKI01')).not.toBeNull();
    });

    test('returns 404 when the booking does not exist', async () => {
        const james = await signInJames();
        const response = await james.delete('/api/bookings/JRNOTREAL');

        expect(response.status).toBe(404);
    });
});
