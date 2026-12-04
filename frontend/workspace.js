export const STATUSES = Object.freeze([
  "Not reviewed",
  "Needs discussion",
  "Ready to plan",
  "Confirmed",
]);
export function mapWorkspace(records, resources, imports) {
  const byImport = new Map(imports.map((record) => [record.id, record]));
  const byEvent = new Map();
  for (const row of resources) {
    if (!byEvent.has(row.event_id)) byEvent.set(row.event_id, []);
    byEvent
      .get(row.event_id)
      .push([row.resource_description || "Unspecified resource", row.quantity]);
  }
  return records.map((row) => ({
    id: row.id,
    name: row.event_name || "Unnamed event",
    date: row.event_date || "Date not supplied",
    time:
      [row.start_time, row.end_time]
        .filter(Boolean)
        .map((t) => t.slice(0, 5))
        .join(" – ") || "Time not supplied",
    location: row.location || "Location not supplied",
    contact: row.contact_or_group || "",
    status: row.planning_status,
    notes: row.planning_notes,
    recommendations: row.recommendations,
    updatedAt: row.updated_at,
    resources: byEvent.get(row.id) || [],
    technical: {
      requestId: row.source_request_id || "",
      reservationId: row.source_reservation_id || "",
      sourceFile:
        byImport.get(row.source_import_id)?.original_filename ||
        "Source import unavailable",
      sourceSheet: row.source_sheet || "",
      sourceRow: row.source_row ?? "",
      dataQuality: row.data_quality_status || "",
      originalText: row.original_request_text || "",
    },
  }));
}
