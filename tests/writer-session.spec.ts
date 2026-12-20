import { expect, test, type Page } from "@playwright/test";
import { openWritingDocument } from "./helpers/open-writing-document";

const source = "سطر اول\n\nمتن فارسی با English و ۱۲۳\n\nپایان";
const grid = "شروع\n\n| ستون | نتیجه |\n| :--- | :--- |\n| ماه | ۱۲۳ |\n| روز | ۴۵۶ |\n\nپایان";
const selected = (page: Page) => page.evaluate(() => getSelection()?.toString());
const copied = (page: Page) => page.evaluate(async () =>
  (await navigator.clipboard.readText()).replace(/\r\n/g, "\n"));
const documentText = (page: Page) => page.locator("#markdown-editor .cm-line")
  .allTextContents().then(lines => lines.join("\n"));

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator(".app-shell")).toHaveAttribute("data-hydrated", "true");
});

for (const mode of ["ویرایش روان", "متن خام", "نمونه‌خوانی دوبرگی"]) {
  test(`writer can safely cut, paste, delete and undo in ${mode}`, async ({ page }) => {
    await openWritingDocument(page, { content: source });
    await page.getByRole("button", { name: mode, exact: true }).click();
    const editor = page.locator(mode === "نمونه‌خوانی دوبرگی"
      ? "#writing-editor .cm-content" : "#markdown-editor .cm-content");
    await editor.focus();
    await page.keyboard.press("Control+End");
    await page.evaluate(() => navigator.clipboard.writeText("محفوظ"));
    await page.keyboard.press("Control+c");
    await page.keyboard.press("Control+x");
    expect(await copied(page)).toBe("محفوظ");
    expect(await documentText(page)).toBe(source);
    await page.keyboard.press("Shift+Home");
    expect(await selected(page)).toBe("پایان");
    await page.keyboard.press("Control+x");
    expect(await copied(page)).toBe("پایان");
    await expect.poll(() => documentText(page)).toBe(source.slice(0, -5));
    await page.keyboard.press("Control+v");
    await expect.poll(() => documentText(page)).toBe(source);
    await page.keyboard.press("Control+Shift+Home");
    expect(await selected(page)).toBe(source);
    await page.keyboard.press("Delete");
    await expect.poll(() => documentText(page)).toBe("");
    await page.keyboard.press("Control+z");
    await expect.poll(() => documentText(page)).toBe(source);
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Backspace");
    await expect.poll(() => documentText(page)).toBe("");
    await page.keyboard.press("Control+z");
    await expect.poll(() => documentText(page)).toBe(source);
  });
}

test("the split writing toolbar and shortcuts edit only the originating range", async ({ page }) => {
  await openWritingDocument(page, { content: source });
  await page.getByRole("button", { name: "نمونه‌خوانی دوبرگی", exact: true }).click();
  const writing = page.locator("#writing-editor .cm-content");
  await writing.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Shift+Home");
  const toolbar = page.getByRole("toolbar", { name: "قالب‌بندی متن انتخاب‌شده" });
  await toolbar.getByRole("button", { name: "کپی", exact: true }).click();
  expect(await copied(page)).toBe("پایان");
  await toolbar.getByRole("button", { name: "پررنگ", exact: true }).click();
  await expect.poll(() => documentText(page)).toBe(source.replace("پایان", "**پایان**"));
  await expect(writing).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect.poll(() => documentText(page)).toBe(source);
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Shift+Home");
  await page.getByRole("button", { name: "متن خام", exact: true }).click();
  await expect.poll(() => selected(page)).toBe("پایان");
});

test("reading selects just the rendered article and keeps it read-only", async ({ page }) => {
  await openWritingDocument(page, { content: "آغاز **گزارش**\n\nآخرین جمله" });
  await page.getByRole("button", { name: "خواندن", exact: true }).click();
  const article = page.locator(".workspace--reading .markdown-body");
  await article.locator("p").filter({ hasText: "آخرین جمله" }).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+c");
  expect((await copied(page)).trim().replace(/\s+/gu, " ")).toBe("آغاز گزارش آخرین جمله");
  await page.keyboard.press("Delete");
  await expect(article).toContainText("آخرین جمله");
});

test("search, chat draft and save name keep their own text operations", async ({ page }) => {
  await openWritingDocument(page, { content: source });
  const editor = page.locator("#markdown-editor .cm-content");
  await editor.focus();
  await page.keyboard.press("Control+f");
  const search = page.locator(".raavi-search-input");
  await search.fill("فارسی");
  await search.press("Control+a");
  await search.press("Control+x");
  expect(await copied(page)).toBe("فارسی");
  await search.press("Control+v");
  await search.press("Enter");
  await search.press("Escape");
  await expect(editor).toBeFocused();
  await expect.poll(() => selected(page)).toBe("فارسی");
  await page.keyboard.press("Control+s");
  const field = page.locator(".save-modal input[type=text],.save-modal input:not([type])").first();
  await field.fill("نام آزمایشی");
  await field.press("Control+a");
  await field.press("Delete");
  await expect(field).toHaveValue("");
  await field.press("Escape");
  await page.evaluate(() => {
    Object.defineProperty(window, "raaviDesktop", {
      configurable: true,
      value: {
        getCodexConnectionStatus: async () => ({ state: "connected" }),
        runCodexPrompt: async () => { throw new Error("No messages should be sent"); },
      },
    });
  });
  await page.getByRole("button", { name: "راوی هوشمند", exact: true }).click();
  const chat = page.getByRole("combobox", { name: "پیام به راوی هوشمند" });
  await chat.fill("پیش‌نویس پیام");
  await chat.press("Control+a");
  await chat.press("Control+x");
  expect(await copied(page)).toBe("پیش‌نویس پیام");
  await chat.press("Control+v");
  await expect(chat).toHaveValue("پیش‌نویس پیام");
  expect(await documentText(page)).toBe(source);
});

test("grid text selection, local undo and rectangular copy and cut", async ({ page }) => {
  await openWritingDocument(page, { content: grid });
  const cells = page.locator(".cm-rich-table tbody textarea");
  const first = cells.first();
  await first.click();
  await first.press("Control+a");
  await page.keyboard.type("edited");
  await expect(first).toHaveValue("edited");
  await first.press("Control+z");
  await expect(first).toHaveValue("ماه");
  await first.press("Control+y");
  await expect(first).toHaveValue("edited");
  await first.press("End");
  await first.press("Shift+ArrowLeft");
  await expect(first).toBeFocused();
  await first.press("Control+c");
  expect(await copied(page)).toBe("d");
  await first.click();
  await cells.nth(3).click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+c");
  expect(await copied(page)).toBe("edited\t۱۲۳\nروز\t۴۵۶");
  await page.keyboard.press("Control+x");
  expect(await copied(page)).toBe("edited\t۱۲۳\nروز\t۴۵۶");
  await expect(first).toHaveValue("");
  await expect(cells.last()).toHaveValue("");
  await page.keyboard.press("Control+z");
  await expect(first).toHaveValue("edited");
  await expect(cells.last()).toHaveValue("۴۵۶");
  await page.keyboard.press("Control+y");
  await expect(first).toHaveValue("");
  await first.click();
  await page.keyboard.press("Control+v");
  await expect(cells).toHaveCount(4);
  await expect(first).toHaveValue("edited");
  await expect(cells.last()).toHaveValue("۴۵۶");
  await page.keyboard.press("Control+z");
  await expect(first).toHaveValue("");
  await expect(cells.last()).toHaveValue("");
});

test("delayed toolbar paste never overwrites a newer selection", async ({ page }) => {
  await openWritingDocument(page, { content: source });
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "readText", {
      value: () => new Promise(resolve => {
        document.body.dataset.pending = "true";
        window.addEventListener("release-paste", () => resolve("جایگزین"), { once: true });
      }),
    });
  });
  const editor = page.locator("#markdown-editor .cm-content");
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Shift+Home");
  await page.getByRole("toolbar", { name: "قالب‌بندی متن انتخاب‌شده" })
    .getByRole("button", { name: "جای‌گذاری", exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-pending", "true");
  await editor.focus();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("Shift+End");
  await page.evaluate(() => window.dispatchEvent(new Event("release-paste")));
  await expect(page.getByText(/متن یا انتخاب تغییر کرد/).first()).toBeVisible();
  expect(await documentText(page)).toBe(source);
  expect(await selected(page)).toBe("سطر اول");
});

test("save includes the text being edited in the focused cell", async ({ page }) => {
  await openWritingDocument(page, { content: grid });
  const cell = page.locator(".cm-rich-table tbody textarea").first();
  await cell.click();
  await cell.press("Control+a");
  await page.keyboard.type("New value");
  await expect(cell).toBeFocused();
  await page.keyboard.press("Control+s");
  const download = page.waitForEvent("download");
  await page.locator(".save-modal button[type=submit]").click();
  const stream = await (await download).createReadStream();
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(part);
  expect(Buffer.concat(parts).toString()).toContain("| New value | ۱۲۳ |");
});
