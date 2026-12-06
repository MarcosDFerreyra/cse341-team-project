// Shared helpers for the booking API tests.
// tests/setup.js resets the temporary database before every test, so each
// test creates the users and bookings it needs with these helpers.
import request from 'supertest';
import app from '../../app.js';
import { getDb } from '../../src/db/connect.js';
import { User } from '../../src/models/schemas/users.js';
import { Role } from '../../src/models/schemas/roles.js';

export const PASSWORD = 'test-password-123';

/**
 * Registers a user through the real /register route, then logs in with a
 * Supertest agent. The agent keeps the session cookie between requests.
 * For an admin, the role is changed with the seeded "admin" role (found by name).
 */
export const signIn = async ({ email, username, role = 'customer' }) => {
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

export const signInAdmin = () => signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });
export const signInYuki = () => signIn({ email: 'yuki@example.com', username: 'yuki' });
export const signInJames = () => signIn({ email: 'james@example.com', username: 'james' });

/** Finds a seeded schedule by its stable id (from src/db/seeds/schedules.json). */
export const findSeededSchedule = async (scheduleId) => {
    return getDb().collection('schedules').findOne({ id: scheduleId });
};

/** A passenger object with the fields the booking form sends. */
export const passenger = (firstName, lastName, email) => ({
    firstName,
    lastName,
    email,
    phone: '+81 120-555-0000'
});

/**
 * Builds a booking for a seeded schedule, so tripId and scheduleId always
 * point to real seeded data.
 */
export const bookingFor = async ({ id, scheduleId = 1, createdAt, ticketClass = 'standard', selectedDay = 'monday', passengers }) => {
    const schedule = await findSeededSchedule(scheduleId);
    return {
        id,
        createdAt,
        scheduleId: String(schedule.id),
        tripId: schedule.tripId,
        ticketClass,
        selectedDay,
        passengers
    };
};

/** Saves bookings straight into the temporary database (the "confirmations" collection). */
export const insertBookings = async (bookings) => {
    await getDb().collection('confirmations').insertMany(bookings.map((booking) => ({ ...booking })));
};

/** Reads one booking straight from the temporary database. */
export const findSavedBooking = (id) => getDb().collection('confirmations').findOne({ id });
