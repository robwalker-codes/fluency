import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import type { AddressInfo } from "node:net";
test("stages an updated precache, preserves progress and applies after pausing", async ({
  page,
  context,
}) => {
  let version = 1;
  const root = resolve("dist");
  const server = createServer(async (req, res) => {
    const path = new URL(req.url!, "http://localhost").pathname,
      file = resolve(root, "." + (path === "/" ? "/index.html" : path));
    if (!file.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    try {
      const bytes = await readFile(file);
      res.setHeader(
        "Content-Type",
        (
          {
            ".js": "text/javascript",
            ".css": "text/css",
            ".html": "text/html",
            ".webmanifest": "application/manifest+json",
            ".woff2": "font/woff2",
            ".png": "image/png",
          } as Record<string, string>
        )[extname(file)] ?? "application/octet-stream",
      );
      res.setHeader("Cache-Control", "no-cache");
      res.end(
        path === "/sw.js"
          ? bytes
              .toString()
              .replace(
                "cacheName=prefix+",
                'cacheName=prefix+"release' + version + '"+',
              )
          : bytes,
      );
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    await page.goto(
      "http://127.0.0.1:" + (server.address() as AddressInfo).port,
    );
    await expect(page.getByText("Offline ready")).toBeVisible();
    await page.reload();
    await page.getByLabel("Your answer").fill("999");
    await page.getByLabel("Your answer").press("Enter");
    await expect(page.locator(".answer-input.wrong")).toBeVisible();
    await page.getByRole("navigation").getByText("Settings").click();
    await context.setOffline(true);
    await context.setOffline(false);
    version = 2;
    await page.evaluate(async () => {
      const r = await navigator.serviceWorker.ready;
      await r.update();
    });
    await expect(
      page.getByRole("button", { name: /Apply update/ }),
    ).toBeDisabled();
    await page.getByRole("navigation").getByText("Practice").click();
    await page.getByRole("button", { name: "Pause session" }).click();
    await page.getByRole("navigation").getByText("Settings").click();
    await page
      .getByRole("button", { name: "Apply update", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Session paused" }),
    ).toBeVisible();
    await page.getByRole("navigation").getByText("Settings").click();
    await expect(
      page
        .locator("dl div")
        .filter({ has: page.getByText("Stored attempts", { exact: true }) })
        .locator("dd"),
    ).toHaveText("1");
    await expect
      .poll(() =>
        page.evaluate(
          async () =>
            (await caches.keys()).filter((x) => x.includes("release2")).length,
        ),
      )
      .toBe(1);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
