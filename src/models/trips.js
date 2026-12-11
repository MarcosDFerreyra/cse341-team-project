import Trip from './schemas/trips.js';

const getAllTrips = async () => {
    return await Trip.find({}).lean();
};

const getTripById = async (id) => {
    return await Trip.findOne({ id }, { _id: 0 }).lean();
};

const getPaginationsTrips = async ({ filter = {}, page, limit, sort, order })=> {
    const skip = (page - 1) * limit;
    const sortOptions = { [sort]: order };

    const [trips, totalTrips] = await Promise.all([
        Trip.find(filter).sort(sortOptions).skip(skip).limit(limit),
        Trip.countDocuments(filter)
    ]);

    return { trips, totalTrips };
}

/**
 * Creates a new trip. The data must already be validated by the controller.
 * @param {object} data - The trip fields.
 * @returns {Promise<object>} The new trip, without the MongoDB _id.
 */
const createTrip = async (data) => {
    const trip = await Trip.create(data);
    return trip.toJSON();
};

/**
 * Updates the given fields of a trip. Mongoose validators run on the changes.
 * @param {string} id - The custom id of the trip, such as "alpine-panorama".
 * @param {object} changes - Only the fields to change.
 * @returns {Promise<object|null>} The updated trip, or null if it does not exist.
 */
const updateTripById = async (id, changes) => {
    return await Trip.findOneAndUpdate(
        { id },
        { $set: changes },
        { returnDocument: 'after', runValidators: true, projection: { _id: 0 } }
    ).lean();
};

/**
 * Deletes a trip.
 * @param {string} id - The custom id of the trip.
 * @returns {Promise<boolean>} True if a trip was deleted.
 */
const deleteTripById = async (id) => {
    const result = await Trip.deleteOne({ id });
    return result.deletedCount === 1;
};

export {
    getAllTrips,
    getTripById,
    getPaginationsTrips,
    createTrip,
    updateTripById,
    deleteTripById
}
