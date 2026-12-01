
import { getDb } from '../db/connect.js';

/**
 * Render the trains page.
 */
const trainsPage = (req, res) => {
    res.render('trains', { title: 'Trains' });
};

/**
 * @openapi
 * /api/trains:
 *   get:
 *     summary: Get trains with search, filtering, sorting and pagination
 *     tags:
 *       - Trains
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search train names and descriptions.
 *       - in: query
 *         name: operator
 *         schema:
 *           type: string
 *         description: Filter trains by operator.
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *         description: Filter trains by type.
 *       - in: query
 *         name: powerSource
 *         schema:
 *           type: string
 *         description: Filter trains by power source.
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [name, maxSpeedKmh, capacity]
 *         description: Field used to sort the results.
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *         description: Sort direction.
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *           minimum: 1
 *         description: The page number to retrieve.
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           minimum: 1
 *           maximum: 50
 *         description: The number of trains per page.
 *     responses:
 *       200:
 *         description: Filtered and paginated list of trains.
 *       400:
 *         description: Invalid query parameters.
 *       500:
 *         description: Server error.
 */
const trainsApi = async (req, res, next) => {
    try {
        const {
            search,
            operator,
            type,
            powerSource,
            sortBy,
            sortOrder = 'asc'
        } = req.query;

        const pageParam = req.query.page ?? '1';
        const limitParam = req.query.limit ?? '10';

        const page = Number(pageParam);
        const limit = Number(limitParam);

        const allowedSortFields = ['name', 'maxSpeedKmh', 'capacity'];

        // Validate pagination and sorting parameters.
        if (
            typeof pageParam !== 'string' ||
            typeof limitParam !== 'string' ||
            !Number.isInteger(page) ||
            !Number.isInteger(limit) ||
            page < 1 ||
            limit < 1 ||
            limit > 50 ||
            (sortBy && !allowedSortFields.includes(sortBy)) ||
            !['asc', 'desc'].includes(sortOrder)
        ) {
            return res.status(400).json({
                error: 'Invalid query parameters.'
            });
        }

        const filter = {};

        // Search train names and descriptions.
        if (search && typeof search === 'string') {
            const searchRegex = new RegExp(search, 'i');

            filter.$or = [
                { name: searchRegex },
                { description: searchRegex }
            ];
        }

        // Filter by operator.
        if (operator) {
            filter.operator = operator;
        }

        // Filter by train type.
        if (type) {
            filter.type = type;
        }

        // Filter by power source.
        if (powerSource) {
            filter.powerSource = powerSource;
        }

        const collection = getDb().collection('trains');

        // Count trains after applying filters.
        const totalItems = await collection.countDocuments(filter);
        const totalPages = Math.ceil(totalItems / limit);
        const skip = (page - 1) * limit;

        // Apply sorting before pagination.
        const sort = sortBy
            ? { [sortBy]: sortOrder === 'asc' ? 1 : -1 }
            : {};

        const trains = await collection
            .find(filter)
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .toArray();

        return res.json({
            trains,
            filters: {
                search: search || '',
                operator: operator || '',
                type: type || '',
                powerSource: powerSource || '',
                sortBy: sortBy || '',
                sortOrder
            },
            pagination: {
                page,
                limit,
                totalItems,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1
            }
        });
    } catch (error) {
        return next(error);
    }
};

export { trainsApi, trainsPage };
