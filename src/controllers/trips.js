import { getTripById, getPaginationsTrips } from '../models/trips.js';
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

export { getTripByIdApi, tripDetails, listTripsPage, paginationTripsHandler };
