import { expect, test, type Page } from "@playwright/test";
import { openWritingDocument } from "./helpers/open-writing-document";

const source = "# عنوان نوشته\n\nمتن فارسی با English و یک **واژه**\n\nجملهٔ پایانی";
const settings = async (page: Page) => {
  await page.locator(".header-overflow-trigger").click();
  await page.locator('[data-overflow-action="shortcut-settings"]').click();
  await page.getByRole("navigation", { name: "دسته‌های تنظیمات" })
    .getByRole("button", { name: "ویرایش", exact: true }).click();
  return page.getByRole("region", { name: "صفحهٔ نوشتن" });
};

test("writing paper is live, persistent, scoped to prose and resettable", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await openWritingDocument(page, { content: source });
  const live = page.locator("#markdown-editor .cm-content");
  const paragraph = live.locator(".cm-line").filter({ hasText: "متن فارسی" });
  const original = await paragraph.evaluate(el => {
    const style = getComputedStyle(el);
    return [style.color, style.fontSize, style.lineHeight];
  });
  const panel = await settings(page);
  const preview = panel.getByRole("group", { name: "پیش‌نمایش صفحهٔ نوشتن" });
  await panel.getByLabel("رنگ پس‌زمینهٔ صفحه", { exact: true }).fill("#202530");
  await panel.getByLabel("رنگ متن", { exact: true }).fill("#212531");
  await expect(panel.getByRole("status")).toBeVisible();
  await panel.getByLabel("رنگ متن", { exact: true }).fill("#f4debd");
  await expect(panel.getByRole("status")).toHaveCount(0);
  await panel.getByRole("slider", { name: "اندازهٔ متن" }).fill("20");
  await panel.getByRole("slider", { name: "فاصلهٔ بین خطوط" }).fill("2");
  await expect(preview).toHaveCSS("line-height", "40px");
  await expect(preview).toHaveCSS("background-color", "rgb(32, 37, 48)");
  await expect(paragraph).toHaveCSS("color", "rgb(244, 222, 189)");
  await expect(paragraph).toHaveCSS("line-height", "40px");
  await expect(live.locator(".cm-live-heading-1")).toHaveCSS("font-size", "40px");
  await expect(page.locator("#markdown-editor .cm-scroller")).toHaveCSS("background-color", "rgb(32, 37, 48)");
  await page.screenshot({ path: ".artifacts/writing-settings.png" });
  await page.keyboard.press("Escape");
  await live.focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+c");
  expect(await page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r/g, ""))).toBe(source);
  await page.reload();
  await expect(paragraph).toHaveCSS("font-size", "20px");
  await expect(paragraph).toHaveCSS("line-height", "40px");
  await expect(paragraph).toHaveCSS("color", "rgb(244, 222, 189)");
  await page.getByRole("button", { name: "نمونه‌خوانی دوبرگی", exact: true }).click();
  const split = page.locator("#writing-editor .cm-line").filter({ hasText: "متن فارسی" });
  await expect(split).toHaveCSS("font-size", "20px");
  await expect(split).toHaveCSS("line-height", "40px");
  await expect(split).toHaveCSS("color", "rgb(244, 222, 189)");
  await expect(page.locator("#writing-editor .cm-scroller")).toHaveCSS("background-color", "rgb(32, 37, 48)");
  await expect(live).not.toHaveCSS("font-size", "20px");
  await page.getByRole("button", { name: "متن خام", exact: true }).click();
  await expect(live).not.toHaveCSS("font-size", "20px");
  await expect(page.locator("#markdown-editor .cm-scroller")).not.toHaveCSS("background-color", "rgb(32, 37, 48)");
  await page.getByRole("button", { name: "ویرایش روان", exact: true }).click();
  await settings(page);
  await panel.getByRole("button", { name: "بازگشت به پیش‌فرض" }).click();
  await page.keyboard.press("Escape");
  await expect(paragraph).toHaveCSS("color", original[0]);
  await expect(paragraph).toHaveCSS("font-size", original[1]);
  await expect(paragraph).toHaveCSS("line-height", original[2]);
});

test("writing controls fit smaller windows and remain accessible by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await openWritingDocument(page, { content: source });
  const panel = await settings(page);
  const spacing = panel.getByRole("slider", { name: "فاصلهٔ بین خطوط" });
  await spacing.press("ArrowRight");
  await expect(spacing).toHaveValue("1.8");
  await panel.getByLabel("رنگ پس‌زمینهٔ صفحه", { exact: true }).fill("#ffffff");
  await expect(panel.getByLabel("رنگ متن", { exact: true })).toHaveValue("#000000");
  await panel.getByRole("button", { name: "انتخاب خودکار رنگ پس‌زمینهٔ صفحه" }).click();
  await expect(panel.getByLabel("رنگ متن", { exact: true })).toHaveValue("#e1e7e1");
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({ path: ".artifacts/writing-settings-dark.png" });
});

test("resizing a long manuscript keeps the paragraph in view and editable", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const rows = Array.from({ length: 420 }, (_, i) => `سطر ${i} از نوشتهٔ آزمایشی`);
  await page.goto("/");
  await openWritingDocument(page, { content: rows.join("\n") });
  const scroller = page.locator("#markdown-editor .cm-scroller");
  await scroller.evaluate(el => { el.scrollTop = el.scrollHeight / 2; });
  const centerLine = () => scroller.evaluate(el => {
    const box = el.getBoundingClientRect();
    const probe = box.top + box.height * 0.42;
    return Array.from(el.querySelectorAll(".cm-line")).find(line => {
      const rect = line.getBoundingClientRect();
      return rect.top <= probe && probe < rect.bottom;
    })?.textContent;
  });
  await expect.poll(centerLine).toMatch(/سطر 2\d\d /);
  const current = await centerLine();
  const panel = await settings(page);
  await panel.getByRole("slider", { name: "اندازهٔ متن" }).fill("24");
  await panel.getByRole("slider", { name: "فاصلهٔ بین خطوط" }).fill("2.25");
  await page.keyboard.press("Escape");
  const line = scroller.locator(".cm-line").filter({ hasText: current! });
  await expect(line).toHaveCSS("line-height", "54px");
  await expect(line).toBeInViewport();
  await line.click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" ویرایش");
  await expect(line).toContainText("ویرایش");
  await page.keyboard.press("Control+z");
  await expect(line).toHaveText(current!);
});
