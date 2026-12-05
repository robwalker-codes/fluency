import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
const nav = (p: Page, name: string) =>
  p.getByRole("navigation").getByRole("button", { name, exact: true }).click();
async function answer(p: Page, correct: boolean) {
  const field = p.getByLabel("Your answer", { exact: true });
  await expect(field).toBeEditable();
  const eq = await p.locator(".equation").innerText(),
    [a, b] = eq.split("×").map(Number);
  await field.fill(String(correct ? a * b : 999));
  await field.press("Enter");
  await expect(field).toHaveAttribute("readonly", "");
  return eq;
}
async function exportData(p: Page) {
  const dl = p.waitForEvent("download");
  await p.getByRole("button", { name: "Export backup", exact: true }).click();
  const download = await dl;
  const path = await download.path();
  return { path: path!, data: JSON.parse(await readFile(path!, "utf8")) };
}
test("offline session, delayed retry, restart, export, reset, restore, merge and corrupt import", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.getByText("Offline ready", { exact: true })).toBeVisible();
  await page.reload();
  await nav(page, "Settings");
  await page.getByLabel("Session length").selectOption("10");
  await page.getByLabel("Feedback duration").selectOption("600");
  await nav(page, "Practice");
  await context.setOffline(true);
  const wrong = await answer(page, false);
  const seq = [];
  for (let i = 1; i < 10; i++) seq.push(await answer(page, true));
  expect(seq.slice(0, 3)).not.toContain(wrong);
  expect(seq.slice(3, 8)).toContain(wrong);
  await expect(
    page.getByRole("heading", { name: "Session complete" }),
  ).toBeVisible();
  await nav(page, "Progress");
  await expect(page.locator(".matrix td button")).toHaveCount(144);
  const [a, b] = wrong.split("×").map(Number);
  await page
    .getByRole("button", { name: new RegExp("^" + a + " times " + b + ",") })
    .click();
  await expect(page.locator(".data-table tbody tr")).toHaveCount(2);
  await expect(
    page.getByRole("heading", { name: a + " × " + b + " = " + a * b }),
  ).toBeVisible();
  const reopened = await context.newPage();
  await page.close();
  await reopened.goto("/");
  await expect(
    reopened.getByRole("heading", { name: "Session complete" }),
  ).toBeVisible();
  await nav(reopened, "Settings");
  const before = await exportData(reopened);
  expect(before.data.attempts).toHaveLength(10);
  await reopened.getByRole("button", { name: "Reset learning data" }).click();
  await reopened.getByRole("button", { name: "Confirm reset" }).click();
  await expect(
    reopened.getByText("Learning data reset.", { exact: true }),
  ).toBeVisible();
  await reopened.getByLabel("Backup file").setInputFiles(before.path);
  await expect(reopened.getByText("Backup preview")).toBeVisible();
  await reopened.getByRole("button", { name: "Replace data" }).click();
  await reopened.getByRole("button", { name: "Confirm replace" }).click();
  await expect(reopened.getByRole("status")).toContainText(
    "10 attempts available",
  );
  for (let i = 0; i < 2; i++) {
    await reopened.getByLabel("Backup file").setInputFiles(before.path);
    await reopened.getByRole("button", { name: "Merge records" }).click();
    await expect(reopened.getByText("Backup preview")).toHaveCount(0);
  }
  await reopened.getByLabel("Backup file").setInputFiles({
    name: "corrupt.json",
    mimeType: "application/json",
    buffer: Buffer.from("{"),
  });
  await expect(reopened.getByRole("status")).toContainText("Invalid JSON");
  const after = await exportData(reopened);
  expect(after.data.attempts).toEqual(before.data.attempts);
  expect(after.data.sessions).toEqual(before.data.sessions);
  await context.setOffline(false);
});
test("pause, resume and interrupted timing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Pause session" }).click();
  await page.reload();
  await expect(page.getByText("Session paused")).toBeVisible();
  await page.getByRole("button", { name: "Resume practice" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await answer(page, true);
  await nav(page, "Settings");
  const b = await exportData(page);
  expect(b.data.attempts[0].ms).toBeNull();
});
for (const [name, width, height] of [
  ["phone", 390, 844],
  ["tablet", 820, 1180],
  ["desktop", 1440, 900],
] as const) {
  test(name + " layout, navigation and accessibility", async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    for (const view of ["Practice", "Progress", "Settings"]) {
      await nav(page, view);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations.map((v) => [v.id, v.nodes[0]?.html])).toEqual(
        [],
      );
    }
    await page.getByLabel("Appearance").selectOption("dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });
}

test("two tabs cannot commit the same question twice", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.getByLabel("Your answer")).toBeEditable();
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByLabel("Your answer")).toBeEditable();
  expect(await other.locator(".equation").innerText()).toBe(
    await page.locator(".equation").innerText(),
  );
  await Promise.all(
    [page, other].map((p) => p.getByLabel("Your answer").fill("999")),
  );
  await Promise.all(
    [page, other].map((p) =>
      p
        .locator("form")
        .evaluate((form) => (form as HTMLFormElement).requestSubmit()),
    ),
  );
  await expect(page.locator("progress")).toHaveAttribute("value", "1");
  await expect(other.locator("progress")).toHaveAttribute("value", "1");
  await nav(other, "Settings");
  const b = await exportData(other);
  expect(b.data.attempts).toHaveLength(1);
  expect(b.data.sessions[0].count).toBe(1);
});

test("dark settings remain accessible", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Settings");
  await page.getByLabel("Appearance").selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations.map((v) => [v.id, v.nodes[0]?.html])).toEqual([]);
});
