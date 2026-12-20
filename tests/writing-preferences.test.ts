import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_WRITING_PREFERENCES, writingColors } from "../app/settings/writing-preferences";
import { normalizeWritingPreferences } from "../desktop/writing-preferences.mjs";

test("writing controls discard invalid saved values independently", () => {
  for (const value of [null, [], false, "bad", {
    background: "url(file:///test)", color: "#abc", fontSize: 33, lineHeight: 0,
  }]) {
    assert.deepEqual(normalizeWritingPreferences(value), DEFAULT_WRITING_PREFERENCES);
  }
  assert.deepEqual(normalizeWritingPreferences({
    background: "#Aa00FF", color: "red", fontSize: 12.5, lineHeight: 2.049,
  }), { background: "#aa00ff", color: null, fontSize: null, lineHeight: 2.05 });
});

test("the limits of both writing sliders round-trip through desktop storage", () => {
  for (const choice of [{fontSize: 12, lineHeight: 1.25}, {fontSize: 32, lineHeight: 2.5}]) {
    const saved = { ...choice, background: "#331122", color: "#abcdef" };
    assert.deepEqual(normalizeWritingPreferences(JSON.parse(JSON.stringify(saved))), saved);
  }
});

test("automatic colors follow the theme and compensate for low contrast", () => {
  const defaults = DEFAULT_WRITING_PREFERENCES;
  assert.notDeepEqual(writingColors(defaults, true), writingColors(defaults, false));
  assert.deepEqual(writingColors({ ...defaults, color: "#ffffff" }, false),
    { background: "#000000", color: "#ffffff", warn: false });
  assert.deepEqual(writingColors({ ...defaults, background: "#eeeeee" }, true),
    { background: "#eeeeee", color: "#000000", warn: false });
  assert.deepEqual(writingColors({ ...defaults, background: "#222222", color: "#232323" }, true),
    { background: "#222222", color: "#232323", warn: true });
});
