import { expect, test } from "@playwright/test";
import { openWritingDocument } from "./helpers/open-writing-document";

test("Ctrl+A selects the entire document and typing replaces it in one undoable edit", async ({ page }) => {
  await page.goto("/");
  const content = "بند اول\n\nبند دوم\n\nبند سوم";
  await openWritingDocument(page, { content });
  const editor = page.locator("#markdown-editor .cm-content");
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Control+a");
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(content);
  await page.keyboard.insertText("جایگزین");
  await expect(editor).toHaveText("جایگزین");
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await editor.locator(".cm-line").allTextContents()).join("\n"))
    .toBe(content);
});
