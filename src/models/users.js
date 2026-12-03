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

/**
 * Gets one page of users for the user admin page.
 * passwordHash is never selected, so it cannot reach a response.
 *
 * @param {object} options - Values already validated by the controller.
 * @param {number} options.page - Page number, starting at 1.
 * @param {number} options.limit - Users per page.
 * @param {string} options.sort - Field to sort by (an allowed field).
 * @param {string} options.order - "asc" or "desc".
 * @returns {Promise<{ users: Array, totalItems: number }>}
 */
const getPaginatedUsers = async ({ page, limit, sort, order }) => {
    const filter = {};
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