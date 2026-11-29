// Loads the user list from the API and shows it with Previous and Next controls.
const PAGE_SIZE = 10;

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

    if (!listEl || !templateEl) {
        return;
    }

    let latestRequest = 0;
    let currentPage = 1;

    const showState = (state) => {
        loadingEl.hidden = state !== 'loading';
        emptyEl.hidden = state !== 'empty';
        errorEl.hidden = state !== 'error';
        tableWrapperEl.hidden = state !== 'none';
        paginationEl.hidden = state !== 'none';
    };

    // Reads ?page= from the address bar. Anything that is not a whole number of 1 or more means page 1.
    const getPageFromUrl = () => {
        const page = new URLSearchParams(window.location.search).get('page');

        return /^[1-9]\d*$/.test(page ?? '') ? Number(page) : 1;
    };

    // Keeps the page number in the URL (without adding a history entry) so reload and sharing keep the page.
    const setPageInUrl = (page) => {
        const url = new URL(window.location.href);

        if (page > 1) {
            url.searchParams.set('page', page);
        } else {
            url.searchParams.delete('page');
        }

        history.replaceState(null, '', url);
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

    const renderPagination = (pagination, shownCount) => {
        const firstItem = (pagination.page - 1) * pagination.limit + 1;
        const lastItem = firstItem + shownCount - 1;

        previousButton.disabled = !pagination.hasPreviousPage;
        nextButton.disabled = !pagination.hasNextPage;
        pageInfoEl.textContent = `Page ${pagination.page} of ${pagination.totalPages}`;
        summaryEl.textContent = `Showing ${firstItem} to ${lastItem} of ${pagination.totalItems} users`;
    };

    const loadUsers = async (page) => {
        // Only the most recent request may update the page, even if responses arrive out of order.
        latestRequest += 1;
        const requestNumber = latestRequest;

        showState('loading');

        try {
            const response = await fetch(`/api/users?page=${page}&limit=${PAGE_SIZE}`);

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

            if (!response.ok) {
                throw new Error(`Failed to load users (${response.status})`);
            }

            const { data, pagination } = await response.json();

            if (requestNumber !== latestRequest) {
                return;
            }

            // The requested page is past the end (for example, an old link): show the last page instead.
            if (data.length === 0 && pagination.totalItems > 0) {
                await loadUsers(pagination.totalPages);
                return;
            }

            currentPage = pagination.page;
            setPageInUrl(currentPage);
            renderUsers(data);
            renderPagination(pagination, data.length);
            showState(data.length === 0 ? 'empty' : 'none');
        } catch (error) {
            if (requestNumber !== latestRequest) {
                return;
            }

            errorEl.textContent = 'Unable to load users right now. Please try again in a moment.';
            showState('error');
        }
    };

    previousButton.addEventListener('click', () => {
        loadUsers(currentPage - 1);
    });

    nextButton.addEventListener('click', () => {
        loadUsers(currentPage + 1);
    });

    await loadUsers(getPageFromUrl());
};

document.addEventListener('DOMContentLoaded', () => {
    hookUserAdmin();
});
