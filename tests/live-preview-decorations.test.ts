import assert from "node:assert/strict";
import test from "node:test";

import { EditorState } from "@codemirror/state";
import { Decoration } from "@codemirror/view";

import {
  activeEditingLineRange,
  holdPreviewForSelection,
  pluginSafeDecorationRanges,
  selectionPreview,
} from "../app/editor/live-preview";

test("view-plugin replacements never cross a Markdown line break", () => {
  const state = EditorState.create({ doc: "<!--\nmetadata\n-->\n# title" });
  const singleLineReplacement = Decoration.replace({}).range(0, 4);
  const multilineReplacement = Decoration.replace({}).range(
    0,
    state.doc.line(3).to,
  );
  const multilineMark = Decoration.mark({ class: "kept" }).range(
    0,
    state.doc.line(3).to,
  );

  const safe = pluginSafeDecorationRanges(state, [
    singleLineReplacement,
    multilineReplacement,
    multilineMark,
  ]);

  assert.deepEqual(safe, [singleLineReplacement, multilineMark]);
});

test("syntax reveal follows the anchor line across a text selection", () => {
  const doc = [
    "پاراگراف آغاز انتخاب",
    "",
    "پاراگراف مقصد انتخاب",
  ].join("\n");
  const first = doc.indexOf("آغاز");
  const second = doc.indexOf("مقصد");
  const forward = EditorState.create({
    doc,
    selection: { anchor: first, head: second },
  });
  const backward = EditorState.create({
    doc,
    selection: { anchor: second, head: first },
  });

  const firstBlock = forward.doc.lineAt(first);
  const secondBlock = backward.doc.lineAt(second);
  assert.deepEqual(activeEditingLineRange(forward, true), {
    from: firstBlock.from,
    to: firstBlock.to,
  });
  assert.deepEqual(activeEditingLineRange(backward, true), {
    from: secondBlock.from,
    to: secondBlock.to,
  });
});
test("new lines never retain the preceding paragraph's editing range", () => {
  let state = EditorState.create({ doc: "first line", selection: { anchor: 10 } });
  state = state.update(state.replaceSelection("\n")).state;
  assert.deepEqual(activeEditingLineRange(state, true), { from: 11, to: 11 });
  assert.equal(activeEditingLineRange(state, false), null);
});

test("a drag keeps the visible Markdown fixed until the selection changes", () => {
  let state = EditorState.create({
    doc: "**اول**\n**دوم**",
    extensions: [selectionPreview],
  });
  const original = activeEditingLineRange(state, true);
  state = state.update({ effects: holdPreviewForSelection.of({ line: original }) }).state;
  state = state.update({ selection: { anchor: state.doc.length } }).state;
  assert.deepEqual(activeEditingLineRange(state, true), original);
  state = state.update({ selection: { anchor: state.doc.length, head: 9 } }).state;
  state = state.update({ effects: holdPreviewForSelection.of(null) }).state;
  assert.deepEqual(activeEditingLineRange(state, true), original);
  state = state.update({ selection: { anchor: 9 } }).state;
  assert.equal(activeEditingLineRange(state, true)?.from, state.doc.line(2).from);
});

test("a click on unfocused preview text reveals the line on mouse up", () => {
  let state = EditorState.create({ doc: "**اول**", extensions: [selectionPreview] });
  state = state.update({ effects: holdPreviewForSelection.of({ line: null }) }).state;
  state = state.update({ selection: { anchor: 3 } }).state;
  assert.equal(activeEditingLineRange(state, true), null);
  state = state.update({ effects: holdPreviewForSelection.of(null) }).state;
  assert.deepEqual(activeEditingLineRange(state, true), { from: 0, to: state.doc.length });
});
