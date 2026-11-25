// Shared helpers for list endpoints that use ?page= and ?limit=.

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

/**
 * Turns a query string value into a whole number of 1 or more.
 * @param {string|undefined} value - The raw value from req.query.
 * @param {number} defaultValue - Used when the value is missing.
 * @returns {number|null} The number, or null when the value is not valid.
 */
const parsePositiveInteger = (value, defaultValue) => {
    if (value === undefined || value === '') {
        return defaultValue;
    }
    // Only digits: this rejects "abc", "1.5", "-2", "1e3" and arrays like ?page=1&page=2.
    if (typeof value !== 'string' || !/^\d+$/.test(value)) {
        return null;
    }
    const number = Number(value);
    return number >= 1 ? number : null;
};

/**
 * Reads page and limit from the query string.
 * @param {object} query - req.query
 * @returns {{ page: number, limit: number, errors: Array<{field: string, message: string}> }}
 */
const parsePagination = (query = {}) => {
    const errors = [];
    const page = parsePositiveInteger(query.page, DEFAULT_PAGE);
    const limit = parsePositiveInteger(query.limit, DEFAULT_LIMIT);

    if (page === null) {
        errors.push({ field: 'page', message: 'page must be a whole number of 1 or more.' });
    }
    if (limit === null || limit > MAX_LIMIT) {
        errors.push({ field: 'limit', message: `limit must be a whole number between 1 and ${MAX_LIMIT}.` });
    }

    return { page, limit, errors };
};

/**
 * Builds the pagination metadata that goes next to the data in the response.
 * @param {number} page - Current page (starts at 1).
 * @param {number} limit - Items per page.
 * @param {number} totalItems - Number of items that match the query (all pages).
 */
const buildPaginationMeta = (page, limit, totalItems) => {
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

export { DEFAULT_LIMIT, MAX_LIMIT, parsePositiveInteger, parsePagination, buildPaginationMeta };
