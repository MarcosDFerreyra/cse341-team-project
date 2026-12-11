// Trip admin page: loads every trip from the API and lets an admin edit or
// delete trips without reloading the page.

const listEl = document.getElementById('trips-list');
const tableEl = document.getElementById('trips-table');
const rowTemplate = document.getElementById('trip-row-template');
const loadingEl = document.getElementById('trips-loading');
const errorEl = document.getElementById('trips-error');
const emptyEl = document.getElementById('trips-empty');
const statusEl = document.getElementById('trips-status');

const dialog = document.getElementById('trip-edit-dialog');
const form = document.getElementById('trip-edit-form');
const monthsEl = document.getElementById('edit-months');
const schedulesEl = document.getElementById('edit-schedules');
const editErrorEl = document.getElementById('edit-error');

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// The API returns at most 50 trips per page, so the list is loaded page by page.
const PAGE_SIZE = 50;

// Data from the last API calls, so the table and the edit form can use it.
let tripsById = new Map();
let stationsById = new Map();
let schedules = [];
let editingId = null;

const showStatus = (message) => {
    statusEl.textContent = message;
};

// If the session expired, the API returns 401: send the user to the login page.
const handleUnauthorized = (response) => {
    if (response.status === 401) {
        window.location.href = '/login';
        return true;
    }
    return false;
};

const readError = async (response) => {
    try {
        const body = await response.json();
        if (body.details) return `${body.error}: ${body.details.join('; ')}`;
        return body.error || body.message || `Request failed (${response.status})`;
    } catch {
        return `Request failed (${response.status})`;
    }
};

const fetchJson = async (url) => {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (handleUnauthorized(response)) return null;
    if (!response.ok) throw new Error(await readError(response));
    return response.json();
};

// Loads every trip, following the pagination until there are no more pages.
const fetchAllTrips = async () => {
    const trips = [];
    let page = 1;
    let hasNextPage = true;

    while (hasNextPage) {
        const body = await fetchJson(`/api/trips?page=${page}&limit=${PAGE_SIZE}&sort=name`);
        if (!body) return null;
        trips.push(...body.data);
        hasNextPage = body.pagination.nextPage;
        page += 1;
    }

    return trips;
};

const stationName = (id) => stationsById.get(id)?.name || id;

const schedulesForTrip = (tripId) => schedules.filter((schedule) => schedule.tripId === tripId);

const describeSchedule = (schedule) => {
    const days = (schedule.daysOfWeek || []).map((day) => day.slice(0, 3)).join(', ');
    return `#${schedule.id} · ${schedule.departureTime}–${schedule.arrivalTime} · ${days}`;
};

const renderTrips = (trips) => {
    tripsById = new Map(trips.map((trip) => [trip.id, trip]));
    const fragment = document.createDocumentFragment();

    trips.forEach((trip) => {
        const row = rowTemplate.content.cloneNode(true);
        row.querySelector('[data-field="name"]').textContent = trip.name;
        row.querySelector('[data-field="id"]').textContent = trip.id;
        row.querySelector('[data-field="region"]').textContent = trip.region;
        row.querySelector('[data-field="season"]').textContent = trip.bestSeason;
        row.querySelector('[data-field="route"]').textContent =
            `${stationName(trip.startStation)} → ${stationName(trip.endStation)}`;
        row.querySelector('[data-field="duration"]').textContent = trip.duration;
        row.querySelector('[data-field="distance"]').textContent = `${trip.distance} km`;
        row.querySelector('[data-field="schedules"]').textContent = schedulesForTrip(trip.id).length;
        row.querySelector('[data-action="edit"]').dataset.id = trip.id;
        row.querySelector('[data-action="delete"]').dataset.id = trip.id;
        fragment.appendChild(row);
    });

    listEl.replaceChildren(fragment);
    tableEl.hidden = trips.length === 0;
    emptyEl.hidden = trips.length !== 0;
};

// Loads the trips and the schedules (the table shows how many each trip has).
const loadTrips = async () => {
    errorEl.hidden = true;
    try {
        const [trips, allSchedules] = await Promise.all([fetchAllTrips(), fetchJson('/api/schedules')]);
        if (!trips || !allSchedules) return;
        schedules = allSchedules;
        renderTrips(trips);
    } catch (error) {
        errorEl.textContent = `Could not load trips. ${error.message}`;
        errorEl.hidden = false;
    } finally {
        loadingEl.hidden = true;
    }
};

// Stations only change outside this page, so they are loaded once.
const loadStations = async () => {
    const stations = await fetchJson('/api/stations');
    if (!stations) return;
    stationsById = new Map(stations.map((station) => [station.id, station]));
};

const fillStationSelect = (select, selectedId) => {
    const options = [...stationsById.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((station) => new Option(`${station.name} (${station.prefecture})`, station.id));
    select.replaceChildren(...options);
    select.value = selectedId;
};

// Adds the trip's season to the list if it is not one of the four default ones.
const setSeason = (season) => {
    const select = form.elements.bestSeason;
    if (![...select.options].some((option) => option.value === season)) {
        select.add(new Option(season, season));
    }
    select.value = season;
};

const renderMonthCheckboxes = (selectedMonths = []) => {
    const items = MONTH_NAMES.map((name, index) => {
        const month = index + 1;
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.value = month;
        input.checked = selectedMonths.includes(month);
        label.append(input, ` ${name}`);
        return label;
    });
    monthsEl.replaceChildren(...items);
};

const renderScheduleCheckboxes = (tripId) => {
    if (schedules.length === 0) {
        schedulesEl.textContent = 'There are no schedules yet.';
        return;
    }

    const items = schedules.map((schedule) => {
        const ownSchedule = schedule.tripId === tripId;
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.value = schedule.id;
        input.checked = ownSchedule;
        // A schedule always belongs to a trip, so it cannot be removed from here.
        input.disabled = ownSchedule;

        const owner = ownSchedule ? 'this trip' : (tripsById.get(schedule.tripId)?.name || schedule.tripId);
        label.append(input, ` ${describeSchedule(schedule)} — currently: ${owner}`);
        return label;
    });
    schedulesEl.replaceChildren(...items);
};

const openEditDialog = (id) => {
    const trip = tripsById.get(id);
    if (!trip) return;

    editingId = id;
    document.getElementById('edit-trip-id').textContent = id;
    form.elements.name.value = trip.name || '';
    form.elements.description.value = trip.description || '';
    form.elements.region.value = trip.region || '';
    setSeason(trip.bestSeason || 'spring');
    fillStationSelect(form.elements.startStation, trip.startStation);
    fillStationSelect(form.elements.endStation, trip.endStation);
    form.elements.duration.value = trip.duration || '';
    form.elements.distance.value = trip.distance ?? '';
    form.elements.highlights.value = (trip.highlights || []).join('\n');
    renderMonthCheckboxes(trip.operatingMonths);
    renderScheduleCheckboxes(id);
    editErrorEl.hidden = true;
    dialog.showModal();
};

const checkedValues = (container) =>
    [...container.querySelectorAll('input[type="checkbox"]:checked')].map((input) => Number(input.value));

const readTripFromForm = () => ({
    name: form.elements.name.value.trim(),
    description: form.elements.description.value.trim(),
    region: form.elements.region.value.trim(),
    bestSeason: form.elements.bestSeason.value,
    startStation: form.elements.startStation.value,
    endStation: form.elements.endStation.value,
    duration: form.elements.duration.value.trim(),
    distance: Number(form.elements.distance.value),
    highlights: form.elements.highlights.value.split('\n').map((line) => line.trim()).filter(Boolean),
    operatingMonths: checkedValues(monthsEl),
    scheduleIds: checkedValues(schedulesEl)
});

const showEditError = (message) => {
    editErrorEl.textContent = message;
    editErrorEl.hidden = false;
};

const saveTrip = async (event) => {
    event.preventDefault();
    const changes = readTripFromForm();

    if (changes.operatingMonths.length === 0) {
        showEditError('Select at least one operating month.');
        return;
    }
    if (changes.startStation === changes.endStation) {
        showEditError('The start and end stations must be different.');
        return;
    }

    const response = await fetch(`/api/trips/${encodeURIComponent(editingId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(changes)
    });
    if (handleUnauthorized(response)) return;

    if (!response.ok) {
        showEditError(await readError(response));
        return;
    }

    dialog.close();
    showStatus(`Trip ${editingId} was updated.`);
    await loadTrips();
};

const deleteTrip = async (id) => {
    const trip = tripsById.get(id);
    if (!window.confirm(`Delete the trip "${trip?.name || id}"? This cannot be undone.`)) return;

    const response = await fetch(`/api/trips/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (handleUnauthorized(response)) return;

    if (response.status !== 204) {
        showStatus(`Could not delete trip ${id}. ${await readError(response)}`);
        return;
    }

    showStatus(`Trip ${id} was deleted.`);
    await loadTrips();
};

// One click listener for the whole table (event delegation), so the rows
// still work after the list is rebuilt.
listEl.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    if (button.dataset.action === 'edit') openEditDialog(button.dataset.id);
    if (button.dataset.action === 'delete') deleteTrip(button.dataset.id);
});

form.addEventListener('submit', saveTrip);
document.getElementById('edit-cancel').addEventListener('click', () => dialog.close());

const start = async () => {
    try {
        await loadStations();
    } catch (error) {
        // The table still works without station names; only the names are missing.
        showStatus(`Could not load stations. ${error.message}`);
    }
    await loadTrips();
};

start();
