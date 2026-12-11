
import { Router } from 'express';
import {
    getTripByIdApi,
    paginationTripsHandler,
    createTripApi,
    updateTripApi,
    deleteTripApi
} from '../controllers/trips.js';
import { getSchedulesForTrip, getSchedulesForTripAndMonth, getAllSchedulesApi } from '../controllers/schedules.js';
import { getUsersApi } from '../controllers/user-admin.js';
import { requireApiLogin, requireApiRole } from '../middleware/auth.js';
import { getBookingsApi, updateBookingApi, deleteBookingApi, getMyBookings } from '../controllers/bookings.js';
import { getAllStations, getStationById } from '../controllers/stations.js';
const apiRouter = Router();

/**
 * @openapi
 * tags:
 *   - name: Trips
 *     description: Rail trips offered by Kizuna Rail
 *   - name: Stations
 *     description: Railway stations available in Kizuna Rail
 *
 * components:
 *   schemas:
 *     Trip:
 *       type: object
 *       required:
 *         - id
 *         - name
 *         - description
 *         - region
 *         - startStation
 *         - endStation
 *         - duration
 *         - distance
 *         - bestSeason
 *         - operatingMonths
 *       properties:
 *         id:
 *           type: string
 *           description: Custom slug id of the trip
 *           example: alpine-panorama
 *         name:
 *           type: string
 *           description: Display name of the trip
 *           example: Alpine Panorama Express
 *         description:
 *           type: string
 *           description: Short description of the trip
 *           example: Journey through the Japanese Alps with stunning mountain views and traditional villages.
 *         region:
 *           type: string
 *           description: Region where the trip takes place
 *           example: central
 *         startStation:
 *           type: string
 *           description: Id of the departure station
 *           example: nagoya
 *         endStation:
 *           type: string
 *           description: Id of the arrival station
 *           example: toyama
 *         duration:
 *           type: string
 *           description: Approximate travel time
 *           example: 4.5 hours
 *         distance:
 *           type: number
 *           description: Distance of the trip in kilometers
 *           minimum: 0
 *           example: 180
 *         highlights:
 *           type: array
 *           description: Main attractions along the trip
 *           items:
 *             type: string
 *           example:
 *             - Mount Tateyama views
 *             - Hida River gorge
 *             - Traditional alpine villages
 *         bestSeason:
 *           type: string
 *           description: Recommended season to take the trip
 *           example: autumn
 *         operatingMonths:
 *           type: array
 *           description: Months when the trip operates (1 = January, 12 = December)
 *           items:
 *             type: integer
 *             minimum: 1
 *             maximum: 12
 *           example: [4, 5, 6, 7, 8, 9, 10, 11]
 *         imageUrl:
 *           type: string
 *           description: Path to the trip image
 *           example: /images/routes/alpine-panorama.png
 *         imageAlt:
 *           type: string
 *           description: Alternative text for the trip image
 *           example: Alpine Panorama Express train in the Japanese Alps
 *
 *     Station:
 *       type: object
 *       required:
 *         - id
 *         - name
 *         - prefecture
 *         - region
 *         - facilities
 *         - description
 *       properties:
 *         id:
 *           type: string
 *           example: nagoya
 *         name:
 *           type: string
 *           example: Nagoya Station
 *         prefecture:
 *           type: string
 *           example: Aichi
 *         region:
 *           type: string
 *           example: central
 *         facilities:
 *           type: array
 *           items:
 *             type: string
 *           example:
 *             - restaurant
 *             - shop
 *             - restroom
 *         description:
 *           type: string
 *           example: Major transportation hub in central Japan.
 *
 *     Schedule:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *           example: 1
 *         tripId:
 *           type: string
 *           example: alpine-panorama
 *         departureTime:
 *           type: string
 *           description: 24-hour time in HH:MM format
 *           example: '08:30'
 *         arrivalTime:
 *           type: string
 *           description: 24-hour time in HH:MM format
 *           example: '13:00'
 *         daysOfWeek:
 *           type: array
 *           items:
 *             type: string
 *             enum: [monday, tuesday, wednesday, thursday, friday, saturday, sunday]
 *           example: [monday, tuesday, wednesday, thursday, friday]
 *         status:
 *           type: boolean
 *           example: true
 *
 *     Pagination:
 *       type: object
 *       properties:
 *         page:
 *           type: integer
 *           description: Current page number
 *           example: 1
 *         limit:
 *           type: integer
 *           description: Number of trips per page
 *           example: 10
 *         totalTrips:
 *           type: integer
 *           description: Total number of trips across all pages
 *           example: 35
 *         totalPages:
 *           type: integer
 *           description: Total number of pages
 *           example: 4
 *         nextPage:
 *           type: boolean
 *           description: True if there is a page after this one
 *           example: true
 *         previousPage:
 *           type: boolean
 *           description: True if there is a page before this one
 *           example: true
 *
 *     ValidationError:
 *       type: object
 *       properties:
 *         errors:
 *           type: array
 *           items:
 *             type: object
 *             properties:
 *               field:
 *                 type: string
 *                 example: pagination
 *               message:
 *                 type: string
 *                 example: page and limit must be valid positive numbers. Maximum limit is 50.
 *
 *     Error:
 *       type: object
 *       properties:
 *         error:
 *           type: string
 *           description: Short message explaining what went wrong
 *       example:
 *         error: Internal server error
 */

/**
 * @openapi
 * /api/trips:
 *   get:
 *     summary: Get a paginated list of trips, with optional filters and search
 *     description: Returns trips one page at a time, along with pagination details. Trips can be filtered by region and season, and searched by keyword in their name or description. Filters can be combined, and the pagination totals only count the matching trips. Returns an empty data array if no trips match.
 *     tags: [Trips]
 *     parameters:
 *       - in: query
 *         name: page
 *         description: Page number to return
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         example: 1
 *       - in: query
 *         name: limit
 *         description: Number of trips per page (maximum 50)
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *         example: 10
 *       - in: query
 *         name: sort
 *         description: Field used to sort the trips
 *         schema:
 *           type: string
 *           enum: [name, region, distance, bestSeason]
 *           default: name
 *       - in: query
 *         name: order
 *         description: Sort direction
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *       - in: query
 *         name: region
 *         description: Only return trips in this region. Use "all" or leave it empty for every region.
 *         schema:
 *           type: string
 *         example: kansai
 *       - in: query
 *         name: season
 *         description: Only return trips whose best season matches this value. Use "all" or leave it empty for every season.
 *         schema:
 *           type: string
 *         example: autumn
 *       - in: query
 *         name: q
 *         description: Keyword search in the trip name and description (1 to 100 characters). Matches whole words, ignoring case.
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *         example: gorge
 *     responses:
 *       200:
 *         description: A page of trips with pagination details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Trip'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 *       400:
 *         description: Invalid page, limit, sort or search value
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *             examples:
 *               pagination:
 *                 summary: Invalid page or limit
 *                 value:
 *                   errors:
 *                     - field: pagination
 *                       message: page and limit must be valid positive numbers. Maximum limit is 50.
 *               search:
 *                 summary: Invalid search text
 *                 value:
 *                   errors:
 *                     - field: q
 *                       message: Search text must be between 1 and 100 characters.
 *       500:
 *         description: Unexpected server or database error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Internal server error
 */
apiRouter.get('/trips', paginationTripsHandler);

/**
 * @openapi
 * /api/trips/{id}:
 *   get:
 *     summary: Get a trip by id
 *     description: Returns a single trip that matches the given custom id.
 *     tags: [Trips]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Custom slug id of the trip
 *         schema:
 *           type: string
 *         example: alpine-panorama
 *     responses:
 *       200:
 *         description: The matching trip
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       404:
 *         description: No trip exists with the given id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Trip alpine-panorama not found
 *       500:
 *         description: Unexpected server or database error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Internal server error
 */
apiRouter.get('/trips/:id', getTripByIdApi);

/**
 * @openapi
 * components:
 *   schemas:
 *     TripInput:
 *       type: object
 *       description: >
 *         Fields to create or update a trip. On create (POST) every field marked as
 *         required must be sent. On update (PUT) send only the fields to change; the
 *         id cannot be changed. startStation and endStation must be ids of existing
 *         stations. scheduleIds moves existing schedules to this trip; on update it
 *         must still include the trip's current schedules.
 *       required:
 *         - id
 *         - name
 *         - description
 *         - region
 *         - startStation
 *         - endStation
 *         - duration
 *         - distance
 *         - bestSeason
 *         - operatingMonths
 *       properties:
 *         id:
 *           type: string
 *           description: Slug id (lowercase letters, numbers and hyphens). Only used on create.
 *           example: kyoto-lakeside
 *         name:
 *           type: string
 *           example: Kyoto Lakeside Express
 *         description:
 *           type: string
 *           example: A short ride along the lake with views of the mountains.
 *         region:
 *           type: string
 *           example: kansai
 *         startStation:
 *           type: string
 *           example: osaka
 *         endStation:
 *           type: string
 *           example: arashiyama
 *         duration:
 *           type: string
 *           example: 1.5 hours
 *         distance:
 *           type: number
 *           example: 45
 *         highlights:
 *           type: array
 *           items:
 *             type: string
 *           example: [Lake views, Bamboo forest]
 *         bestSeason:
 *           type: string
 *           example: spring
 *         operatingMonths:
 *           type: array
 *           items:
 *             type: integer
 *             minimum: 1
 *             maximum: 12
 *           example: [3, 4, 5]
 *         imageUrl:
 *           type: string
 *           example: /images/routes/sakura-valley.png
 *         imageAlt:
 *           type: string
 *         scheduleIds:
 *           type: array
 *           items:
 *             type: integer
 *           example: [5, 6]
 *
 *     TripValidationError:
 *       type: object
 *       properties:
 *         error:
 *           type: string
 *         details:
 *           type: array
 *           items:
 *             type: string
 *       example:
 *         error: Invalid trip data
 *         details: ['name is required', 'Station tokyo does not exist']
 *
 * /api/trips:
 *   post:
 *     summary: Create a trip (admin only)
 *     tags: [Trips]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/TripInput'
 *     responses:
 *       201:
 *         description: The new trip
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       400:
 *         description: The request body is not valid
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TripValidationError'
 *       401:
 *         description: Not signed in
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *       403:
 *         description: The signed-in user is not an admin
 *         content:
 *           application/json:
 *             example:
 *               message: Forbidden
 *       409:
 *         description: A trip with this id already exists
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Trip alpine-panorama already exists
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *
 * /api/trips/{id}:
 *   put:
 *     summary: Update a trip (admin only)
 *     description: Changes only the fields that are sent. The id cannot be changed.
 *     tags: [Trips]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         example: alpine-panorama
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/TripInput'
 *     responses:
 *       200:
 *         description: The updated trip
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       400:
 *         description: The request body is not valid
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TripValidationError'
 *       401:
 *         description: Not signed in
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *       403:
 *         description: The signed-in user is not an admin
 *         content:
 *           application/json:
 *             example:
 *               message: Forbidden
 *       404:
 *         description: No trip exists with the given id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Trip alpine-panorama not found
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *   delete:
 *     summary: Delete a trip (admin only)
 *     description: Deletes the trip. Its schedules and bookings are not changed.
 *     tags: [Trips]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         example: alpine-panorama
 *     responses:
 *       204:
 *         description: The trip was deleted
 *       401:
 *         description: Not signed in
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *       403:
 *         description: The signed-in user is not an admin
 *         content:
 *           application/json:
 *             example:
 *               message: Forbidden
 *       404:
 *         description: No trip exists with the given id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
apiRouter.post('/trips', requireApiRole('admin'), createTripApi);
apiRouter.put('/trips/:id', requireApiRole('admin'), updateTripApi);
apiRouter.delete('/trips/:id', requireApiRole('admin'), deleteTripApi);

/**
 * @openapi
 * /api/stations:
 *   get:
 *     summary: Get all stations
 *     tags: [Stations]
 *     responses:
 *       200:
 *         description: List of all stations
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Station'
 *       500:
 *         description: Internal server error
 */
apiRouter.get('/stations', getAllStations);

/**
 * @openapi
 * /api/stations/{id}:
 *   get:
 *     summary: Get a station by ID
 *     tags: [Stations]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Station found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Station'
 *       404:
 *         description: Station not found
 *       500:
 *         description: Internal server error
 */
apiRouter.get('/stations/:id', getStationById);

/**
 * @openapi
 * /api/trips/{id}/schedules:
 *   get:
 *     summary: Get the schedules for a trip
 *     description: >
 *       Returns the schedules for a trip, sorted by departure time. If the month
 *       query parameter is included, returns the schedules only when the trip
 *       operates in that month; otherwise the list is empty.
 *     tags:
 *       - Schedules
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The trip id (for example, alpine-panorama)
 *         schema:
 *           type: string
 *       - in: query
 *         name: month
 *         required: false
 *         description: Month number from 1 (January) to 12 (December)
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 12
 *     responses:
 *       200:
 *         description: A list of schedules (empty if the trip has none for the requested month)
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Schedule'
 *       400:
 *         description: The month query parameter is not a whole number from 1 to 12
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: month must be a whole number from 1 to 12
 *       404:
 *         description: No trip exists with that id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Trip not found
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Failed to fetch schedules
 */
const getTripSchedules = (req, res) => {
    // The same URL serves both controller functions; the month parameter picks one.
    if (req.query.month !== undefined) {
        return getSchedulesForTripAndMonth(req, res);
    }

    return getSchedulesForTrip(req, res);
};

apiRouter.get('/trips/:id/schedules', getTripSchedules);

/**
 * @openapi
 * /api/schedules:
 *   get:
 *     summary: Get all schedules
 *     description: Returns every schedule, sorted by trip and departure time. The trip admin page uses it to show the existing schedules.
 *     tags:
 *       - Schedules
 *     responses:
 *       200:
 *         description: A list of all schedules
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Schedule'
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
apiRouter.get('/schedules', getAllSchedulesApi);

/**
 * @openapi
 * tags:
 *   - name: Bookings
 *     description: Bookings (confirmations). Requires a signed-in session. Admins can see and change every booking; customers only the bookings where their email is a passenger.
 *
 * components:
 *   schemas:
 *     Passenger:
 *       type: object
 *       required: [firstName, lastName, email]
 *       properties:
 *         firstName:
 *           type: string
 *           example: Yuki
 *         lastName:
 *           type: string
 *           example: Tanaka
 *         email:
 *           type: string
 *           format: email
 *           example: yuki.tanaka@example.com
 *         phone:
 *           type: string
 *           example: +81 120-555-1234
 *     Booking:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: Confirmation code
 *           example: JRAB12CD34
 *         createdAt:
 *           type: string
 *           format: date-time
 *           example: '2026-11-20T15:30:00.000Z'
 *         scheduleId:
 *           type: string
 *           example: '1'
 *         tripId:
 *           type: string
 *           example: alpine-panorama
 *         ticketClass:
 *           type: string
 *           enum: [standard, premium, first]
 *           example: standard
 *         selectedDay:
 *           type: string
 *           enum: [monday, tuesday, wednesday, thursday, friday, saturday, sunday]
 *           example: monday
 *         passengers:
 *           type: array
 *           minItems: 1
 *           maxItems: 8
 *           items:
 *             $ref: '#/components/schemas/Passenger'
 *     BookingUpdate:
 *       type: object
 *       description: Send at least one of these fields. Other fields are ignored.
 *       properties:
 *         ticketClass:
 *           type: string
 *           enum: [standard, premium, first]
 *         selectedDay:
 *           type: string
 *           enum: [monday, tuesday, wednesday, thursday, friday, saturday, sunday]
 *         passengers:
 *           type: array
 *           minItems: 1
 *           maxItems: 8
 *           items:
 *             $ref: '#/components/schemas/Passenger'
 *       example:
 *         ticketClass: premium
 *         selectedDay: friday
 *     AuthError:
 *       type: object
 *       properties:
 *         message:
 *           type: string
 *       example:
 *         message: Authentication required
 */

/**
 * @openapi
 * /api/bookings:
 *   get:
 *     summary: Get the bookings the signed-in user can see
 *     description: Admins get every booking. Customers get only the bookings where their email matches a passenger email (not case-sensitive). Newest first.
 *     tags: [Bookings]
 *     responses:
 *       200:
 *         description: A list of bookings (can be empty)
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Booking'
 *       401:
 *         description: Not signed in
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
apiRouter.get('/bookings', requireApiLogin, getBookingsApi);

/**
 * @openapi
 * /api/bookings/{id}:
 *   put:
 *     summary: Update a booking
 *     description: Admins can update any booking. Customers can update only bookings where they are a passenger.
 *     tags: [Bookings]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Confirmation code of the booking
 *         schema:
 *           type: string
 *         example: JRAB12CD34
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/BookingUpdate'
 *     responses:
 *       200:
 *         description: The updated booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Booking'
 *       400:
 *         description: The request body is not valid
 *         content:
 *           application/json:
 *             example:
 *               error: Invalid booking data
 *               details: ['ticketClass must be one of: standard, premium, first']
 *       401:
 *         description: Not signed in
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *       403:
 *         description: The user is not an admin and is not a passenger on this booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: You can only change bookings where you are a passenger
 *       404:
 *         description: No booking with this id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Booking not found
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *   delete:
 *     summary: Delete a booking
 *     description: Admins can delete any booking. Customers can delete only bookings where they are a passenger.
 *     tags: [Bookings]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Confirmation code of the booking
 *         schema:
 *           type: string
 *         example: JRAB12CD34
 *     responses:
 *       204:
 *         description: The booking was deleted
 *       401:
 *         description: Not signed in
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *       403:
 *         description: The user is not an admin and is not a passenger on this booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: No booking with this id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
apiRouter.put('/bookings/:id', requireApiLogin, updateBookingApi);
apiRouter.delete('/bookings/:id', requireApiLogin, deleteBookingApi);

/**
 * @openapi
 * components:
 *   schemas:
 *     MyBooking:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: Booking reference
 *           example: JR4K2M9XQ
 *         tripId:
 *           type: string
 *           example: alpine-panorama
 *         tripName:
 *           type: string
 *           example: Alpine Panorama Express
 *         ticketClass:
 *           type: string
 *           example: standard
 *         selectedDay:
 *           type: string
 *           example: monday
 *         passengerCount:
 *           type: integer
 *           example: 2
 *         createdAt:
 *           type: string
 *           description: ISO 8601 date and time the booking was made
 *           example: '2026-11-20T14:05:00.000Z'
 */

/**
 * @openapi
 * /api/users/me/bookings:
 *   get:
 *     summary: Get the signed-in user's bookings
 *     description: >
 *       Returns the bookings where one of the passengers has the same email address
 *       as the signed-in user, newest first. Requires a signed-in session (cookie).
 *       The email comes from the user's account, not from the request.
 *     tags:
 *       - Bookings
 *     responses:
 *       200:
 *         description: A list of bookings (empty if the user has none)
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/MyBooking'
 *       401:
 *         description: Not signed in, or the signed-in user no longer exists
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *             example:
 *               message: Authentication required
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Failed to fetch bookings
 */
apiRouter.get('/users/me/bookings', requireApiLogin, getMyBookings);


/**
 * @openapi
 * components:
 *   schemas:
 *     UserSummary:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           example: 64f1a2b3c4d5e6f708192a3b
 *         display_name:
 *           type: string
 *           example: Ada Lovelace
 *         username:
 *           type: string
 *           example: ada
 *         email:
 *           type: string
 *           example: ada@example.com
 *         role:
 *           type: string
 *           nullable: true
 *           example: customer
 *     PaginationMetadata:
 *       type: object
 *       properties:
 *         page:
 *           type: integer
 *           example: 2
 *         limit:
 *           type: integer
 *           example: 10
 *         totalItems:
 *           type: integer
 *           description: Number of users that match the query
 *           example: 48
 *         totalPages:
 *           type: integer
 *           example: 5
 *         hasNextPage:
 *           type: boolean
 *           example: true
 *         hasPreviousPage:
 *           type: boolean
 *           example: true
 *     UserListResponse:
 *       type: object
 *       properties:
 *         data:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/UserSummary'
 *         query:
 *           type: object
 *           description: The search, filter, and sorting that were applied (null when not applied)
 *           properties:
 *             q:
 *               type: string
 *               nullable: true
 *               example: ada
 *             role:
 *               type: string
 *               nullable: true
 *               example: admin
 *             sort:
 *               type: string
 *               example: username
 *             order:
 *               type: string
 *               example: asc
 *         pagination:
 *           $ref: '#/components/schemas/PaginationMetadata'
 */

/**
 * @openapi
 * /api/users:
 *   get:
 *     summary: Get a page of users (admins only)
 *     description: >
 *       Returns users in pages, sorted by username by default. Can be filtered by role
 *       and searched by keyword (display name, username, or email). The pagination
 *       totals count only the users that match. Requires a signed-in admin session
 *       (cookie). Password hashes are never returned.
 *     tags:
 *       - Users
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         description: Page number, starting at 1
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Number of users per page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *       - in: query
 *         name: q
 *         required: false
 *         description: >
 *           Keyword to look for in the display name, username, or email. Matches part
 *           of a word and ignores upper and lower case.
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *       - in: query
 *         name: role
 *         required: false
 *         description: Only return users with this role
 *         schema:
 *           type: string
 *           enum: [customer, admin]
 *       - in: query
 *         name: sort
 *         required: false
 *         description: Field to sort by
 *         schema:
 *           type: string
 *           enum: [username, display_name, email]
 *           default: username
 *       - in: query
 *         name: order
 *         required: false
 *         description: Sort direction
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *     responses:
 *       200:
 *         description: >
 *           A page of users, with metadata. If nothing matches, data is an empty array
 *           (this is not an error). A page past the last one also returns an empty data array.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/UserListResponse'
 *       400:
 *         description: A query parameter is invalid
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                 errors:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       field:
 *                         type: string
 *                       message:
 *                         type: string
 *             example:
 *               error: Invalid query parameters
 *               errors:
 *                 - field: limit
 *                   message: limit must be a whole number from 1 to 50.
 *                 - field: role
 *                   message: 'role must be one of: customer, admin.'
 *       401:
 *         description: Not signed in
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *             example:
 *               message: Authentication required
 *       403:
 *         description: Signed in, but not an admin
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *             example:
 *               message: Forbidden
 *       500:
 *         description: Unexpected server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Failed to fetch users
 */
apiRouter.get('/users', requireApiRole('admin'), getUsersApi);

export default apiRouter;
