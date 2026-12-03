// src/controllers/user-admin.js
import { getPaginatedUsers } from '../models/users.js';
import { parsePaginationQuery, buildPaginationMetadata } from '../includes/pagination.js';

// Only these fields can be used to sort the user list.
const ALLOWED_SORT_FIELDS = ['username', 'display_name', 'email'];

// Only these roles can be used to filter the user list (they match the Role schema).
const ALLOWED_ROLES = ['customer', 'admin'];

const MAX_SEARCH_LENGTH = 100;

const PAGINATION_RULES = {
    defaultLimit: 10,
    maxLimit: 50,
    allowedSortFields: ALLOWED_SORT_FIELDS,
    defaultSort: 'username',
    defaultOrder: 'asc'
};

/**
 * Reads and validates the search (q) and role filters from a query object.
 * q is trimmed, and must be one text value of 1 to 100 characters. role must be a supported role.
 * Missing filters are null, which means "not applied".
 */
const parseFilterQuery = (query) => {
    const errors = [];
    const values = { q: null, role: null };

    if (query.q !== undefined) {
        if (typeof query.q !== 'string') {
            errors.push({ field: 'q', message: 'q must be a single text value.' });
        } else {
            const searchText = query.q.trim();

            if (searchText.length < 1 || searchText.length > MAX_SEARCH_LENGTH) {
                errors.push({ field: 'q', message: `q must be between 1 and ${MAX_SEARCH_LENGTH} characters.` });
            } else {
                values.q = searchText;
            }
        }
    }

    if (query.role !== undefined) {
        if (typeof query.role !== 'string' || !ALLOWED_ROLES.includes(query.role)) {
            errors.push({ field: 'role', message: `role must be one of: ${ALLOWED_ROLES.join(', ')}.` });
        } else {
            values.role = query.role;
        }
    }

    return { values, errors };
};

/**
 * API controller: returns one page of users with metadata about the query.
 * Supports page, limit, sort, order, q (search), and role (filter).
 */
const getUsersApi = async (req, res) => {
    const pagination = parsePaginationQuery(req.query, PAGINATION_RULES);
    const filters = parseFilterQuery(req.query);
    const errors = [...pagination.errors, ...filters.errors];

    if (errors.length > 0) {
        return res.status(400).json({
            error: 'Invalid query parameters',
            errors
        });
    }

    try {
        const { users, totalItems } = await getPaginatedUsers({ ...pagination.values, ...filters.values });

        return res.status(200).json({
            data: users,
            query: {
                q: filters.values.q,
                role: filters.values.role,
                sort: pagination.values.sort,
                order: pagination.values.order
            },
            pagination: buildPaginationMetadata({
                page: pagination.values.page,
                limit: pagination.values.limit,
                totalItems
            })
        });
    } catch (error) {
        console.error('Error fetching users:', error);

        return res.status(500).json({
            error: 'Failed to fetch users'
        });
    }
};

/**
 * EJS controller: renders the user admin page.
 * The list itself is loaded by the browser from GET /api/users.
 */
const userAdminPage = (req, res) => {
    return res.render('users', { title: 'User Admin' });
};

export { getUsersApi, userAdminPage };
