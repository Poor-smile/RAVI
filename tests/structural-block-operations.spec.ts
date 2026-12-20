import { expect, test } from "@playwright/test";
import { openWritingDocument } from "./helpers/open-writing-document";

test("writing uses normal newline, Backspace and Delete across former block boundaries", async ({ page }) => {
  await page.goto("/");
  await openWritingDocument(page, { content: "اول\nدوم" });
  const editor = page.locator("#markdown-editor .cm-content");
  const text = async () => (await editor.locator(".cm-line").allTextContents()).join("\n");
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect.poll(text).toBe("اولدوم");
  await page.keyboard.press("Enter");
  await expect.poll(text).toBe("اول\nدوم");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("End");
  await page.keyboard.press("Delete");
  await expect.poll(text).toBe("اولدوم");
});
