import { expect, test } from "@playwright/test";
import { openWritingDocument } from "./helpers/open-writing-document";

test("writing has continuous lines without block controls or block cards", async ({ page }) => {
  await page.goto("/");
  await openWritingDocument(page, { content: "خط اول\nخط دوم\n\nخط چهارم" });
  const editor = page.locator("#markdown-editor .cm-content");
  await editor.focus();
  await page.keyboard.press("Control+End");
  await expect(page.locator(".writing-block-gutter, .cm-block-menu-gutter")).toHaveCount(0);
  await expect(editor.locator(".cm-live-block-line, .cm-structural-block-selected")).toHaveCount(0);
  const style = await editor.locator(".cm-activeLine").evaluate(el => {
    const style = getComputedStyle(el);
    return { shadow: style.boxShadow, background: style.backgroundColor };
  });
  expect(style).toEqual({ shadow: "none", background: "rgba(0, 0, 0, 0)" });
});
