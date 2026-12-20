import { expect, test, type Page } from "@playwright/test";
import type { ElectronApplication } from "playwright";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { releaseElectron as electron } from "./helpers/release-electron";
import { dismissFirstRunIfNeeded } from "./helpers/electron-main-window";

async function mainPage(app: ElectronApplication) {
  let result: Page | undefined;
  await expect.poll(async () => {
    for (const page of app.windows()) {
      // The desktop splash can close between enumerating windows and probing it.
      if (page.isClosed()) continue;
      const hydrated = await page.locator('.app-shell[data-hydrated="true"]').count().catch(error => {
        if (page.isClosed()) return 0;
        throw error;
      });
      if (hydrated) {
        result = page;
        return true;
      }
    }
    return false;
  }, { timeout: 30_000 }).toBe(true);
  return result!;
}

test("Welcome Tour stays completed across offline desktop restarts and storage origins", async () => {
  const profile = await mkdtemp(path.join(os.tmpdir(), "raavi-tour-restart-"));
  let app: ElectronApplication | undefined;
  const launch = async () => {
    const instance = await electron.launch({
      args: [path.resolve("desktop/main.mjs"), `--user-data-dir=${profile}`],
    });
    // Optional integrations stay disconnected for every launch.
    await instance.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("codex:connection-status");
      ipcMain.handle("codex:connection-status", () => ({ state: "cli_missing" }));
      ipcMain.removeHandler("backup:get-provider-connections");
      ipcMain.handle("backup:get-provider-connections", () => ({
        "google-drive": { state: "disconnected", accountEmail: "" },
        "proton-drive": { state: "disconnected", accountEmail: "" },
      }));
    });
    return instance;
  };
  try {
    app = await launch();
    let page = await mainPage(app);
    await expect(page.locator(".first-run-dialog")).toBeVisible();
    await dismissFirstRunIfNeeded(page);
    expect(JSON.parse(await readFile(path.join(profile, "first-run.json"), "utf8")).completed).toBe(true);
    // Reproduce a new local origin with no browser completion marker.
    await page.evaluate(() => localStorage.clear());
    await app.close();
    app = undefined;

    for (let restart = 0; restart < 2; restart++) {
      app = await launch();
      page = await mainPage(app);
      expect(await page.evaluate(() => localStorage.getItem("raavi:first-run-onboarding:v1"))).toBeNull();
      // Wait for the startup decision, rather than asserting before hydration effects.
      await expect.poll(() => page.evaluate(async () =>
        (await window.raaviDesktop!.getFirstRunState!()).completed,
      )).toBe(true);
      await page.reload();
      await expect(page.locator('.app-shell[data-hydrated="true"]')).toBeVisible();
      // Observe absence beyond the asynchronous startup decision and dialog load.
      await page.waitForTimeout(1200);
      await expect(page.locator(".first-run-dialog")).toHaveCount(0);
      await page.screenshot({ path: test.info().outputPath(`restart-${restart + 1}.png`) });
      await app.close();
      app = undefined;
    }
  } finally {
    await app?.close();
    await rm(profile, { recursive: true, force: true });
  }
});
