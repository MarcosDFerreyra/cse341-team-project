// src/includes/pagination.js
// Shared helpers for list endpoints that use page, limit, sort, and order query parameters.

const WHOLE_NUMBER = /^\d+$/;

// Query values are strings (or arrays/objects if the client repeats a name), so only accept plain whole numbers.
const parseWholeNumber = (value) => {
    if (typeof value !== 'string' || !WHOLE_NUMBER.test(value)) {
        return null;
    }

    const number = Number(value);

    return Number.isSafeInteger(number) ? number : null;
};

/**
 * Reads and validates page, limit, sort, and order from a query object.
 * Unsupported or missing values never reach the database: missing values get defaults,
 * invalid values are collected in `errors` so the controller can return a 400.
 *
 * @param {object} query - The request's query parameters.
 * @param {object} rules - Defaults and limits for this endpoint.
 * @returns {{ values: object, errors: Array<{ field: string, message: string }> }}
 */
const parsePaginationQuery = (query, { defaultLimit = 10, maxLimit = 50, allowedSortFields, defaultSort, defaultOrder = 'asc' }) => {
    const errors = [];
    const values = { page: 1, limit: defaultLimit, sort: defaultSort, order: defaultOrder };

    if (query.page !== undefined) {
        const page = parseWholeNumber(query.page);

        if (page === null || page < 1) {
            errors.push({ field: 'page', message: 'page must be a whole number of 1 or more.' });
        } else {
            values.page = page;
        }
    }

    if (query.limit !== undefined) {
        const limit = parseWholeNumber(query.limit);

        if (limit === null || limit < 1 || limit > maxLimit) {
            errors.push({ field: 'limit', message: `limit must be a whole number from 1 to ${maxLimit}.` });
        } else {
            values.limit = limit;
        }
    }

    if (query.sort !== undefined) {
        if (typeof query.sort !== 'string' || !allowedSortFields.includes(query.sort)) {
            errors.push({ field: 'sort', message: `sort must be one of: ${allowedSortFields.join(', ')}.` });
        } else {
            values.sort = query.sort;
        }
    }

    if (query.order !== undefined) {
        if (query.order !== 'asc' && query.order !== 'desc') {
            errors.push({ field: 'order', message: "order must be 'asc' or 'desc'." });
        } else {
            values.order = query.order;
        }
    }

    return { values, errors };
};

/**
 * Builds the pagination metadata for a response.
 * totalItems must be the number of records that match the query, not the size of the whole collection.
 */
const buildPaginationMetadata = ({ page, limit, totalItems }) => {
    const totalPages = Math.ceil(totalItems / limit);

    return {
        page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
    };
};

export { parsePaginationQuery, buildPaginationMetadata };
