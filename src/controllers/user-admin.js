// src/controllers/user-admin.js
import { getPaginatedUsers } from '../models/users.js';
import { parsePaginationQuery, buildPaginationMetadata } from '../includes/pagination.js';

// Only these fields can be used to sort the user list.
const ALLOWED_SORT_FIELDS = ['username', 'display_name', 'email'];

const PAGINATION_RULES = {
    defaultLimit: 10,
    maxLimit: 50,
    allowedSortFields: ALLOWED_SORT_FIELDS,
    defaultSort: 'username',
    defaultOrder: 'asc'
};

/**
 * API controller: returns one page of users with metadata about the query.
 */
const getUsersApi = async (req, res) => {
    const { values, errors } = parsePaginationQuery(req.query, PAGINATION_RULES);

    if (errors.length > 0) {
        return res.status(400).json({
            error: 'Invalid query parameters',
            errors
        });
    }

    try {
        const { users, totalItems } = await getPaginatedUsers(values);

        return res.status(200).json({
            data: users,
            query: {
                sort: values.sort,
                order: values.order
            },
            pagination: buildPaginationMetadata({
                page: values.page,
                limit: values.limit,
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
