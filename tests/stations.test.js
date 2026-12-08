
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('GET /api/stations', () => {
    test('returns a successful JSON response', async () => {
        const response = await request(app).get('/api/stations');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toBeInstanceOf(Array);
    });

    test('returns the seeded stations', async () => {
        const response = await request(app).get('/api/stations');

        expect(response.status).toBe(200);
        expect(response.body).toHaveLength(12);

        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 'nagoya',
                    name: 'Nagoya Station',
                    prefecture: 'Aichi',
                    region: 'central'
                })
            ])
        );
    });
});

describe('GET /api/stations/:id', () => {
    test('returns one station by ID', async () => {
        const response = await request(app).get('/api/stations/nagoya');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 'nagoya',
            name: 'Nagoya Station',
            prefecture: 'Aichi',
            region: 'central'
        });
    });

    test('returns 404 when the station does not exist', async () => {
        const response = await request(app).get('/api/stations/nonexistent-station');

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            error: 'Station nonexistent-station not found'
        });
    });
});
