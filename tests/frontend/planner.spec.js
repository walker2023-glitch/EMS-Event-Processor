import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile, stat, mkdir } from "node:fs/promises";

test.beforeEach(async ({ request }) => {
  expect(
    (await request.post("http://127.0.0.1:18100/local-test/reset")).ok(),
  ).toBeTruthy();
});

async function signIn(page, role = "admin") {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByLabel("Email", { exact: true })
    .fill(`${role}@example.invalid`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("fictional-browser-password");
  await page.locator("#authSubmit").click();
  await expect(page.locator("#authDialog")).not.toBeVisible();
  await expect(page.locator("#workspaceMessage")).toContainText("Updated");
}

test("employees sign in, upload, review, save, refresh, share changes and privately download", async ({
  browser,
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page);
  await expect(page.locator("#eventTable")).toContainText(
    "No approved events yet",
  );
  const source = "tests/fixtures/sanitized_setup.xlsx";
  const before = {
    hash: createHash("sha256")
      .update(await readFile(source))
      .digest("hex"),
    mtime: (await stat(source)).mtimeMs,
  };
  await page
    .getByRole("button", { name: "Upload EMS File", exact: true })
    .click();
  await page.locator("#workbookFile").setInputFiles(source);
  await page.getByRole("button", { name: "Upload and preview" }).click();
  await expect(page.locator("#importReview")).toContainText("new: 3");
  await expect(page.locator("#importReview")).toContainText(
    "Source issues (2)",
  );
  await page
    .getByRole("button", { name: "Approve import", exact: true })
    .click();
  await expect(page.locator("#importMessage")).toContainText("approved");
  await page.getByRole("button", { name: "Close import review" }).click();
  await expect(page.locator("#totalEvents")).toHaveText("3");
  const firstRow = page.locator("#eventTable tr").first();
  const name = await firstRow.locator(".event-name").textContent();
  const id = await firstRow.getAttribute("data-id");
  await firstRow.locator(".status-select").selectOption("Ready to plan");
  await expect(page.locator("#toast")).toContainText("status saved");
  await page
    .locator(`#eventTable tr[data-id="${id}"]`)
    .getByRole("button", { name: "Open event details" })
    .click();
  await page
    .getByLabel("Planning notes and recommendations")
    .fill("Persisted browser planning note <img src=x onerror=alert(1)>");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.locator("#detailPanel")).toHaveAttribute("inert", "");
  await page.reload();
  await expect(page.locator("#eventTable")).toContainText(
    "Persisted browser planning note",
  );
  await expect(page.locator("#eventTable img")).toHaveCount(0);
  await expect(
    page.locator(`#eventTable tr[data-id="${id}"]`).locator(".status-select"),
  ).toHaveValue("Ready to plan");

  const viewerContext = await browser.newContext();
  const viewer = await viewerContext.newPage();
  await signIn(viewer, "viewer");
  await expect(viewer.locator("#eventTable")).toContainText(
    "Persisted browser planning note",
  );
  await viewer.locator("#statusFilter .filter-trigger").click();
  await viewer
    .getByRole("checkbox", { name: "Ready to plan", exact: true })
    .check();
  await expect(viewer.locator("#eventTable tr")).toHaveCount(1);
  await expect(viewer.locator("#totalEvents")).toHaveText("3");
  await viewer.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(viewer.locator("#eventTable tr")).toHaveCount(1);
  await viewer
    .getByRole("button", { name: "Clear Filters", exact: true })
    .first()
    .click();
  await expect(viewer.locator("#eventTable tr")).toHaveCount(3);
  await expect(viewer.locator("#uploadButton")).toBeDisabled();
  await expect(
    viewer.locator("#eventTable .status-select").first(),
  ).toBeDisabled();
  await page
    .locator(`#eventTable tr[data-id="${id}"]`)
    .locator(".status-select")
    .selectOption("Confirmed");
  // No reload or refresh click in the other browser session: polling must observe it.
  await expect(
    viewer.locator(`#eventTable tr[data-id="${id}"]`).locator(".status-select"),
  ).toHaveValue("Confirmed", { timeout: 25000 });
  await viewer
    .locator(`#eventTable tr[data-id="${id}"]`)
    .getByRole("button", { name: "Open event details" })
    .click();
  await expect(viewer.locator("#detailNotes")).toHaveAttribute("readonly", "");
  await expect(viewer.locator("#technicalDetails")).toContainText(
    "sanitized_setup.xlsx",
  );
  await viewer.getByRole("button", { name: "Cancel", exact: true }).click();

  await page.getByRole("button", { name: "Export Excel", exact: true }).click();
  await page
    .locator("#recentImports")
    .getByRole("button", { name: "View results / downloads" })
    .first()
    .click();
  const downloadPromise = page.waitForEvent("download");
  const downloadResponse = page.waitForResponse((r) =>
    r.url().includes("/download"),
  );
  await page.getByRole("button", { name: "Download cleaned workbook" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("organized.xlsx");
  const response = await downloadResponse;
  expect(response.status()).toBe(200);
  const anonymous = await browser.newContext();
  expect((await anonymous.request.get(response.url())).status()).toBe(401);
  await anonymous.close();
  await page.getByRole("button", { name: "Download issues workbook" }).click();
  expect({
    hash: createHash("sha256")
      .update(await readFile(source))
      .digest("hex"),
    mtime: (await stat(source)).mtimeMs,
  }).toEqual(before);

  await viewer.getByRole("button", { name: "Toggle night mode" }).click();
  await expect(viewer.locator("body")).toHaveAttribute("data-theme", "dark");
  await viewer
    .getByRole("button", { name: "Open Total Events details" })
    .click();
  await expect(viewer.locator("#summaryRows tr")).toHaveCount(3);
  await viewer.getByRole("button", { name: "Back to dashboard" }).click();
  await expect(viewer.locator("#summaryView")).toBeHidden();
  await mkdir("work/frontend-review", { recursive: true });
  await viewer.screenshot({
    path: "work/frontend-review/employee-dark.png",
    fullPage: true,
    animations: "disabled",
  });
  await viewer.setViewportSize({ width: 390, height: 844 });
  await viewer.screenshot({
    path: "work/frontend-review/employee-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await viewer.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(viewer.locator("#eventTable")).not.toContainText(name);
  await expect(viewer.locator("#detailNotes")).toHaveValue("");
  await viewerContext.close();
  expect(errors).toEqual([]);
});

test("invalid credentials remain signed out and do not show private data", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByLabel("Email", { exact: true })
    .fill("outsider@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("invalid-fictional-password");
  await page.locator("#authSubmit").click();
  await expect(page.locator("#authMessage")).toContainText("Sign-in failed");
  await expect(page.locator("#eventTable")).toContainText("Sign in");
});

test("invited employee accepts membership using a verified cookie session", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByLabel("Email", { exact: true })
    .fill("invited@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("fictional-browser-password");
  await page.locator("#authSubmit").click();
  await expect(page.locator("#acceptInvitation")).toBeVisible();
  await page
    .getByRole("button", { name: "Accept employee invitation" })
    .click();
  await expect(page.locator("#authDialog")).not.toBeVisible();
  await expect(page.locator("#sessionSummary")).toContainText("editor");
});

test("duplicate review requires explicit decisions and a stale preview requires review again", async ({
  page,
  request,
}) => {
  await signIn(page);
  const fixture = await request.post(
    "http://127.0.0.1:18100/local-test/duplicate-fixture",
  );
  await page
    .getByRole("button", { name: "Upload EMS File", exact: true })
    .click();
  await page.locator("#workbookFile").setInputFiles({
    name: "duplicates.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: await fixture.body(),
  });
  await page.getByRole("button", { name: "Upload and preview" }).click();
  await expect(page.locator("[data-candidate]")).toHaveCount(2);
  await page
    .getByRole("button", { name: "Approve import", exact: true })
    .click();
  await expect(page.locator("#importMessage")).toContainText(
    "every possible duplicate",
  );
  for (const select of await page.locator("[data-candidate]").all())
    await select.selectOption("create");
  await page.route(
    "**/imports/*/approve",
    (route) =>
      route.fulfill({ status: 409, json: { error: { code: "conflict" } } }),
    { times: 1 },
  );
  await page
    .getByRole("button", { name: "Approve import", exact: true })
    .click();
  await expect(page.locator("#importMessage")).toContainText("new preview");
  await expect(page.locator("#approveImport")).toBeHidden();
  await page
    .locator("#recentImports")
    .getByRole("button", { name: "Review preview" })
    .click();
  await expect(page.locator("[data-candidate]")).toHaveCount(2);
  for (const select of await page.locator("[data-candidate]").all())
    await select.selectOption("create");
  await page
    .getByRole("button", { name: "Approve import", exact: true })
    .click();
  await expect(page.locator("#importMessage")).toContainText("approved");
});

test("failed saves keep the draft, polling preserves edits, and revoked access clears private data", async ({
  page,
}) => {
  await signIn(page);
  await page
    .getByRole("button", { name: "Upload EMS File", exact: true })
    .click();
  await page
    .locator("#workbookFile")
    .setInputFiles("tests/fixtures/sanitized_setup.xls");
  await page.getByRole("button", { name: "Upload and preview" }).click();
  await expect(page.locator("#approveImport")).toBeVisible();
  await page
    .getByRole("button", { name: "Approve import", exact: true })
    .click();
  await expect(page.locator("#importMessage")).toContainText("approved");
  await page.getByRole("button", { name: "Close import review" }).click();
  await page.locator("#eventTable [data-open]").first().click();
  await page.locator("#detailNotes").fill("Unsaved note kept across polling");
  const polled = page.waitForResponse((response) =>
    response.url().includes("/issues?"),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await polled;
  await expect(page.locator("#refreshButton")).toBeEnabled();
  await expect(page.locator("#detailNotes")).toHaveValue(
    "Unsaved note kept across polling",
  );
  await page.route(
    "**/events/*/planning",
    (route) =>
      route.fulfill({ status: 503, json: { error: { code: "unavailable" } } }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.locator("#detailMessage")).toContainText(
    "could not complete",
  );
  await expect(page.locator("#detailNotes")).toHaveValue(
    "Unsaved note kept across polling",
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.locator("#eventTable")).toContainText(
    "Unsaved note kept across polling",
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 403,
      json: { error: { code: "inactive_account" } },
    }),
  );
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.locator("#workspaceMessage")).toContainText(
    "access is unavailable",
  );
  await expect(page.locator("#eventTable")).not.toContainText(
    "Unsaved note kept",
  );
  await expect(page.locator("#detailNotes")).toHaveValue("");
});

test("unverified sign-in offers email verification without showing workspace data", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByLabel("Email", { exact: true })
    .fill("unverified@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("fictional-browser-password");
  await page.locator("#authSubmit").click();
  await expect(page.locator("#authMessage")).toContainText("Verify your email");
  await page.getByRole("button", { name: "Resend verification email" }).click();
  await expect(page.locator("#authMessage")).toContainText("check your email");
  await expect(page.locator("#eventTable")).toContainText("Sign in");
});

test("switching accounts clears administrator-only import data", async ({
  page,
}) => {
  await signIn(page);
  await page
    .getByRole("button", { name: "Upload EMS File", exact: true })
    .click();
  await page
    .locator("#workbookFile")
    .setInputFiles("tests/fixtures/sanitized_setup.xlsx");
  await page.getByRole("button", { name: "Upload and preview" }).click();
  await expect(page.locator("#importReview")).toContainText("new: 3");
  await page.getByRole("button", { name: "Close import review" }).click();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page
    .getByLabel("Email", { exact: true })
    .fill("viewer@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("fictional-browser-password");
  await page.locator("#authSubmit").click();
  await expect(page.locator("#authDialog")).not.toBeVisible();
  await expect(page.locator("#sessionSummary")).toContainText(
    "viewer@example.invalid",
  );
  await expect(page.locator("#uploadButton")).toBeDisabled();
  await expect(page.locator("#importReview")).toBeEmpty();
  await expect(page.locator("#eventTable")).toContainText("No approved events");
});
