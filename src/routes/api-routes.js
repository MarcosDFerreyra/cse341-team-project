
import { Router } from 'express';
import { getAllTripsApi, getTripByIdApi } from '../controllers/trips.js';
import { getSchedulesForTrip, getSchedulesForTripAndMonth } from '../controllers/schedules.js';
import { getBookingsApi, getBookingApi, updateBookingApi, deleteBookingApi, getMyBookings } from '../controllers/bookings.js';
import { getAllStations, getStationById } from '../controllers/stations.js';
import { requireApiLogin } from '../middleware/auth.js';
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
 * components:
 *   schemas:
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
 */

/**
 * @openapi
 * /api/trips:
 *   get:
 *     summary: Get all trips
 *     description: Returns every trip stored in the database. Returns an empty array if there are no trips.
 *     tags: [Trips]
 *     responses:
 *       200:
 *         description: An array of trips
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Trip'
 *       500:
 *         description: Unexpected server or database error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: Internal server error
 */
apiRouter.get('/trips', getAllTripsApi);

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
 *     Pagination:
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
 *           description: Number of bookings that match the query, on all pages
 *           example: 23
 *         totalPages:
 *           type: integer
 *           example: 3
 *         hasNextPage:
 *           type: boolean
 *           example: true
 *         hasPreviousPage:
 *           type: boolean
 *           example: true
 *     BookingPage:
 *       type: object
 *       properties:
 *         data:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Booking'
 *         query:
 *           type: object
 *           description: The filters and sort options that were used. Filters that were not sent are not included.
 *           properties:
 *             ticketClass:
 *               type: string
 *               example: premium
 *             createdAfter:
 *               type: string
 *               format: date
 *               example: '2026-11-01'
 *             createdBefore:
 *               type: string
 *               format: date
 *               example: '2026-11-30'
 *             sort:
 *               type: string
 *               example: createdAt
 *             order:
 *               type: string
 *               example: desc
 *         pagination:
 *           $ref: '#/components/schemas/Pagination'
 *     ValidationErrors:
 *       type: object
 *       properties:
 *         errors:
 *           type: array
 *           items:
 *             type: object
 *             properties:
 *               field:
 *                 type: string
 *               message:
 *                 type: string
 *       example:
 *         errors:
 *           - field: limit
 *             message: limit must be a whole number between 1 and 50.
 */

/**
 * @openapi
 * /api/bookings:
 *   get:
 *     summary: Get one page of the bookings the signed-in user can see
 *     description: >
 *       Admins get every booking. Customers get only the bookings where their email
 *       matches a passenger email (not case-sensitive). By default the newest bookings
 *       come first, 10 per page. Asking for a page after the last page returns an empty data list.
 *       The list can be filtered by ticket class and by booking date (UTC). Filters can be used
 *       together, and the pagination metadata counts only the bookings that match.
 *     tags: [Bookings]
 *     parameters:
 *       - in: query
 *         name: ticketClass
 *         description: Only bookings with this ticket class
 *         schema:
 *           type: string
 *           enum: [standard, premium, first]
 *       - in: query
 *         name: createdAfter
 *         description: Only bookings made on this day or later (YYYY-MM-DD, UTC)
 *         schema:
 *           type: string
 *           format: date
 *         example: '2026-11-01'
 *       - in: query
 *         name: createdBefore
 *         description: Only bookings made on this day or earlier (YYYY-MM-DD, UTC). The day is included.
 *         schema:
 *           type: string
 *           format: date
 *         example: '2026-11-30'
 *       - in: query
 *         name: page
 *         description: Page number, starting at 1
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         description: Number of bookings per page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *       - in: query
 *         name: sort
 *         description: Field to sort by (createdAt is the booking date)
 *         schema:
 *           type: string
 *           enum: [createdAt, id]
 *           default: createdAt
 *       - in: query
 *         name: order
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: desc
 *     responses:
 *       200:
 *         description: One page of bookings with pagination metadata (data can be empty)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BookingPage'
 *       400:
 *         description: page, limit, sort, order, ticketClass, createdAfter or createdBefore is not valid
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationErrors'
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
 *   get:
 *     summary: Get one booking
 *     description: Admins can get any booking. Customers can get only bookings where they are a passenger.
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
 *       200:
 *         description: The booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Booking'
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
 *               error: You can only see bookings where you are a passenger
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
apiRouter.get('/bookings/:id', requireApiLogin, getBookingApi);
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

export default apiRouter;
