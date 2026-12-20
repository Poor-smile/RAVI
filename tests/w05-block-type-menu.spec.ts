import { expect, test } from "@playwright/test";
import { openWritingDocument } from "./helpers/open-writing-document";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 914 });
  await page.goto("/");
  await openWritingDocument(page, { content: "خط اول" });
});

for (const mode of ["ویرایش روان", "متن خام"]) {
  test(`slash works immediately after a single newline in ${mode}`, async ({ page }) => {
    await page.getByRole("button", { name: mode, exact: true }).click();
    const editor = page.locator("#markdown-editor .cm-content");
    const menu = page.getByRole("menu", { name: "درج با /" });
    await editor.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveCount(15);
    await page.keyboard.type("h2");
    await expect(menu.getByRole("menuitem")).toHaveCount(1);
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(editor).toBeFocused();
    await page.keyboard.insertText("عنوان تازه");
    await page.getByRole("button", { name: "متن خام", exact: true }).click();
    await expect.poll(async () => (await editor.locator(".cm-line").allTextContents()).join("\n"))
      .toBe("خط اول\n## عنوان تازه");
  });
}

test("ordinary slashes do not open the menu and Escape preserves a slash command", async ({ page }) => {
  const editor = page.locator("#markdown-editor .cm-content");
  const menu = page.getByRole("menu", { name: "درج با /" });
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" /path");
  await expect(menu).toBeHidden();
  await page.keyboard.press("Enter");
  await page.keyboard.type("/code");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(editor).toContainText("/code");
  await expect(editor).toBeFocused();
});

test("slash menu follows keyboard navigation and opens on consecutive new lines", async ({ page }) => {
  const editor = page.locator("#markdown-editor .cm-content");
  const menu = page.getByRole("menu", { name: "درج با /" });
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await expect(menu).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem").nth(1)).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await expect(menu).toBeVisible();
  await page.screenshot({ path: ".artifacts/continuous-writing-slash.png", fullPage: true });
});

test("programmatic scrolling preserves suggestions and user wheel dismisses them", async ({ page }) => {
  const editor = page.locator("#markdown-editor .cm-content");
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  const menu = page.getByRole("menu", { name: "درج با /" });
  await expect(menu).toBeVisible();
  await page.locator("#markdown-editor .cm-scroller").dispatchEvent("scroll");
  await expect(menu).toBeVisible();
  await editor.dispatchEvent("wheel", { deltaY: 100 });
  await expect(menu).toBeHidden();
});

test("slash insertion works in the second split pane", async ({ page }) => {
  await page.getByRole("button", { name: "نمونه‌خوانی دوبرگی", exact: true }).click();
  const editor = page.locator("#writing-editor .cm-content");
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/h2");
  const menu = page.getByRole("menu", { name: "درج با /" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("عنوان دوبرگی");
  await expect(page.locator("#markdown-editor .cm-content")).toContainText("## عنوان دوبرگی");
  await expect(page.locator(".writing-block-gutter")).toHaveCount(0);
});
