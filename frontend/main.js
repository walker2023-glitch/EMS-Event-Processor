import { api, auth, ApiError } from "./services.js";
import { mapWorkspace, STATUSES } from "./workspace.js";
let events = [],
  issueRecords = [],
  importRecords = [],
  profile = null,
  hasSession = false;
let drawerSnapshot = null,
  saving = false,
  refreshing = false,
  generation = 0;
let currentImport = null,
  currentPreview = null,
  authMode = "signin",
  importLoadVersion = 0;
let pollTimer,
  toastTimer,
  pollFailures = 0;
let selectedEventId = null;

const table = document.getElementById("eventTable");
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");
const locationFilter = document.getElementById("locationFilter");
const detailPanel = document.getElementById("detailPanel");
const overlay = document.getElementById("overlay");
const app = document.querySelector(".app");
const sidebarToggle = document.getElementById("sidebarToggle");
function setSidebarCollapsed(collapsed) {
  app.classList.toggle("sidebar-collapsed", collapsed);
  sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
  sidebarToggle.setAttribute(
    "aria-label",
    collapsed ? "Expand sidebar" : "Collapse sidebar",
  );
  sidebarToggle.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
  try {
    sessionStorage.setItem("ems-sidebar-collapsed", String(collapsed));
  } catch (_) {
    // Sidebar persistence is optional when browser storage is blocked.
  }
}
let initiallyCollapsed = false;
try {
  initiallyCollapsed =
    sessionStorage.getItem("ems-sidebar-collapsed") === "true";
} catch (_) {
  // Sidebar persistence is optional when browser storage is blocked.
}
setSidebarCollapsed(initiallyCollapsed);
sidebarToggle.addEventListener("click", () =>
  setSidebarCollapsed(!app.classList.contains("sidebar-collapsed")),
);

const filterState = { status: new Set(), location: new Set() };
const filterDefinitions = [
  {
    element: statusFilter,
    key: "status",
    label: "planning statuses",
    values: STATUSES,
  },
  {
    element: locationFilter,
    key: "location",
    label: "locations",
    values: [
      ...new Set(events.map((event) => event.location).filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b)),
  },
];

function updateFilterLabel(definition) {
  const selected = filterState[definition.key];
  const trigger = definition.element.querySelector(".filter-trigger");
  const isPlaceholder = selected.size === 0;
  trigger.classList.toggle("is-placeholder", isPlaceholder);
  trigger.textContent = isPlaceholder
    ? definition.key === "status"
      ? "Status"
      : "Location"
    : selected.size === 1
      ? [...selected][0]
      : `${selected.size} ${definition.label} selected`;
}

function syncFilter(definition) {
  definition.element
    .querySelectorAll('input[type="checkbox"]')
    .forEach((input) => {
      input.checked = filterState[definition.key].has(input.value);
    });
  updateFilterLabel(definition);
  renderTable();
}

function closeFilterMenus(except = null) {
  filterDefinitions.forEach((definition) => {
    if (definition.element === except) return;
    definition.element.querySelector(".filter-menu").hidden = true;
    definition.element
      .querySelector(".filter-trigger")
      .setAttribute("aria-expanded", "false");
  });
}

function populatePlanningFilter(definition) {
  const options = definition.element.querySelector(".filter-options");
  options.replaceChildren();
  definition.values.forEach((value) => {
    const label = document.createElement("label");
    label.className = "filter-option";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = value;
    input.checked = filterState[definition.key].has(value);
    input.addEventListener("change", () => {
      if (input.checked) filterState[definition.key].add(value);
      else filterState[definition.key].delete(value);
      updateFilterLabel(definition);
      renderTable();
    });
    label.append(input, document.createTextNode(value));
    options.append(label);
  });
}
filterDefinitions.forEach((definition) => {
  populatePlanningFilter(definition);
  definition.element
    .querySelector(".filter-trigger")
    .addEventListener("click", () => {
      const menu = definition.element.querySelector(".filter-menu");
      const willOpen = menu.hidden;
      closeFilterMenus();
      menu.hidden = !willOpen;
      definition.element
        .querySelector(".filter-trigger")
        .setAttribute("aria-expanded", String(willOpen));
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
document
  .getElementById("clearPlanningFilters")
  .addEventListener("click", () => {
    filterState.status.clear();
    filterState.location.clear();
    filterDefinitions.forEach((definition) => {
      definition.element
        .querySelectorAll('input[type="checkbox"]')
        .forEach((input) => {
          input.checked = false;
        });
      updateFilterLabel(definition);
    });
    closeFilterMenus();
    renderTable();
  });
document.addEventListener("click", (event) => {
  if (!event.target.closest(".multi-filter")) closeFilterMenus();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeFilterMenus();
});

// Match user-entered dates against the existing EMS event.date string.
// No derived date is written back to the event record.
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
  dec: 12,
};
function dateSearchMatches(rawDate, query) {
  const source = String(rawDate || "").trim();
  const textDate = source.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  const numericDate = source.match(/^(\d{1,4})[/-](\d{1,2})[/-](\d{1,4})$/);
  let year, month, day;
  if (textDate) {
    month = monthNumbers[textDate[1].slice(0, 3).toLowerCase()];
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
  } else return source.toLowerCase().includes(query);
  if (!month || month > 12 || day < 1 || day > 31) return false;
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
    source.toLowerCase(),
  ];
  return variants.some((value) => value.toLowerCase().includes(query));
}

function filteredEvents() {
  const search = searchInput.value.toLowerCase().trim();
  return events.filter((event) => {
    const searchable = [
      event.name,
      event.location,
      event.contact,
      event.resources.map((resource) => resource[0]).join(" "),
      event.technical?.requestId,
      event.technical?.reservationId,
      event.requestId,
      event.reservationId,
    ]
      .filter((value) => value != null)
      .map(String)
      .join(" ")
      .toLowerCase();
    return (
      (!search ||
        searchable.includes(search) ||
        dateSearchMatches(event.date, search)) &&
      (!filterState.status.size || filterState.status.has(event.status)) &&
      (!filterState.location.size || filterState.location.has(event.location))
    );
  });
}

// Summary rows are derived on demand from the same event objects used by the dashboard.
let activeSummary = null;
let summaryReturnFocus = null;
const summaryDrawer = document.getElementById("summaryView");
document.body.appendChild(summaryDrawer);
summaryDrawer.classList.add("summary-drawer");
summaryDrawer.setAttribute("role", "dialog");
summaryDrawer.setAttribute("aria-modal", "true");
summaryDrawer.setAttribute("aria-hidden", "true");
let returnToSummary = false;
const summarySearch = document.getElementById("summarySearch");
const summaryFilter = document.getElementById("summaryFilter");
const summarySelected = new Set();
let summaryChoices = [];
const summaryFilterTrigger = summaryFilter.querySelector(".filter-trigger");
const summaryFilterMenu = summaryFilter.querySelector(".filter-menu");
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
    summarySelected.size === 0,
  );
}
function closeSummaryFilter() {
  summaryFilterMenu.hidden = true;
  summaryFilterTrigger.setAttribute("aria-expanded", "false");
}
summaryFilterTrigger.addEventListener("click", () => {
  const open = summaryFilterMenu.hidden;
  closeFilterMenus();
  closeSummaryEventFilter();
  summaryFilterMenu.hidden = !open;
  summaryFilterTrigger.setAttribute("aria-expanded", String(open));
});
summaryFilter
  .querySelector('[data-action="all"]')
  .addEventListener("click", () => {
    summaryChoices.forEach((v) => summarySelected.add(v));
    summaryFilter
      .querySelectorAll('input[type="checkbox"]')
      .forEach((el) => (el.checked = true));
    updateSummaryFilterLabel();
    renderSummary();
  });
summaryFilter
  .querySelector('[data-action="clear"]')
  .addEventListener("click", () => {
    summarySelected.clear();
    summaryFilter
      .querySelectorAll('input[type="checkbox"]')
      .forEach((el) => (el.checked = false));
    updateSummaryFilterLabel();
    renderSummary();
  });
document.addEventListener("click", (e) => {
  if (!summaryFilter.contains(e.target)) closeSummaryFilter();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSummaryFilter();
});
const summaryEventFilter = document.getElementById("summaryEventFilter");
const summaryEventTrigger = summaryEventFilter.querySelector(".filter-trigger");
const summaryEventMenu = summaryEventFilter.querySelector(".filter-menu");
const summaryEventSelected = new Set();
let summaryEventChoices = [];
function updateSummaryEventLabel() {
  summaryEventTrigger.textContent =
    summaryEventSelected.size === 0
      ? "Events"
      : summaryEventSelected.size === 1
        ? [...summaryEventSelected][0]
        : `${summaryEventSelected.size} selected`;
  summaryEventTrigger.classList.toggle(
    "is-placeholder",
    summaryEventSelected.size === 0,
  );
}
function closeSummaryEventFilter() {
  summaryEventMenu.hidden = true;
  summaryEventTrigger.setAttribute("aria-expanded", "false");
}
summaryEventTrigger.addEventListener("click", () => {
  const opening = summaryEventMenu.hidden;
  closeSummaryFilter();
  closeFilterMenus();
  summaryEventMenu.hidden = !opening;
  summaryEventTrigger.setAttribute("aria-expanded", String(opening));
});
summaryEventFilter
  .querySelector('[data-action="all"]')
  .addEventListener("click", () => {
    summaryEventChoices.forEach((choice) => summaryEventSelected.add(choice));
    summaryEventFilter
      .querySelectorAll('input[type="checkbox"]')
      .forEach((input) => {
        input.checked = true;
      });
    updateSummaryEventLabel();
    renderSummary();
  });
summaryEventFilter
  .querySelector('[data-action="clear"]')
  .addEventListener("click", () => {
    summaryEventSelected.clear();
    summaryEventFilter
      .querySelectorAll('input[type="checkbox"]')
      .forEach((input) => {
        input.checked = false;
      });
    updateSummaryEventLabel();
    renderSummary();
  });
document.addEventListener("click", (event) => {
  if (!summaryEventFilter.contains(event.target)) closeSummaryEventFilter();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeSummaryEventFilter();
});
const summarySort = document.getElementById("summarySort");
const summaryDefinitions = {
  total: {
    title: "Total Events",
    description: "All events in the current dashboard selection.",
  },
  discussion: {
    title: "Needs Discussion",
    description: "Events whose planning status needs discussion.",
  },
  resources: {
    title: "Resources Requested",
    description: "Resource requests grouped by resource name.",
  },
  issues: {
    title: "Data Issues",
    description: "Existing data-quality flags from the source records.",
  },
};
const escapeHTML = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const eventIdText = (event) =>
  String(
    event.technical?.reservationId ??
      event.technical?.requestId ??
      event.reservationId ??
      event.requestId ??
      "",
  );
const issuesFor = (rows) =>
  issueRecords
    .filter(
      (issue) =>
        !issue.resolved &&
        (!issue.event_id || rows.some((event) => event.id === issue.event_id)),
    )
    .map((issue) => ({
      event: rows.find((event) => event.id === issue.event_id) || {
        id: null,
        name: "Unlinked source issue",
        technical: {},
      },
      type: issue.issue_type || "Source issue",
      description: issue.message || "",
    }));
const resourceLines = (rows) =>
  rows.flatMap((event) =>
    event.resources.map(([name, quantity]) => ({
      event,
      name,
      quantity: quantity == null ? null : Number(quantity),
    })),
  );
function summaryData(kind) {
  const scope = events;
  if (kind === "total" || kind === "discussion")
    return (
      kind === "discussion"
        ? scope.filter((e) => e.status === "Needs discussion")
        : scope
    ).map((event) => ({
      event,
      cells: [
        event.name,
        event.date,
        event.location,
        eventIdText(event),
        event.status,
        ...(kind === "discussion" ? [event.notes || "—"] : []),
      ],
      filter: event.location,
    }));
  if (kind === "issues")
    return issuesFor(scope).map((issue) => ({
      event: issue.event,
      cells: [
        issue.type,
        issue.event.name,
        eventIdText(issue.event),
        issue.description,
      ],
      filter: issue.type,
    }));
  return resourceLines(scope).map((line) => ({
    event: line.event,
    cells: [
      line.name,
      line.quantity ?? "—",
      line.event.name,
      eventIdText(line.event),
    ],
    filter: line.name,
    quantity: line.quantity,
  }));
}
const summaryColumns = {
  total: [
    "Event",
    "Date",
    "Location",
    "Reservation/Request ID",
    "Planning Status",
  ],
  discussion: [
    "Event",
    "Date",
    "Location",
    "Reservation/Request ID",
    "Planning Status",
    "Planning Notes",
  ],
  resources: ["Resource", "Quantity", "Event", "Reservation/Request ID"],
  issues: [
    "Issue Type",
    "Event",
    "Reservation/Request ID",
    "Original Request / Description",
  ],
};
function populateSummaryControls(preserve = false) {
  const prior = preserve
    ? {
        selected: [...summarySelected],
        events: [...summaryEventSelected],
        sort: summarySort.value,
      }
    : null;
  const rows = summaryData(activeSummary);
  const choices = [...new Set(rows.map((row) => row.filter))].sort();
  summaryChoices = choices;
  summarySelected.clear();
  summaryEventSelected.clear();
  const optionBox = summaryFilter.querySelector(".filter-options");
  optionBox.replaceChildren();
  choices.forEach((choice) => {
    const label = document.createElement("label");
    label.className = "filter-option";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = choice;
    input.addEventListener("change", () => {
      if (input.checked) summarySelected.add(choice);
      else summarySelected.delete(choice);
      updateSummaryFilterLabel();
      renderSummary();
    });
    label.append(input, document.createTextNode(choice));
    optionBox.append(label);
  });
  updateSummaryFilterLabel();
  closeSummaryFilter();
  const eventOptions = summaryEventFilter.querySelector(".filter-options");
  eventOptions.replaceChildren();
  summaryEventChoices = [...new Set(rows.map((row) => row.event.name))].sort(
    (a, b) => a.localeCompare(b),
  );
  summaryEventChoices.forEach((choice) => {
    const label = document.createElement("label");
    label.className = "filter-option";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = choice;
    input.addEventListener("change", () => {
      if (input.checked) summaryEventSelected.add(choice);
      else summaryEventSelected.delete(choice);
      updateSummaryEventLabel();
      renderSummary();
    });
    label.append(input, document.createTextNode(choice));
    eventOptions.append(label);
  });
  updateSummaryEventLabel();
  closeSummaryEventFilter();
  // Event selection is intentionally removed from Total Events and Needs Discussion.
  // Location remains the sole summary filter in those two drawers.
  summaryEventFilter.hidden = true;
  summarySort.replaceChildren();
  summaryColumns[activeSummary].forEach((col, index) =>
    summarySort.add(new Option(col, String(index))),
  );
  summarySort.value = "0";
  // Issues already have an Issue Type multi-select; omit the redundant second dropdown.
  summarySort.hidden = true; // Sorting remains available through table column headings.
  if (prior) {
    prior.selected.forEach((value) => summarySelected.add(value));
    prior.events.forEach((value) => summaryEventSelected.add(value));
    summarySort.value = prior.sort;
    summaryFilter.querySelectorAll("input").forEach((input) => {
      input.checked = summarySelected.has(input.value);
    });
    summaryEventFilter.querySelectorAll("input").forEach((input) => {
      input.checked = summaryEventSelected.has(input.value);
    });
    updateSummaryFilterLabel();
    updateSummaryEventLabel();
  }
}
function renderSummary() {
  if (!activeSummary) return;
  const query = summarySearch.value.toLowerCase().trim();
  const choices = summarySelected;
  const sortColumn = Number(summarySort.value || 0);
  const rows = summaryData(activeSummary).filter(
    (row) =>
      (!choices.size || choices.has(row.filter)) &&
      (!summaryEventSelected.size ||
        summaryEventSelected.has(row.event.name)) &&
      (!query ||
        row.cells.some((cell) => String(cell).toLowerCase().includes(query))),
  );
  rows.sort((a, b) => {
    const av = a.cells[sortColumn],
      bv = b.cells[sortColumn];
    if (activeSummary === "resources" && sortColumn === 1)
      return (bv === "—" ? -1 : bv) - (av === "—" ? -1 : av);
    return String(av).localeCompare(String(bv), undefined, { numeric: true });
  });
  document.getElementById("summaryHead").innerHTML =
    `<tr>${summaryColumns[activeSummary].map((col, index) => `<th scope="col">${`<button type="button" class="summary-sort-heading" data-resource-sort="${index}" aria-label="Sort by ${escapeHTML(col)}" aria-sort="${sortColumn === index ? "ascending" : "none"}">${escapeHTML(col)}${sortColumn === index ? " ↑" : ""}</button>`}</th>`).join("")}</tr>`;
  document.querySelectorAll("[data-resource-sort]").forEach((button) =>
    button.addEventListener("click", () => {
      summarySort.value = button.dataset.resourceSort;
      renderSummary();
    }),
  );
  document.getElementById("summaryRows").innerHTML = rows.length
    ? rows
        .map(
          (row) =>
            `<tr>${row.cells
              .map((cell, i) => {
                const isEvent =
                  activeSummary === "total" || activeSummary === "discussion"
                    ? i === 0
                    : activeSummary === "resources"
                      ? i === 2
                      : i === 1;
                const isStatus =
                  (activeSummary === "total" ||
                    activeSummary === "discussion") &&
                  i === 4;
                return `<td>${isEvent && row.event.id ? `<button type="button" data-summary-event="${row.event.id}" aria-label="Open details for ${escapeHTML(row.event.name)}">${escapeHTML(cell)}</button>` : isStatus ? `<span class="status-pill" data-status="${escapeHTML(cell)}">${escapeHTML(cell)}</span>` : escapeHTML(cell)}</td>`;
              })
              .join("")}</tr>`,
        )
        .join("")
    : `<tr><td colspan="${summaryColumns[activeSummary].length}" class="empty">No matching records.</td></tr>`;
  document
    .querySelectorAll("[data-summary-event]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        openDetails(button.dataset.summaryEvent),
      ),
    );
  const all = summaryData(activeSummary);
  const quantity = rows.reduce((sum, row) => sum + (row.quantity || 0), 0);
  const totalQuantity = all.reduce((sum, row) => sum + (row.quantity || 0), 0);
  document.getElementById("summaryFoot").textContent =
    activeSummary === "resources"
      ? `${rows.length} of ${all.length} resource requests · ${quantity} of ${totalQuantity} requested units · ${new Set(rows.map((r) => r.event.id)).size} events represented`
      : `${rows.length} of ${all.length} ${activeSummary === "issues" ? "data issues" : "events"} shown`;
}
function openSummary(kind) {
  if (!summaryDefinitions[kind]) return;
  closeFilterMenus();
  closeSummaryFilter();
  closeSummaryEventFilter();
  summaryReturnFocus = document.activeElement;
  activeSummary = kind;
  document
    .getElementById("summaryView")
    .classList.toggle("resource-summary-active", kind === "resources");
  document
    .getElementById("summaryView")
    .classList.toggle("summary-issues-filter", kind === "issues");
  document
    .getElementById("summaryView")
    .classList.toggle(
      "summary-location-filter",
      kind === "total" || kind === "discussion",
    );
  document.getElementById("summaryTitle").textContent =
    summaryDefinitions[kind].title;
  document.getElementById("summaryDescription").textContent =
    summaryDefinitions[kind].description;
  summarySearch.value = "";
  populateSummaryControls();
  app.classList.add("summary-open");
  app.classList.add("details-open");
  summaryDrawer.classList.add("open");
  summaryDrawer.setAttribute("aria-hidden", "false");
  overlay.classList.add("show");
  renderSummary();
  document.getElementById("summaryBack").focus();
}
function closeSummary() {
  activeSummary = null;
  summaryDrawer.classList.remove("open");
  summaryDrawer.setAttribute("aria-hidden", "true");
  app.classList.remove("summary-open");
  app.classList.remove("details-open");
  overlay.classList.remove("show");
  if (summaryReturnFocus?.isConnected) summaryReturnFocus.focus();
}
document.querySelectorAll(".metric[data-summary]").forEach((metric) => {
  metric.addEventListener("click", () => openSummary(metric.dataset.summary));
  metric.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openSummary(metric.dataset.summary);
    }
  });
});
document.getElementById("summaryBack").addEventListener("click", closeSummary);
document.getElementById("summaryClearFilters").addEventListener("click", () => {
  summarySearch.value = "";
  summarySelected.clear();
  summaryEventSelected.clear();
  summaryEventFilter
    .querySelectorAll('input[type="checkbox"]')
    .forEach((input) => {
      input.checked = false;
    });
  updateSummaryEventLabel();
  summaryFilter.querySelectorAll('input[type="checkbox"]').forEach((input) => {
    input.checked = false;
  });
  updateSummaryFilterLabel();
  renderSummary();
});
summarySearch.addEventListener("input", renderSummary);
summarySort.addEventListener("change", renderSummary);

function renderTable() {
  const rows = filteredEvents();
  if (activeSummary) renderSummary();
  if (!rows.length) {
    table.innerHTML = `<tr><td colspan="6" class="empty">${!profile ? "Sign in to load events." : events.length ? "No events match the current filters." : "No approved events yet."}</td></tr>`;
    return;
  }
  table.innerHTML = rows
    .map((event) => {
      const resources = event.resources
        .slice(0, 3)
        .map(
          ([name, quantity]) =>
            `${escapeHTML(quantity ?? "—")} × ${escapeHTML(name)}`,
        )
        .join("<br>");
      const extra =
        event.resources.length > 3
          ? `<div class="subtext">+ ${event.resources.length - 3} more</div>`
          : "";
      return `<tr data-id="${escapeHTML(event.id)}" class="${selectedEventId === event.id ? "selected" : ""}">
        <td><div class="event-name">${escapeHTML(event.name)}</div><div class="subtext">${escapeHTML(event.contact)}</div></td>
        <td><strong>${escapeHTML(event.date)}</strong><div class="subtext">${escapeHTML(event.time)}</div></td>
        <td>${escapeHTML(event.location)}</td><td><div class="resource-list">${resources}${extra}</div></td>
        <td><select aria-label="Planning status for ${escapeHTML(event.name)}" class="status-select" data-id="${escapeHTML(event.id)}" data-status="${escapeHTML(event.status)}" ${canEdit() && !saving ? "" : "disabled"}>
          ${STATUSES.map((status) => `<option value="${status}" ${event.status === status ? "selected" : ""}>${status}</option>`).join("")}
        </select></td>
        <td class="notes-cell ${event.notes ? "has-notes" : ""}">${escapeHTML(event.notes || "No planning notes yet")}<br><button class="edit-note" data-open="${escapeHTML(event.id)}">Open event details →</button></td>
      </tr>`;
    })
    .join("");
  table.querySelectorAll("tr[data-id]").forEach((row) =>
    row.addEventListener("click", (event) => {
      if (!event.target.closest("select, button")) openDetails(row.dataset.id);
    }),
  );
  table.querySelectorAll(".status-select").forEach((select) =>
    select.addEventListener("change", async () => {
      const id = select.dataset.id,
        epoch = generation;
      saving = true;
      select.disabled = true;
      try {
        const row = await api.json(
          `/events/${encodeURIComponent(id)}/planning`,
          {
            method: "PATCH",
            body: JSON.stringify({ planning_status: select.value }),
          },
        );
        if (epoch !== generation) return;
        const event = events.find((item) => item.id === id);
        if (event) {
          event.status = row.planning_status;
          event.updatedAt = row.updated_at;
        }
        updateMetrics();
        renderTable();
        showToast("Planning status saved");
      } catch (error) {
        if (epoch === generation) handleError(error);
      } finally {
        if (epoch === generation) {
          saving = false;
          renderTable();
        }
      }
    }),
  );
  table
    .querySelectorAll("[data-open]")
    .forEach((button) =>
      button.addEventListener("click", () => openDetails(button.dataset.open)),
    );
}

function updateMetrics() {
  const scope = events;
  document.getElementById("totalEvents").textContent = scope.length;
  document.getElementById("discussionCount").textContent = scope.filter(
    (event) => event.status === "Needs discussion",
  ).length;
  document.getElementById("resourcesCount").textContent = resourceLines(scope)
    .reduce((sum, line) => sum + (line.quantity ?? 0), 0)
    .toLocaleString();
  document.getElementById("issuesCount").textContent = issuesFor(scope).length;
}

function openDetails(id) {
  const event = events.find((item) => item.id === id);
  if (!event) return;
  selectedEventId = id;
  drawerSnapshot = { ...event };
  document.getElementById("detailMessage").textContent = "";

  document.getElementById("detailTitle").textContent = event.name;
  document.getElementById("detailDate").textContent = event.date;
  document.getElementById("detailTime").textContent = event.time;
  document.getElementById("detailLocation").textContent = event.location;
  document.getElementById("detailContact").textContent = event.contact;
  document.getElementById("detailStatus").value = event.status;
  document.getElementById("detailStatus").dataset.status = event.status;
  document.getElementById("detailNotes").value = event.notes;
  document.getElementById("detailRecommendations").textContent =
    event.recommendations
      ? `Saved recommendations: ${event.recommendations}`
      : "";

  document.getElementById("resourceDetails").innerHTML = event.resources
    .map(
      (resource) => `
      <div class="resource-card">
        <strong>${escapeHTML(resource[0])}</strong>
        <span>${escapeHTML(resource[1])} requested</span>
      </div>
    `,
    )
    .join("");

  document.getElementById("technicalDetails").innerHTML = `
      <div><b>Request ID:</b> ${escapeHTML(event.technical.requestId)}</div>
      <div><b>Reservation ID:</b> ${escapeHTML(event.technical.reservationId)}</div>
      <div><b>Source file:</b> ${escapeHTML(event.technical.sourceFile)}</div>
      <div><b>Source sheet:</b> ${escapeHTML(event.technical.sourceSheet)}</div>
      <div><b>Source row:</b> ${escapeHTML(event.technical.sourceRow)}</div>
      <div><b>Data quality:</b> ${escapeHTML(event.technical.dataQuality)}</div>
      <div><b>Original request:</b> ${escapeHTML(event.technical.originalText)}</div>
    `;

  detailPanel.querySelector(".detail-body").scrollTop = 0;
  detailPanel.querySelector(".detail-body").scrollLeft = 0;
  if (activeSummary) {
    returnToSummary = true;
    summaryDrawer.classList.remove("open");
    summaryDrawer.setAttribute("aria-hidden", "true");
  } else {
    returnToSummary = false;
  }
  app.classList.add("details-open");
  detailPanel.classList.add("open");
  detailPanel.inert = false;
  detailPanel.setAttribute("aria-hidden", "false");
  document.getElementById("detailStatus").disabled = !canEdit();
  document.getElementById("detailNotes").readOnly = !canEdit();
  document.getElementById("saveDetail").disabled = !canEdit();
  document.getElementById("closeDetail").focus();
  overlay.classList.add("show");
  renderTable();
}

function closeDetails() {
  if (saving) return;
  detailPanel.classList.remove("open");
  detailPanel.inert = true;
  detailPanel.setAttribute("aria-hidden", "true");
  drawerSnapshot = null;
  if (returnToSummary && activeSummary) {
    summaryDrawer.classList.add("open");
    summaryDrawer.setAttribute("aria-hidden", "false");
    renderSummary();
    document.getElementById("summarySearch").focus();
  } else {
    app.classList.remove("details-open");
    overlay.classList.remove("show");
  }
  returnToSummary = false;
  selectedEventId = null;
  renderTable();
}

async function saveDetails() {
  if (!drawerSnapshot || saving || !canEdit()) return;
  const snapshot = drawerSnapshot,
    epoch = generation;
  const patch = {};
  if (document.getElementById("detailStatus").value !== snapshot.status)
    patch.planning_status = document.getElementById("detailStatus").value;
  if (document.getElementById("detailNotes").value !== snapshot.notes)
    patch.planning_notes = document.getElementById("detailNotes").value;
  if (!Object.keys(patch).length) {
    closeDetails();
    return;
  }
  saving = true;
  document.getElementById("saveDetail").disabled = true;
  try {
    const latest = await api.json(`/events/${encodeURIComponent(snapshot.id)}`);
    if (epoch !== generation) return;
    if (
      (patch.planning_notes !== undefined &&
        latest.planning_notes !== snapshot.notes) ||
      (patch.planning_status !== undefined &&
        latest.planning_status !== snapshot.status)
    ) {
      document.getElementById("detailMessage").textContent =
        "Another user changed these planning fields. Keep a copy of your draft, then close and reopen this event to review the latest version.";
      return;
    }
    const row = await api.json(
      `/events/${encodeURIComponent(snapshot.id)}/planning`,
      { method: "PATCH", body: JSON.stringify(patch) },
    );
    if (epoch !== generation) return;
    const event = events.find((item) => item.id === snapshot.id);
    if (event) {
      event.status = row.planning_status;
      event.notes = row.planning_notes;
      event.updatedAt = row.updated_at;
    }
    saving = false;
    closeDetails();
    updateMetrics();
    renderTable();
    showToast("Planning changes saved");
  } catch (error) {
    if (epoch !== generation) return;
    document.getElementById("detailMessage").textContent = safeMessage(error);
    handleError(error);
  } finally {
    if (epoch === generation) {
      saving = false;
      document.getElementById("saveDetail").disabled = !canEdit();
    }
  }
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3500);
}

document.getElementById("detailStatus").addEventListener("change", (event) => {
  event.target.dataset.status = event.target.value;
});

searchInput.addEventListener("input", renderTable);

document.getElementById("closeDetail").addEventListener("click", closeDetails);
document.getElementById("cancelDetail").addEventListener("click", closeDetails);
document.getElementById("saveDetail").addEventListener("click", saveDetails);
overlay.addEventListener("click", () => {
  if (detailPanel.classList.contains("open")) closeDetails();
  else if (activeSummary) closeSummary();
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (detailPanel.classList.contains("open")) closeDetails();
  else if (activeSummary) closeSummary();
});

document.getElementById("themeButton").addEventListener("click", () => {
  const dark = document.body.dataset.theme === "dark";
  document.body.dataset.theme = dark ? "" : "dark";
  document.getElementById("themeButton").textContent = dark ? "☾" : "☀";
});

document
  .getElementById("uploadButton")
  .addEventListener("click", () => openImports());
document
  .getElementById("exportButton")
  .addEventListener("click", () => openImports(true));
document.querySelectorAll(".nav-button").forEach((button) =>
  button.addEventListener("click", () => {
    const label = button.getAttribute("aria-label");
    if (label === "Resource Summary") openSummary("resources");
    else if (label === "Issues to Review") openSummary("issues");
    else if (label.includes("Upload")) openImports();
    else {
      closeSummary();
      closeDetails();
      closeImports();
    }
  }),
);

boot();

function canEdit() {
  return profile && ["editor", "admin"].includes(profile.role);
}
function safeMessage(error) {
  return error instanceof ApiError
    ? error.message
    : "The request could not be completed. Try again.";
}
function message(text, state = "success", id = "workspaceMessage") {
  const node = document.getElementById(id);
  node.textContent = text;
  node.dataset.state = state;
}
function clearPrivateData() {
  api.cancel();
  importLoadVersion++;
  generation++;
  clearTimeout(pollTimer);
  profile = null;
  events = [];
  issueRecords = [];
  importRecords = [];
  currentImport = null;
  currentPreview = null;
  drawerSnapshot = null;
  saving = false;
  closeDetails();
  closeSummary();
  closeImports();
  for (const id of ["detailNotes", "workbookFile"])
    document.getElementById(id).value = "";
  for (const id of [
    "detailTitle",
    "detailDate",
    "detailTime",
    "detailLocation",
    "detailContact",
    "resourceDetails",
    "technicalDetails",
    "recentImports",
    "importReview",
    "downloadChoices",
    "detailMessage",
    "detailRecommendations",
  ])
    document.getElementById(id).replaceChildren();
  filterState.status.clear();
  filterState.location.clear();
  filterDefinitions[1].values = [];
  filterDefinitions.forEach((definition) => {
    populatePlanningFilter(definition);
    updateFilterLabel(definition);
  });
  renderTable();
  updateMetrics();
  updatePermissions();
}
function handleError(error) {
  if (error instanceof ApiError && [401, 403].includes(error.status)) {
    if (error.status === 401) hasSession = false;
    clearPrivateData();
    document.getElementById("acceptInvitation").hidden = error.status !== 403;
    if (error.status === 401)
      document.getElementById("authPassword").value = "";
    message(
      error.status === 403
        ? "Employee access is unavailable or has changed. Sign in or contact your administrator."
        : error.message,
      "error",
    );
  } else message(safeMessage(error), "error");
}
function updatePermissions() {
  document.getElementById("uploadButton").disabled = profile?.role !== "admin";
  document.getElementById("exportButton").disabled = !profile;
  document.querySelector('[aria-label="Upload New EMS File"]').disabled =
    profile?.role !== "admin";
  document.getElementById("refreshButton").disabled = !profile || refreshing;
  document.getElementById("signOutButton").hidden = !hasSession;
  document.getElementById("signInButton").textContent = profile
    ? "Account"
    : "Sign in";
  document.getElementById("accountSummary").textContent =
    profile?.display_name || "Employee workspace";
  document.getElementById("sessionSummary").textContent = profile
    ? `${profile.email} · ${profile.role}`
    : "Sign in to load your events.";
  document.getElementById("saveDetail").disabled = !canEdit() || saving;
  document.getElementById("detailStatus").disabled = !canEdit() || saving;
  document.getElementById("detailNotes").readOnly = !canEdit() || saving;
}
function schedulePoll() {
  clearTimeout(pollTimer);
  if (profile)
    pollTimer = setTimeout(
      () => {
        if (document.hidden || !navigator.onLine) schedulePoll();
        else refreshWorkspace();
      },
      Math.min(60000, 10000 * 2 ** pollFailures),
    );
}
async function refreshWorkspace(announce = false) {
  if (!profile || refreshing || saving) {
    schedulePoll();
    return;
  }
  const epoch = generation;
  refreshing = true;
  updatePermissions();
  try {
    // Recheck employee membership/role on every poll, including while lists are empty.
    const employee = await api.json("/auth/me");
    const [rows, resources, imports, issues] = await Promise.all([
      api.all("/events"),
      api.all("/resources"),
      api.all("/imports"),
      api.all("/issues"),
    ]);
    if (epoch !== generation) return;
    if (profile.role !== employee.role) {
      closeImports();
      currentImport = null;
      currentPreview = null;
      for (const id of ["importReview", "downloadChoices"])
        document.getElementById(id).replaceChildren();
    }
    profile = employee;
    importRecords = imports;
    issueRecords = issues;
    events = mapWorkspace(rows, resources, imports);
    filterDefinitions[1].values = [
      ...new Set(events.map((event) => event.location)),
    ].sort((a, b) => a.localeCompare(b));
    filterDefinitions.forEach((definition) => {
      populatePlanningFilter(definition);
      updateFilterLabel(definition);
    });
    if (activeSummary) populateSummaryControls(true);
    if (drawerSnapshot) {
      const latest = events.find((event) => event.id === drawerSnapshot.id);
      if (!latest) closeDetails();
      else if (latest.updatedAt !== drawerSnapshot.updatedAt) {
        document.getElementById("detailMessage").textContent =
          "This event was updated. Your draft is kept; close and reopen to review the latest saved fields.";
      }
    }
    const badge = document.querySelector(".intro .badge");
    const approved = imports
      .filter((record) => record.status === "approved")
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    badge.textContent = approved.length
      ? `● ${approved[0].original_filename}`
      : "No approved imports";
    renderTable();
    updateMetrics();
    if (!document.getElementById("importPanel").inert) renderRecentImports();
    pollFailures = 0;
    message(
      `Updated ${new Date().toLocaleTimeString()}. ${events.length ? "Changes refresh automatically." : "No approved events yet."}`,
    );
    if (announce) showToast("Workspace refreshed");
  } catch (error) {
    if (epoch === generation) {
      pollFailures = Math.min(pollFailures + 1, 3);
      handleError(error);
    }
  } finally {
    refreshing = false;
    updatePermissions();
    schedulePoll();
  }
}
function setAuthMode(mode) {
  authMode = mode;
  const name = document.getElementById("authName");
  const password = document.getElementById("authPassword");
  name.hidden = mode !== "signup";
  name.previousElementSibling.hidden = name.hidden;
  password.hidden = mode === "reset";
  password.previousElementSibling.hidden = password.hidden;
  password.required = mode !== "reset";
  password.autocomplete = ["signup", "newpassword"].includes(mode)
    ? "new-password"
    : "current-password";
  document.getElementById("authEmail").required = mode !== "newpassword";
  document.getElementById("authTitle").textContent = {
    signin: "Employee sign in",
    signup: "Create invited account",
    reset: "Reset password",
    newpassword: "Choose a new password",
  }[mode];
  document.getElementById("authSubmit").textContent = {
    signin: "Sign in",
    signup: "Create account",
    reset: "Send reset link",
    newpassword: "Save password",
  }[mode];
  document.getElementById("signUpLink").textContent =
    mode === "signin" ? "Create invited account" : "Back to sign in";
  message("", "success", "authMessage");
}
async function connectSession() {
  const epoch = generation;
  const session = await auth.session(true);
  if (epoch !== generation) return;
  if (!session?.session) {
    hasSession = false;
    clearPrivateData();
    message("Sign in to load your events.");
    return;
  }
  hasSession = true;
  const employee = await api.json("/auth/me");
  if (epoch !== generation) return;
  profile = employee;
  document.getElementById("authDialog").close();
  document.getElementById("authPassword").value = "";
  document.getElementById("acceptInvitation").hidden = true;
  updatePermissions();
  await refreshWorkspace();
}
async function submitAuth(event) {
  event.preventDefault();
  const button = document.getElementById("authSubmit");
  button.disabled = true;
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  message("Working…", "loading", "authMessage");
  try {
    const callbackURL = window.location.origin + "/";
    if (authMode === "signin") {
      if (hasSession) {
        hasSession = false;
        clearPrivateData();
        try {
          await auth.action("signout");
        } catch (error) {
          hasSession = true;
          updatePermissions();
          throw error;
        }
      }
      await auth.action("signin", { email, password });
      await connectSession();
    } else if (authMode === "signup") {
      await auth.action("signup", {
        email,
        password,
        name:
          document.getElementById("authName").value.trim() ||
          email.split("@")[0],
        callbackURL,
      });
      message(
        "Check your email to verify the account, then sign in and accept your employee invitation.",
        "success",
        "authMessage",
      );
      document.getElementById("verifyLink").hidden = false;
    } else if (authMode === "reset") {
      await auth.action("reset", { email, redirectTo: callbackURL });
      message(
        "If this account can be reset, a password reset email will arrive shortly.",
        "success",
        "authMessage",
      );
    } else {
      const token = new URL(window.location.href).searchParams.get("token");
      if (!token)
        throw new ApiError(
          422,
          "Open the password reset link from your email first.",
        );
      await auth.action("newpassword", { token, newPassword: password });
      history.replaceState(null, "", window.location.pathname);
      setAuthMode("signin");
      message(
        "Password updated. Sign in to continue.",
        "success",
        "authMessage",
      );
    }
  } catch (error) {
    if (error.status === 403) {
      clearPrivateData();
      document.getElementById("acceptInvitation").hidden = false;
    }
    if (error.code === "EMAIL_NOT_VERIFIED")
      document.getElementById("verifyLink").hidden = false;
    message(safeMessage(error), "error", "authMessage");
  } finally {
    button.disabled = false;
    document.getElementById("authPassword").value = "";
  }
}
function openImports(downloadOnly = false) {
  if (!profile) return;
  if (!downloadOnly && profile.role !== "admin") {
    handleError(new ApiError(403, "Administrator access is required."));
    return;
  }
  closeDetails();
  closeSummary();
  const panel = document.getElementById("importPanel");
  panel.inert = false;
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  document.getElementById("uploadSection").hidden =
    downloadOnly || profile.role !== "admin";
  document.getElementById("importTitle").textContent = downloadOnly
    ? "Download workbooks"
    : "Upload EMS File";
  document.getElementById("importReview").replaceChildren();
  document.getElementById("downloadChoices").replaceChildren();
  document.getElementById("approveImport").hidden = true;
  message(
    downloadOnly
      ? "Choose an import to download its generated workbooks."
      : "Select a workbook or resume a recent import preview.",
    "success",
    "importMessage",
  );
  app.classList.add("details-open");
  overlay.classList.add("show");
  renderRecentImports();
  document.getElementById("closeImport").focus();
}
function closeImports() {
  const panel = document.getElementById("importPanel");
  panel.inert = true;
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
  if (!selectedEventId && !activeSummary) {
    app.classList.remove("details-open");
    overlay.classList.remove("show");
  }
}
function renderRecentImports() {
  const box = document.getElementById("recentImports");
  box.replaceChildren();
  const sorted = [...importRecords].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  if (!sorted.length) {
    box.textContent = "No imports are available yet.";
    return;
  }
  for (const record of sorted) {
    const card = document.createElement("div");
    card.className = "resource-card";
    const text = document.createElement("div");
    text.textContent = `${record.original_filename} · ${record.status.replaceAll("_", " ")}`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "edit-note";
    button.textContent =
      record.status === "preview_ready" && profile?.role === "admin"
        ? "Review preview"
        : "View results / downloads";
    button.addEventListener("click", () => loadImport(record.id));
    card.append(text, button);
    box.append(card);
  }
}
async function processWorkbook() {
  if (saving || profile?.role !== "admin") return;
  const file = document.getElementById("workbookFile").files[0];
  if (!file) {
    message("Choose an EMS workbook first.", "error", "importMessage");
    return;
  }
  if (!/\.(xls|xlsx)$/i.test(file.name) || !file.size || file.size > 3000000) {
    message(
      "Choose a non-empty .xls or .xlsx workbook up to 3 MB.",
      "error",
      "importMessage",
    );
    return;
  }
  const epoch = generation;
  saving = true;
  document.getElementById("processWorkbook").disabled = true;
  currentImport = null;
  document.getElementById("downloadChoices").replaceChildren();
  document.getElementById("approveImport").hidden = true;
  currentPreview = null;
  document.getElementById("importReview").replaceChildren();
  message(
    "Uploading and processing workbook… Keep this page open. Source files are preserved.",
    "loading",
    "importMessage",
  );
  try {
    const form = new FormData();
    form.append("file", file);
    const record = await api.json("/imports", { method: "POST", body: form });
    if (epoch !== generation) return;
    await loadImport(record.id);
  } catch (error) {
    if (epoch === generation) {
      message(safeMessage(error), "error", "importMessage");
      handleError(error);
    }
  } finally {
    saving = false;
    document.getElementById("processWorkbook").disabled = false;
    document.getElementById("approveImport").disabled = false;
    if (epoch === generation) await refreshWorkspace();
  }
}
async function loadImport(id) {
  const epoch = generation,
    version = ++importLoadVersion;
  currentPreview = null;
  document.getElementById("approveImport").hidden = true;
  document.getElementById("importReview").replaceChildren();
  document.getElementById("downloadChoices").replaceChildren();
  message("Loading import results…", "loading", "importMessage");
  try {
    const record = await api.json(`/imports/${encodeURIComponent(id)}`);
    let preview = null;
    if (
      profile?.role === "admin" &&
      ["preview_ready", "approved"].includes(record.status)
    )
      preview = await api.json(`/imports/${encodeURIComponent(id)}/preview`);
    if (epoch !== generation || version !== importLoadVersion) return;
    currentImport = record;
    currentPreview = preview;
    if (preview) renderImportPreview(record, preview);
    else
      message(
        record.error_summary ||
          `Import is ${record.status.replaceAll("_", " ")}.`,
        record.status === "failed" ? "error" : "success",
        "importMessage",
      );
    await renderDownloads(record.id);
  } catch (error) {
    if (epoch === generation && version === importLoadVersion) {
      message(safeMessage(error), "error", "importMessage");
      handleError(error);
    }
  }
}
function renderImportPreview(record, preview) {
  const box = document.getElementById("importReview");
  box.replaceChildren();
  message(
    record.status === "approved"
      ? "This import is approved. Generated workbooks contain the cleaned source snapshot."
      : "Review every event, issue and duplicate decision before approving.",
    "success",
    "importMessage",
  );
  const counts = document.createElement("p");
  counts.className = "technical";
  counts.textContent = Object.entries(preview.counts)
    .map(([kind, count]) => `${kind.replaceAll("_", " ")}: ${count}`)
    .join(" · ");
  box.append(counts);
  const processing = document.createElement("p");
  processing.className = "subtext";
  processing.textContent = Object.entries(preview.processing_counts)
    .map(([kind, count]) => `${kind.replaceAll("_", " ")}: ${count}`)
    .join(" · ");
  box.append(processing);
  for (const item of preview.items) {
    const card = document.createElement("div");
    card.className = "resource-card";
    const text = document.createElement("div");
    text.textContent = `${item.candidate.source.event_name || "Unnamed event"} · ${item.candidate.source.event_date || "Undated"} · ${item.classification.replaceAll("_", " ")}`;
    card.append(text);
    if (
      item.classification === "possible_duplicate" &&
      record.status !== "approved"
    ) {
      const select = document.createElement("select");
      select.dataset.candidate = item.candidate.candidate_id;
      select.setAttribute(
        "aria-label",
        `Duplicate decision for ${item.candidate.source.event_name || "unnamed event"}`,
      );
      select.add(new Option("Choose a duplicate decision", ""));
      select.add(new Option("Create a separate event", "create"));
      select.add(new Option("Skip this source occurrence", "skip"));
      for (const id of item.possible_matches) {
        const match = events.find((event) => event.id === id);
        select.add(
          new Option(
            `Match ${match?.name || "existing event"} · ${match?.date || ""} · ${id}`,
            "match:" + id,
          ),
        );
      }
      card.append(select);
    }
    const details = document.createElement("details");
    const title = document.createElement("summary");
    title.textContent = "Source and duplicate-review details";
    const source = document.createElement("p");
    source.className = "technical";
    source.textContent = [
      item.candidate.source.location,
      item.candidate.source.source_sheet,
      `Source row: ${item.candidate.source.source_row ?? "not supplied"}`,
      item.within_file_collision
        ? "Multiple source occurrences share an identity."
        : "",
      item.candidate.source.original_request_text,
    ]
      .filter(Boolean)
      .join("\n");
    details.append(title, source);
    card.append(details);
    box.append(card);
  }
  const heading = document.createElement("h3");
  heading.textContent = `Source issues (${preview.issues.length})`;
  box.append(heading);
  if (!preview.issues.length) {
    const empty = document.createElement("p");
    empty.textContent = "No source issues were found.";
    box.append(empty);
  }
  for (const issue of preview.issues) {
    const node = document.createElement("p");
    node.className = "technical";
    node.textContent = `${issue["Issue Type"] || "Source issue"}: ${issue.Description || ""} · ${issue["Source Sheet"] || ""} row ${issue["Source Row"] ?? ""}`;
    box.append(node);
  }
  document.getElementById("approveImport").hidden =
    record.status !== "preview_ready" || profile?.role !== "admin";
  document.getElementById("approveImport").disabled = saving;
}
async function renderDownloads(importId) {
  const epoch = generation;
  const files = await api.all(
    `/exports?import_id=${encodeURIComponent(importId)}`,
  );
  if (epoch !== generation || currentImport?.id !== importId) return;
  const box = document.getElementById("downloadChoices");
  box.replaceChildren();
  const title = document.createElement("h3");
  title.textContent = "Workbook downloads";
  box.append(title);
  const note = document.createElement("p");
  note.className = "subtext";
  note.textContent =
    "Generated workbooks reflect the original cleaned source. Website planning notes and later duplicate decisions are saved separately. An issues workbook is generated only when source issues exist.";
  box.append(note);
  if (!files.length) {
    const empty = document.createElement("p");
    empty.textContent = "No generated workbooks are available to this account.";
    box.append(empty);
  }
  for (const file of files) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary-button";
    button.textContent =
      file.file_type === "organized_workbook"
        ? "Download cleaned workbook"
        : "Download issues workbook";
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await api.download(file);
        showToast("Workbook downloaded");
      } catch (error) {
        message(safeMessage(error), "error", "importMessage");
        handleError(error);
      } finally {
        button.disabled = false;
      }
    });
    box.append(button);
  }
}
async function approveImport() {
  if (!currentPreview || !currentImport || saving || profile?.role !== "admin")
    return;
  const resolutions = [];
  for (const item of currentPreview.items.filter(
    (item) => item.classification === "possible_duplicate",
  )) {
    const select = [...document.querySelectorAll("[data-candidate]")].find(
      (node) => node.dataset.candidate === item.candidate.candidate_id,
    );
    if (!select?.value) {
      message(
        "Choose an explicit decision for every possible duplicate.",
        "error",
        "importMessage",
      );
      select?.focus();
      return;
    }
    const [action, event_id] = select.value.split(":");
    resolutions.push({
      candidate_id: item.candidate.candidate_id,
      action,
      ...(action === "match" ? { event_id } : {}),
    });
  }
  const id = currentImport.id,
    epoch = generation;
  saving = true;
  const button = document.getElementById("approveImport");
  button.disabled = true;
  message("Approving reviewed import…", "loading", "importMessage");
  try {
    const result = await api.json(
      `/imports/${encodeURIComponent(id)}/approve`,
      {
        method: "POST",
        body: JSON.stringify({
          preview_version: currentPreview.preview_version,
          resolutions,
        }),
      },
    );
    if (epoch !== generation) return;
    await loadImport(id);
    showToast(`Import approved · ${result.events_applied} events`);
  } catch (error) {
    if (epoch === generation) {
      // Keep decisions visible for review, but require a new preview after conflict.
      if (error.status === 409) {
        currentPreview = null;
        button.hidden = true;
      }
      message(
        safeMessage(error) +
          (error.status === 409
            ? " Reopen this import from Recent imports to load a new preview."
            : ""),
        "error",
        "importMessage",
      );
      handleError(error);
    }
  } finally {
    saving = false;
    button.disabled = false;
    if (epoch === generation) await refreshWorkspace();
  }
}
async function boot() {
  document
    .getElementById("themeButton")
    .setAttribute("aria-label", "Toggle night mode");
  const intro = document.querySelector(".intro");
  const actions = document.createElement("div");
  actions.className = "employee-actions";
  actions.innerHTML =
    '<button type="button" class="secondary-button" id="refreshButton" disabled>Refresh</button><button type="button" class="secondary-button" id="signInButton">Sign in</button><button type="button" class="secondary-button" id="signOutButton" hidden>Sign out</button>';
  intro.append(actions);
  const status = document.createElement("p");
  status.id = "workspaceMessage";
  status.className = "workspace-message subtext";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  intro.after(status);
  const notice = document.createElement("p");
  notice.id = "detailMessage";
  notice.className = "subtext";
  notice.setAttribute("role", "status");
  document.getElementById("detailNotes").maxLength = 20000;
  document.getElementById("detailNotes").after(notice);
  const recommendations = document.createElement("p");
  recommendations.id = "detailRecommendations";
  recommendations.className = "subtext";
  notice.after(recommendations);
  detailPanel.inert = true;
  detailPanel.setAttribute("aria-hidden", "true");
  document.getElementById("toast").setAttribute("role", "status");
  document.getElementById("signInButton").addEventListener("click", () => {
    setAuthMode("signin");
    document.getElementById("authDialog").showModal();
    document.getElementById("authEmail").focus();
  });
  document.getElementById("authClose").addEventListener("click", () => {
    document.getElementById("authDialog").close();
    document.getElementById("authPassword").value = "";
  });
  document.getElementById("authDialog").addEventListener("close", () => {
    document.getElementById("authPassword").value = "";
  });
  document.getElementById("authForm").addEventListener("submit", submitAuth);
  document
    .getElementById("signUpLink")
    .addEventListener("click", () =>
      setAuthMode(authMode === "signin" ? "signup" : "signin"),
    );
  document
    .getElementById("resetLink")
    .addEventListener("click", () => setAuthMode("reset"));
  document.getElementById("verifyLink").addEventListener("click", async () => {
    try {
      await auth.action("verify", {
        email: document.getElementById("authEmail").value.trim(),
        callbackURL: window.location.origin + "/",
      });
      message(
        "If verification is available, check your email.",
        "success",
        "authMessage",
      );
    } catch (error) {
      message(safeMessage(error), "error", "authMessage");
    }
  });
  document
    .getElementById("acceptInvitation")
    .addEventListener("click", async (event) => {
      event.target.disabled = true;
      try {
        await api.json("/auth/accept-invitation", { method: "POST" });
        await connectSession();
      } catch (error) {
        message(safeMessage(error), "error", "authMessage");
      } finally {
        event.target.disabled = false;
      }
    });
  document
    .getElementById("signOutButton")
    .addEventListener("click", async () => {
      hasSession = false;
      clearPrivateData();
      message("Signing out…", "loading");
      try {
        await auth.action("signout");
        message("Signed out.");
      } catch {
        hasSession = true;
        message(
          "Workspace cleared. Sign-out could not be confirmed; retry sign-out before leaving this shared device.",
          "error",
        );
        document.getElementById("signOutButton").hidden = false;
      }
    });
  document
    .getElementById("refreshButton")
    .addEventListener("click", () => refreshWorkspace(true));
  document
    .getElementById("closeImport")
    .addEventListener("click", closeImports);
  document
    .getElementById("processWorkbook")
    .addEventListener("click", processWorkbook);
  document
    .getElementById("approveImport")
    .addEventListener("click", approveImport);
  overlay.addEventListener("click", () => {
    if (!document.getElementById("importPanel").inert) closeImports();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !document.getElementById("importPanel").inert)
      closeImports();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && profile) refreshWorkspace();
  });
  window.addEventListener("online", () => {
    if (profile) refreshWorkspace();
  });
  window.addEventListener("focus", () => {
    if (profile) refreshWorkspace();
  });
  renderTable();
  updateMetrics();
  updatePermissions();
  message("Checking employee session…", "loading");
  try {
    auth.configured();
    if (new URL(window.location.href).searchParams.has("token")) {
      setAuthMode("newpassword");
      document.getElementById("authDialog").showModal();
    } else await connectSession();
  } catch (error) {
    handleError(error);
  }
}
