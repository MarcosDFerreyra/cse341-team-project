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

export {
    getAllTrips,
    getTripById,
    getPaginationsTrips
}

