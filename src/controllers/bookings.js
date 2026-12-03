import {
    passengerEmailFilter,
    getBookingsPage,
    getBookingsByPassengerEmail,
    getBookingById,
    updateBookingById,
    deleteBookingById,
    isPassenger
} from '../models/bookings.js';
import { User } from '../models/schemas/users.js';
import { findUserById } from '../models/users.js';
import { TICKET_CLASSES, DAYS_OF_WEEK, MAX_PASSENGERS } from '../models/schemas/bookings.js';
import { parsePagination, buildPaginationMeta } from '../includes/pagination.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Fields the list can be sorted by. Anything else gets a 400, so a client
// cannot sort by a field we did not plan for (for example passengers.email).
const SORT_FIELDS = ['createdAt', 'id'];
const SORT_ORDERS = ['asc', 'desc'];
const DEFAULT_SORT = 'createdAt';
const DEFAULT_ORDER = 'desc'; // newest bookings first

const isAdmin = (req) => req.user?.role === 'admin';

// The session only has the user id, name and role. We read the email from the
// database, so it is always the current email of the signed-in user.
const getSessionEmail = async (req) => {
    const user = await User.findById(req.user.id).select('email').lean();
    return user ? user.email : null;
};

// Check the PUT body and keep only the fields a user is allowed to change.
const validateBookingChanges = (body = {}) => {
    const errors = [];
    const changes = {};

    if (body.ticketClass !== undefined) {
        if (!TICKET_CLASSES.includes(body.ticketClass)) {
            errors.push(`ticketClass must be one of: ${TICKET_CLASSES.join(', ')}`);
        } else {
            changes.ticketClass = body.ticketClass;
        }
    }

    if (body.selectedDay !== undefined) {
        const day = String(body.selectedDay).toLowerCase();
        if (!DAYS_OF_WEEK.includes(day)) {
            errors.push('selectedDay must be a day of the week, for example monday');
        } else {
            changes.selectedDay = day;
        }
    }

    if (body.passengers !== undefined) {
        const list = body.passengers;
        if (!Array.isArray(list) || list.length < 1 || list.length > MAX_PASSENGERS) {
            errors.push(`passengers must be a list of 1 to ${MAX_PASSENGERS} passengers`);
        } else {
            changes.passengers = list.map((passenger, index) => {
                const firstName = String(passenger?.firstName ?? '').trim();
                const lastName = String(passenger?.lastName ?? '').trim();
                const email = String(passenger?.email ?? '').trim().toLowerCase();
                const phone = String(passenger?.phone ?? '').trim();

                if (!firstName) errors.push(`passengers[${index}].firstName is required`);
                if (!lastName) errors.push(`passengers[${index}].lastName is required`);
                if (!EMAIL_PATTERN.test(email)) errors.push(`passengers[${index}].email must be a valid email`);

                return { firstName, lastName, email, phone };
            });
        }
    }

    if (errors.length === 0 && Object.keys(changes).length === 0) {
        errors.push('Send at least one field to update: ticketClass, selectedDay or passengers');
    }

    return { errors, changes };
};

// Load a booking and check that the signed-in user may see or change it:
// admins can use every booking, customers only bookings where they are a passenger.
// Returns { booking } when allowed, or { status, error } when not.
const loadBookingForUser = async (req, forbiddenMessage) => {
    const booking = await getBookingById(req.params.id);
    if (!booking) {
        return { status: 404, error: 'Booking not found' };
    }
    if (isAdmin(req)) {
        return { booking };
    }
    const email = await getSessionEmail(req);
    if (!email || !isPassenger(booking, email)) {
        return { status: 403, error: forbiddenMessage };
    }
    return { booking };
};

const loadBookingForChange = (req) =>
    loadBookingForUser(req, 'You can only change bookings where you are a passenger');

// Read and check page, limit, sort and order from the query string.
// We build a new object from the accepted values and never pass req.query to Mongoose.
const parseBookingListQuery = (query = {}) => {
    const { page, limit, errors } = parsePagination(query);

    const sort = query.sort ?? DEFAULT_SORT;
    if (!SORT_FIELDS.includes(sort)) {
        errors.push({ field: 'sort', message: `sort must be one of: ${SORT_FIELDS.join(', ')}.` });
    }

    const order = query.order ?? DEFAULT_ORDER;
    if (!SORT_ORDERS.includes(order)) {
        errors.push({ field: 'order', message: 'order must be asc or desc.' });
    }

    return { page, limit, sort, order, errors };
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Turns "2026-11-20" into the start of that day in UTC, or null if it is not a real date.
// The round trip check rejects dates like 2026-02-30, which JavaScript would move to March.
const parseDay = (value) => {
    if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
        return null;
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        return null;
    }
    return date;
};

// Read and check the filters: ticketClass and the booking date range.
// Returns the filters that were used (for the response metadata) and the Mongo filter.
// An empty value (for example ?ticketClass=) means "no filter".
const parseBookingFilters = (query = {}) => {
    const errors = [];
    const applied = {};
    const mongoFilter = {};

    const { ticketClass, createdAfter, createdBefore } = query;

    if (ticketClass !== undefined && ticketClass !== '') {
        if (!TICKET_CLASSES.includes(ticketClass)) {
            errors.push({ field: 'ticketClass', message: `ticketClass must be one of: ${TICKET_CLASSES.join(', ')}.` });
        } else {
            applied.ticketClass = ticketClass;
            mongoFilter.ticketClass = ticketClass; // exact match
        }
    }

    // createdAt is saved as an ISO string (2026-11-20T15:30:00.000Z). ISO strings in UTC
    // sort the same way as dates, so we can compare them with $gte and $lt.
    const range = {};

    if (createdAfter !== undefined && createdAfter !== '') {
        const start = parseDay(createdAfter);
        if (!start) {
            errors.push({ field: 'createdAfter', message: 'createdAfter must be a real date in the format YYYY-MM-DD.' });
        } else {
            applied.createdAfter = createdAfter;
            range.$gte = start.toISOString();
        }
    }

    if (createdBefore !== undefined && createdBefore !== '') {
        const end = parseDay(createdBefore);
        if (!end) {
            errors.push({ field: 'createdBefore', message: 'createdBefore must be a real date in the format YYYY-MM-DD.' });
        } else {
            applied.createdBefore = createdBefore;
            // The end day is included, so we stop at the start of the next day.
            range.$lt = new Date(end.getTime() + ONE_DAY_MS).toISOString();
        }
    }

    if (applied.createdAfter && applied.createdBefore && applied.createdAfter > applied.createdBefore) {
        errors.push({ field: 'createdAfter', message: 'createdAfter must be the same day as createdBefore or earlier.' });
    }

    if (Object.keys(range).length > 0) {
        mongoFilter.createdAt = range;
    }

    return { applied, mongoFilter, errors };
};

const getBookingsApi = async (req, res) => {
    const listQuery = parseBookingListQuery(req.query);
    const filters = parseBookingFilters(req.query);
    const errors = [...listQuery.errors, ...filters.errors];
    if (errors.length > 0) {
        return res.status(400).json({ errors });
    }
    const { page, limit, sort, order } = listQuery;

    try {
        // Admins see every booking. Customers only see bookings where they are a passenger.
        // The user's filters are added on top, so a customer can never see more than their own bookings.
        let filter = { ...filters.mongoFilter };
        if (!isAdmin(req)) {
            const email = await getSessionEmail(req);
            if (!email) {
                return res.status(401).json({ message: 'Authentication required' });
            }
            filter = { ...filter, ...passengerEmailFilter(email) };
        }

        const { bookings, totalItems } = await getBookingsPage({
            filter,
            page,
            limit,
            sort,
            order: order === 'asc' ? 1 : -1
        });

        return res.status(200).json({
            data: bookings,
            query: { ...filters.applied, sort, order },
            pagination: buildPaginationMeta(page, limit, totalItems)
        });
    } catch (error) {
        console.error('GET /api/bookings failed:', error.message);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

// GET /api/bookings/:id: one booking, with the same access rule as PUT and DELETE.
const getBookingApi = async (req, res) => {
    try {
        const access = await loadBookingForUser(req, 'You can only see bookings where you are a passenger');
        if (access.error) {
            return res.status(access.status).json({ error: access.error });
        }
        return res.status(200).json(access.booking);
    } catch (error) {
        console.error(`GET /api/bookings/${req.params.id} failed:`, error.message);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

const updateBookingApi = async (req, res) => {
    const { errors, changes } = validateBookingChanges(req.body);
    if (errors.length > 0) {
        return res.status(400).json({ error: 'Invalid booking data', details: errors });
    }

    try {
        const access = await loadBookingForChange(req);
        if (access.error) {
            return res.status(access.status).json({ error: access.error });
        }
        const updated = await updateBookingById(req.params.id, changes);
        return res.status(200).json(updated);
    } catch (error) {
        console.error(`PUT /api/bookings/${req.params.id} failed:`, error.message);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

const deleteBookingApi = async (req, res) => {
    try {
        const access = await loadBookingForChange(req);
        if (access.error) {
            return res.status(access.status).json({ error: access.error });
        }
        await deleteBookingById(req.params.id);
        return res.status(204).end();
    } catch (error) {
        console.error(`DELETE /api/bookings/${req.params.id} failed:`, error.message);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

const bookingAdminPage = (req, res) => {
    return res.render('admin/bookings', {
        title: 'Booking Admin',
        isAdminUser: isAdmin(req),
        ticketClasses: TICKET_CLASSES,
        daysOfWeek: DAYS_OF_WEEK
    });
};

/**
 * API controller: returns the bookings for the signed-in user (user dashboard).
 * The email comes from the user's account, never from the request, so users cannot ask for other people's bookings.
 */
const getMyBookings = async (req, res) => {
    try {
        const user = await findUserById(req.user.id);

        if (!user) {
            return res.status(401).json({
                error: 'Authentication required'
            });
        }

        const bookings = await getBookingsByPassengerEmail(user.email);

        return res.status(200).json(bookings);
    } catch (error) {
        console.error('Error fetching bookings:', error);

        return res.status(500).json({
            error: 'Failed to fetch bookings'
        });
    }
};

export { getMyBookings, getBookingsApi, getBookingApi, updateBookingApi, deleteBookingApi, bookingAdminPage, validateBookingChanges };
