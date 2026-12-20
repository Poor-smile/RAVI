import { expect, test } from "@playwright/test";
import { openWritingDocument } from "./helpers/open-writing-document";

const documentText = [
  "# معرفی",
  "",
  "کاوش بستری پژوهش داده‌محور درباره مسائل ایران و برگزارکننده حرکت‌های پژوهشی مسئله‌محور است.",
  "",
  "عبارت کوتاه پیشنهادی برای معرفی کاوش از آن مسئله و داده تا پژوهش قابل استفاده است.",
  "",
  "این عبارت، وعده حل قطعی یک مسئله در زمان کوتاه نیست.",
  "",
  "## درباره کاوش",
  "",
  "این بند برای سنجش پایداری موقعیت متن پس از انتخاب است.",
].join("\n");

test("drag selection keeps the writing article and the exact Persian range stable", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(page.locator(".app-shell")).toHaveAttribute("data-hydrated", "true");
  await openWritingDocument(page);
  const editor = page.locator("#markdown-editor .cm-content");
  await page.getByRole("button", { name: "متن خام", exact: true }).click();
  await editor.fill(documentText);
  await page.getByRole("button", { name: "ویرایش روان", exact: true }).click();

  const paragraph = editor.locator(".cm-line").filter({ hasText: "عبارت کوتاه پیشنهادی" });
  const following = editor.locator(".cm-line").filter({ hasText: "این عبارت، وعده" });
  await paragraph.scrollIntoViewIfNeeded();
  const points = await paragraph.evaluate((element) => {
    const text = element.textContent ?? "";
    const start = text.indexOf("پیشنهادی");
    const end = start + "پیشنهادی برای معرفی".length;
    const first = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode();
    if (!(first instanceof Text) || start < 0 || first.length < end) return null;
    const point = (offset: number) => {
      const range = document.createRange();
      range.setStart(first, offset);
      range.collapse(true);
      const rect = range.getBoundingClientRect();
      return { x: rect.left, y: rect.top + rect.height / 2 };
    };
    return { start: point(start), end: point(end) };
  });
  if (!points) throw new Error("Persian selection coordinates unavailable");

  const before = await following.boundingBox();
  await page.mouse.move(points.start.x, points.start.y);
  await page.mouse.down();
  await page.mouse.move(points.end.x, points.end.y, { steps: 12 });
  await page.mouse.up();
  const after = await following.boundingBox();
  expect(before && after && Math.abs(after.y - before.y)).toBeLessThanOrEqual(2);
  await expect(page.locator("#markdown-editor .cm-contextual-shortcut-hint")).toHaveCount(0);
  await page.keyboard.press("Control+c");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("پیشنهادی");
  expect(copied).toContain("معرفی");
});

const wrapped = "آغاز بند **گزارش پژوهش (Study)** " +
  "این جمله برای بررسی انتخاب متن فارسی در چند سطر پیوسته نوشته شده است. ".repeat(10) +
  "پایان بند";
const padding = Array.from({ length: 31 }, (_, i) => `سطر زمینه ${i}`);
const longDocument = [...padding, wrapped, "", "## عنوان بعدی", ...padding].join("\n");

test("intentional edge drag extends the selection past the visible page", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.goto("/");
  const lines = Array.from({ length: 150 }, (_, index) => `ردیف آزمایش ${index} برای پیمایش`);
  await openWritingDocument(page, { content: lines.join("\n") });
  const scroller = page.locator("#markdown-editor .cm-scroller");
  await page.evaluate(() => document.fonts.ready);
  await page.locator("#markdown-editor .cm-content").press("Control+Home");
  await page.waitForTimeout(400);
  const start = await scroller.evaluate(root => {
    const line = root.querySelectorAll(".cm-line")[3];
    const range = document.createRange();
    const text = document.createTreeWalker(line, NodeFilter.SHOW_TEXT).nextNode()!;
    range.setStart(text, 0);
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    return { x: rect.left, y: rect.top + rect.height / 2, bottom: root.getBoundingClientRect().bottom };
  });
  expect(start.y).toBeGreaterThan(0);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x - 35, start.bottom - 2, { steps: 14 });
  await expect.poll(() => scroller.evaluate(el => el.scrollTop), { timeout: 3500 }).toBeGreaterThan(100);
  await page.mouse.move(start.x - 35, start.bottom - 42);
  await page.mouse.up();
  const top = await scroller.evaluate(el => el.scrollTop);
  await page.keyboard.press("Control+c");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text.replace(/\r/g, "")).toMatch(/^ردیف آزمایش 3 برای پیمایش\nردیف آزمایش 4/);
  expect(text.split("\n").length).toBeGreaterThan(10);
  expect(await scroller.evaluate(el => el.scrollTop)).toBeGreaterThanOrEqual(top - 2);
});

for (const backwards of [true, false]) {
  test(`wrapped Persian paragraph stays still when dragging from the ${backwards ? "end" : "start"}`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1440, height: 850 });
    await page.goto("/");
    await openWritingDocument(page, { content: longDocument });
    const line = page.locator("#markdown-editor .cm-line").filter({ hasText: "آغاز بند" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await line.evaluate(el => {
      const scroller = el.closest(".cm-scroller")!;
      scroller.scrollTop += el.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom + 90;
    });
    await page.waitForTimeout(300);
    const measure = () => line.evaluate(el => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        if (node.length) nodes.push(node);
      }
      const point = (node: Text, offset: number) => {
        const range = document.createRange();
        range.setStart(node, offset);
        range.collapse(true);
        const rect = range.getBoundingClientRect();
        return { x: rect.left, y: rect.top + rect.height / 2 };
      };
      const last = nodes[nodes.length - 1];
      return {
        start: point(nodes[0], 0), end: point(last, last.length),
        scrollTop: el.closest(".cm-scroller")!.scrollTop,
      };
    });
    const before = await measure();
    expect(before.scrollTop).toBeGreaterThan(0);
    expect(before.end.y - before.start.y).toBeGreaterThan(60);
    const [from, to] = backwards ? [before.end, before.start] : [before.start, before.end];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    expect(await measure()).toEqual(before);
    await page.mouse.move(to.x, to.y, { steps: 20 });
    await page.waitForTimeout(350);
    expect(await measure()).toEqual(before);
    await page.mouse.up();
    await page.waitForTimeout(450);
    expect(await measure()).toEqual(before);
    await page.keyboard.press("Control+c");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(wrapped);
  });
}
