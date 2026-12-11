
import station from "./schemas/stations.js";

// Retrieve all stations.
export async function getAllStations() {
    return station.find({}).lean();
}

// Retrieve one station using its custom ID.
export async function getStationById(id) {
    return station.findOne({ id }).lean();
}

// Returns the ids from the list that do not match any station.
export async function findMissingStationIds(ids) {
    const found = await station.find({ id: { $in: ids } }).select('id').lean();
    const existing = new Set(found.map((item) => item.id));
    return ids.filter((id) => !existing.has(id));
}
