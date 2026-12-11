import {
    getTripById,
    getPaginationsTrips,
    createTrip,
    updateTripById,
    deleteTripById
} from '../models/trips.js';
import { findMissingStationIds } from '../models/stations.js';
import { getSchedulesByTripId, getSchedulesByIds, assignSchedulesToTrip } from '../models/schedules.js';
import { getDb } from '../db/connect.js';


const getTripByIdApi = async (req, res) => {
    const id = req.params.id;
    const trip = await getTripById(id);
    try {
        if (!trip) {
            return res.status(404).json({ error: `Trip ${id} not found` });
        }
        return res.status(200).json(trip);
    }
    catch (error) {
        console.log(`GET/trips/${id} failed`);
        return res.status(500).json({ error: "Internal Server error", message: error.message });
    }
}


const tripDetails = async (req, res) => {
    const { tripId } = req.params;
    const details = await getTripById(tripId);
    if (!details) {
        return res.status(404).render('errors/404', { title: 'Page Not Found' });
    }

    return res.render('trips/details', {
        title: 'Trip Details',
        details
    });
};

const listTripsPage = async (req, res) => {
    const db = getDb();
    const [regions, seasons] = await Promise.all([
        db.collection('trips').distinct('region'),
        db.collection('trips').distinct('bestSeason')
    ]);

    return res.render('trips/list', {
        title: 'Scenic Train Trips',
        regions,
        seasons
    });
};

const allowedSortFields = ['name', 'region', 'distance', 'bestSeason'];

const parsePositiveInteger = (value, defaultValue) => {
    if (value === undefined) {
        return defaultValue;
    }

    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
        return null;
    }

    return parsed;
};

const paginationTripsHandler = async (req, res, next) => {
    try {

        const page = parsePositiveInteger(req.query.page, 1);
        const userLimit = parsePositiveInteger(req.query.limit, 10);

        if (!page || !userLimit || userLimit > 50) {
            return res.status(400).json({
                errors: [{ field: 'pagination', message: 'page and limit must be valid positive numbers. Maximum limit is 50.' }]
            });
        }
        const limit = userLimit;

        if (req.query.sort && !allowedSortFields.includes(req.query.sort)) {
            return res.status(400).json({
                errors: [{ field: 'sort', message: 'sort is not supported.' }]
            });
        }
        const sort = req.query.sort || 'name';
        const order = req.query.order === 'desc' ? -1 : 1;

        const { region, season, q} = req.query;
        const filter = {};

        if (season && season !== "all") {
            filter.bestSeason = season
        }
        if (region && region !== "all") {
            filter.region = region
        }
        if (q !== undefined) {
            if (typeof q !== 'string') {
                return res.status(400).json({
                    errors: [{ field: 'q', message: 'Search text must be a single string.' }]
                });
            }
            const searchText = req.query.q.trim();

            if (!searchText || searchText.length > 100) {
                return res.status(400).json({
                    errors: [{ field: 'q', message: 'Search text must be between 1 and 100 characters.' }]
                });
            }

            filter.$text = { $search: searchText };
        }


        const { trips, totalTrips } = await getPaginationsTrips({
            filter,
            page,
            limit,
            sort,
            order
        });
        return res.status(200).json({
            data: trips,
            query: q, 
            pagination: {
                page,
                limit,
                totalTrips,
                totalPages: Math.ceil(totalTrips / limit),
                nextPage: page * limit < totalTrips,
                previousPage: page > 1
            }
        });
    }
    catch (error) {
        return next(error);
    }
}

// ---------------------------------------------------------------------------
// Create, update and delete trips (admin only, see src/routes/api-routes.js)
// ---------------------------------------------------------------------------

// Trip ids are slugs: lowercase letters and numbers separated by single hyphens.
const TRIP_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_TEXT_LENGTH = 2000;
const MAX_HIGHLIGHTS = 20;

// Text fields every trip needs. The ones in LOWERCASE_FIELDS are saved in
// lowercase, because the trip list filters and station ids use lowercase values.
const REQUIRED_TEXT_FIELDS = ['name', 'description', 'region', 'startStation', 'endStation', 'duration', 'bestSeason'];
const LOWERCASE_FIELDS = ['region', 'bestSeason', 'startStation', 'endStation'];
const OPTIONAL_TEXT_FIELDS = ['imageUrl', 'imageAlt'];

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Checks the body of a create (POST) or update (PUT) request and keeps only the
 * fields a trip can have. On create every required field must be present; on
 * update only the fields that were sent are checked.
 *
 * @param {object} body - The request body.
 * @param {object} options - { isNew: true for POST, tripId: the :id of a PUT }.
 * @returns {{ errors: string[], data: object }} The problems found and the clean data.
 */
const validateTripData = (body, { isNew, tripId }) => {
    const errors = [];
    const data = {};

    if (!isPlainObject(body)) {
        return { errors: ['The request body must be a JSON object'], data };
    }

    // id: required when creating, and it can never be changed.
    if (isNew) {
        if (typeof body.id !== 'string' || !TRIP_ID_PATTERN.test(body.id.trim()) || body.id.trim().length > 100) {
            errors.push('id is required and must use lowercase letters, numbers and hyphens, for example alpine-panorama');
        } else {
            data.id = body.id.trim();
        }
    } else if (body.id !== undefined && body.id !== tripId) {
        errors.push('id cannot be changed');
    }

    REQUIRED_TEXT_FIELDS.forEach((field) => {
        const value = body[field];
        if (value === undefined) {
            if (isNew) errors.push(`${field} is required`);
            return;
        }
        if (typeof value !== 'string' || value.trim() === '' || value.trim().length > MAX_TEXT_LENGTH) {
            errors.push(`${field} must be text between 1 and ${MAX_TEXT_LENGTH} characters`);
            return;
        }
        data[field] = LOWERCASE_FIELDS.includes(field) ? value.trim().toLowerCase() : value.trim();
    });

    OPTIONAL_TEXT_FIELDS.forEach((field) => {
        const value = body[field];
        if (value === undefined) return;
        if (typeof value !== 'string' || value.trim().length > MAX_TEXT_LENGTH) {
            errors.push(`${field} must be text of at most ${MAX_TEXT_LENGTH} characters`);
            return;
        }
        data[field] = value.trim();
    });

    if (body.distance === undefined) {
        if (isNew) errors.push('distance is required');
    } else {
        const distance = typeof body.distance === 'string' && body.distance.trim() !== ''
            ? Number(body.distance)
            : body.distance;
        if (typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0) {
            errors.push('distance must be a number of 0 or more');
        } else {
            data.distance = distance;
        }
    }

    if (body.operatingMonths === undefined) {
        if (isNew) errors.push('operatingMonths is required');
    } else if (
        !Array.isArray(body.operatingMonths) ||
        body.operatingMonths.length === 0 ||
        !body.operatingMonths.every((month) => Number.isInteger(month) && month >= 1 && month <= 12)
    ) {
        errors.push('operatingMonths must be a list of month numbers from 1 to 12, with at least one month');
    } else {
        data.operatingMonths = [...new Set(body.operatingMonths)].sort((a, b) => a - b);
    }

    if (body.highlights !== undefined) {
        if (
            !Array.isArray(body.highlights) ||
            body.highlights.length > MAX_HIGHLIGHTS ||
            !body.highlights.every((item) => typeof item === 'string')
        ) {
            errors.push(`highlights must be a list of at most ${MAX_HIGHLIGHTS} text values`);
        } else {
            data.highlights = body.highlights.map((item) => item.trim()).filter(Boolean);
        }
    }

    // scheduleIds: existing schedules to move to this trip.
    if (body.scheduleIds !== undefined) {
        if (
            !Array.isArray(body.scheduleIds) ||
            !body.scheduleIds.every((id) => Number.isInteger(id) && id >= 1)
        ) {
            errors.push('scheduleIds must be a list of schedule ids (whole numbers)');
        } else {
            data.scheduleIds = [...new Set(body.scheduleIds)];
        }
    }

    if (!isNew && errors.length === 0 && Object.keys(data).length === 0) {
        errors.push('Send at least one field to update');
    }

    return { errors, data };
};

/**
 * Checks the parts of the data that depend on the database: the stations must
 * exist and be different, and the schedules must exist. On update, the trip's
 * current schedules must stay in scheduleIds: a schedule always belongs to one
 * trip, so it can only be moved by selecting it on another trip.
 *
 * @param {object} data - The validated data.
 * @param {object|null} currentTrip - The trip being updated, or null on create.
 * @returns {Promise<string[]>} The problems found.
 */
const checkTripReferences = async (data, currentTrip) => {
    const errors = [];

    const sentStations = ['startStation', 'endStation']
        .filter((field) => data[field] !== undefined)
        .map((field) => data[field]);
    if (sentStations.length > 0) {
        const missing = await findMissingStationIds([...new Set(sentStations)]);
        missing.forEach((id) => errors.push(`Station ${id} does not exist`));
    }

    const startStation = data.startStation ?? currentTrip?.startStation;
    const endStation = data.endStation ?? currentTrip?.endStation;
    if (startStation && startStation === endStation) {
        errors.push('startStation and endStation must be different stations');
    }

    if (data.scheduleIds) {
        const found = await getSchedulesByIds(data.scheduleIds);
        const foundIds = new Set(found.map((item) => item.id));
        data.scheduleIds
            .filter((id) => !foundIds.has(id))
            .forEach((id) => errors.push(`Schedule ${id} does not exist`));

        if (currentTrip) {
            const current = (await getSchedulesByTripId(currentTrip.id)) ?? [];
            const removed = current.filter((item) => !data.scheduleIds.includes(item.id));
            if (removed.length > 0) {
                errors.push(
                    `Schedules ${removed.map((item) => item.id).join(', ')} belong to this trip and cannot be removed. ` +
                    'To move a schedule, select it on the trip that should receive it.'
                );
            }
        }
    }

    return errors;
};

// Turns a Mongoose validation error into the same 400 response as our own checks.
const mongooseErrorDetails = (error) => {
    if (error.name === 'ValidationError') {
        return Object.values(error.errors).map((item) => item.message);
    }
    if (error.name === 'CastError') {
        return [`${error.path} has an invalid value`];
    }
    return null;
};

/**
 * POST /api/trips — creates a trip. Responds 201 with the new trip.
 */
const createTripApi = async (req, res) => {
    const { errors, data } = validateTripData(req.body, { isNew: true });
    if (errors.length > 0) {
        return res.status(400).json({ error: 'Invalid trip data', details: errors });
    }

    try {
        if (await getTripById(data.id)) {
            return res.status(409).json({ error: `Trip ${data.id} already exists` });
        }

        const referenceErrors = await checkTripReferences(data, null);
        if (referenceErrors.length > 0) {
            return res.status(400).json({ error: 'Invalid trip data', details: referenceErrors });
        }

        const { scheduleIds = [], ...tripData } = data;
        const trip = await createTrip(tripData);
        await assignSchedulesToTrip(scheduleIds, trip.id);

        return res.status(201).json(trip);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: `Trip ${data.id} already exists` });
        }
        const details = mongooseErrorDetails(error);
        if (details) {
            return res.status(400).json({ error: 'Invalid trip data', details });
        }
        console.error('POST /api/trips failed:', error.message);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * PUT /api/trips/:id — updates the fields that are sent. Responds 200 with the updated trip.
 */
const updateTripApi = async (req, res) => {
    const { id } = req.params;
    const { errors, data } = validateTripData(req.body, { isNew: false, tripId: id });
    if (errors.length > 0) {
        return res.status(400).json({ error: 'Invalid trip data', details: errors });
    }

    try {
        const currentTrip = await getTripById(id);
        if (!currentTrip) {
            return res.status(404).json({ error: `Trip ${id} not found` });
        }

        const referenceErrors = await checkTripReferences(data, currentTrip);
        if (referenceErrors.length > 0) {
            return res.status(400).json({ error: 'Invalid trip data', details: referenceErrors });
        }

        const { scheduleIds, ...changes } = data;
        const updated = Object.keys(changes).length > 0
            ? await updateTripById(id, changes)
            : currentTrip;

        if (scheduleIds) {
            await assignSchedulesToTrip(scheduleIds, id);
        }

        return res.status(200).json(updated);
    } catch (error) {
        const details = mongooseErrorDetails(error);
        if (details) {
            return res.status(400).json({ error: 'Invalid trip data', details });
        }
        console.error(`PUT /api/trips/${id} failed:`, error.message);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * DELETE /api/trips/:id — deletes a trip. Responds 204 with no body.
 * Schedules and bookings that point to the trip are not changed.
 */
const deleteTripApi = async (req, res) => {
    const { id } = req.params;
    try {
        const deleted = await deleteTripById(id);
        if (!deleted) {
            return res.status(404).json({ error: `Trip ${id} not found` });
        }
        return res.status(204).end();
    } catch (error) {
        console.error(`DELETE /api/trips/${id} failed:`, error.message);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * EJS controller: renders the trip admin page (admins only).
 * The trip list is loaded by the browser from the API.
 */
const tripAdminPage = (req, res) => {
    return res.render('admin/trips', { title: 'Trip Admin' });
};

export {
    getTripByIdApi,
    tripDetails,
    listTripsPage,
    paginationTripsHandler,
    createTripApi,
    updateTripApi,
    deleteTripApi,
    tripAdminPage,
    validateTripData
};
