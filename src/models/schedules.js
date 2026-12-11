// src/models/schedules.js
import schedule from './schemas/schedules.js';
import { getTripById } from './trips.js';

/**
 * Gets the schedules for a trip, optionally limited to a month.
 *
 * Schedules do not store months. A trip's operatingMonths decide which months
 * its schedules run in, so a month the trip does not operate in has no schedules.
 *
 * @param {string} tripId - The trip id, such as "alpine-panorama".
 * @param {number} [month] - Optional month number from 1 to 12.
 * @returns {Promise<Array|null>} The schedules (possibly empty), or null if the trip does not exist.
 */
const getSchedulesByTripId = async (tripId, month) => {
    const trip = await getTripById(tripId);

    if (!trip) {
        return null;
    }

    const operatingMonths = trip.operatingMonths ?? [];

    if (month !== undefined && !operatingMonths.includes(month)) {
        return [];
    }

    return schedule
        .find({ tripId })
        .select('-_id -__v')
        .sort({ departureTime: 1, id: 1 })
        .lean();
};

/**
 * Gets every schedule, sorted by trip and departure time.
 * Used by the trip admin page to offer the existing schedules as options.
 * @returns {Promise<Array>} All schedules.
 */
const getAllSchedules = async () => {
    return schedule
        .find({})
        .select('-_id -__v')
        .sort({ tripId: 1, departureTime: 1, id: 1 })
        .lean();
};

/**
 * Gets the schedules with the given numeric ids.
 * @param {number[]} ids - Schedule ids.
 * @returns {Promise<Array>} The schedules that exist (missing ids are skipped).
 */
const getSchedulesByIds = async (ids) => {
    return schedule.find({ id: { $in: ids } }).select('-_id -__v').lean();
};

/**
 * Moves the given schedules to a trip by changing their tripId.
 * @param {number[]} ids - Schedule ids.
 * @param {string} tripId - The trip that receives the schedules.
 */
const assignSchedulesToTrip = async (ids, tripId) => {
    if (ids.length === 0) {
        return;
    }
    await schedule.updateMany({ id: { $in: ids } }, { $set: { tripId } });
};

export { getSchedulesByTripId, getAllSchedules, getSchedulesByIds, assignSchedulesToTrip };
