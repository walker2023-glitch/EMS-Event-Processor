// Format equipment quantities for display
function formatQuantity(quantity) {
    return quantity == null
        ? "Unknown quantity"
        : Number(quantity).toLocaleString();
}

let importedIssues = null;
let events = [
    {
        id: 1,
        name: "Fall Leadership Conference",
        date: "Nov 14, 2026",
        time: "7:00 AM – 6:00 PM",
        location: "Manwaring Center",
        contact: "Student Leadership",
        status: "Needs discussion",
        notes: "Consider adding a registration table near the west entrance. Confirm whether the stage backdrop is needed.",
        resources: [
            ["6' Tables", 18],
            ["Chairs", 240],
            ["Pipe and Drape", 1],
            ["Podium", 2]
        ],
        technical: {
            requestId: "EMS-2026-1042",
            sourceFile: "November Setup Worksheet.xls",
            sourceSheet: "Setup Requests",
            sourceRow: "42",
            dataQuality: "Review recommended",
            originalText: "Need tables/chairs for conference. Stage area and registration."
        }
    },
    {
        id: 2,
        name: "Community Volunteer Fair",
        date: "Nov 16, 2026",
        time: "9:00 AM – 3:00 PM",
        location: "Smith Ballroom",
        contact: "Community Outreach",
        status: "Ready to plan",
        notes: "Use the standard booth layout. Ask whether organizations need power access.",
        resources: [
            ["6' Tables", 42],
            ["Chairs", 84],
            ["Waste Bins", 8]
        ],
        technical: {
            requestId: "EMS-2026-1051",
            sourceFile: "November Setup Worksheet.xls",
            sourceSheet: "Setup Requests",
            sourceRow: "57",
            dataQuality: "Complete",
            originalText: "Volunteer fair. Tables and chairs for booths."
        }
    },
    {
        id: 3,
        name: "International Student Dinner",
        date: "Nov 19, 2026",
        time: "4:00 PM – 10:00 PM",
        location: "BYU-Idaho Center",
        contact: "International Services",
        status: "Needs discussion",
        notes: "Large setup with several room transitions. Discuss serving line layout and timing with the event contact.",
        resources: [
            ["Round Tables", 32],
            ["Chairs", 320],
            ["Serving Tables", 10],
            ["Stage", 1]
        ],
        technical: {
            requestId: "EMS-2026-1070",
            sourceFile: "November Setup Worksheet.xls",
            sourceSheet: "Recurring Events",
            sourceRow: "19",
            dataQuality: "Recurring entry",
            originalText: "Annual dinner. Round tables, chairs, serving tables, stage."
        }
    },
    {
        id: 4,
        name: "Faculty Recognition Reception",
        date: "Nov 21, 2026",
        time: "3:00 PM – 8:00 PM",
        location: "Hart Auditorium",
        contact: "Faculty Affairs",
        status: "Confirmed",
        notes: "Final room diagram received. No additional concerns.",
        resources: [
            ["Cocktail Tables", 14],
            ["Chairs", 120],
            ["Podium", 1]
        ],
        technical: {
            requestId: "EMS-2026-1082",
            sourceFile: "November Setup Worksheet.xls",
            sourceSheet: "Setup Requests",
            sourceRow: "88",
            dataQuality: "Complete",
            originalText: "Reception after recognition program."
        }
    },
    {
        id: 5,
        name: "Winter Concert Setup",
        date: "Nov 24, 2026",
        time: "8:00 AM – 9:00 PM",
        location: "Hart Auditorium",
        contact: "Music Department",
        status: "Not reviewed",
        notes: "",
        resources: [
            ["Chairs", 520],
            ["Music Stands", 110],
            ["Stage Risers", 6],
            ["Pipe and Drape", 2]
        ],
        technical: {
            requestId: "EMS-2026-1094",
            sourceFile: "November Setup Worksheet.xls",
            sourceSheet: "Setup Requests",
            sourceRow: "102",
            dataQuality: "Review recommended",
            originalText: "Concert setup. Large chair count and risers."
        }
    },
    {
        id: 6,
        name: "Alumni Board Meeting",
        date: "Nov 28, 2026",
        time: "10:00 AM – 4:00 PM",
        location: "Manwaring Center",
        contact: "Alumni Relations",
        status: "Ready to plan",
        notes: "Confirm table layout before the event week.",
        resources: [
            ["Conference Tables", 8],
            ["Chairs", 48],
            ["Table Linens", 8]
        ],
        technical: {
            requestId: "EMS-2026-1110",
            sourceFile: "November Setup Worksheet.xls",
            sourceSheet: "Setup Requests",
            sourceRow: "129",
            dataQuality: "Complete",
            originalText: "Board meeting. Conference tables, chairs, linens."
        }
    },
    {
        id: 7,
        name: "Holiday Market",
        date: "Dec 2, 2026",
        time: "6:00 AM – 9:00 PM",
        location: "Smith Ballroom",
        contact: "Campus Activities",
        status: "Needs discussion",
        notes: "Ask whether vendor booths should stay in place overnight between setup and the event.",
        resources: [
            ["6' Tables", 58],
            ["Chairs", 120],
            ["Pipe and Drape", 5],
            ["Power Cables", 12]
        ],
        technical: {
            requestId: "EMS-2026-1133",
            sourceFile: "December Setup Worksheet.xls",
            sourceSheet: "Setup Requests",
            sourceRow: "11",
            dataQuality: "Needs clarification",
            originalText: "Market booths. Some items may remain set up for multiple days."
        }
    },
    {
        id: 8,
        name: "New Employee Orientation",
        date: "Dec 4, 2026",
        time: "8:00 AM – 2:00 PM",
        location: "BYU-Idaho Center",
        contact: "Human Resources",
        status: "Not reviewed",
        notes: "",
        resources: [
            ["Chairs", 180],
            ["Registration Tables", 3],
            ["Podium", 1]
        ],
        technical: {
            requestId: "EMS-2026-1148",
            sourceFile: "December Setup Worksheet.xls",
            sourceSheet: "Setup Requests",
            sourceRow: "26",
            dataQuality: "Complete",
            originalText: "Orientation seating and registration."
        }
    }
];

// API configuration
const API_URL = "http://127.0.0.1:8000";

let selectedEventId = null;

// HTML elements
const table = document.getElementById("eventTable");
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");
const locationFilter = document.getElementById("locationFilter");
const detailPanel = document.getElementById("detailPanel");
const overlay = document.getElementById("overlay");
const app = document.querySelector(".app");
const sidebarToggle = document.getElementById("sidebarToggle");

// Sidebar configuration
function setSidebarCollapsed(collapsed) {
    app.classList.toggle("sidebar-collapsed", collapsed);

    sidebarToggle.setAttribute(
        "aria-expanded",
        String(!collapsed)
    );

    sidebarToggle.setAttribute(
        "aria-label",
        collapsed ? "Expand sidebar" : "Collapse sidebar"
    );

    sidebarToggle.title = collapsed
        ? "Expand sidebar"
        : "Collapse sidebar";

    try {
        sessionStorage.setItem(
            "ems-sidebar-collapsed",
            String(collapsed)
        );
    } catch (_) {}
}

let initiallyCollapsed = false;

try {
    initiallyCollapsed =
        sessionStorage.getItem("ems-sidebar-collapsed") === "true";
} catch (_) {}

setSidebarCollapsed(initiallyCollapsed);

sidebarToggle.addEventListener("click", () => {
    setSidebarCollapsed(
        !app.classList.contains("sidebar-collapsed")
    );
});

// Filter configuration
const filterState = {
    status: new Set(),
    location: new Set()
};

const filterDefinitions = [
    {
        element: statusFilter,
        key: "status",
        label: "planning statuses",
        values: [
            ...new Set(events.map(event => event.status))
        ]
    },
    {
        element: locationFilter,
        key: "location",
        label: "locations",
        values: [
            ...new Set(
                events.map(event => event.location).filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b))
    }
];

// Update filter labels
function updateFilterLabel(definition) {
    const selected = filterState[definition.key];
    const trigger = definition.element.querySelector(".filter-trigger");
    const isPlaceholder = selected.size === 0;

    trigger.classList.toggle("is-placeholder", isPlaceholder);

    trigger.textContent = isPlaceholder
        ? (definition.key === "status" ? "Status" : "Location")
        : selected.size === 1
            ? [...selected][0]
            : `${selected.size} ${definition.label} selected`;
}


// Synchronize selected filters
function syncFilter(definition) {
    definition.element
        .querySelectorAll('input[type="checkbox"]')
        .forEach(input => {
            input.checked = filterState[definition.key].has(input.value);
        });

    updateFilterLabel(definition);
    renderTable();
}


// Close filter menus
function closeFilterMenus(except = null) {
    filterDefinitions.forEach(definition => {
        if (definition.element === except) return;

        definition.element.querySelector(".filter-menu").hidden = true;

        definition.element
            .querySelector(".filter-trigger")
            .setAttribute("aria-expanded", "false");
    });
}


// Refresh filters when new events are imported
function refreshPlanningFilters() {
    filterDefinitions.forEach(definition => {
        definition.values = [
            ...new Set(
                events
                    .map(event => event[definition.key])
                    .filter(Boolean)
            )
        ].sort();

        const options = definition.element.querySelector(".filter-options");

        options.replaceChildren();

        definition.values.forEach(value => {
            const label = document.createElement("label");
            label.className = "filter-option";

            const input = document.createElement("input");

            input.type = "checkbox";
            input.value = value;
            input.checked = filterState[definition.key].has(value);

            input.addEventListener("change", () => {
                if (input.checked) {
                    filterState[definition.key].add(value);
                } else {
                    filterState[definition.key].delete(value);
                }

                updateFilterLabel(definition);
                renderTable();
            });

            label.append(
                input,
                document.createTextNode(value)
            );

            options.append(label);
        });

        updateFilterLabel(definition);
    });
}

refreshPlanningFilters();


// Configure filter buttons
filterDefinitions.forEach(definition => {
    const trigger = definition.element.querySelector(".filter-trigger");
    const menu = definition.element.querySelector(".filter-menu");

    trigger.addEventListener("click", () => {
        const willOpen = menu.hidden;

        closeFilterMenus();

        menu.hidden = !willOpen;

        trigger.setAttribute(
            "aria-expanded",
            String(willOpen)
        );
    });

    definition.element
        .querySelector('[data-action="all"]')
        .addEventListener("click", () => {
            filterState[definition.key] = new Set(definition.values);

            syncFilter(definition);
        });

    definition.element
        .querySelector('[data-action="clear"]')
        .addEventListener("click", () => {
            filterState[definition.key].clear();

            syncFilter(definition);
        });

    updateFilterLabel(definition);
});


// Clear planning filters
document
    .getElementById("clearPlanningFilters")
    .addEventListener("click", () => {
        filterState.status.clear();
        filterState.location.clear();

        filterDefinitions.forEach(definition => {
            definition.element
                .querySelectorAll('input[type="checkbox"]')
                .forEach(input => {
                    input.checked = false;
                });

            updateFilterLabel(definition);
        });

        closeFilterMenus();
        renderTable();
    });


// Close filters when clicking outside
document.addEventListener("click", event => {
    if (!event.target.closest(".multi-filter")) {
        closeFilterMenus();
    }
});


// Close filters using the Escape key
document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeFilterMenus();
    }
});


// Month abbreviations for date searches
const monthNumbers = {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12
};


// Match different date formats
function dateSearchMatches(rawDate, query) {
    const source = String(rawDate || "").trim();

    const textDate = source.match(
        /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/
    );

    const numericDate = source.match(
        /^(\d{1,4})[\/-](\d{1,2})[\/-](\d{1,4})$/
    );

    let year;
    let month;
    let day;

    if (textDate) {
        month = monthNumbers[
            textDate[1].slice(0, 3).toLowerCase()
        ];

        day = Number(textDate[2]);
        year = Number(textDate[3]);

    } else if (numericDate) {

        if (numericDate[1].length === 4) {
            year = Number(numericDate[1]);
            month = Number(numericDate[2]);
            day = Number(numericDate[3]);

        } else {
            month = Number(numericDate[1]);
            day = Number(numericDate[2]);
            year = Number(numericDate[3]);
        }

    } else {
        return source.toLowerCase().includes(query);
    }

    if (!month || month > 12 || day < 1 || day > 31) {
        return false;
    }

    const paddedMonth = String(month).padStart(2, "0");
    const paddedDay = String(day).padStart(2, "0");

    const variants = [
        `${paddedMonth}/${paddedDay}/${year}`,
        `${paddedMonth}-${paddedDay}-${year}`,
        `${year}-${paddedMonth}-${paddedDay}`,
        `${year}/${paddedMonth}/${paddedDay}`,
        `${paddedMonth}/${year}`,
        `${paddedMonth}-${year}`,
        `${year}-${paddedMonth}`,
        `${year}/${paddedMonth}`,
        source.toLowerCase()
    ];

    return variants.some(value =>
        value.toLowerCase().includes(query)
    );
}


// Return events matching the search and filters
function filteredEvents() {
    const search = searchInput.value.toLowerCase().trim();

    return events.filter(event => {
        const searchable = [
            event.name,
            event.location,
            event.contact,
            event.resources.map(resource => resource[0]).join(" "),
            event.technical?.requestId,
            event.technical?.reservationId,
            event.requestId,
            event.reservationId
        ]
            .filter(value => value != null)
            .map(String)
            .join(" ")
            .toLowerCase();

        const matchesSearch =
            !search ||
            searchable.includes(search) ||
            dateSearchMatches(event.date, search);

        const matchesStatus =
            !filterState.status.size ||
            filterState.status.has(event.status);

        const matchesLocation =
            !filterState.location.size ||
            filterState.location.has(event.location);

        return (
            matchesSearch &&
            matchesStatus &&
            matchesLocation
        );
    });
}

// Protect imported text from being interpreted as HTML
const escapeHTML = value => String(value ?? "").replace(
    /[&<>"']/g,
    character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[character])
);


// Get the original reservation or request ID
const eventIdText = event => String(
    event.technical?.reservationId ??
    event.technical?.requestId ??
    event.reservationId ??
    event.requestId ??
    ""
);


// Identify events with data quality issues
const issuesFor = rows => rows
    .filter(event =>
        event.technical?.dataQuality &&
        !["Complete", "OK"].includes(
            event.technical.dataQuality
        )
    )
    .map(event => ({
        event,
        type: event.technical.dataQuality,
        description: event.technical.originalText || ""
    }));


// Extract resource information
const resourceLines = rows => rows.flatMap(event =>
    event.resources.map(resource => {
        const name = Array.isArray(resource)
            ? resource[0]
            : resource.name;

        const quantity = Array.isArray(resource)
            ? resource[1]
            : resource.quantity;

        const type = Array.isArray(resource)
            ? resource[2]
            : (
                resource.resourceType ??
                resource.resource_type ??
                resource.type
            );

        return {
            event,
            name,
            quantity:
                quantity == null ||
                quantity === "" ||
                !Number.isFinite(Number(quantity))
                    ? null
                    : Number(quantity),
            type
        };
    })
);


// Format event start and end times
function eventScheduleDisplay(event, side) {
    const technical = event.technical || {};
    const capital = side === "start" ? "Start" : "End";

    const raw =
        event[`event${capital}`] ??
        technical[`event${capital}`] ??
        event[`event${capital}DateTime`] ??
        technical[`event${capital}DateTime`];

    const date =
        event[`event${capital}Date`] ??
        technical[`event${capital}Date`];

    const time =
        event[`event${capital}Time`] ??
        technical[`event${capital}Time`];

    const value = raw ?? (
        date && time ? `${date} ${time}` : null
    );

    if (value == null || String(value).trim() === "") {
        return "Not Available";
    }

    const input = String(value).trim();

    const match = input.match(
        /^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i
    ) || input.match(
        /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})[ ,T]+(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i
    );

    if (match) {
        const iso = /^\d{4}-/.test(input);

        const [month, day, year, hour, minute] = iso
            ? [
                Number(match[2]),
                Number(match[3]),
                Number(match[1]),
                Number(match[4]),
                match[5]
            ]
            : [
                Number(match[1]),
                Number(match[2]),
                Number(match[3]),
                Number(match[4]),
                match[5]
            ];

        const meridiem = match[6]?.toUpperCase();

        const validHour = meridiem
            ? hour >= 1 && hour <= 12
            : hour >= 0 && hour <= 23;

        const h24 = meridiem
            ? hour % 12 + (meridiem === "PM" ? 12 : 0)
            : hour;

        const validDate = new Date(
            Date.UTC(year, month - 1, day)
        );

        if (
            validDate.getUTCFullYear() === year &&
            validDate.getUTCMonth() === month - 1 &&
            validDate.getUTCDate() === day &&
            validHour &&
            Number(minute) <= 59
        ) {
            const formattedMonth = String(month).padStart(2, "0");
            const formattedDay = String(day).padStart(2, "0");
            const period = h24 >= 12 ? "PM" : "AM";

            return `${formattedMonth}/${formattedDay}/${year} ${h24 % 12 || 12}:${minute} ${period}`;
        }
    }

    return input;
}


// Format reservation start and end times
function reservationScheduleDisplay(event, side) {
    const technical = event.technical || {};
    const capital = side === "start" ? "Start" : "End";

    const raw =
        event[`reservation${capital}`] ??
        technical[`reservation${capital}`] ??
        event[`reservation${capital}DateTime`] ??
        technical[`reservation${capital}DateTime`];

    const date =
        event[`reservation${capital}Date`] ??
        technical[`reservation${capital}Date`];

    const time =
        event[`reservation${capital}Time`] ??
        technical[`reservation${capital}Time`];

    const value = raw ?? (
        date && time ? `${date} ${time}` : null
    );

    if (value == null || String(value).trim() === "") {
        return "Not Available";
    }

    return eventScheduleDisplay(
        { [`event${capital}`]: value },
        side
    );
}


// Display events in the main dashboard table
function renderTable() {
    const rows = filteredEvents();

    if (activeSummary) {
        renderSummary();
    }

    if (!rows.length) {
        table.innerHTML = `
            <tr>
                <td colspan="9" class="empty">
                    No events match the current filters.
                </td>
            </tr>
        `;

        return;
    }

    table.innerHTML = rows.map(event => {
        const resources = event.resources
            .slice(0, 3)
            .map(resource =>
                resource[1] == null
                    ? `${escapeHTML(resource[0])} (Unknown quantity)`
                    : `${escapeHTML(formatQuantity(resource[1]))} × ${escapeHTML(resource[0])}`
            )
            .join("<br>");

        const extra = event.resources.length > 3
            ? `<div class="subtext">
                + ${event.resources.length - 3} more
               </div>`
            : "";

        const noteText = event.notes || "No planning notes yet";

        return `
            <tr
                data-id="${event.id}"
                class="${selectedEventId === event.id ? "selected" : ""}"
            >
                <td>
                    <div class="event-name">
                        ${escapeHTML(event.name)}
                    </div>

                    <div class="subtext">
                        ${escapeHTML(event.contact)}
                    </div>
                </td>

                <td>
                    ${escapeHTML(event.location)}
                </td>

                <td class="overview-schedule-cell">
                    ${escapeHTML(reservationScheduleDisplay(event, "start"))}
                </td>

                <td class="overview-schedule-cell">
                    ${escapeHTML(eventScheduleDisplay(event, "start"))}
                </td>

                <td class="overview-schedule-cell">
                    ${escapeHTML(eventScheduleDisplay(event, "end"))}
                </td>

                <td class="overview-schedule-cell">
                    ${escapeHTML(reservationScheduleDisplay(event, "end"))}
                </td>

                <td>
                    <div class="resource-list">
                        ${resources}${extra}
                    </div>
                </td>

                <td>
                    <span
                        class="status-badge"
                        data-status="${escapeHTML(event.status)}"
                    >
                        ${escapeHTML(event.status)}
                    </span>
                </td>

                <td class="notes-cell ${event.notes ? "has-notes" : ""}">
                    ${escapeHTML(noteText)}

                    <br>

                    <button
                        type="button"
                        class="edit-note event-details-link"
                        data-open="${event.id}"
                    >
                        Open Event Details
                        <span aria-hidden="true">→</span>
                    </button>
                </td>
            </tr>
        `;
    }).join("");

    table.querySelectorAll("[data-open]").forEach(button => {
        button.addEventListener("click", event => {
            event.stopPropagation();

            openDetails(Number(button.dataset.open));
        });
    });
}


// Update the dashboard metric cards
function updateMetrics() {
    document.getElementById("totalEvents").textContent =
        events.length;

    document.getElementById("discussionCount").textContent =
        events.filter(event =>
            event.status === "Needs discussion"
        ).length;

    const resourceRequests = resourceLines(events);

    const knownUnits = resourceRequests.reduce(
        (sum, line) => sum + (line.quantity ?? 0),
        0
    );

    const unknownUnits = resourceRequests.filter(
        line => line.quantity == null
    ).length;

    document.getElementById("resourcesCount").textContent =
        knownUnits.toLocaleString() +
        (unknownUnits > 0 ? ` (+${unknownUnits} unknown)` : "");

    document.getElementById("issuesCount").textContent =
        allIssueRows().length;
}

// Dashboard summary configuration
let activeSummary = null;
let summaryReturnFocus = null;
let returnToSummary = false;

let savedSummaryScrollTop = 0;
let savedSummaryScrollLeft = 0;

const summaryDrawer = document.getElementById("summaryView");

document.body.appendChild(summaryDrawer);

summaryDrawer.classList.add("summary-drawer");
summaryDrawer.setAttribute("role", "dialog");
summaryDrawer.setAttribute("aria-modal", "true");
summaryDrawer.setAttribute("aria-hidden", "true");

const summarySearch = document.getElementById("summarySearch");
const summaryFilter = document.getElementById("summaryFilter");
const summarySort = document.getElementById("summarySort");

const summarySelected = new Set();
let summaryChoices = [];

const summaryFilterTrigger =
    summaryFilter.querySelector(".filter-trigger");

const summaryFilterMenu =
    summaryFilter.querySelector(".filter-menu");

const summaryEventFilter =
    document.getElementById("summaryEventFilter");

const summaryEventTrigger =
    summaryEventFilter.querySelector(".filter-trigger");

const summaryEventMenu =
    summaryEventFilter.querySelector(".filter-menu");

const summaryEventSelected = new Set();

let summaryEventChoices = [];


// Summary titles
const summaryDefinitions = {
    total: {
        title: "Total Events"
    },
    discussion: {
        title: "Needs Discussion"
    },
    resources: {
        title: "Resources Requested"
    },
    issues: {
        title: "Data Issues"
    }
};


// Summary table columns
const summaryColumns = {
    total: [
        "Event",
        "Location"
    ],
    discussion: [
        "Event",
        "Date",
        "Location",
        "Event ID"
    ],
    resources: [
        "Resource",
        "Quantity",
        "Event",
        "Reservation/Request ID"
    ],
    issues: [
        "Event Name",
        "Issue Type",
        "Event Location"
    ]
};


// Update the summary filter label
function updateSummaryFilterLabel() {
    const placeholder =
        activeSummary === "resources"
            ? "Resource"
            : activeSummary === "issues"
                ? "Issue Type"
                : "Location";

    summaryFilterTrigger.textContent =
        summarySelected.size === 0
            ? placeholder
            : summarySelected.size === 1
                ? [...summarySelected][0]
                : `${summarySelected.size} selected`;

    summaryFilterTrigger.classList.toggle(
        "is-placeholder",
        summarySelected.size === 0
    );
}


// Update the event filter label
function updateSummaryEventLabel() {
    summaryEventTrigger.textContent =
        summaryEventSelected.size === 0
            ? "Events"
            : summaryEventSelected.size === 1
                ? [...summaryEventSelected][0]
                : `${summaryEventSelected.size} selected`;

    summaryEventTrigger.classList.toggle(
        "is-placeholder",
        summaryEventSelected.size === 0
    );
}


// Close summary filter menus
function closeSummaryFilter() {
    summaryFilterMenu.hidden = true;

    summaryFilterTrigger.setAttribute(
        "aria-expanded",
        "false"
    );
}


function closeSummaryEventFilter() {
    summaryEventMenu.hidden = true;

    summaryEventTrigger.setAttribute(
        "aria-expanded",
        "false"
    );
}


// Get data for the selected summary
function summaryData(kind) {
    const scope = events;

    if (kind === "total" || kind === "discussion") {
        const selectedEvents = kind === "discussion"
            ? scope.filter(event =>
                event.status === "Needs discussion"
            )
            : scope;

        return selectedEvents.map(event => ({
            event,
            cells: [
                event.name,
                event.date,
                event.location,
                eventIdText(event)
            ],
            filter: event.location
        }));
    }

    if (kind === "issues") {
        return allIssueRows().map(issue => ({
            event: issue.event || {
                id: null,
                name: "No associated event",
                date: "",
                location: "—"
            },
            cells: [
                issue.event?.name || "No associated event",
                issue.type,
                issue.description || "—",
                issue.event?.location || "—",
                issue.event
                    ? eventIdText(issue.event)
                    : String(issue.reservationId ?? "—")
            ],
            filter: issue.type
        }));
    }

    return resourceLines(scope).map(line => ({
        event: line.event,
        cells: [
            line.name,
            line.quantity,
            line.event.name,
            eventIdText(line.event)
        ],
        filter: line.name,
        quantity: line.quantity
    }));
}


// Create reusable summary filter options
function createSummaryOptions(
    container,
    choices,
    selected,
    updateLabel
) {
    container.replaceChildren();

    choices.forEach(choice => {
        const label = document.createElement("label");

        label.className = "filter-option";

        const input = document.createElement("input");

        input.type = "checkbox";
        input.value = choice;
        input.checked = selected.has(choice);

        input.addEventListener("change", () => {
            if (input.checked) {
                selected.add(choice);
            } else {
                selected.delete(choice);
            }

            updateLabel();
            renderSummary();
        });

        label.append(
            input,
            document.createTextNode(choice)
        );

        container.append(label);
    });
}


// Populate summary filters
function populateSummaryControls() {
    const rows = summaryData(activeSummary);

    summaryChoices = [
        ...new Set(
            rows.map(row => row.filter).filter(Boolean)
        )
    ].sort();

    summarySelected.clear();
    summaryEventSelected.clear();

    createSummaryOptions(
        summaryFilter.querySelector(".filter-options"),
        summaryChoices,
        summarySelected,
        updateSummaryFilterLabel
    );

    summaryEventChoices = [
        ...new Set(
            rows.map(row => row.event.name)
        )
    ].sort((a, b) => a.localeCompare(b));

    createSummaryOptions(
        summaryEventFilter.querySelector(".filter-options"),
        summaryEventChoices,
        summaryEventSelected,
        updateSummaryEventLabel
    );

    updateSummaryFilterLabel();
    updateSummaryEventLabel();

    closeSummaryFilter();
    closeSummaryEventFilter();

    summaryEventFilter.hidden = true;

    summarySort.replaceChildren();

    summaryColumns[activeSummary].forEach((column, index) => {
        summarySort.add(
            new Option(column, String(index))
        );
    });

    summarySort.value = "0";
    summarySort.hidden = true;
}


// Display the resource totals summary
// Display the resource totals summary
function renderResourceSummary() {
    const grouped = new Map();

    resourceLines(events).forEach(line => {
        if (!grouped.has(line.name)) {
            grouped.set(line.name, {
                quantity: 0,
                unknownCount: 0,
                knownCount: 0
            });
        }

        const group = grouped.get(line.name);

        if (line.quantity == null) {
            group.unknownCount++;
        } else {
            group.quantity += line.quantity;
            group.knownCount++;
        }
    });

    const entries = [...grouped.entries()].sort(
        (a, b) => a[0].localeCompare(b[0])
    );

    document.getElementById("summaryHead").innerHTML = `
        <tr>
            <th scope="col">Resource Name</th>

            <th scope="col" style="text-align:right">
                Quantity Requested
            </th>
        </tr>
    `;

    document.getElementById("summaryRows").innerHTML =
        entries.length
            ? entries.map(([name, group]) => `
                <tr>
                    <td>${escapeHTML(name)}</td>

                    <td style="text-align:right">
                        ${group.knownCount === 0
                            ? "Unknown quantity"
                            : group.quantity.toLocaleString() +
                                (group.unknownCount > 0
                                    ? ` (+${group.unknownCount} unknown)`
                                    : "")
                        }
                    </td>
                </tr>
            `).join("")
            : `
                <tr>
                    <td colspan="2" class="empty">
                        No resource requests are available.
                    </td>
                </tr>
            `;

    const total = entries.reduce(
        (sum, [, group]) => sum + group.quantity,
        0
    );

    const unknownRequests = entries.reduce(
        (sum, [, group]) => sum + group.unknownCount,
        0
    );

    document.getElementById("summaryFoot").textContent =
        `${entries.length} unique resources · ${total.toLocaleString()} known requested units · ${unknownRequests} unknown request${unknownRequests === 1 ? "" : "s"}`;
}


// Display the selected dashboard summary
function renderSummary() {
    if (!activeSummary) return;

    if (activeSummary === "resources") {
        renderResourceSummary();
        return;
    }

    const allRows = summaryData(activeSummary);

    const rows = allRows.filter(row =>
        !summarySelected.size ||
        summarySelected.has(row.filter)
    );

    // Sort events by date and name
    rows.sort((a, b) => {
        const dateA = Date.parse(a.event.date);
        const dateB = Date.parse(b.event.date);

        const timeA = Number.isNaN(dateA)
            ? Infinity
            : dateA;

        const timeB = Number.isNaN(dateB)
            ? Infinity
            : dateB;

        return (
            timeA - timeB ||
            a.event.name.localeCompare(b.event.name)
        );
    });

    const visibleRows = rows.map(row => {
        if (activeSummary === "total") {
            return {
                ...row,
                cells: [
                    row.cells[0],
                    row.cells[2]
                ]
            };
        }

        if (activeSummary === "issues") {
            return {
                ...row,
                cells: [
                    row.cells[0],
                    row.cells[1],
                    row.cells[3]
                ]
            };
        }

        return row;
    });

    const columns = summaryColumns[activeSummary];

    document.getElementById("summaryHead").innerHTML = `
        <tr>
            ${columns.map(column => `
                <th scope="col">
                    ${escapeHTML(column)}
                </th>
            `).join("")}

            <th scope="col">Details</th>
        </tr>
    `;

    const emptyMessage =
        activeSummary === "discussion"
            ? "No events require discussion."
            : activeSummary === "issues"
                ? "No issues require review."
                : "No matching records.";

    document.getElementById("summaryRows").innerHTML =
        visibleRows.length
            ? visibleRows.map(row => `
                <tr>
                    ${row.cells.map(cell => `
                        <td>${escapeHTML(cell)}</td>
                    `).join("")}

                    <td>
                        ${row.event.id != null
                            ? `
                                <button
                                    type="button"
                                    class="event-details-link"
                                    data-summary-event="${row.event.id}"
                                >
                                    Open Event Details
                                    <span aria-hidden="true">→</span>
                                </button>
                            `
                            : "—"
                        }
                    </td>
                </tr>
            `).join("")
            : `
                <tr>
                    <td
                        colspan="${columns.length + 1}"
                        class="empty"
                    >
                        ${emptyMessage}
                    </td>
                </tr>
            `;

    document.querySelectorAll("[data-summary-event]")
        .forEach(button => {
            button.addEventListener("click", () => {
                openDetails(
                    Number(button.dataset.summaryEvent)
                );
            });
        });

    const recordType = activeSummary === "issues"
        ? "data issues"
        : "events";

    document.getElementById("summaryFoot").textContent =
        `${rows.length} of ${allRows.length} ${recordType} shown`;
}


// Open a dashboard summary panel
function openSummary(kind) {
    if (!summaryDefinitions[kind]) return;

    closeFilterMenus();
    closeSummaryFilter();
    closeSummaryEventFilter();

    summaryReturnFocus = document.activeElement;

    activeSummary = kind;

    summaryDrawer.classList.toggle(
        "summary-total-only",
        kind === "total"
    );

    summaryDrawer.classList.toggle(
        "summary-discussion-only",
        kind === "discussion"
    );

    summaryDrawer.classList.toggle(
        "summary-resources-simple",
        kind === "resources"
    );

    summaryDrawer.classList.toggle(
        "summary-issues-simple",
        kind === "issues"
    );

    summaryDrawer.classList.toggle(
        "resource-summary-active",
        kind === "resources"
    );

    summaryDrawer.classList.toggle(
        "summary-issues-filter",
        kind === "issues"
    );

    summaryDrawer.classList.toggle(
        "summary-location-filter",
        kind === "total" || kind === "discussion"
    );

    document.getElementById("summaryTitle").textContent =
        summaryDefinitions[kind].title;

    summarySearch.value = "";

    populateSummaryControls();

    app.classList.add("summary-open");
    app.classList.add("details-open");

    summaryDrawer.classList.add("open");

    summaryDrawer.setAttribute(
        "aria-hidden",
        "false"
    );

    overlay.classList.add("show");

    renderSummary();

    document.getElementById("summaryBack").focus();
}


// Close the dashboard summary panel
function closeSummary() {
    activeSummary = null;

    summaryDrawer.classList.remove("open");

    summaryDrawer.setAttribute(
        "aria-hidden",
        "true"
    );

    app.classList.remove("summary-open");
    app.classList.remove("details-open");

    overlay.classList.remove("show");

    if (summaryReturnFocus?.isConnected) {
        summaryReturnFocus.focus();
    }
}


// Configure summary filter buttons
summaryFilterTrigger.addEventListener("click", () => {
    const opening = summaryFilterMenu.hidden;

    closeFilterMenus();
    closeSummaryEventFilter();

    summaryFilterMenu.hidden = !opening;

    summaryFilterTrigger.setAttribute(
        "aria-expanded",
        String(opening)
    );
});


summaryEventTrigger.addEventListener("click", () => {
    const opening = summaryEventMenu.hidden;

    closeSummaryFilter();
    closeFilterMenus();

    summaryEventMenu.hidden = !opening;

    summaryEventTrigger.setAttribute(
        "aria-expanded",
        String(opening)
    );
});


// Configure reusable select all and clear buttons
function configureSummaryFilter(
    filter,
    selected,
    getChoices,
    updateLabel
) {
    filter.querySelector('[data-action="all"]')
        .addEventListener("click", () => {
            getChoices().forEach(choice => {
                selected.add(choice);
            });

            filter.querySelectorAll('input[type="checkbox"]')
                .forEach(input => {
                    input.checked = true;
                });

            updateLabel();
            renderSummary();
        });

    filter.querySelector('[data-action="clear"]')
        .addEventListener("click", () => {
            selected.clear();

            filter.querySelectorAll('input[type="checkbox"]')
                .forEach(input => {
                    input.checked = false;
                });

            updateLabel();
            renderSummary();
        });
}


configureSummaryFilter(
    summaryFilter,
    summarySelected,
    () => summaryChoices,
    updateSummaryFilterLabel
);


configureSummaryFilter(
    summaryEventFilter,
    summaryEventSelected,
    () => summaryEventChoices,
    updateSummaryEventLabel
);


// Close summary filters when clicking outside
document.addEventListener("click", event => {
    if (!summaryFilter.contains(event.target)) {
        closeSummaryFilter();
    }

    if (!summaryEventFilter.contains(event.target)) {
        closeSummaryEventFilter();
    }
});


document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeSummaryFilter();
        closeSummaryEventFilter();
    }
});


// Connect the dashboard metric cards
document.querySelectorAll(".metric[data-summary]")
    .forEach(metric => {
        metric.addEventListener("click", () => {
            openSummary(metric.dataset.summary);
        });

        metric.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();

                openSummary(metric.dataset.summary);
            }
        });
    });


// Close summary button
document.getElementById("summaryBack")
    .addEventListener("click", closeSummary);


// Clear summary filters
document.getElementById("summaryClearFilters")
    .addEventListener("click", () => {
        summarySearch.value = "";

        summarySelected.clear();
        summaryEventSelected.clear();

        summaryFilter
            .querySelectorAll('input[type="checkbox"]')
            .forEach(input => {
                input.checked = false;
            });

        summaryEventFilter
            .querySelectorAll('input[type="checkbox"]')
            .forEach(input => {
                input.checked = false;
            });

        updateSummaryFilterLabel();
        updateSummaryEventLabel();

        renderSummary();
    });


summarySearch.addEventListener("input", renderSummary);
summarySort.addEventListener("change", renderSummary);

let selectedStandaloneIssue = null;

function openStandaloneIssueDetails(issue) {

    selectedStandaloneIssue = issue;

    const panel = document.getElementById("standaloneIssuePanel");

    document.getElementById("standaloneIssueType").textContent =
        issue.type || "—";

    document.getElementById("standaloneIssueSeverity").textContent =
        issue.severity || "—";

    document.getElementById("standaloneIssueDescription").textContent =
        issue.description || "—";

    document.getElementById("standaloneIssueAction").textContent =
        issue.suggestedAction || "—";

    document.getElementById("standaloneIssueStatus").value =
        reviewStatus(issue);

     // Display technical information
    const technical = document.getElementById(
        "standaloneIssueTechnical"
    );

    technical.replaceChildren();

    const fields = [
        ["Issue ID", issue.issueId],
        ["Reservation ID", issue.reservationId],
        ["Book ID", issue.bookId],
        ["Source File", issue.sourceFile],
        ["Source Sheet", issue.sourceSheet],
        ["Source Page", issue.sourcePage],
        ["Source Row", issue.sourceRow],
        ["Original Source Text", issue.originalText]
    ];

    fields.forEach(([label, value]) => {
        const paragraph = document.createElement("p");

        const title = document.createElement("strong");
        title.textContent = `${label}: `;

        paragraph.append(
            title,
            document.createTextNode(String(value ?? "—"))
        );

        technical.append(paragraph);
    });

    panel.querySelector(".detail-body").scrollTop = 0;

    app.classList.add("details-open");
    panel.classList.add("open");
    overlay.classList.add("show");
}
// Close the standalone issue details panel
function closeStandaloneIssueDetails() {

    const panel = document.getElementById(
        "standaloneIssuePanel"
    );

    panel.classList.remove("open");
    app.classList.remove("details-open");
    overlay.classList.remove("show");

    selectedStandaloneIssue = null;
}

// Connect the close button
document.getElementById("closeStandaloneIssue")
    .addEventListener("click", closeStandaloneIssueDetails);

// Connect the cancel button
document.getElementById("cancelStandaloneIssue")
    .addEventListener("click", closeStandaloneIssueDetails);

// Save standalone issue review status
document.getElementById("saveStandaloneIssue")
    .addEventListener("click", () => {

        if (!selectedStandaloneIssue) return;

        const status = document.getElementById(
            "standaloneIssueStatus"
        ).value;

        issueReviewStates[selectedStandaloneIssue.key] = status;

        localStorage.setItem(
            issueReviewStorageKey,
            JSON.stringify(issueReviewStates)
        );

        closeStandaloneIssueDetails();

        renderIssuePage();

        if (activeIssueSummary) {
            renderIssueSummary();
        }

        showToast("Issue review status saved.");
    });

// Open the event details panel
function openDetails(id) {
    const event = events.find(item => item.id === id);

    if (!event) return;

    selectedEventId = id;

    // General event information
    document.getElementById("detailTitle").textContent =
        event.name;

    document.getElementById("detailLocation").textContent =
        event.location;

    document.getElementById("detailContact").textContent =
        event.contact;

    // Reservation schedule
    document.getElementById("detailReservationStart").textContent =
        reservationScheduleDisplay(event, "start");

    document.getElementById("detailReservationEnd").textContent =
        reservationScheduleDisplay(event, "end");

    // Event schedule
    document.getElementById("detailEventStart").textContent =
        eventScheduleDisplay(event, "start");

    document.getElementById("detailEventEnd").textContent =
        eventScheduleDisplay(event, "end");

    // Planning status and notes
    const detailStatus = document.getElementById("detailStatus");

    detailStatus.value = event.status;
    detailStatus.dataset.status = event.status;

    document.getElementById("detailNotes").value =
        event.notes || "";

    renderEventIssues(event);
    renderEventResources(event);
    renderTechnicalDetails(event);

    // Reset panel scroll position
    const detailBody = detailPanel.querySelector(".detail-body");

    detailBody.scrollTop = 0;
    detailBody.scrollLeft = 0;

    // Preserve the previous resource panel
    if (
        activeResourceGroup &&
        resourceEventsDrawer.classList.contains("open")
    ) {
        resourceDrawerSavedScroll = {
            top: resourceEventsScroll.scrollTop,
            left: resourceEventsScroll.scrollLeft
        };

        returnToResourceDrawer = true;

        resourceEventsDrawer.classList.remove("open");

        resourceEventsDrawer.setAttribute(
            "aria-hidden",
            "true"
        );
    }

    // Preserve the previous issue summary
    if (activeIssueSummary) {
        issueSummarySavedScroll = {
            top: issueSummaryScroll.scrollTop,
            left: issueSummaryScroll.scrollLeft
        };

        returnToIssueSummary = true;

        issueSummaryDrawer.classList.remove("open");

        issueSummaryDrawer.setAttribute(
            "aria-hidden",
            "true"
        );
    }

    // Preserve the previous dashboard summary
    if (activeSummary) {
        const summaryScroll =
            summaryDrawer.querySelector(".summary-scroll");

        savedSummaryScrollTop = summaryScroll.scrollTop;
        savedSummaryScrollLeft = summaryScroll.scrollLeft;

        returnToSummary = true;

        summaryDrawer.classList.remove("open");

        summaryDrawer.setAttribute(
            "aria-hidden",
            "true"
        );

    } else {
        returnToSummary = false;
    }

    app.classList.add("details-open");
    detailPanel.classList.add("open");
    overlay.classList.add("show");

    renderTable();
}


// Display issues associated with an event
function renderEventIssues(event) {
    const eventIssues = allIssueRows().filter(
        issue => issue.event?.id === event.id
    );

    const container =
        document.getElementById("detailEventIssues");

    container.replaceChildren();

    eventIssues.forEach((issue, index) => {
        const card = document.createElement("article");
        card.className = "detail-issue-card";

        const heading = document.createElement("strong");
        heading.textContent = issue.type;

        const description = document.createElement("p");
        description.textContent = issue.description || "—";
        // Display additional information from Python
        const issueDetails = document.createElement("div");

        const details = [
            ["Severity", issue.severity],
            ["Original Source Text", issue.originalText],
            ["Suggested Review Action", issue.suggestedAction],
            ["Source Sheet", issue.sourceSheet],
            ["Source Row", issue.sourceRow]
        ];

        details.forEach(([label, value]) => {
            if (value == null || value === "") return;

            const paragraph = document.createElement("p");

            const title = document.createElement("strong");
            title.textContent = `${label}: `;

            paragraph.append(
                title,
                document.createTextNode(String(value))
            );

            issueDetails.append(paragraph);
        });

        const line = document.createElement("div");
        line.className = "detail-review-line";

        const label = document.createElement("label");
        label.textContent = "Review Status";

        const select = document.createElement("select");
        select.className = "detail-review-select";

        const selectId = `detail-issue-review-${index}`;

        select.id = selectId;
        label.htmlFor = selectId;

        select.setAttribute(
            "aria-label",
            `Review status for ${issue.type}`
        );

        // Create review status options
        issueReviewOptions.forEach(value => {
            const option = document.createElement("option");

            option.value = value;
            option.textContent = value;

            select.append(option);
        });

        select.value = reviewStatus(issue);
        select.dataset.status = select.value;

        // Update issue review progress
        select.addEventListener("change", () => {
            issueReviewStates[issue.key] = select.value;

            select.dataset.status = select.value;

            try {
                localStorage.setItem(
                    issueReviewStorageKey,
                    JSON.stringify(issueReviewStates)
                );
            } catch (_) {}

            renderIssuePage();

            if (activeIssueSummary) {
                renderIssueSummary();
            }
        });

        line.append(label, select);

        card.append(
            heading,
            description,
            issueDetails,
            line
        );

        container.append(card);
    });

    // Display an empty message when no issues exist
    if (!eventIssues.length) {
        const empty = document.createElement("div");

        empty.className = "detail-issues-empty";

        empty.textContent =
            "No identified issues for this event.";

        container.append(empty);
    }

    document.getElementById(
        "detailIssueReviewStatuses"
    ).textContent = "";
}


// Display equipment requested for an event
function renderEventResources(event) {
    const container =
        document.getElementById("resourceDetails");

    container.replaceChildren();

    event.resources.forEach(resource => {
        const card = document.createElement("div");

        card.className = "resource-card";

        const name = document.createElement("strong");
        name.textContent = resource[0];

        const quantity = document.createElement("span");
        quantity.textContent = resource[1] == null
        ? "Unknown quantity"
        : `${formatQuantity(resource[1])} requested`;

        card.append(name, quantity);

        container.append(card);
    });

    if (!event.resources.length) {
        const empty = document.createElement("p");

        empty.textContent =
            "No equipment requests for this event.";

        container.append(empty);
    }
}


// Display original EMS technical information
function renderTechnicalDetails(event) {
    const technical = event.technical || {};

    const container =
        document.getElementById("technicalDetails");

    container.replaceChildren();

    const fields = [
        [
            "Reservation/request ID",
            technical.requestId
        ],
        [
            "Source file",
            technical.sourceFile
        ],
        [
            "Source sheet",
            technical.sourceSheet
        ],
        [
            "Source row",
            technical.sourceRow
        ],
        [
            "Data quality",
            technical.dataQuality
        ],
        [
            "Original request",
            technical.originalText
        ]
    ];

    fields.forEach(([label, value]) => {
        const row = document.createElement("div");

        const heading = document.createElement("b");
        heading.textContent = `${label}: `;

        const text = document.createTextNode(
            String(value ?? "Not available")
        );

        row.append(heading, text);

        container.append(row);
    });
}


// Close the event details panel
function closeDetails() {
    detailPanel.classList.remove("open");

    // Return to the resource summary panel
    if (returnToResourceDrawer && activeResourceGroup) {
        renderResourceEventsDrawer();

        resourceEventsDrawer.classList.add("open");

        resourceEventsDrawer.setAttribute(
            "aria-hidden",
            "false"
        );

        resourceEventsScroll.scrollTop =
            resourceDrawerSavedScroll.top;

        resourceEventsScroll.scrollLeft =
            resourceDrawerSavedScroll.left;

        resourceEventsScroll.focus({
            preventScroll: true
        });

    // Return to the issue summary panel
    } else if (returnToIssueSummary && activeIssueSummary) {
        renderIssueSummary();

        issueSummaryDrawer.classList.add("open");

        issueSummaryDrawer.setAttribute(
            "aria-hidden",
            "false"
        );

        issueSummaryScroll.scrollTop =
            issueSummarySavedScroll.top;

        issueSummaryScroll.scrollLeft =
            issueSummarySavedScroll.left;

        issueSummaryScroll.focus({
            preventScroll: true
        });

    // Return to the dashboard summary panel
    } else if (returnToSummary && activeSummary) {
        const summaryScroll =
            summaryDrawer.querySelector(".summary-scroll");

        summaryDrawer.classList.add("open");

        summaryDrawer.setAttribute(
            "aria-hidden",
            "false"
        );

        renderSummary();

        summaryScroll.scrollTop =
            savedSummaryScrollTop;

        summaryScroll.scrollLeft =
            savedSummaryScrollLeft;

        summaryScroll.focus({
            preventScroll: true
        });

    } else {
        app.classList.remove("details-open");
        overlay.classList.remove("show");
    }

    returnToSummary = false;
    returnToIssueSummary = false;
    returnToResourceDrawer = false;

    selectedEventId = null;

    renderTable();
}


// Save supervisor planning changes
function saveDetails() {
    const event = events.find(
        item => item.id === selectedEventId
    );

    if (!event) return;

    event.status =
        document.getElementById("detailStatus").value;

    event.notes =
        document.getElementById("detailNotes").value.trim();

    // Refresh dashboard information
    refreshPlanningFilters();
    updateMetrics();

    closeDetails();

    renderTable();
    renderCalendar();

    showToast("Changes saved for this event");
}


// Display temporary notification messages
let toastTimeout;

function showToast(message) {
    const toast = document.getElementById("toast");

    clearTimeout(toastTimeout);

    toast.textContent = message;

    toast.classList.add("show");

    toastTimeout = setTimeout(() => {
        toast.classList.remove("show");
    }, 2200);
}


// Update the planning status appearance
document.getElementById("detailStatus")
    .addEventListener("change", event => {
        event.target.dataset.status = event.target.value;
    });


// Connect the dashboard search bar
searchInput.addEventListener("input", renderTable);


// Event details buttons
document.getElementById("closeDetail")
    .addEventListener("click", closeDetails);

document.getElementById("cancelDetail")
    .addEventListener("click", closeDetails);

document.getElementById("saveDetail")
    .addEventListener("click", saveDetails);


// Close panels when clicking the overlay
overlay.addEventListener("click", () => {
    if (detailPanel.classList.contains("open")) {
        closeDetails();

    } else if (activeResourceGroup) {
        closeResourceEvents();

    } else if (activeIssueSummary) {
        closeIssueSummary();

    } else if (activeSummary) {
        closeSummary();
    }
});


// Close panels using the Escape key
document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;

    if (detailPanel.classList.contains("open")) {
        closeDetails();

    } else if (activeResourceGroup) {
        closeResourceEvents();

    } else if (activeIssueSummary) {
        closeIssueSummary();

    } else if (activeSummary) {
        closeSummary();
    }
});


// Switch between light and dark mode
document.getElementById("themeButton")
    .addEventListener("click", () => {
        const dark = document.body.dataset.theme === "dark";

        document.body.dataset.theme = dark
            ? ""
            : "dark";

        document.getElementById("themeButton").textContent =
            dark ? "☾" : "☀";
    });

// Resource Summary page elements
const resourcePage = document.getElementById("resourcePage");
const resourceSearch = document.getElementById("resourcePageSearch");

const resourceLocationFilter =
    document.getElementById("resourcePageLocationFilter");

const resourceLocationTrigger =
    resourceLocationFilter.querySelector(".filter-trigger");

const resourceLocationMenu =
    resourceLocationFilter.querySelector(".filter-menu");

const resourceLocations = new Set();

const resourceTypeFilter =
    document.getElementById("resourcePageTypeFilter");

const resourceTypeTrigger =
    resourceTypeFilter.querySelector(".filter-trigger");

const resourceTypeMenu =
    resourceTypeFilter.querySelector(".filter-menu");

const resourceTypesSelected = new Set();


// Update the resource filter label
function updateResourceTypeLabel() {
    const count = resourceTypesSelected.size;

    resourceTypeTrigger.textContent =
        count === 0
            ? "Resources"
            : count === 1
                ? [...resourceTypesSelected][0]
                : `${count} resources selected`;

    resourceTypeTrigger.classList.toggle(
        "is-placeholder",
        count === 0
    );
}


// Close the resource filter menu
function closeResourceTypeMenu() {
    resourceTypeMenu.hidden = true;

    resourceTypeTrigger.setAttribute(
        "aria-expanded",
        "false"
    );
}


// Refresh available equipment filters
function refreshResourceTypeOptions() {
    const choices = [
        ...new Set(
            resourceLines(events)
                .map(line => line.name)
                .filter(name =>
                    typeof name === "string" &&
                    name.trim()
                )
        )
    ].sort((a, b) => a.localeCompare(b));

    // Remove filters that no longer exist
    for (const name of [...resourceTypesSelected]) {
        if (!choices.includes(name)) {
            resourceTypesSelected.delete(name);
        }
    }

    const options =
        resourceTypeFilter.querySelector(".filter-options");

    options.replaceChildren();

    choices.forEach(name => {
        const label = document.createElement("label");

        label.className = "filter-option";

        const input = document.createElement("input");

        input.type = "checkbox";
        input.value = name;
        input.checked = resourceTypesSelected.has(name);

        input.addEventListener("change", () => {
            if (input.checked) {
                resourceTypesSelected.add(name);
            } else {
                resourceTypesSelected.delete(name);
            }

            updateResourceTypeLabel();
            renderResourcePage();
        });

        label.append(
            input,
            document.createTextNode(name)
        );

        options.append(label);
    });

    if (!choices.length) {
        const message = document.createElement("div");

        message.className = "resource-type-empty";

        message.textContent =
            "No resources available in the current EMS data.";

        options.append(message);
    }

    updateResourceTypeLabel();
}


// Open the resource filter menu
resourceTypeTrigger.addEventListener("click", () => {
    const opening = resourceTypeMenu.hidden;

    closeResourceLocationMenu();
    closeFilterMenus();
    closeSummaryFilter();
    closeSummaryEventFilter();

    resourceTypeMenu.hidden = !opening;

    resourceTypeTrigger.setAttribute(
        "aria-expanded",
        String(opening)
    );
});


// Select all resource types
resourceTypeFilter.querySelector('[data-action="all"]')
    .addEventListener("click", () => {
        resourceTypeFilter
            .querySelectorAll('input[type="checkbox"]')
            .forEach(input => {
                input.checked = true;

                resourceTypesSelected.add(input.value);
            });

        updateResourceTypeLabel();
        renderResourcePage();
    });


// Clear resource types
resourceTypeFilter.querySelector('[data-action="clear"]')
    .addEventListener("click", () => {
        resourceTypesSelected.clear();

        resourceTypeFilter
            .querySelectorAll('input[type="checkbox"]')
            .forEach(input => {
                input.checked = false;
            });

        updateResourceTypeLabel();
        renderResourcePage();
    });


// Clear all Resource Summary filters
document.getElementById("clearResourcePageFilters")
    .addEventListener("click", () => {
        resourceTypesSelected.clear();
        resourceLocations.clear();

        resourceTypeFilter
            .querySelectorAll('input[type="checkbox"]')
            .forEach(input => {
                input.checked = false;
            });

        resourceLocationFilter
            .querySelectorAll('input[type="checkbox"]')
            .forEach(input => {
                input.checked = false;
            });

        updateResourceTypeLabel();
        updateResourceLocationLabel();

        renderResourcePage();
    });


// Close resource filters when clicking outside
document.addEventListener("click", event => {
    if (!resourceTypeFilter.contains(event.target)) {
        closeResourceTypeMenu();
    }
});


document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeResourceTypeMenu();
    }
});


// Resource events panel configuration
const resourceEventsDrawer =
    document.getElementById("resourceEventsDrawer");

const resourceEventsScroll =
    document.getElementById("resourceEventsScroll");

let activeResourceGroup = null;
let resourceDrawerReturnFocus = null;

let resourceDrawerSavedScroll = {
    top: 0,
    left: 0
};

let returnToResourceDrawer = false;


// Convert event dates for sorting
function resourceDateValue(event) {
    const parsed = Date.parse(event.date);

    return Number.isFinite(parsed)
        ? parsed
        : Number.POSITIVE_INFINITY;
}


// Display events associated with a resource
function renderResourceEventsDrawer() {
    if (!activeResourceGroup) return;

    document.getElementById("resourceEventsTitle").textContent =
        activeResourceGroup.name;

    const grouped = new Map();

    activeResourceGroup.matchingLines.forEach(line => {
        const key = line.event.id;

        if (!grouped.has(key)) {
            grouped.set(key, {
                event: line.event,
                quantity: 0,
                unknownCount: 0,
                knownCount: 0
            });
        }

        const group = grouped.get(key);

        if (line.quantity == null) {
            group.unknownCount++;
        } else {
            group.quantity += line.quantity;
            group.knownCount++;
        }

    });

    const rows = [...grouped.values()].sort((a, b) =>
        resourceDateValue(a.event) -
        resourceDateValue(b.event) ||
        a.event.name.localeCompare(b.event.name)
    );

    const tbody =
        document.getElementById("resourceEventsRows");

    tbody.innerHTML = rows.length
        ? rows.map(({ event, quantity, unknownCount, knownCount }) => `
            <tr>
                <td>
                    ${escapeHTML(
                        event.date
                            ? new Date(event.date + "T00:00:00")
                                .toLocaleDateString("en-US", {
                                    month: "2-digit",
                                    day: "2-digit",
                                    year: "numeric"
                                })
                            : "Date unavailable"
                    )}
                </td>

                <td>
                    ${knownCount === 0
                        ? "Unknown quantity"
                        : quantity.toLocaleString() +
                            (unknownCount > 0
                                ? ` (+${unknownCount} unknown)`
                                : "")
                    }
                </td>

                <td>
                    ${escapeHTML(event.location)}
                </td>

                <td>
                    <button
                        type="button"
                        class="event-details-link"
                        data-resource-event-id="${event.id}"
                    >
                        Open Event Details
                        <span aria-hidden="true">→</span>
                    </button>
                </td>
            </tr>
        `).join("")
        : `
            <tr>
                <td colspan="4" class="empty">
                    No events are available for this resource.
                </td>
            </tr>
        `;

    tbody.querySelectorAll("[data-resource-event-id]")
        .forEach(button => {
            button.addEventListener("click", () => {
                openDetails(
                    Number(button.dataset.resourceEventId)
                );
            });
        });

    const totalQuantity = rows.reduce(
        (sum, row) => sum + row.quantity,
        0
    );

    const unknownRequests = rows.reduce(
    (sum, row) => sum + row.unknownCount,
    0
);

document.getElementById("resourceEventsFoot").textContent =
    `${rows.length} associated events · ${totalQuantity.toLocaleString()} known requested units · ${unknownRequests} unknown request${unknownRequests === 1 ? "" : "s"}`;
}


// Open the associated events panel
function openResourceEvents(group, trigger) {
    activeResourceGroup = group;

    resourceDrawerReturnFocus = trigger;

    resourceDrawerSavedScroll = {
        top: 0,
        left: 0
    };

    renderResourceEventsDrawer();

    resourceEventsScroll.scrollTop = 0;
    resourceEventsScroll.scrollLeft = 0;

    resourceEventsDrawer.classList.add("open");

    resourceEventsDrawer.setAttribute(
        "aria-hidden",
        "false"
    );

    app.classList.add("details-open");
    overlay.classList.add("show");

    document.getElementById("resourceEventsBack").focus();
}


// Close the associated events panel
function closeResourceEvents() {
    resourceEventsDrawer.classList.remove("open");

    resourceEventsDrawer.setAttribute(
        "aria-hidden",
        "true"
    );

    activeResourceGroup = null;
    returnToResourceDrawer = false;

    app.classList.remove("details-open");
    overlay.classList.remove("show");

    if (resourceDrawerReturnFocus?.isConnected) {
        resourceDrawerReturnFocus.focus({
            preventScroll: true
        });
    }
}


document.getElementById("resourceEventsBack")
    .addEventListener("click", closeResourceEvents);


// Resource sorting configuration
let resourceSortKey = "name";
let resourceSortAscending = true;


// Close the location filter menu
function closeResourceLocationMenu() {
    resourceLocationMenu.hidden = true;

    resourceLocationTrigger.setAttribute(
        "aria-expanded",
        "false"
    );
}


// Refresh available resource locations
function refreshResourceLocationOptions() {
    const choices = [
        ...new Set(
            events.map(event => event.location).filter(Boolean)
        )
    ].sort((a, b) => a.localeCompare(b));

    const options =
        resourceLocationFilter.querySelector(".filter-options");

    for (const selected of [...resourceLocations]) {
        if (!choices.includes(selected)) {
            resourceLocations.delete(selected);
        }
    }

    options.replaceChildren();

    choices.forEach(location => {
        const label = document.createElement("label");

        label.className = "filter-option";

        const input = document.createElement("input");

        input.type = "checkbox";
        input.value = location;
        input.checked = resourceLocations.has(location);

        input.addEventListener("change", () => {
            if (input.checked) {
                resourceLocations.add(location);
            } else {
                resourceLocations.delete(location);
            }

            updateResourceLocationLabel();
            renderResourcePage();
        });

        label.append(
            input,
            document.createTextNode(location)
        );

        options.append(label);
    });

    updateResourceLocationLabel();
}


// Update the location filter label
function updateResourceLocationLabel() {
    const count = resourceLocations.size;

    resourceLocationTrigger.textContent =
        count === 0
            ? "Location"
            : count === 1
                ? [...resourceLocations][0]
                : `${count} locations selected`;

    resourceLocationTrigger.classList.toggle(
        "is-placeholder",
        count === 0
    );
}


// Open the location filter menu
resourceLocationTrigger.addEventListener("click", () => {
    const opening = resourceLocationMenu.hidden;

    closeFilterMenus();
    closeSummaryFilter();
    closeSummaryEventFilter();

    resourceLocationMenu.hidden = !opening;

    resourceLocationTrigger.setAttribute(
        "aria-expanded",
        String(opening)
    );
});


// Select all locations
resourceLocationFilter.querySelector('[data-action="all"]')
    .addEventListener("click", () => {
        resourceLocationFilter
            .querySelectorAll('input[type="checkbox"]')
            .forEach(input => {
                input.checked = true;

                resourceLocations.add(input.value);
            });

        updateResourceLocationLabel();
        renderResourcePage();
    });


// Clear selected locations
resourceLocationFilter.querySelector('[data-action="clear"]')
    .addEventListener("click", () => {
        resourceLocations.clear();

        resourceLocationFilter
            .querySelectorAll('input[type="checkbox"]')
            .forEach(input => {
                input.checked = false;
            });

        updateResourceLocationLabel();
        renderResourcePage();
    });


// Close location filters when clicking outside
document.addEventListener("click", event => {
    if (!resourceLocationFilter.contains(event.target)) {
        closeResourceLocationMenu();
    }
});


document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeResourceLocationMenu();
    }
});


// Display the Resource Summary page
function renderResourcePage() {
    if (!resourcePage) return;

    const query = resourceSearch.value.trim().toLowerCase();

    // Filter events by location
    const filtered = events.filter(event =>
        !resourceLocations.size ||
        resourceLocations.has(event.location)
    );

    // Filter equipment by resource name
    const lines = resourceLines(filtered).filter(line =>
        !resourceTypesSelected.size ||
        resourceTypesSelected.has(line.name)
    );

    // Group equipment requests by name
    const groups = new Map();

    lines.forEach(line => {
        if (!groups.has(line.name)) {
            groups.set(line.name, {
                name: line.name,
                quantity: 0,
                eventIds: new Set(),
                lines: []
            });
        }

        const group = groups.get(line.name);

        group.quantity += line.quantity ?? 0;

        group.eventIds.add(line.event.id);

        group.lines.push(line);
    });

    // Apply the search query
    const items = [...groups.values()]
        .map(group => ({
            ...group,

            matchingLines: query
                ? (
                    group.name.toLowerCase().includes(query)
                        ? group.lines
                        : group.lines.filter(line =>
                            [
                                line.event.name,
                                line.event.date,
                                line.event.location,
                                eventIdText(line.event)
                            ].some(value =>
                                String(value)
                                    .toLowerCase()
                                    .includes(query)
                            )
                        )
                )
                : group.lines
        }))
        .filter(group => group.matchingLines.length)
        .map(group => ({
            ...group,

            quantity: group.matchingLines.reduce(
                (sum, line) => sum + (line.quantity ?? 0),
                0
            ),

            unknownCount: group.matchingLines.filter(
                line => line.quantity == null
            ).length,

            eventIds: new Set(
                group.matchingLines.map(line => line.event.id)
            )
        }));

    // Sort resource groups
    items.sort((a, b) => {
        const comparison =
            resourceSortKey === "name"
                ? a.name.localeCompare(b.name)
                : resourceSortKey === "quantity"
                    ? a.quantity - b.quantity
                    : a.eventIds.size - b.eventIds.size;

        return (
            resourceSortAscending ? 1 : -1
        ) * comparison;
    });

    const tbody =
        document.getElementById("resourcePageRows");

    tbody.replaceChildren();

    // Create resource table rows
    items.forEach(group => {
        const row = document.createElement("tr");

        row.className = "resource-row";
        row.tabIndex = 0;

        row.setAttribute("role", "button");

        row.setAttribute(
            "aria-label",
            `View events requesting ${group.name}`
        );

        row.innerHTML = `
            <td>
                <strong>${escapeHTML(group.name)}</strong>
            </td>

            <td>
                ${group.unknownCount === group.matchingLines.length
                    ? "Unknown quantity"
                    : group.quantity.toLocaleString() +
                        (group.unknownCount > 0
                            ? ` (+${group.unknownCount} unknown)`
                            : "")
                }
            </td>

            <td>
                ${group.eventIds.size}
            </td>

            <td>
                <span class="resource-view-events-label">
                    View events

                    <span
                        class="resource-view-events-arrow"
                        aria-hidden="true"
                    >
                        →
                    </span>
                </span>
            </td>
        `;

        const open = () => openResourceEvents(group, row);

        row.addEventListener("click", open);

        row.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();

                open();
            }
        });

        tbody.append(row);
    });

    // Display an empty message
    if (!items.length) {
        const row = document.createElement("tr");

        row.innerHTML = `
            <td colspan="4" class="empty">
                No matching resources.
            </td>
        `;

        tbody.append(row);
    }

    // Calculate resource totals
    const totalQuantity = items.reduce(
        (sum, group) => sum + group.quantity,
        0
    );

    const associatedEvents = new Set(
        items.flatMap(group =>
            group.matchingLines.map(line => line.event.id)
        )
    ).size;

    const unknownRequests = items.reduce(
    (sum, group) => sum + group.unknownCount,
    0
);

document.getElementById("resourcePageCount").textContent =
    `${items.length} resources · ${totalQuantity.toLocaleString()} known requested units · ${unknownRequests} unknown request${unknownRequests === 1 ? "" : "s"} · ${associatedEvents} associated events`;
}


// Connect the resource search bar
resourceSearch.addEventListener(
    "input",
    renderResourcePage
);


// Connect resource sorting buttons
document.querySelectorAll("[data-resource-page-sort]")
    .forEach(button => {
        button.addEventListener("click", () => {
            const key = button.dataset.resourcePageSort;

            if (resourceSortKey === key) {
                resourceSortAscending = !resourceSortAscending;

            } else {
                resourceSortKey = key;
                resourceSortAscending = key === "name";
            }

            renderResourcePage();
        });
    });

// Issue review status options
const issueReviewOptions = [
    "Not Reviewed",
    "In Progress",
    "Resolved"
];

const issueReviewStorageKey = "ems-issue-review-status-v1";

let issueReviewStates = {};


// Load saved issue review statuses
try {
    issueReviewStates = JSON.parse(
        localStorage.getItem(issueReviewStorageKey) || "{}"
    );

    if (
        !issueReviewStates ||
        typeof issueReviewStates !== "object" ||
        Array.isArray(issueReviewStates)
    ) {
        issueReviewStates = {};
    }

} catch (_) {
    issueReviewStates = {};
}


// Issue page configuration
const issuePageSearch =
    document.getElementById("issuePageSearch");

const issueFilterSets = {
    type: new Set(),
    review: new Set()
};

const issueFilters = {
    type: document.getElementById("issueTypeFilter"),
    review: document.getElementById("issueReviewFilter")
};


// Generate an identifier for each issue
const issueRecordKey = (issue, index) => {
    // Use the backend Issue ID for imported issues
    if (issue.issueId) {
        return JSON.stringify([
            issue.sourceFile,
            issue.issueId
        ]);
    }

    // Generate an identifier for sample issues
    return JSON.stringify([
        issue.event?.emsEventId || issue.event?.id || null,
        issue.type,
        issue.description,
        index
    ]);
};


// Get all identified issues
function allIssueRows() {
    const issues = importedIssues === null
        ? issuesFor(events)
        : importedIssues;

    return issues.map((issue, index) => ({
        ...issue,
        key: issueRecordKey(issue, index)
    }));
}


// Get the current review status
function reviewStatus(issue) {
    const status = issueReviewStates[issue.key];

    return issueReviewOptions.includes(status)
        ? status
        : "Not Reviewed";
}


// Update issue filter labels
function updateIssueFilterLabel(category) {
    const node = issueFilters[category];
    const selected = issueFilterSets[category];

    const trigger =
        node.querySelector(".filter-trigger");

    const placeholder = category === "type"
        ? "Issue Type"
        : "Review Status";

    trigger.textContent =
        selected.size === 0
            ? placeholder
            : selected.size === 1
                ? [...selected][0]
                : `${selected.size} selected`;

    trigger.classList.toggle(
        "is-placeholder",
        selected.size === 0
    );
}


// Populate issue filter options
function populateIssueFilters() {
    const types = [
        ...new Set(
            allIssueRows().map(issue => issue.type)
        )
    ].sort((a, b) => a.localeCompare(b));

    const categories = [
        ["type", types],
        ["review", issueReviewOptions]
    ];

    for (const [category, choices] of categories) {
        const node = issueFilters[category];
        const selected = issueFilterSets[category];

        // Remove filters that no longer exist
        for (const value of [...selected]) {
            if (!choices.includes(value)) {
                selected.delete(value);
            }
        }

        const box = node.querySelector(".filter-options");

        box.replaceChildren();

        choices.forEach(value => {
            const label = document.createElement("label");

            label.className = "filter-option";

            const checkbox = document.createElement("input");

            checkbox.type = "checkbox";
            checkbox.value = value;
            checkbox.checked = selected.has(value);

            checkbox.addEventListener("change", () => {
                if (checkbox.checked) {
                    selected.add(value);
                } else {
                    selected.delete(value);
                }

                updateIssueFilterLabel(category);
                renderIssuePage();
            });

            const span = document.createElement("span");

            span.textContent = value;

            label.append(checkbox, span);

            box.append(label);
        });

        updateIssueFilterLabel(category);
    }
}


// Close issue filter menus
function closeIssueMenus() {
    Object.values(issueFilters).forEach(node => {
        node.querySelector(".filter-menu").hidden = true;

        node.querySelector(".filter-trigger")
            .setAttribute("aria-expanded", "false");
    });
}


// Configure issue filter buttons
for (const [category, node] of Object.entries(issueFilters)) {
    const menu = node.querySelector(".filter-menu");
    const trigger = node.querySelector(".filter-trigger");

    trigger.addEventListener("click", () => {
        const opening = menu.hidden;

        closeIssueMenus();
        closeFilterMenus();
        closeResourceLocationMenu();
        closeResourceTypeMenu();

        if (opening) {
            menu.hidden = false;

            trigger.setAttribute(
                "aria-expanded",
                "true"
            );
        }
    });

    // Select all options
    node.querySelector('[data-action="all"]')
        .addEventListener("click", () => {
            node.querySelectorAll('input[type="checkbox"]')
                .forEach(input => {
                    input.checked = true;

                    issueFilterSets[category].add(input.value);
                });

            updateIssueFilterLabel(category);
            renderIssuePage();
        });

    // Clear selected options
    node.querySelector('[data-action="clear"]')
        .addEventListener("click", () => {
            issueFilterSets[category].clear();

            node.querySelectorAll('input[type="checkbox"]')
                .forEach(input => {
                    input.checked = false;
                });

            updateIssueFilterLabel(category);
            renderIssuePage();
        });
}


// Close filters when clicking outside
document.addEventListener("click", event => {
    const inside = Object.values(issueFilters).some(
        node => node.contains(event.target)
    );

    if (!inside) {
        closeIssueMenus();
    }
});


document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeIssueMenus();
    }
});


// Display the Issues to Review page
function renderIssuePage() {
    const all = allIssueRows();

    const counts = {
        "Not Reviewed": 0,
        "In Progress": 0,
        "Resolved": 0
    };

    all.forEach(issue => {
        counts[reviewStatus(issue)]++;
    });

    // Update issue metric cards
    document.getElementById("issueTotal").textContent =
        all.length;

    document.getElementById("issueNotReviewed").textContent =
        counts["Not Reviewed"];

    document.getElementById("issueInProgress").textContent =
        counts["In Progress"];

    document.getElementById("issueResolved").textContent =
        counts["Resolved"];

    const query = issuePageSearch.value.trim().toLowerCase();

    // Apply search and filters
    const filtered = all.filter(issue => {
        const status = reviewStatus(issue);

        const searchText = [
            issue.event?.name || "No associated event",
            issue.type,
            issue.description,
            issue.event?.location || "",
            issue.event ? eventIdText(issue.event) : "",
            issue.issueId,
            issue.severity,
            issue.originalText,
            issue.suggestedAction,
            issue.reservationId,
            issue.bookId,
            issue.sourceFile,
            issue.sourceRow
        ]
            .join(" ")
            .toLowerCase();

        const matchesSearch =
            !query || searchText.includes(query);

        const matchesType =
            !issueFilterSets.type.size ||
            issueFilterSets.type.has(issue.type);

        const matchesReview =
            !issueFilterSets.review.size ||
            issueFilterSets.review.has(status);

        return (
            matchesSearch &&
            matchesType &&
            matchesReview
        );
    });

    const tbody = document.getElementById("issuePageRows");

    tbody.replaceChildren();

    // Create issue table rows
    filtered.forEach(issue => {
        const row = document.createElement("tr");

        const eventCell = document.createElement("td");

        eventCell.textContent =
            issue.event?.name || "No associated event";

        row.append(eventCell);

        const values = [
            issue.type,
            issue.description || "—",
            issue.event?.location || "—"
        ];

        values.forEach((value, index) => {
            const cell = document.createElement("td");

            cell.textContent = value || "—";

            if (index === 1) {
                cell.className = "issue-description";
            }

            row.append(cell);
        });

        // Display the issue review status
        const statusCell = document.createElement("td");

        const badge = document.createElement("span");

        badge.className = "detail-review-badge";
        badge.textContent = reviewStatus(issue);
        badge.dataset.status = badge.textContent;

        statusCell.append(badge);

        row.append(statusCell);

         // Open associated event or issue details
        const detailsCell = document.createElement("td");

        const button = document.createElement("button");

        button.type = "button";
        button.className = "event-details-link";

        if (
            issue.event &&
            events.some(event => event.id === issue.event.id)
        ) {
            button.textContent = "Open Event Details →";

            button.addEventListener("click", () => {
                openDetails(issue.event.id);
            });
        } else {
            button.textContent = "Open Issue Details →";

            button.addEventListener("click", () => {
                openStandaloneIssueDetails(issue);
            });
        }

        detailsCell.append(button);

        row.append(detailsCell);

        tbody.append(row);
    });

    // Display an empty message
    if (!filtered.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 6;
        cell.className = "empty";

        cell.textContent = all.length
            ? "No issues match the current search or filters."
            : "No issues to review.";

        row.append(cell);

        tbody.append(row);
    }

    document.getElementById("issuePageCount").textContent =
        `${filtered.length} of ${all.length} issues shown`;
}


// Issue summary panel configuration
const issueSummaryDrawer =
    document.getElementById("issueSummaryDrawer");

const issueSummaryScroll =
    document.getElementById("issueSummaryScroll");

let activeIssueSummary = null;
let issueSummaryReturnFocus = null;

let issueSummarySavedScroll = {
    top: 0,
    left: 0
};

let returnToIssueSummary = false;

const issueSummaryNames = {
    all: "Total Issues",
    "Not Reviewed": "Not Reviewed",
    "In Progress": "In Progress",
    Resolved: "Resolved"
};


// Display the selected issue summary
function renderIssueSummary() {
    if (!activeIssueSummary) return;

    const rows = allIssueRows().filter(issue =>
        activeIssueSummary === "all" ||
        reviewStatus(issue) === activeIssueSummary
    );

    document.getElementById("issueSummaryTitle").textContent =
        issueSummaryNames[activeIssueSummary];

    document.getElementById("issueSummaryDescription").textContent =
        activeIssueSummary === "all"
            ? "All identified data issues."
            : `Issues marked ${activeIssueSummary}.`;

    const columns = [
        "Event Name",
        "Issue Type",
        "Issue Description",
        "Event Location",
        "Event ID"
    ];

    if (activeIssueSummary === "all") {
        columns.push("Review Status");
    }

    columns.push("Details");

    document.getElementById("issueSummaryHead").innerHTML = `
        <tr>
            ${columns.map(column => `
                <th scope="col">
                    ${escapeHTML(column)}
                </th>
            `).join("")}
        </tr>
    `;

    const tbody =
        document.getElementById("issueSummaryRows");

    tbody.replaceChildren();

    // Create summary rows
    rows.forEach(issue => {
        const row = document.createElement("tr");

        const values = [
            issue.event?.name || "—",
            issue.type,
            issue.description || "—",
            issue.event?.location || "—",
            issue.event ? eventIdText(issue.event) : "—"
        ];

        if (activeIssueSummary === "all") {
            values.push(reviewStatus(issue));
        }

        values.forEach(value => {
            const cell = document.createElement("td");

            cell.textContent = value;

            row.append(cell);
        });

        const detailsCell = document.createElement("td");

        if (
            issue.event &&
            events.some(event => event.id === issue.event.id)
        ) {
            const button = document.createElement("button");

            button.type = "button";
            button.className = "event-details-link";

            button.textContent = "Open Event Details →";

            button.addEventListener("click", () => {
                openDetails(issue.event.id);
            });

            detailsCell.append(button);
        }

        row.append(detailsCell);

        tbody.append(row);
    });

    // Display an empty summary
    if (!rows.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = columns.length;
        cell.className = "empty";

        cell.textContent =
            "No issues available for this review status.";

        row.append(cell);

        tbody.append(row);
    }

    document.getElementById("issueSummaryFoot").textContent =
        `${rows.length} ${rows.length === 1 ? "issue" : "issues"}`;
}


// Open an issue summary panel
function openIssueSummary(kind) {
    if (!issueSummaryNames[kind]) return;

    if (activeSummary) {
        closeSummary();
    }

    issueSummaryReturnFocus = document.activeElement;

    activeIssueSummary = kind;

    renderIssueSummary();

    issueSummaryScroll.scrollTop = 0;
    issueSummaryScroll.scrollLeft = 0;

    app.classList.add("details-open");

    issueSummaryDrawer.classList.add("open");

    issueSummaryDrawer.setAttribute(
        "aria-hidden",
        "false"
    );

    overlay.classList.add("show");

    document.getElementById("issueSummaryBack")
        .focus({ preventScroll: true });
}


// Close an issue summary panel
function closeIssueSummary() {
    issueSummaryDrawer.classList.remove("open");

    issueSummaryDrawer.setAttribute(
        "aria-hidden",
        "true"
    );

    activeIssueSummary = null;
    returnToIssueSummary = false;

    app.classList.remove("details-open");

    overlay.classList.remove("show");

    if (issueSummaryReturnFocus?.isConnected) {
        issueSummaryReturnFocus.focus({
            preventScroll: true
        });
    }
}


// Connect issue metric cards
document.querySelectorAll("[data-issue-summary]")
    .forEach(card => {
        const activate = () => {
            openIssueSummary(card.dataset.issueSummary);
        };

        card.addEventListener("click", activate);

        card.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();

                activate();
            }
        });
    });


// Connect the summary back button
document.getElementById("issueSummaryBack")
    .addEventListener("click", closeIssueSummary);


// Clear all issue filters
document.getElementById("clearIssuePageFilters")
    .addEventListener("click", () => {
        issueFilterSets.type.clear();
        issueFilterSets.review.clear();

        for (const category of Object.keys(issueFilters)) {
            issueFilters[category]
                .querySelectorAll('input[type="checkbox"]')
                .forEach(input => {
                    input.checked = false;
                });

            updateIssueFilterLabel(category);
        }

        closeIssueMenus();

        renderIssuePage();
    });


// Connect the issue search bar
issuePageSearch.addEventListener(
    "input",
    renderIssuePage
);


// Initialize issue filters
populateIssueFilters();

// Navigate between website pages
function navigateMainPage(page) {
    closeResourceLocationMenu();
    closeResourceTypeMenu();
    closeIssueMenus();

    if (detailPanel.classList.contains("open")) {
        closeDetails();
    }

    if (activeSummary) closeSummary();
    if (activeIssueSummary) closeIssueSummary();
    if (activeResourceGroup) closeResourceEvents();

    app.classList.toggle(
        "calendar-page-active",
        page === "calendar"
    );

    app.classList.toggle(
        "resource-page-active",
        page === "resources"
    );

    app.classList.toggle(
        "issues-page-active",
        page === "issues"
    );

    const pageTitles = {
        planning: "Event Planning Overview",
        calendar: "Event Calendar",
        resources: "Resource Summary",
        issues: "Issues to Review"
    };

    const navigationLabels = {
        planning: "Event Planning",
        calendar: "Event Calendar",
        resources: "Resource Summary",
        issues: "Issues to Review"
    };

    document.querySelector("main > header h1").textContent =
        pageTitles[page];

    document.querySelectorAll(".nav-button")
        .forEach(button => {
            button.classList.toggle(
                "active",
                button.getAttribute("aria-label") ===
                    navigationLabels[page]
            );
        });

    if (page === "calendar") {
        renderCalendar();
    }

    if (page === "resources") {
        refreshResourceLocationOptions();
        refreshResourceTypeOptions();
        renderResourcePage();
    }

    if (page === "issues") {
        populateIssueFilters();
        renderIssuePage();
    }

    document.querySelector("main").scrollTop = 0;
}


// Connect sidebar navigation buttons
document.querySelectorAll(".nav-button")
    .forEach(button => {
        button.addEventListener("click", () => {
            const label = button.getAttribute("aria-label");

            const pages = {
                "Event Planning": "planning",
                "Event Calendar": "calendar",
                "Resource Summary": "resources",
                "Issues to Review": "issues"
            };

            if (pages[label]) {
                navigateMainPage(pages[label]);

            } else if (label?.includes("Upload")) {
                document.getElementById("uploadButton").click();
            }
        });
    });


// Calendar HTML elements
const calendarGrid =
    document.getElementById("calendarGrid");

const calendarUnscheduled =
    document.getElementById("calendarUnscheduled");

const calendarSearch =
    document.getElementById("calendarSearch");


// Calendar configuration
const calendarState = {
    view: "day",
    date: new Date(),
    status: new Set(),
    location: new Set()
};

calendarState.date.setHours(12, 0, 0, 0);


// Format numbers with leading zeros
const calendarPad = number =>
    String(number).padStart(2, "0");


// Create a consistent date identifier
const calendarKey = date =>
    `${date.getFullYear()}-${calendarPad(date.getMonth() + 1)}-${calendarPad(date.getDate())}`;


// Add days to a calendar date
function calendarAdd(date, days) {
    const result = new Date(date);

    result.setDate(result.getDate() + days);

    return result;
}


// Find the first day of the week
const calendarStartWeek = date =>
    calendarAdd(date, -date.getDay());


// Format calendar dates
const calendarFormat = (date, options) =>
    date.toLocaleDateString(undefined, options);


// Calendar filters
const calendarFilters = [
    {
        node: document.getElementById("calendarStatusFilter"),
        key: "status",
        label: "Status"
    },
    {
        node: document.getElementById("calendarLocationFilter"),
        key: "location",
        label: "Location"
    }
];


// Close calendar filter menus
function calendarCloseMenus() {
    calendarFilters.forEach(filter => {
        filter.node.querySelector(".filter-menu").hidden = true;

        filter.node.querySelector(".filter-trigger")
            .setAttribute("aria-expanded", "false");
    });
}


// Refresh calendar filter options
function calendarFilterRefresh() {
    calendarFilters.forEach(filter => {
        const values = [
            ...new Set(
                events
                    .map(event => event[filter.key])
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b));

        const selected = calendarState[filter.key];

        // Remove unavailable filters
        for (const value of [...selected]) {
            if (!values.includes(value)) {
                selected.delete(value);
            }
        }

        const choices =
            filter.node.querySelector(".filter-options");

        choices.replaceChildren();

        values.forEach(value => {
            const label = document.createElement("label");

            label.className = "filter-option";

            const input = document.createElement("input");

            input.type = "checkbox";
            input.value = value;
            input.checked = selected.has(value);

            const span = document.createElement("span");

            span.textContent = value;

            label.append(input, span);

            choices.append(label);

            input.addEventListener("change", () => {
                if (input.checked) {
                    selected.add(value);
                } else {
                    selected.delete(value);
                }

                renderCalendar();
            });
        });

        const trigger =
            filter.node.querySelector(".filter-trigger");

        trigger.textContent =
            selected.size === 0
                ? filter.label
                : selected.size === 1
                    ? [...selected][0]
                    : `${selected.size} selected`;

        trigger.classList.toggle(
            "is-placeholder",
            selected.size === 0
        );
    });
}


// Connect calendar filter buttons
calendarFilters.forEach(filter => {
    const trigger =
        filter.node.querySelector(".filter-trigger");

    const menu =
        filter.node.querySelector(".filter-menu");

    trigger.addEventListener("click", () => {
        const opening = menu.hidden;

        calendarCloseMenus();

        menu.hidden = !opening;

        trigger.setAttribute(
            "aria-expanded",
            String(opening)
        );
    });

    // Select all filter options
    filter.node.querySelector('[data-action="all"]')
        .addEventListener("click", () => {
            events.forEach(event => {
                if (event[filter.key]) {
                    calendarState[filter.key].add(
                        event[filter.key]
                    );
                }
            });

            renderCalendar();
        });

    // Clear selected filter options
    filter.node.querySelector('[data-action="clear"]')
        .addEventListener("click", () => {
            calendarState[filter.key].clear();

            renderCalendar();
        });
});


// Close filters when clicking outside
document.addEventListener("click", event => {
    if (!event.target.closest("#calendarPage .multi-filter")) {
        calendarCloseMenus();
    }
});


document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        calendarCloseMenus();
    }
});


// Connect calendar search
calendarSearch.addEventListener(
    "input",
    renderCalendar
);


// Clear calendar filters
document.getElementById("calendarClear")
    .addEventListener("click", () => {
        calendarState.status.clear();
        calendarState.location.clear();

        renderCalendar();
    });


// Switch between daily, weekly, and monthly views
document.querySelectorAll("[data-calendar-view]")
    .forEach(button => {
        button.addEventListener("click", () => {
            calendarState.view =
                button.dataset.calendarView;

            renderCalendar();
        });
    });


// Move to the previous or next calendar period
function calendarMove(direction) {
    const date = new Date(calendarState.date);

    if (calendarState.view === "month") {
        date.setDate(1);

        date.setMonth(
            date.getMonth() + direction
        );

    } else {
        const days =
            calendarState.view === "week" ? 7 : 1;

        date.setDate(
            date.getDate() + direction * days
        );
    }

    calendarState.date = date;

    renderCalendar();
}


document.getElementById("calendarPrev")
    .addEventListener("click", () => calendarMove(-1));


document.getElementById("calendarNext")
    .addEventListener("click", () => calendarMove(1));


// Convert EMS schedule values into JavaScript dates
function calendarParse(value) {
    if (!value || value === "Not Available") {
        return null;
    }

    const source = String(value).trim();

    const match = source.match(
        /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i
    ) || source.match(
        /^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})(?::\d{2})?$/
    );

    if (!match) return null;

    const iso = source[4] === "-";

    const year = Number(match[iso ? 1 : 3]);
    const month = Number(match[iso ? 2 : 1]);
    const day = Number(match[iso ? 3 : 2]);

    let hour = Number(match[4]);

    const minute = Number(match[5]);

    if (!iso) {
        if (hour < 1 || hour > 12) return null;

        hour = hour % 12 +
            (match[6].toUpperCase() === "PM" ? 12 : 0);
    }

    if (hour > 23 || minute > 59) return null;

    const date = new Date(
        year,
        month - 1,
        day,
        hour,
        minute
    );

    const valid =
        date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day;

    return valid ? date : null;
}


// Get an event's reservation and event schedule
function calendarSchedule(event) {
    return {
        es: calendarParse(
            eventScheduleDisplay(event, "start")
        ),

        ee: calendarParse(
            eventScheduleDisplay(event, "end")
        ),

        rs: calendarParse(
            reservationScheduleDisplay(event, "start")
        ),

        re: calendarParse(
            reservationScheduleDisplay(event, "end")
        )
    };
}


// Return events matching calendar filters
function calendarEvents() {
    const query =
        calendarSearch.value.trim().toLowerCase();

    return events.filter(event => {
        const text = [
            event.name,
            event.location,
            event.contact,
            eventIdText(event)
        ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

        const schedules = [
            eventScheduleDisplay(event, "start"),
            eventScheduleDisplay(event, "end"),
            reservationScheduleDisplay(event, "start"),
            reservationScheduleDisplay(event, "end")
        ];

        const matchesSearch =
            !query ||
            text.includes(query) ||
            dateSearchMatches(event.date, query) ||
            schedules.some(value =>
                value.toLowerCase().includes(query)
            );

        const matchesStatus =
            !calendarState.status.size ||
            calendarState.status.has(event.status);

        const matchesLocation =
            !calendarState.location.size ||
            calendarState.location.has(event.location);

        return (
            matchesSearch &&
            matchesStatus &&
            matchesLocation
        );
    });
}


// Check whether an event occurs on a specific day
function calendarOnDay(event, date) {
    const { es, ee, rs, re } = calendarSchedule(event);

    const start = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
    );

    const end = calendarAdd(start, 1);

    return [
        [es, ee],
        [rs, re]
    ].some(([begin, finish]) =>
        begin &&
        begin < end &&
        (finish || begin) >= start
    );
}


// Create an event card for the calendar
function calendarEntry(event, detailed = false) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "calendar-entry";

    const name = document.createElement("strong");

    name.textContent = event.name;

    const location = document.createElement("small");

    location.textContent =
        event.location || "Location not available";

    button.append(name, location);

    if (detailed) {
        const fields = [
            [
                "Reservation Start",
                reservationScheduleDisplay(event, "start")
            ],
            [
                "Reservation End",
                reservationScheduleDisplay(event, "end")
            ],
            [
                "Event Start",
                eventScheduleDisplay(event, "start")
            ],
            [
                "Event End",
                eventScheduleDisplay(event, "end")
            ]
        ];

        fields.forEach(([label, value]) => {
            const detail = document.createElement("small");

            detail.textContent = `${label}: ${value}`;

            button.append(detail);
        });
    }

    button.addEventListener("click", () => {
        openDetails(event.id);
    });

    return button;
}


// Get and sort events for a specific day
function calendarDayEvents(date, scope) {
    return scope
        .filter(event => calendarOnDay(event, date))
        .sort((a, b) => {
            const first = calendarSchedule(a);
            const second = calendarSchedule(b);

            const timeA = first.es || first.rs;
            const timeB = second.es || second.rs;

            return (
                (timeA?.getTime() ?? Infinity) -
                (timeB?.getTime() ?? Infinity) ||
                a.name.localeCompare(b.name)
            );
        });
}


// Open a specific calendar day
function openCalendarDay(date) {
    calendarState.date = new Date(date);
    calendarState.view = "day";

    renderCalendar();
}


// Display the monthly calendar
function renderMonthCalendar(date, scope, today) {
    const first = new Date(
        date.getFullYear(),
        date.getMonth(),
        1
    );

    const start = calendarStartWeek(first);

    const monthEnd = new Date(
        date.getFullYear(),
        date.getMonth() + 1,
        0
    );

    const weekCount = Math.ceil(
        (first.getDay() + monthEnd.getDate()) / 7
    );

    const grid = document.createElement("div");

    grid.className = "calendar-month";

    const weekdays = [
        "Sun",
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat"
    ];

    weekdays.forEach(name => {
        const heading = document.createElement("div");

        heading.className = "calendar-weekday";
        heading.textContent = name;

        grid.append(heading);
    });

    for (let index = 0; index < weekCount * 7; index++) {
        const day = calendarAdd(start, index);

        const cell = document.createElement("div");

        cell.className = "calendar-day";

        if (day.getMonth() !== date.getMonth()) {
            cell.classList.add("outside");
        }

        if (calendarKey(day) === today) {
            cell.classList.add("today");
        }

        const dateButton = document.createElement("button");

        dateButton.type = "button";
        dateButton.className = "calendar-date";
        dateButton.textContent = String(day.getDate());

        dateButton.addEventListener("click", () => {
            openCalendarDay(day);
        });

        cell.append(dateButton);

        const matches = calendarDayEvents(day, scope);

        const visibleCount =
            window.innerHeight >= 1050
                ? 5
                : window.innerHeight >= 820
                    ? 4
                    : 3;

        matches.slice(0, visibleCount)
            .forEach(event => {
                cell.append(calendarEntry(event));
            });

        if (matches.length > visibleCount) {
            const more = document.createElement("button");

            more.type = "button";
            more.className = "calendar-more";

            more.textContent =
                `+${matches.length - visibleCount} more`;

            more.addEventListener("click", () => {
                openCalendarDay(day);
            });

            cell.append(more);
        }

        grid.append(cell);
    }

    calendarGrid.append(grid);
}


// Display the weekly calendar
function renderWeekCalendar(date, scope, today) {
    const start = calendarStartWeek(date);

    const grid = document.createElement("div");

    grid.className = "calendar-week";

    for (let index = 0; index < 7; index++) {
        const day = calendarAdd(start, index);

        const cell = document.createElement("div");

        cell.className = "calendar-day";

        if (calendarKey(day) === today) {
            cell.classList.add("today");
        }

        const heading = document.createElement("button");

        heading.type = "button";
        heading.className = "calendar-date";

        heading.textContent = calendarFormat(day, {
            weekday: "short",
            month: "short",
            day: "numeric"
        });

        heading.addEventListener("click", () => {
            openCalendarDay(day);
        });

        cell.append(heading);

        calendarDayEvents(day, scope).forEach(event => {
            const item = calendarEntry(event);

            const schedule = calendarSchedule(event);

            const time = schedule.es || schedule.rs;

            const label = document.createElement("small");

            label.textContent = time
                ? time.toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit"
                })
                : "Time not available";

            item.prepend(label);

            cell.append(item);
        });

        grid.append(cell);
    }

    calendarGrid.append(grid);
}


// Display the daily calendar
function renderDayCalendar(date, scope) {
    const matches = calendarDayEvents(date, scope);

    if (!matches.length) {
        const message = document.createElement("p");

        message.className = "calendar-empty";

        message.textContent =
            "No scheduled events for this day.";

        calendarGrid.append(message);
    }

    for (let hour = 0; hour < 24; hour++) {
        const row = document.createElement("div");

        row.className = "calendar-hour";

        const label = document.createElement("div");

        label.className = "calendar-hour-label";

        label.textContent =
            `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}`;

        const items = document.createElement("div");

        items.className = "calendar-hour-events";

        matches.filter(event => {
            const schedule = calendarSchedule(event);

            const start = schedule.es || schedule.rs;

            return (
                start &&
                calendarKey(start) === calendarKey(date) &&
                start.getHours() === hour
            );
        }).forEach(event => {
            items.append(calendarEntry(event, true));
        });

        row.append(label, items);

        calendarGrid.append(row);
    }

    // Display events continuing from another date
    const continuing = matches.filter(event => {
        const schedule = calendarSchedule(event);

        const start = schedule.es || schedule.rs;

        return (
            start &&
            calendarKey(start) !== calendarKey(date)
        );
    });

    if (continuing.length) {
        const heading = document.createElement("h3");

        heading.textContent =
            "Continuing events / reservations";

        calendarUnscheduled.append(heading);

        continuing.forEach(event => {
            calendarUnscheduled.append(
                calendarEntry(event, true)
            );
        });
    }
}


// Display events with missing scheduling information
function renderUnscheduledEvents(scope) {
    const unscheduled = scope.filter(event => {
        const schedule = calendarSchedule(event);

        return !schedule.es && !schedule.rs;
    });

    if (!unscheduled.length) return;

    const heading = document.createElement("h3");

    heading.textContent =
        `Events without scheduling timestamps (${unscheduled.length})`;

    const note = document.createElement("p");

    note.className = "calendar-hint";

    note.textContent =
        "These records have no explicit Event Start or Reservation Start. Their dates and times are not inferred.";

    calendarUnscheduled.append(heading, note);

    unscheduled.forEach(event => {
        const entry = calendarEntry(event, true);

        entry.classList.add("calendar-undated-entry");

        calendarUnscheduled.append(entry);
    });
}


// Render the selected calendar view
function renderCalendar() {
    calendarFilterRefresh();

    calendarGrid.replaceChildren();
    calendarUnscheduled.replaceChildren();

    const view = calendarState.view;
    const date = calendarState.date;

    const scope = calendarEvents();

    const today = calendarKey(new Date());

    const range =
        document.getElementById("calendarRange");

    calendarGrid.classList.toggle(
        "calendar-month-expanded",
        view === "month"
    );

    calendarGrid.classList.toggle(
        "calendar-week-expanded",
        view === "week"
    );

    calendarGrid.classList.toggle(
        "calendar-day-expanded",
        view === "day"
    );

    document.querySelectorAll("[data-calendar-view]")
        .forEach(button => {
            button.setAttribute(
                "aria-pressed",
                String(button.dataset.calendarView === view)
            );
        });

    if (view === "month") {
        range.textContent = calendarFormat(date, {
            month: "long",
            year: "numeric"
        });

        renderMonthCalendar(date, scope, today);

    } else if (view === "week") {
        const start = calendarStartWeek(date);
        const end = calendarAdd(start, 6);

        const options = {
            month: "short",
            day: "numeric",
            year: "numeric"
        };

        range.textContent =
            `${calendarFormat(start, options)} – ${calendarFormat(end, options)}`;

        renderWeekCalendar(date, scope, today);

    } else {
        range.textContent = calendarFormat(date, {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric"
        });

        renderDayCalendar(date, scope);
    }

    renderUnscheduledEvents(scope);
}


// Update the monthly calendar when resizing the window
window.addEventListener("resize", () => {
    if (calendarState.view === "month") {
        renderCalendar();
    }
});

// Combine an EMS date with its corresponding time
function combineSchedule(date, time) {
    if (!time) return null;

    const value = String(time).trim();

    // Preserve timestamps that already include a date
    if (/^\d{4}-\d{2}-\d{2}[T ]/.test(value)) {
        return value;
    }

    if (
        date &&
        /^\d{1,2}:\d{2}(:\d{2})?$/.test(value)
    ) {
        return `${date}T${value}`;
    }

    return value;
}

// Convert backend issues into website issue records
function mapImportedIssues(data) {

    // TEMPORARY TEST - Remove after testing
    const testIssue = {
        "Issue ID": "TEST-001",
        "Issue Type": "Missing event information",
        "Severity": "Warning",
        "Description": "Test issue without an associated event.",
        "Original Text": "Example unidentified report row",
        "Suggested Review Action": "Review the original EMS report.",
        "Related Event ID": null,
        "Reservation ID": null,
        "Book ID": null,
        "Source Sheet": "Setup",
        "Source Page": 1,
        "Source Row": 50
    };

    return [...data.issues, testIssue].map(issue => {

        // Find the associated event
        const event = events.find(event =>
            event.emsEventId === issue["Related Event ID"]
        );

        return {
            issueId: issue["Issue ID"],
            type: issue["Issue Type"],
            severity: issue["Severity"],
            description: issue["Description"],
            originalText: issue["Original Text"],
            suggestedAction: issue["Suggested Review Action"],
            relatedEventId: issue["Related Event ID"],
            reservationId: issue["Reservation ID"],
            bookId: issue["Book ID"],
            sourceFile: data.filename,
            sourceSheet: issue["Source Sheet"],
            sourcePage: issue["Source Page"],
            sourceRow: issue["Source Row"],
            event: event || null
        };
    });
}

// Convert Python API data into website event objects
function mapImportedEvents(data) {
    const requestsByEvent = new Map();

    // Group equipment requests by EMS Event ID
    data.equipment_requests.forEach(request => {
        const eventId = request["Event ID"];

        if (!requestsByEvent.has(eventId)) {
            requestsByEvent.set(eventId, []);
        }

        requestsByEvent.get(eventId).push(request);
    });

    return data.events.map((event, index) => {
        const requests =
            requestsByEvent.get(event["Event ID"]) || [];

        const date = String(
            event["Event Date"] || ""
        ).split("T")[0];

        return {
            // Website identifier
            id: index + 1,

            // Original EMS identifiers
            emsEventId: event["Event ID"],
            reservationId: event["Reservation ID"],
            bookId: event["Book ID"],
            recurrenceId: event["Recurrence ID"],

            // General event information
            name: event["Event Name"] || "Unnamed event",

            date: date,

            location:
                event["Location"] || "Not available",

            contact:
                event["Primary Contact"] || "Not available",

            additionalContacts:
                event["Additional Contacts"] || "",

            eventType:
                event["Event Type"] || "",

            group:
                event["Group"] || "",

            // Reservation schedule
            reservationStart: combineSchedule(
                date,
                event["Reservation Start"]
            ),

            reservationEnd: combineSchedule(
                date,
                event["Reservation End"]
            ),

            // Event schedule
            eventStart: combineSchedule(
                date,
                event["Event Start"]
            ),

            eventEnd: combineSchedule(
                date,
                event["Event End"]
            ),

            // Original EMS information
            emsStatus: event["Status"],

            emsNotes:
                event["Event Notes"] || "",

            // Supervisor planning information
            status: "Not reviewed",

            notes: "",

            // Equipment requests
            resources: requests.map(request => [
                request["Equipment Description"] ||
                    "Unnamed resource",

                request["Quantity"] == null ||
                request["Quantity"] === "" ||
                !Number.isFinite(Number(request["Quantity"]))
                    ? null
                    : Number(request["Quantity"]),

                request["Equipment Category"] || ""
            ]),

            // Technical information
            technical: {
                requestId:
                    event["Reservation ID"],

                reservationId:
                    event["Reservation ID"],

                sourceFile:
                    data.filename,

                sourceSheet:
                    event["Source Sheet"],

                sourceRow:
                    event["Source Row"],

                dataQuality:
                    event["Data Quality Status"],

                originalText:
                    event["Original Source Text"]
            },

            // Preserve original processed records
            sourceEvent: event,

            sourceRequests: requests
        };
    });
}


// Refresh all website pages after an import
function refreshImportedData() {
    selectedEventId = null;

    // Reset planning filters
    filterState.status.clear();
    filterState.location.clear();

    searchInput.value = "";

    // Reset resource filters
    resourceLocations.clear();
    resourceTypesSelected.clear();

    resourceSearch.value = "";

    // Reset issue filters
    issueFilterSets.type.clear();
    issueFilterSets.review.clear();

    issuePageSearch.value = "";

    // Reset calendar filters
    calendarState.status.clear();
    calendarState.location.clear();

    calendarSearch.value = "";

    // Move the calendar to the first imported event
    const scheduledDates = events
        .map(event => {
            const schedule = calendarSchedule(event);

            return schedule.es || schedule.rs;
        })
        .filter(Boolean)
        .sort((a, b) => a - b);

    if (scheduledDates.length) {
        calendarState.date = new Date(
            scheduledDates[0]
        );

        calendarState.date.setHours(12, 0, 0, 0);
    }

    // Refresh the Event Planning page
    refreshPlanningFilters();
    renderTable();
    updateMetrics();

    // Refresh the Resource Summary page
    refreshResourceLocationOptions();
    refreshResourceTypeOptions();
    renderResourcePage();

    // Refresh the Issues to Review page
    populateIssueFilters();
    renderIssuePage();

    // Refresh the Event Calendar page
    renderCalendar();
}


// Update the displayed upload information
function updateUploadInformation(filename) {
    const badge = document.querySelector(".intro .badge");

    if (badge) {
        badge.textContent = `● Imported: ${filename}`;
    }
}


// Send an Excel file to the Python backend
async function uploadEMSFile(file) {
    const validExtension = /\.(xls|xlsx)$/i.test(file.name);

    if (!validExtension) {
        showToast("Please select a valid Excel file.");
        return;
    }

    const maxSize = 20 * 1024 * 1024;

    if (file.size > maxSize) {
        showToast("The file exceeds the 20 MB limit.");
        return;
    }

    const uploadButton =
        document.getElementById("uploadButton");

    uploadButton.disabled = true;

    const formData = new FormData();

    formData.append("file", file);

    try {
        showToast("Processing EMS file...");

        // Send the Excel file to FastAPI
        const response = await fetch(
            `${API_URL}/api/upload`,
            {
                method: "POST",
                body: formData
            }
        );

        const data = await response.json();

        // Check whether processing succeeded
        if (!response.ok) {
            throw new Error(
                typeof data.detail === "string"
                    ? data.detail
                    : "Unable to process the EMS file."
            );
        }

        // Validate the returned information
        if (
            !Array.isArray(data.events) ||
            !Array.isArray(data.equipment_requests) ||
            !Array.isArray(data.issues)
        ) {
            throw new Error(
                "The backend returned an unexpected response."
            );
        }

        // Replace sample events with imported events
        events = mapImportedEvents(data);
        importedIssues = mapImportedIssues(data);

        // Update all website pages
        refreshImportedData();

        updateUploadInformation(
            data.filename || file.name
        );

        showToast(
            `${events.length} events imported successfully.`
        );

    } catch (error) {
        console.error("EMS upload failed:", error);

        showToast(
            error instanceof TypeError
                ? "Unable to connect to the Python backend."
                : error.message
        );

    } finally {
        uploadButton.disabled = false;
    }
}


// Open the Excel file selector
document.getElementById("uploadButton")
    .addEventListener("click", () => {
        const fileInput = document.createElement("input");

        fileInput.type = "file";
        fileInput.accept = ".xls,.xlsx";

        fileInput.addEventListener("change", async () => {
            const file = fileInput.files[0];

            if (!file) return;

            await uploadEMSFile(file);
        });

        fileInput.click();
    });


// Initialize the website
function initializeWebsite() {
    refreshPlanningFilters();

    renderTable();
    updateMetrics();

    refreshResourceLocationOptions();
    refreshResourceTypeOptions();
    renderResourcePage();

    populateIssueFilters();
    renderIssuePage();

    renderCalendar();
}


// Start the website
initializeWebsite();

async function exportExcel() {
    if (!events.length) {
        showToast("Please upload an EMS file first.");
        return;
    }

    const exportButton = document.getElementById("exportButton");

    exportButton.disabled = true;

    try {
        // Collect issues and their current review statuses
         const issues = allIssueRows().map(issue => ({
            event: issue.event,
            issueId: issue.issueId,
            type: issue.type,
            severity: issue.severity,
            description: issue.description,
            originalText: issue.originalText,
            suggestedAction: issue.suggestedAction,
            relatedEventId: issue.relatedEventId,
            reservationId: issue.reservationId,
            bookId: issue.bookId,
            sourceFile: issue.sourceFile,
            sourceSheet: issue.sourceSheet,
            sourcePage: issue.sourcePage,
            sourceRow: issue.sourceRow,
            reviewStatus: reviewStatus(issue)
        }));
        // Send current planning information to Python
        const response = await fetch(`${API_URL}/api/export`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                events: events,
                issues: issues
            })
        });

        if (!response.ok) {
            throw new Error("Unable to export the Excel file.");
        }

        // Receive the generated Excel file
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);

        // Download the file
        const link = document.createElement("a");

        link.href = url;
        link.download = "EMS_Event_Planning.xlsx";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        showToast("Excel file exported successfully.");

    } catch (error) {
        console.error("Export error:", error);
        showToast("Unable to export the Excel file.");

    } finally {
        exportButton.disabled = false;
    }
}

// Connect the Export Excel button
document.getElementById("exportButton")
    .addEventListener("click", exportExcel);