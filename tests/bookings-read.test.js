// W06 Feature Set 3, task 1: read tests for the booking API.
import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import {
    signInAdmin,
    signInYuki,
    signInJames,
    signIn,
    passenger,
    bookingFor,
    insertBookings
} from './helpers/bookings.js';

// Three bookings for seeded schedules:
// - JRYUKI01: Yuki only (her email is saved with capital letters)
// - JRSHARED: James and Yuki travel together (Yuki is the second passenger)
// - JRJAMES1: James only
beforeEach(async () => {
    await insertBookings([
        await bookingFor({
            id: 'JRYUKI01',
            scheduleId: 1,
            createdAt: '2026-11-10T09:00:00.000Z',
            ticketClass: 'standard',
            passengers: [passenger('Yuki', 'Tanaka', 'Yuki@Example.com')]
        }),
        await bookingFor({
            id: 'JRSHARED',
            scheduleId: 3,
            createdAt: '2026-11-12T09:00:00.000Z',
            ticketClass: 'premium',
            selectedDay: 'friday',
            passengers: [passenger('James', 'Smith', 'james@example.com'), passenger('Yuki', 'Tanaka', 'yuki@example.com')]
        }),
        await bookingFor({
            id: 'JRJAMES1',
            scheduleId: 3,
            createdAt: '2026-11-14T09:00:00.000Z',
            ticketClass: 'first',
            passengers: [passenger('James', 'Smith', 'james@example.com')]
        })
    ]);
});

describe('GET /api/bookings (read the list)', () => {
    test('returns 401 with a JSON message when the user is not signed in', async () => {
        const response = await request(app).get('/api/bookings');

        expect(response.status).toBe(401);
        expect(response.body).toEqual({ message: 'Authentication required' });
    });

    test('an admin gets every booking, newest first, without the MongoDB _id', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.data.map((b) => b.id)).toEqual(['JRJAMES1', 'JRSHARED', 'JRYUKI01']);
        expect(response.body.pagination.totalItems).toBe(3);
        response.body.data.forEach((booking) => expect(booking).not.toHaveProperty('_id'));
    });

    test('each booking has the important fields and points to a seeded trip', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings');
        const shared = response.body.data.find((b) => b.id === 'JRSHARED');

        expect(shared).toMatchObject({
            id: 'JRSHARED',
            scheduleId: '3',
            tripId: 'coastal-breeze',
            ticketClass: 'premium',
            selectedDay: 'friday',
            createdAt: '2026-11-12T09:00:00.000Z'
        });
        expect(shared.passengers).toHaveLength(2);
    });

    test('a customer only gets the bookings where their email is a passenger', async () => {
        const yuki = await signInYuki();
        const response = await yuki.get('/api/bookings');

        expect(response.status).toBe(200);
        // JRYUKI01 matches even with capital letters; JRSHARED matches the second passenger.
        expect(response.body.data.map((b) => b.id)).toEqual(['JRSHARED', 'JRYUKI01']);
        expect(response.body.pagination.totalItems).toBe(2);
    });

    test('a customer without bookings gets 200 with an empty list', async () => {
        const nobody = await signIn({ email: 'nobody@example.com', username: 'nobody' });
        const response = await nobody.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
        expect(response.body.pagination).toMatchObject({ totalItems: 0, totalPages: 0 });
    });
});

describe('GET /api/bookings/:id (read one booking)', () => {
    test('returns 401 when the user is not signed in', async () => {
        const response = await request(app).get('/api/bookings/JRYUKI01');

        expect(response.status).toBe(401);
    });

    test('an admin can read any booking', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings/JRJAMES1');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ id: 'JRJAMES1', tripId: 'coastal-breeze', ticketClass: 'first' });
        expect(response.body).not.toHaveProperty('_id');
    });

    test('a customer can read a booking where they are a passenger', async () => {
        const yuki = await signInYuki();
        const response = await yuki.get('/api/bookings/JRSHARED');

        expect(response.status).toBe(200);
        expect(response.body.id).toBe('JRSHARED');
        expect(response.body.passengers.map((p) => p.firstName)).toEqual(['James', 'Yuki']);
    });

    test('a customer gets 403 for a booking where they are not a passenger, with no booking data', async () => {
        const yuki = await signInYuki();
        const response = await yuki.get('/api/bookings/JRJAMES1');

        expect(response.status).toBe(403);
        expect(response.body).toEqual({ error: 'You can only see bookings where you are a passenger' });
    });

    test('returns 404 for a booking id that does not exist', async () => {
        const admin = await signInAdmin();
        const response = await admin.get('/api/bookings/JRNOTREAL');

        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: 'Booking not found' });
    });
});

describe('GET /api/users/me/bookings (dashboard summary)', () => {
    test('returns only the signed-in user\'s bookings, with the seeded trip name', async () => {
        const james = await signInJames();
        const response = await james.get('/api/users/me/bookings');

        expect(response.status).toBe(200);
        expect(response.body.map((b) => b.id)).toEqual(['JRJAMES1', 'JRSHARED']);
        expect(response.body[0]).toMatchObject({ tripName: 'Coastal Breeze Line', passengerCount: 1 });
    });

    test('does not send other passengers\' personal details', async () => {
        const yuki = await signInYuki();
        const response = await yuki.get('/api/users/me/bookings');
        const shared = response.body.find((b) => b.id === 'JRSHARED');

        expect(shared.passengerCount).toBe(2);
        expect(shared).not.toHaveProperty('passengers');
    });

    test('returns 401 when the user is not signed in', async () => {
        const response = await request(app).get('/api/users/me/bookings');

        expect(response.status).toBe(401);
    });
});
