import { Role } from "./schemas/roles.js";
import { User } from "./schemas/users.js";
import bcrypt from "bcrypt";

const createUser = async(display_name, username, email, password) => {
    const customer_role = await Role.findOne({ name: "customer" });
    if (!customer_role)
        throw new Error("Default role not found");
    const passwordHash = await bcrypt.hash(password, 12);

    const newUser = await User.create({
        display_name,
        username,
        email,
        passwordHash,
        role: customer_role._id
    });
    return newUser._id.toString()
};

const findUserByEmail = async (email) => {
    return await User.findOne({ email }).populate("role");
}

const findUserById = async (id) => {
    return await User.findById(id);
};

// Compare and sort text without caring about upper or lower case.
const CASE_INSENSITIVE = { locale: 'en', strength: 2 };

// Escapes the characters that have a special meaning in a regular expression,
// so the text a user types is always searched for literally.
const escapeRegex = (text) => {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Builds the MongoDB filter for the user list from the (already validated) search and role.
 *
 * @returns {Promise<object|null>} The filter, or null if the requested role does not exist (so nothing can match).
 */
const buildUserFilter = async ({ q, role }) => {
    const filter = {};

    if (role) {
        const roleDocument = await Role.findOne({ name: role }).lean();

        if (!roleDocument) {
            return null;
        }

        filter.role = roleDocument._id;
    }

    if (q) {
        const pattern = new RegExp(escapeRegex(q), 'i');

        filter.$or = [
            { display_name: pattern },
            { username: pattern },
            { email: pattern }
        ];
    }

    return filter;
};

/**
 * Gets one page of users for the user admin page, optionally filtered by role and a search keyword.
 * passwordHash is never selected, so it cannot reach a response.
 *
 * @param {object} options - Values already validated by the controller.
 * @param {number} options.page - Page number, starting at 1.
 * @param {number} options.limit - Users per page.
 * @param {string} options.sort - Field to sort by (an allowed field).
 * @param {string} options.order - "asc" or "desc".
 * @param {string|null} [options.q] - Keyword to find in the display name, username, or email.
 * @param {string|null} [options.role] - Role name to filter by.
 * @returns {Promise<{ users: Array, totalItems: number }>} totalItems counts only the matching users.
 */
const getPaginatedUsers = async ({ page, limit, sort, order, q = null, role = null }) => {
    const filter = await buildUserFilter({ q, role });

    if (filter === null) {
        return { users: [], totalItems: 0 };
    }

    const skip = (page - 1) * limit;

    // _id breaks ties, so users with the same display name never swap places between pages.
    const sortOptions = { [sort]: order === 'desc' ? -1 : 1, _id: 1 };

    const [users, totalItems] = await Promise.all([
        User.find(filter)
            .select('display_name username email role')
            .populate('role', 'name')
            .collation(CASE_INSENSITIVE)
            .sort(sortOptions)
            .skip(skip)
            .limit(limit)
            .lean(),
        User.countDocuments(filter)
    ]);

    return {
        users: users.map((user) => ({
            id: user._id.toString(),
            display_name: user.display_name,
            username: user.username,
            email: user.email,
            role: user.role?.name ?? null
        })),
        totalItems
    };
};

const verifyPassword = async (password, password_hash) => {
    return bcrypt.compare(password, password_hash);
}
export {
    createUser, findUserByEmail, findUserById, getPaginatedUsers, verifyPassword};