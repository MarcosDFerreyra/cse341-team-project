import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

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
    test("returns a trip with an especific id", async () => {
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
});
