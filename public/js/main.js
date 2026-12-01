

const hookTrainsCatalog = async () => {
    const listEl = document.getElementById('trains-list');
    const templateEl = document.getElementById('train-card-template');
    const loadingEl = document.getElementById('trains-loading');
    const errorEl = document.getElementById('trains-error');

    // Search and filter elements
    const searchEl = document.getElementById('trains-search');
    const operatorEl = document.getElementById('trains-operator');
    const typeEl = document.getElementById('trains-type');
    const powerEl = document.getElementById('trains-power');
    const sortEl = document.getElementById('trains-sort');
    const sortOrderEl = document.getElementById('trains-sort-order');

    // Pagination elements
    const paginationEl = document.getElementById('trains-pagination');
    const prevBtn = document.getElementById('trains-prev');
    const nextBtn = document.getElementById('trains-next');
    const pageInfoEl = document.getElementById('trains-page-info');

    if (!listEl || !templateEl) {
        return;
    }

    const limit = 10;
    let currentPage = 1;
    let pagination = null;
    let activeController = null;

    // Populate filter options using the available train records.
    const populateFilterOptions = async () => {
        const response = await fetch('/api/trains?limit=50');

        if (!response.ok) {
            throw new Error('Failed to load train filter options.');
        }

        const payload = await response.json();
        const trains = payload.trains || [];

        const populateSelect = (selectEl, field, defaultLabel) => {
            if (!selectEl) return;

            const values = [...new Set(
                trains.map((train) => train[field]).filter(Boolean)
            )].sort();

            values.forEach((value) => {
                const option = document.createElement('option');
                option.value = value;
                option.textContent = value;
                selectEl.appendChild(option);
            });
        };

        populateSelect(operatorEl, 'operator', 'All Operators');
        populateSelect(typeEl, 'type', 'All Train Types');
        populateSelect(powerEl, 'powerSource', 'All Power Sources');
    };

    // Fetch and display trains using the selected search and filters.
    const loadTrains = async () => {
        if (activeController) {
            activeController.abort();
        }

        activeController = new AbortController();

        try {
            if (loadingEl) loadingEl.hidden = false;
            if (errorEl) errorEl.hidden = true;

            const params = new URLSearchParams({
                page: currentPage,
                limit
            });

            if (searchEl?.value.trim()) {
                params.set('search', searchEl.value.trim());
            }

            if (operatorEl?.value) {
                params.set('operator', operatorEl.value);
            }

            if (typeEl?.value) {
                params.set('type', typeEl.value);
            }

            if (powerEl?.value) {
                params.set('powerSource', powerEl.value);
            }

            if (sortEl?.value) {
                params.set('sortBy', sortEl.value);
                params.set('sortOrder', sortOrderEl?.value || 'asc');
            }

            const response = await fetch(
                `/api/trains?${params.toString()}`,
                { signal: activeController.signal }
            );

            if (!response.ok) {
                throw new Error(`Failed to load trains (${response.status})`);
            }

            const payload = await response.json();
            const trains = payload.trains || [];
            pagination = payload.pagination;

            const fragment = document.createDocumentFragment();

            trains.forEach((train) => {
                const card = templateEl.content.cloneNode(true);
                const imageEl = card.querySelector('[data-field="image"]');

                imageEl.src = train.imageUrl;
                imageEl.alt = train.imageAlt || `${train.name} train`;

                card.querySelector('[data-field="name"]').textContent = train.name;
                card.querySelector('[data-field="operator"]').textContent = train.operator;
                card.querySelector('[data-field="type"]').textContent = train.type;
                card.querySelector('[data-field="speed"]').textContent = `${train.maxSpeedKmh} km/h`;
                card.querySelector('[data-field="seats"]').textContent = `${train.capacity} seats`;
                card.querySelector('[data-field="power"]').textContent = train.powerSource;
                card.querySelector('[data-field="description"]').textContent = train.description;
                card.querySelector('[data-field="best-for"]').textContent = train.bestFor;

                fragment.appendChild(card);
            });

            listEl.replaceChildren(fragment);

            // Update pagination information and controls.
            if (paginationEl && pagination) {
                paginationEl.hidden = false;

                pageInfoEl.textContent = pagination.totalItems === 0
                    ? 'No trains found'
                    : `Page ${pagination.page} of ${pagination.totalPages}`;

                if (prevBtn) {
                    prevBtn.disabled = !pagination.hasPreviousPage;
                }

                if (nextBtn) {
                    nextBtn.disabled = !pagination.hasNextPage;
                }
            }

            if (loadingEl) loadingEl.hidden = true;
        } catch (error) {
            if (error.name === 'AbortError') return;

            if (loadingEl) loadingEl.hidden = true;

            if (errorEl) {
                errorEl.hidden = false;
                errorEl.textContent =
                    'Unable to load trains right now. Please try again in a moment.';
            }
        }
    };

    // Reset to the first page whenever search or filters change.
    const handleFilterChange = () => {
        currentPage = 1;
        loadTrains();
    };

    searchEl?.addEventListener('input', handleFilterChange);
    operatorEl?.addEventListener('change', handleFilterChange);
    typeEl?.addEventListener('change', handleFilterChange);
    powerEl?.addEventListener('change', handleFilterChange);
    sortEl?.addEventListener('change', handleFilterChange);
    sortOrderEl?.addEventListener('change', handleFilterChange);

    // Previous page.
    prevBtn?.addEventListener('click', () => {
        if (pagination?.hasPreviousPage) {
            currentPage--;
            loadTrains();
        }
    });

    // Next page.
    nextBtn?.addEventListener('click', () => {
        if (pagination?.hasNextPage) {
            currentPage++;
            loadTrains();
        }
    });

    try {
        await populateFilterOptions();
        await loadTrains();
    } catch (error) {
        if (loadingEl) loadingEl.hidden = true;

        if (errorEl) {
            errorEl.hidden = false;
            errorEl.textContent =
                'Unable to load trains right now. Please try again in a moment.';
        }
    }
};


const hookTripSchedules = async () => {
    const listEl = document.getElementById('schedules-list');
    const templateEl = document.getElementById('schedule-card-template');
    const monthSelect = document.getElementById('schedule-month-filter');
    const loadingEl = document.getElementById('schedules-loading');
    const emptyEl = document.getElementById('schedules-empty');
    const errorEl = document.getElementById('schedules-error');

    if (!listEl || !templateEl) {
        return;
    }

    const tripId = listEl.dataset.tripId;
    let latestRequest = 0;

    const showState = (state) => {
        loadingEl.hidden = state !== 'loading';
        emptyEl.hidden = state !== 'empty';
        errorEl.hidden = state !== 'error';
    };

    const renderSchedules = (schedules) => {
        const fragment = document.createDocumentFragment();

        schedules.forEach((schedule) => {
            const card = templateEl.content.cloneNode(true);
            const daysEl = card.querySelector('[data-field="days"]');

            card.querySelector('[data-field="departure"]').textContent = schedule.departureTime;
            card.querySelector('[data-field="arrival"]').textContent = schedule.arrivalTime;
            card.querySelector('[data-field="book-link"]').href = `/trips/booking/${schedule.id}`;

            schedule.daysOfWeek.forEach((day) => {
                const badge = document.createElement('span');

                badge.className = 'day-badge';
                badge.textContent = day.substring(0, 3);
                daysEl.append(badge);
            });

            fragment.append(card);
        });

        listEl.replaceChildren(fragment);
    };

    const loadSchedules = async (month) => {
        // Only the most recent request may update the page, even if responses arrive out of order.
        latestRequest += 1;
        const requestNumber = latestRequest;

        let url = `/api/trips/${encodeURIComponent(tripId)}/schedules`;
        if (month) {
            url += `?month=${encodeURIComponent(month)}`;
        }

        listEl.replaceChildren();
        showState('loading');

        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Failed to load schedules (${response.status})`);
            }

            const schedules = await response.json();
            if (requestNumber !== latestRequest) {
                return;
            }

            renderSchedules(schedules);
            showState(schedules.length === 0 ? 'empty' : 'none');
        } catch (error) {
            if (requestNumber !== latestRequest) {
                return;
            }

            errorEl.textContent = 'Unable to load schedules right now. Please try again in a moment.';
            showState('error');
        }
    };

    if (monthSelect) {
        monthSelect.addEventListener('change', () => {
            loadSchedules(monthSelect.value);
        });
    }

    await loadSchedules(monthSelect ? monthSelect.value : '');
};

const hookTripGrid = async () => {
    const list = document.getElementById("trips-list");
    const template = document.getElementById("trips-card-template");
    const loading = document.getElementById("trips-loading");
    const errorTrip = document.getElementById("trips-error");

    if (!list || !template)
        return;

    try {
        const trips = await fetchTrips();
        applyFilters(trips);
        const regionSelect = document.getElementById('region-filter');
        const seasonSelect = document.getElementById('season-filter');

        if (regionSelect) {
            regionSelect.addEventListener('change', () => applyFilters(trips));
        }
        if (seasonSelect) {
            seasonSelect.addEventListener('change', () => applyFilters(trips));
        }
        if (loading) {
            loading.hidden = true;
        }
    }
    catch (error) {
        if (loading) {
            loading.hidden = true;
        }
        if (errorTrip) {
            errorTrip.hidden = false;
            errorTrip.textContent = 'Unable to load trips right now. Please try again in a moment.';
        }
    }
};

const applyFilters = (trips) => {
    const regionSelect = document.getElementById('region-filter');
    const seasonSelect = document.getElementById('season-filter');
    const list = document.getElementById('trips-list');
    if (regionSelect && seasonSelect) {
        const region = regionSelect.value;
        const season = seasonSelect.value
        const filter = trips.filter((trip) =>
            (region === 'all' || trip.region === region) &&
            (season === 'all' || trip.bestSeason === season)
        );

        list.replaceChildren(renderTrips(filter));

        const url = new URL(window.location.href);

        if (region === 'all') {
            url.searchParams.delete('region');
        } else {
            url.searchParams.set('region', region);
        }

        if (season === 'all') {
            url.searchParams.delete('season');
        } else {
            url.searchParams.set('season', season);
        }

        history.replaceState(null, '', url);
    }

};

const fetchTrips = async () => {
    const response = await fetch("/api/trips")
    if (!response.ok)
        throw new Error(`failed to load trips (${response.status})`);

    const response_json = await response.json();
    const trips = response_json;
    return trips;
};

const renderTrips = (trips) => {
    const template = document.getElementById("trips-card-template");
    const fragment = document.createDocumentFragment();

    trips.forEach((trip) => {
        const card = template.content.cloneNode(true);

        const cardEl = card.querySelector(".route-card");
        cardEl.classList.add(trip.region);

        card.querySelector(".view-details-btn").href = `/trips/${trip.id}`;

        card.querySelector(".route-name").textContent = trip.name;
        card.querySelector(".route-region").textContent = trip.region;
        card.querySelector(".start-station").textContent = trip.startStation;
        card.querySelector(".end-station").textContent = trip.endStation;
        card.querySelector(".duration-value").textContent = trip.duration;
        card.querySelector(".distance-value").textContent = trip.distance;

        card.querySelector(".season-badge").classList.add(`season-${trip.bestSeason}`);
        card.querySelector(".season-value").textContent = trip.bestSeason;

        card.querySelector(".route-description").textContent = trip.description;

        const highlightsList = card.querySelector(".highlights-list");
        (trip.highlights || []).forEach((highlight) => {
            const tag = document.createElement("span");
            tag.classList.add("highlight-tag");
            tag.textContent = highlight;
            highlightsList.appendChild(tag);
        });

        fragment.appendChild(card);

    });
    return fragment;
};

document.addEventListener('DOMContentLoaded', () => {
    hookTrainsCatalog();
    hookTripSchedules();
    hookTripGrid();
});