import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('Trip and Station Relationships', () => {
    test('returns a trip with its correct origin and destination station IDs', async () => {
        const response = await request(app).get('/api/trips/alpine-panorama');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 'alpine-panorama',
            startStation: 'nagoya',
            endStation: 'toyama'
        });
    });

    test('returns the correct origin station for a trip', async () => {
        const tripResponse = await request(app).get('/api/trips/alpine-panorama');

        const stationResponse = await request(app).get(
            `/api/stations/${tripResponse.body.startStation}`
        );

        expect(stationResponse.status).toBe(200);
        expect(stationResponse.body).toMatchObject({
            id: 'nagoya',
            name: 'Nagoya Station',
            prefecture: 'Aichi'
        });
    });

    test('returns the correct destination station for a trip', async () => {
        const tripResponse = await request(app).get('/api/trips/alpine-panorama');

        const stationResponse = await request(app).get(
            `/api/stations/${tripResponse.body.endStation}`
        );

        expect(stationResponse.status).toBe(200);
        expect(stationResponse.body).toMatchObject({
            id: 'toyama',
            name: 'Toyama Station',
            prefecture: 'Toyama'
        });
    });
});