import { describe, expect, test, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import Trip from '../src/models/schemas/trips.js';
import { User } from '../src/models/schemas/users.js';
import { Role } from '../src/models/schemas/roles.js';

beforeEach(async () => {
    await Trip.syncIndexes();
});

//reading test
describe('GET /api/trips', () => {
    // test the return of trips in json format
    test('returns a successful JSON response', async () => {
        const response = await request(app).get('/api/trips');
        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toHaveProperty('data');
        expect(response.body.data).toBeInstanceOf(Array);
    });
    // returns 6 trips and checks for a specific trip
    test('returns the trips from the starter data', async () => {
        const response = await request(app).get('/api/trips');
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(6);
        expect(response.body.data).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 'alpine-panorama',
                    name: 'Alpine Panorama Express'
                })
            ])
        );
    });
    // add a trip and check that it was successfully inserted
    test('returns a trip added to the test database', async () => {
        await getDb().collection('trips').insertOne({
            id: 'test-trips-express',
            name: 'Test trip Express'
        });
        const response = await request(app).get('/api/trips');
        expect(response.status).toBe(200);
        expect(response.body.data).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 'test-trips-express',
                    name: 'Test trip Express'
                })
            ])
        );
    });
    // returns a specific trip
    test("returns a trip with a specific id", async () => {
        const response = await request(app).get('/api/trips/alpine-panorama');
        expect(response.status).toBe(200);
        expect(response.body).toEqual(
            expect.objectContaining({
                id: 'alpine-panorama',
                name: 'Alpine Panorama Express'
            })
        )
    })
    // returns a 404
    test("returns a 404 status for invalid/missing id", async () => {
        const response = await request(app).get('/api/trips/abcd');
        expect(response.status).toBe(404);
    })

    //pagination and search test

    test("returns page 1, default limit (10) and 6 trips", async () => {
        const response = await request(app).get('/api/trips?page=1');
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(6);
        expect(response.body.data).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 'alpine-panorama',
                    name: 'Alpine Panorama Express'
                })
            ])
        );
        expect(response.body.pagination).toEqual(
            expect.objectContaining({
                page: 1,
                limit: 10,
                totalTrips: 6,
                totalPages: 1
            })
        );
    })
    test("returns page 2 with limit 2 season Autumn ", async () => {
        const response = await request(app).get('/api/trips?page=2&limit=2&season=autumn');
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.data.every(t => t.bestSeason === 'autumn')).toBe(true);
        expect(response.body.pagination).toEqual(
            expect.objectContaining({
                page: 2,
                limit: 2,
                totalTrips: 3,
                totalPages: 2
            })
        );
    })
    test("returns page 1 with limit 1 region Central", async () => {
        const response = await request(app).get('/api/trips?page=1&limit=1&region=central');
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.data.every(t => t.region === 'central')).toBe(true);
        expect(response.body.pagination).toEqual(
            expect.objectContaining({
                page: 1,
                limit: 1,
                totalTrips: 2,
                totalPages: 2
            })
        );
    })
    test("returns 2 trips with the search gorge", async () => {
        const response = await request(app).get('/api/trips?q=gorge');
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);
        expect(response.body.pagination).toEqual(
            expect.objectContaining({
                page: 1,
                limit: 10,
                totalTrips: 2,
                totalPages: 1
            })
        );
    })
    test("error limit more than 50", async () => {
        const response = await request(app).get('/api/trips?page=1&limit=51');
        expect(response.status).toBe(400);
    })
    test("doesn't return anything. ", async () => {
        const response = await request(app).get('/api/trips?region=central&season=summer');
        expect(response.body.data).toHaveLength(0);
        expect(response.body.pagination.totalTrips).toBe(0);
    })
    
}); 

//writing test
// Create, update and delete need a signed-in admin, so the tests sign in
// through the real /register and /login routes (same helper as bookings.test.js).
const PASSWORD = 'test-password-123';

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

const signInAdmin = () => signIn({ email: 'admin@example.com', username: 'admin1', role: 'admin' });

describe('Write operations for /api/trips', () => {
    test('a customer cannot change trips (403)', async () => {
        const customer = await signIn({ email: 'yuki@example.com', username: 'yuki' });
        const response = await customer.delete('/api/trips/alpine-panorama');

        expect(response.status).toBe(403);
        expect(await getDb().collection('trips').findOne({ id: 'alpine-panorama' })).not.toBeNull();
    });

    test('an admin can create a trip', async () => {
        const admin = await signInAdmin();
        const response = await admin.post('/api/trips').send({
            id: 'kyoto-lakeside',
            name: 'Kyoto Lakeside Express',
            description: 'A short ride along the lake.',
            region: 'kansai',
            startStation: 'osaka',
            endStation: 'arashiyama',
            duration: '1.5 hours',
            distance: 45,
            bestSeason: 'spring',
            operatingMonths: [3, 4, 5]
        });

        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({ id: 'kyoto-lakeside', name: 'Kyoto Lakeside Express' });

        const saved = await getDb().collection('trips').findOne({ id: 'kyoto-lakeside' });
        expect(saved.name).toBe('Kyoto Lakeside Express');
    });

    test('an admin can update a trip', async () => {
        const admin = await signInAdmin();
        const response = await admin.put('/api/trips/alpine-panorama').send({ name: 'Alpine Panorama Deluxe' });

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ id: 'alpine-panorama', name: 'Alpine Panorama Deluxe' });

        const saved = await getDb().collection('trips').findOne({ id: 'alpine-panorama' });
        expect(saved.name).toBe('Alpine Panorama Deluxe');
    });

    test('an admin can delete a trip', async () => {
        const admin = await signInAdmin();
        const response = await admin.delete('/api/trips/alpine-panorama');

        expect(response.status).toBe(204);
        expect(await getDb().collection('trips').findOne({ id: 'alpine-panorama' })).toBeNull();
    });
});

