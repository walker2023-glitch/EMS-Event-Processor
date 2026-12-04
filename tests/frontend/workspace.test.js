import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { mapWorkspace, STATUSES } from "../../frontend/workspace.js";

test("API identities, unknown quantities and separate planning fields are preserved", () => {
  const id = "40000000-0000-4000-8000-000000000001";
  const row = {
    id,
    source_import_id: "import-id",
    event_date: "2026-11-06",
    event_name: "<untrusted workbook text>",
    start_time: "08:00:00",
    end_time: null,
    planning_status: "Confirmed",
    planning_notes: "notes",
    recommendations: "retained recommendation",
    updated_at: "2026-12-03T00:00:00Z",
    source_row: 0,
  };
  const [event] = mapWorkspace(
    [row],
    [{ event_id: id, resource_description: "Chairs", quantity: null }],
    [{ id: "import-id", original_filename: "source.xls" }],
  );
  assert.equal(event.id, id);
  assert.equal(event.date, "2026-11-06");
  assert.equal(event.time, "08:00");
  assert.equal(event.recommendations, "retained recommendation");
  assert.equal(event.technical.sourceFile, "source.xls");
  assert.equal(event.technical.sourceRow, 0);
  assert.deepEqual(event.resources, [["Chairs", null]]);
  assert.deepEqual(STATUSES, [
    "Not reviewed",
    "Needs discussion",
    "Ready to plan",
    "Confirmed",
  ]);
});

test("generated employee HTML keeps the entire approved stylesheet and key controls", async () => {
  const approved = await readFile(
    "docs/frontend/ems-event-planner-prototype.html",
    "utf8",
  );
  const actual = await readFile("frontend/index.html", "utf8");
  assert.equal(
    actual.match(/<style>([\s\S]*?)<\/style>/)[1],
    approved.match(/<style>([\s\S]*?)<\/style>/)[1],
  );
  for (const id of [
    "themeButton",
    "searchInput",
    "statusFilter",
    "locationFilter",
    "summaryView",
    "detailPanel",
    "detailNotes",
    "detailStatus",
    "technicalDetails",
    "resourceDetails",
    "sidebarToggle",
  ]) {
    assert.ok(actual.includes(`id="${id}"`));
  }
  assert.ok(!actual.includes("const events = ["));
  assert.ok(!actual.includes("Fall Leadership Conference"));
  assert.ok(actual.includes('type="module" src="/main.js"'));
});

test("only validated public API/Auth URLs can enter the browser bundle", async () => {
  const { readPublicConfig } =
    await import("../../scripts/public_frontend_config.mjs");
  assert.deepEqual(
    readPublicConfig({
      VITE_NEON_AUTH_URL: "https://auth.example.invalid/db/auth",
      DATABASE_URL: "fictional-private-value",
      VITE_UNAPPROVED_SECRET: "fictional-private-value",
    }),
    { apiURL: "", authURL: "https://auth.example.invalid/db/auth" },
  );
  for (const url of [
    "https://user:fictional-private-value@auth.example.invalid",
    "https://auth.example.invalid/?token=fictional-private-value",
    "file:///private",
    "http://external.example.invalid",
  ]) {
    assert.throws(
      () => readPublicConfig({ VITE_NEON_AUTH_URL: url }),
      (error) => !error.message.includes("fictional-private-value"),
    );
  }
});
