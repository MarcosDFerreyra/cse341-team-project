// Loads the user list from the API and shows it with search, role filter, and Previous and Next controls.
const PAGE_SIZE = 10;
const SEARCH_DELAY_MS = 300;

const hookUserAdmin = async () => {
    const listEl = document.getElementById('users-list');
    const templateEl = document.getElementById('user-row-template');
    const loadingEl = document.getElementById('users-loading');
    const emptyEl = document.getElementById('users-empty');
    const errorEl = document.getElementById('users-error');
    const tableWrapperEl = document.getElementById('users-table-wrapper');
    const paginationEl = document.getElementById('users-pagination');
    const previousButton = document.getElementById('users-previous');
    const nextButton = document.getElementById('users-next');
    const pageInfoEl = document.getElementById('users-page-info');
    const summaryEl = document.getElementById('users-summary');
    const filterSummaryEl = document.getElementById('users-filter-summary');
    const filterFormEl = document.getElementById('user-filters');
    const searchInput = document.getElementById('user-search');
    const roleSelect = document.getElementById('user-role');
    const clearButton = document.getElementById('user-clear');

    if (!listEl || !templateEl) {
        return;
    }

    let latestRequest = 0;
    let currentPage = 1;
    let searchTimer = null;
    const filters = { q: '', role: '' };

    const showState = (state) => {
        loadingEl.hidden = state !== 'loading';
        emptyEl.hidden = state !== 'empty';
        errorEl.hidden = state !== 'error';
        tableWrapperEl.hidden = state !== 'none';
        paginationEl.hidden = state !== 'none';
    };

    const hasFilters = () => {
        return filters.q !== '' || filters.role !== '';
    };

    // Reads ?page=, ?q=, and ?role= from the address bar. Anything invalid is ignored.
    const readStateFromUrl = () => {
        const params = new URLSearchParams(window.location.search);
        const page = params.get('page');
        const q = (params.get('q') ?? '').trim().slice(0, 100);
        const role = params.get('role') ?? '';
        const roleIsInDropdown = Array.from(roleSelect.options).some((option) => option.value === role);

        filters.q = q;
        filters.role = roleIsInDropdown ? role : '';

        return /^[1-9]\d*$/.test(page ?? '') ? Number(page) : 1;
    };

    // Keeps the page and filters in the URL (without adding a history entry) so reload and sharing keep them.
    const writeStateToUrl = (page) => {
        const url = new URL(window.location.href);

        const setOrDelete = (name, value) => {
            if (value) {
                url.searchParams.set(name, value);
            } else {
                url.searchParams.delete(name);
            }
        };

        setOrDelete('page', page > 1 ? String(page) : '');
        setOrDelete('q', filters.q);
        setOrDelete('role', filters.role);

        history.replaceState(null, '', url);
    };

    const buildRequestUrl = (page) => {
        const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });

        if (filters.q) {
            params.set('q', filters.q);
        }

        if (filters.role) {
            params.set('role', filters.role);
        }

        return `/api/users?${params.toString()}`;
    };

    const renderUsers = (users) => {
        const fragment = document.createDocumentFragment();

        users.forEach((user) => {
            const row = templateEl.content.cloneNode(true);

            row.querySelector('[data-field="display-name"]').textContent = user.display_name;
            row.querySelector('[data-field="username"]').textContent = user.username;
            row.querySelector('[data-field="email"]').textContent = user.email;
            row.querySelector('[data-field="role"]').textContent = user.role ?? '-';

            fragment.append(row);
        });

        listEl.replaceChildren(fragment);
    };

    // Describes the filters the server says it applied (from the response's query metadata).
    const renderFilterSummary = (query) => {
        const parts = [];

        if (query.q) {
            parts.push(`search "${query.q}"`);
        }

        if (query.role) {
            parts.push(`role ${query.role}`);
        }

        filterSummaryEl.hidden = parts.length === 0;
        filterSummaryEl.textContent = parts.length === 0 ? '' : `Filtered by ${parts.join(' and ')}`;
    };

    const renderPagination = (pagination, shownCount) => {
        const firstItem = (pagination.page - 1) * pagination.limit + 1;
        const lastItem = firstItem + shownCount - 1;
        const noun = hasFilters() ? 'matching users' : 'users';

        previousButton.disabled = !pagination.hasPreviousPage;
        nextButton.disabled = !pagination.hasNextPage;
        pageInfoEl.textContent = `Page ${pagination.page} of ${pagination.totalPages}`;
        summaryEl.textContent = `Showing ${firstItem} to ${lastItem} of ${pagination.totalItems} ${noun}`;
    };

    const loadUsers = async (page) => {
        // Only the most recent request may update the page, even if responses arrive out of order.
        latestRequest += 1;
        const requestNumber = latestRequest;

        showState('loading');

        try {
            const response = await fetch(buildRequestUrl(page));

            if (requestNumber !== latestRequest) {
                return;
            }

            if (response.status === 401 || response.status === 403) {
                errorEl.textContent = response.status === 401
                    ? 'Your session has expired. Please log in again.'
                    : 'You do not have permission to view users.';
                showState('error');
                return;
            }

            if (response.status === 400) {
                errorEl.textContent = 'Those search or filter values are not valid. Please change them and try again.';
                showState('error');
                return;
            }

            if (!response.ok) {
                throw new Error(`Failed to load users (${response.status})`);
            }

            const { data, query, pagination } = await response.json();

            if (requestNumber !== latestRequest) {
                return;
            }

            // The requested page is past the end (for example, an old link): show the last page instead.
            if (data.length === 0 && pagination.totalItems > 0) {
                await loadUsers(pagination.totalPages);
                return;
            }

            currentPage = pagination.page;
            writeStateToUrl(currentPage);
            renderUsers(data);
            renderFilterSummary(query);
            renderPagination(pagination, data.length);
            emptyEl.textContent = hasFilters() ? 'No users match your search.' : 'No users found.';
            showState(data.length === 0 ? 'empty' : 'none');
        } catch (error) {
            if (requestNumber !== latestRequest) {
                return;
            }

            errorEl.textContent = 'Unable to load users right now. Please try again in a moment.';
            showState('error');
        }
    };

    // A new search or filter always starts again from page 1.
    const applyFilters = () => {
        clearTimeout(searchTimer);
        filters.q = searchInput.value.trim();
        filters.role = roleSelect.value;
        loadUsers(1);
    };

    searchInput.addEventListener('input', () => {
        // Wait until the user pauses typing, so one request is sent instead of one per key.
        clearTimeout(searchTimer);
        searchTimer = setTimeout(applyFilters, SEARCH_DELAY_MS);
    });

    roleSelect.addEventListener('change', applyFilters);

    filterFormEl.addEventListener('submit', (event) => {
        event.preventDefault();
        applyFilters();
    });

    clearButton.addEventListener('click', () => {
        searchInput.value = '';
        roleSelect.value = '';
        applyFilters();
    });

    previousButton.addEventListener('click', () => {
        loadUsers(currentPage - 1);
    });

    nextButton.addEventListener('click', () => {
        loadUsers(currentPage + 1);
    });

    const firstPage = readStateFromUrl();

    searchInput.value = filters.q;
    roleSelect.value = filters.role;

    await loadUsers(firstPage);
};

document.addEventListener('DOMContentLoaded', () => {
    hookUserAdmin();
});
