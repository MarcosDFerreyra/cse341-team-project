// src/models/bookings.js
import Booking from './schemas/bookings.js';
import { getAllTrips } from './trips.js';

// Compare emails without caring about upper or lower case.
const CASE_INSENSITIVE = { locale: 'en', strength: 2 };

// Escape special characters so an email can be used safely inside a RegExp.
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Old bookings were saved without Mongoose, so emails may have capital letters.
// This regex matches the whole email and ignores case.
const emailMatcher = (email) => new RegExp(`^${escapeRegex(email.trim())}$`, 'i');

/**
 * Gets the bookings where one of the passengers has the given email, newest first.
 * Only the fields the dashboard needs are returned, so other passengers' details stay private.
 *
 * @param {string} email - The email address to look for.
 * @returns {Promise<Array>} The matching bookings (empty if there are none).
 */
const getBookingsByPassengerEmail = async (email) => {
    const bookings = await Booking
        .find({ 'passengers.email': email })
        .collation(CASE_INSENSITIVE)
        .sort({ createdAt: -1 })
        .lean();

    if (bookings.length === 0) {
        return [];
    }

    const trips = await getAllTrips();
    const tripNames = new Map(trips.map((trip) => [trip.id, trip.name]));

    return bookings.map((booking) => ({
        id: booking.id,
        tripId: booking.tripId,
        tripName: tripNames.get(booking.tripId) ?? booking.tripId,
        ticketClass: booking.ticketClass,
        selectedDay: booking.selectedDay,
        passengerCount: booking.passengers.length,
        createdAt: booking.createdAt
    }));
};

// Booking admin page: the filter that limits a customer to their own bookings.
const passengerEmailFilter = (email) => ({ 'passengers.email': emailMatcher(email) });

/**
 * Booking admin page: one page of bookings plus the total number of matches.
 * The two queries run at the same time, and both use the same filter,
 * so totalItems always counts the filtered bookings, not the whole collection.
 */
const getBookingsPage = async ({ filter = {}, page, limit, sort, order }) => {
    const skip = (page - 1) * limit;
    // "id" is unique, so it breaks ties and keeps the order stable between pages.
    const sortOptions = sort === 'id' ? { id: order } : { [sort]: order, id: order };

    const [bookings, totalItems] = await Promise.all([
        Booking.find(filter, { _id: 0 }).sort(sortOptions).skip(skip).limit(limit).lean(),
        Booking.countDocuments(filter)
    ]);
    return { bookings, totalItems };
};

const getBookingById = async (id) => {
    return await Booking.findOne({ id }, { _id: 0 }).lean();
};

const updateBookingById = async (id, changes) => {
    return await Booking.findOneAndUpdate(
        { id },
        { $set: changes },
        { returnDocument: 'after', runValidators: true, projection: { _id: 0 } }
    ).lean();
};

const deleteBookingById = async (id) => {
    const result = await Booking.deleteOne({ id });
    return result.deletedCount === 1;
};

const isPassenger = (booking, email) => {
    const matcher = emailMatcher(email);
    return (booking.passengers || []).some((passenger) => matcher.test(passenger.email || ''));
};

export {
    getBookingsByPassengerEmail,
    passengerEmailFilter,
    getBookingsPage,
    getBookingById,
    updateBookingById,
    deleteBookingById,
    isPassenger
};
