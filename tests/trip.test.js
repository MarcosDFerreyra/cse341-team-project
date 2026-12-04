import { describe, expect, test, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import Trip from '../src/models/schemas/trips.js';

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
// this test is incomplete because the feature regarding 
// protecting the actions for trips was incomplete, so there is nothing to test
describe("POST /api/trips", () => {
    test.todo("admin can create a trip");
    test.todo("admin can update a trip");
    test.todo("admin can delete a trip");
})