import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";

const root = new URL("../landing/", import.meta.url);
const html = await readFile(new URL("index.html", root), "utf8");
const script = await readFile(new URL("app.js", root), "utf8");

function page(t, mobile = false) {
  const { window } = new JSDOM(html, {
    runScripts: "outside-only",
    url: "https://ravi.poorsmile.ir/",
  });
  t.after(() => window.close());
  window.matchMedia = () => ({ matches: mobile });
  return window;
}

test("offers the web editor and all four installers without JavaScript", (t) => {
  const { document } = page(t);
  assert.equal(document.querySelector(".primary").href, "https://raviweb.poorsmile.ir/");
  assert.deepEqual([...document.querySelectorAll(".file")].map((link) =>
    new URL(link.href).pathname.split("/").pop()), [
    "Raavi-Setup-2.4.12-x64.exe",
    "Raavi-2.4.13-arm64.dmg",
    "Raavi-2.4.13-x64.dmg",
    "Raavi-2.4.13-universal.dmg",
  ]);
  for (const link of document.querySelectorAll(".file")) {
    const mac = link.href.endsWith(".dmg");
    assert.equal(link.querySelector(".platform use").getAttribute("href"), mac ? "#i-mac" : "#i-windows");
    assert.ok(link.querySelector('use[href="#i-download"]'));
    if (mac) for (const ext of ["zip","sha256"]) {
      assert.ok(document.querySelector(`.links a[href="${link.href.replace(/dmg$/,ext)}"]`));
    }
  }
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    assert.ok(document.querySelector(link.hash), link.hash);
  }
  assert.ok(document.querySelector("#result h2").textContent);
});

test("the interactive demo comes first and the eleven gallery entries stay in sync", (t) => {
  const win = page(t);
  const el = (selector) => win.document.querySelector(selector);
  assert.ok(el(".intro + #demo"));
  assert.ok(el("#demo ~ #features .shot"));
  assert.equal(win.document.querySelectorAll(".topics a").length, 11);
  win.eval(script);
  const picker = el("#features select");
  const icons = Array.from(win.document.querySelectorAll(".topics a .icon[aria-hidden=true] use"), use => use.getAttribute("href"));
  assert.equal(new Set(icons).size, 11);
  for (const id of icons) assert.ok(el(id));
  const selectedIcon = () => el(".topic-picker > svg use").getAttribute("href");
  assert.equal(selectedIcon(), icons[0]);
  assert.match(el(".shot").href, /raavi-mac-full\.webp$/);
  el(".gallery-steps button").click();
  assert.equal(picker.selectedIndex, 10);
  assert.equal(selectedIcon(), icons[10]);
  assert.match(el(".shot img").src, /rasht-10\.webp$/);
  picker.selectedIndex = 6;
  picker.dispatchEvent(new win.Event("change"));
  assert.match(el(".shot img").src, /rasht-06\.webp$/);
  assert.equal(el(".topics [aria-current]").textContent, "راوی هوشمند");
  assert.equal(selectedIcon(), "#i-stars");
  assert.equal(el("#gallery-copy").textContent, el(".topics [aria-current]").dataset.copy);
  el(".shot").dispatchEvent(new win.KeyboardEvent("keydown", {key:"ArrowLeft", bubbles:true}));
  assert.equal(picker.selectedIndex, 7);
});

test("the page theme follows Raavi's dark and light marks and preserves edits", (t) => {
  const win = page(t);
  win.eval(script);
  const el = (s) => win.document.querySelector(s);
  const toggle = el("#scheme");
  assert.equal(toggle.hidden, false);
  el("#draft").value = "یادداشت";
  el("#draft").dispatchEvent(new win.Event("input"));
  toggle.click();
  assert.equal(win.document.documentElement.dataset.theme, "dark");
  assert.equal(win.localStorage.getItem("raavi-landing-theme"), "dark");
  assert.equal(el("#scheme use").getAttribute("href"), "#i-sun");
  assert.equal(el("#theme").getAttribute("aria-pressed"), "true");
  toggle.click();
  assert.equal(win.document.documentElement.dataset.theme, "light");
  assert.equal(el("#draft").value, "یادداشت");
});

test("the sample retains edits and treats pasted HTML as literal text", (t) => {
  const win = page(t);
  win.eval(script);
  const find = (selector) => win.document.querySelector(selector);
  const draft = find("#draft");
  const sample = draft.value;
  draft.value = "# نوشته\n**متن من**\n- <img src=x>\nEnglish note";
  draft.dispatchEvent(new win.Event("input"));
  assert.equal(find("#result strong").textContent, "متن من");
  assert.equal(find("#result img"), null);
  assert.equal(find("#result li").textContent, "<img src=x>");
  find('[data-view="read"]').click();
  find('[data-view="split"]').click();
  assert.ok(draft.value.endsWith("English note"));
  find("#theme").click();
  assert.equal(find("#theme").getAttribute("aria-pressed"), "true");
  win.confirm = () => false;
  find("#reset").click();
  assert.notEqual(draft.value, sample);
  win.confirm = () => true;
  find("#reset").click();
  assert.equal(draft.value, sample);
});

test("phones open in reading mode and the menu closes on Escape", (t) => {
  const win = page(t, true);
  win.eval(script);
  assert.equal(win.document.querySelector(".window").dataset.mode, "read");
  const toggle = win.document.querySelector(".menu");
  toggle.click();
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  win.document.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape" }));
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  assert.equal(win.document.activeElement, toggle);
});

test("editing from the phone preview focuses the draft and signals unsaved work", (t) => {
  const win = page(t, true);
  win.eval(script);
  const doc = win.document;
  doc.querySelector(".try-edit").click();
  const draft = doc.querySelector("#draft");
  assert.equal(doc.activeElement, draft);
  draft.value = "یک متن تازه";
  draft.dispatchEvent(new win.Event("input"));
  assert.match(doc.querySelector("#status").textContent, /ذخیرهٔ فایل/);
  const leaving = new win.Event("beforeunload", { cancelable: true });
  assert.equal(win.dispatchEvent(leaving), false);
  win.confirm = () => true;
  doc.querySelector("#reset").click();
  assert.equal(win.dispatchEvent(new win.Event("beforeunload", {cancelable:true})), true);
});

test("code blocks stay literal and subsequent Persian text returns to auto direction", (t) => {
  const win = page(t);
  win.eval(script);
  const doc = win.document;
  const draft = doc.querySelector("#draft");
  draft.value = "```js\nconst x = '<img src=x>';\n# code\n```\nمتن فارسی";
  draft.dispatchEvent(new win.Event("input"));
  assert.equal(doc.querySelector("#result pre").dir, "ltr");
  assert.equal(doc.querySelector("#result pre").textContent, "const x = '<img src=x>';\n# code\n");
  assert.equal(doc.querySelector("#result img"), null);
  assert.equal(doc.querySelector("#result p").dir, "auto");
});

test("long input is kept whole and can be downloaded even when preview pauses", (t) => {
  const win = page(t);
  win.eval(script);
  const doc = win.document;
  const draft = doc.querySelector("#draft");
  assert.equal(draft.hasAttribute("maxlength"), false);
  draft.value = "a".repeat(8000) + "پایان";
  draft.dispatchEvent(new win.Event("input"));
  assert.match(doc.querySelector("#status").textContent, /۸۰۰۰/);
  assert.ok(draft.value.endsWith("پایان"));
  assert.equal(doc.querySelector("#save").disabled, false);
  assert.equal(doc.querySelector(".notice a").hidden, false);
  draft.value = "# کوتاه";
  draft.dispatchEvent(new win.Event("input"));
  assert.equal(doc.querySelector("#result h2").textContent, "کوتاه");
  assert.equal(doc.querySelector(".notice a").hidden, true);
});

test("the guided examples work independently and can be reversed", (t) => {
  const win = page(t);
  win.eval(script);
  const el = (s) => win.document.querySelector(s);
  const original = el("#phrase").textContent;
  const proposal = el(".answer").textContent;
  el("#accept").click();
  assert.equal(el("#phrase").textContent, proposal);
  el('[data-tab="persian"]').click();
  assert.match(el("#phrase").textContent, /نمی كردم/);
  el("#accept").click();
  assert.match(el("#phrase").textContent, /نمی‌کردم/);
  el('[data-tab="reader"]').click();
  el("#accept").click();
  assert.match(el(".prompt").textContent, /ثبت شد/);
  el('[data-tab="smart"]').click();
  assert.equal(el("#phrase").textContent, proposal);
  el("#accept").click();
  assert.equal(el("#phrase").textContent, original);
  el("#decline").click();
  assert.equal(el("#phrase").textContent, original);
  assert.match(el("#accept").textContent, /بازگردانی/);
});
test("opening and closing the practice editor preserves text, mobile links open Lite", (t) => {
  const win = page(t,true);
  win.eval(script);
  const el = (s) => win.document.querySelector(s);
  for(const s of [".primary",".plain",".notice a"])assert.equal(el(s).href,"https://raviweb.poorsmile.ir/light/");
  assert.ok(el("#playground").hidden);
  el("#playground").scrollIntoView = () => {};
  el("#write").click();
  assert.equal(win.document.activeElement,el("#draft"));
  el("#draft").value="متن تست";
  el("#draft").dispatchEvent(new win.Event("input"));
  el("#write").click();
  assert.ok(el("#playground").hidden);
  el("#write").click();
  assert.equal(el("#draft").value,"متن تست");
});

test("the editor uses the visible revision and warns until the download is confirmed", (t) => {
  const win = page(t);
  const el = (s) => win.document.querySelector(s);
  win.eval(script);
  el("#playground").scrollIntoView = () => {};
  el("#accept").click();
  el("#write").click();
  assert.ok(el("#draft").value.includes(el("#phrase").textContent));
  el("#draft").value += " نوشتهٔ من";
  el("#draft").dispatchEvent(new win.Event("input"));
  win.URL.createObjectURL = () => "blob:test";
  win.HTMLAnchorElement.prototype.click = () => {};
  el("#save").click();
  const leave = () => win.dispatchEvent(new win.Event("beforeunload", {cancelable:true}));
  assert.equal(leave(), false);
  assert.equal(el("#confirm-save").hidden, false);
  el("#confirm-save").click();
  assert.equal(leave(), true);
  el("#write").click();
  el('[data-tab="persian"]').click();
  el("#write").click();
  assert.ok(el("#draft").value.endsWith(" نوشتهٔ من"));
});

test("the local reader renders mixed text without loading external content", async (t) => {
  const win = page(t);
  const el = (s) => win.document.querySelector(s);
  win.File.prototype.text = async () => "";
  el("#book").showModal = () => el("#book").open = true;
  win.eval(await readFile(new URL("../node_modules/marked/lib/marked.umd.js", root), "utf8"));
  win.eval(await readFile(new URL("reader.js", root), "utf8"));
  assert.equal(el(".open-md").hidden, false);
  const file = { name:"یادداشت.md", size:200, text:async () =>
    "# کتاب\n\nEnglish note\n\n- فهرست\n\n![عکس](https://example.com/image.jpg)\n\n<img src=x>" };
  Object.defineProperty(el("#local-md"),"files",{value:[file]});
  el("#local-md").dispatchEvent(new win.Event("change"));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(el("#book-text h1").textContent,"کتاب");
  assert.equal(el("#book-text p").dir,"auto");
  assert.equal(el("#book-text li").textContent,"فهرست");
  assert.equal(el("#book-text img"), null);
  el("#larger").click();
  assert.equal(el("#book-text").style.fontSize,"20px");
  el("#book").dispatchEvent(new win.Event("close"));
  assert.equal(el("#book-text").textContent,"");
});
