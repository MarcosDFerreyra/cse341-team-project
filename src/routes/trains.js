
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
 *     summary: Get a paginated list of trains
 *     tags:
 *       - Trains
 *     parameters:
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
 *         description: Paginated list of trains.
 *       400:
 *         description: Invalid pagination parameters.
 *       500:
 *         description: Server error.
 */
const trainsApi = async (req, res, next) => {
    try {
        const pageParam = req.query.page ?? '1';
        const limitParam = req.query.limit ?? '10';

        const page = Number(pageParam);
        const limit = Number(limitParam);

        // Validate pagination parameters.
        if (
            typeof pageParam !== 'string' ||
            typeof limitParam !== 'string' ||
            !Number.isInteger(page) ||
            !Number.isInteger(limit) ||
            page < 1 ||
            limit < 1 ||
            limit > 50
        ) {
            return res.status(400).json({
                error: 'Invalid pagination parameters. Page must be at least 1 and limit must be between 1 and 50.'
            });
        }

        const collection = getDb().collection('trains');

        const totalItems = await collection.countDocuments({});
        const totalPages = Math.ceil(totalItems / limit);
        const skip = (page - 1) * limit;

        const trains = await collection
            .find({})
            .skip(skip)
            .limit(limit)
            .toArray();

        return res.json({
            trains,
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
