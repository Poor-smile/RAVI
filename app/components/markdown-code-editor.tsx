"use client";

import { editTableSource, tableSourceEditing } from "../editor/table-presentation";
import type { DocumentEdit, DocumentChange, DocumentTextSnapshot } from "../workspace/document-text";

import {
  defaultKeymap,
  cursorLineEnd,
  cursorLineStart,
  selectLineEnd,
  selectLineStart,
  history,
  indentLess,
  indentMore,
  isolateHistory,
  redo,
  undo,
} from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  syntaxTree,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { lintKeymap } from "@codemirror/lint";
import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  highlightSelectionMatches,
  openSearchPanel,
  replaceAll,
  replaceNext,
  search,
  SearchQuery,
  searchKeymap,
  setSearchQuery,
} from "@codemirror/search";
import {
  Compartment,
  EditorSelection,
  EditorState,
  Facet,
  Prec,
  Transaction,
} from "@codemirror/state";
import {
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  type Panel,
  type ViewUpdate,
} from "@codemirror/view";
import type { SingleEditorMode } from "../editor/mode";
import {
  activeEditingLineRange,
  createLivePreviewExtension,
  documentFormulas,
  holdPreviewForSelection,
  selectionPreview,
  type LivePreviewFailure,
  viewportDirectionExtension,
} from "../editor/live-preview";
import type { LiveImageResolution } from "../editor/rich-block-widgets";
import type { LiveAudioResolution } from "../editor/rich-block-widgets";
import type { AudioDescriptor } from "../audio/types";
import {
  resolveAdjacentMarkdownBlockRange,
  resolveMarkdownBlockRange,
} from "../editor/rich-blocks";
import {
  planMarkdownEmptyListItemDeletion,
  planMarkdownListIndentation,
  planMarkdownListItemInsertion,
  planMarkdownListItemMove,
  planMarkdownListItemSoftBreak,
  type MarkdownListEditPlan,
} from "../editor/list-blocks";
import {
  closeBrackets,
  closeBracketsKeymap,
} from "@codemirror/autocomplete";
import { tags } from "@lezer/highlight";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import type { SemanticDocumentAnchor } from "../context/semantic-anchor";
import type { CommandPlatform } from "../keyboard/command-registry";
import type { CodeViewLineDirection } from "../editor/code-view-preferences";
import { mixedScriptWordRangeAt } from "../editor/text-selection";
import { MATERIAL_SYMBOL_PATHS } from "../icons/material-symbol-paths";

const KEYBOARD_READING_BAND_RATIO = 0.32;

// CodeMirror treats a rendered grid as one replacement. Map its rows to
// Markdown lines explicitly so the two panes can follow the same row.
function tableRowAtProbe(view: EditorView, probeY: number) {
  for (const grid of view.contentDOM.querySelectorAll<HTMLElement>(".cm-rich-table[data-table-from]")) {
    const bounds = grid.getBoundingClientRect();
    if (probeY < bounds.top || probeY >= bounds.bottom) continue;
    const rows = grid.querySelector("table")?.rows;
    if (!rows?.length) continue;
    let low = 0, high = rows.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (rows[mid].getBoundingClientRect().bottom <= probeY) low = mid + 1;
      else high = mid;
    }
    const start = view.state.doc.lineAt(Number(grid.dataset.tableFrom)).number;
    // Row zero is the header. The separator occupies a source line only.
    const number = start + (low ? low + 1 : 0);
    if (number <= view.state.doc.lines) {
      return { from: view.state.doc.line(number).from, top: rows[low].getBoundingClientRect().top };
    }
  }
  return null;
}

function tableRowAtSource(view: EditorView, position: number) {
  for (const grid of view.contentDOM.querySelectorAll<HTMLElement>(".cm-rich-table[data-table-from]")) {
    const from = Number(grid.dataset.tableFrom);
    if (position < from || position > Number(grid.dataset.richBlockTo)) continue;
    const delta = view.state.doc.lineAt(position).number - view.state.doc.lineAt(from).number;
    return grid.querySelector("table")?.rows[Math.max(0, delta - 1)];
  }
}

function keyboardReadingBandMargin(view: EditorView) {
  return Math.round(view.scrollDOM.clientHeight * KEYBOARD_READING_BAND_RATIO);
}

function syncKeyboardReadingBandSpace(view: EditorView) {
  view.contentDOM.style.setProperty(
    "--editor-keyboard-safe-margin",
    `${keyboardReadingBandMargin(view)}px`,
  );
}

export type TableCellTextSelection = {
  key: string;
  blockFrom: number;
  row: number;
  column: number;
  value: string;
  text: string;
  start: number;
  end: number;
  clientX: number;
  clientY: number;
};

export type MarkdownCodeEditorHandle = {
  readonly element: HTMLElement | null;
  readonly value: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
  readonly tableCellSelection: TableCellTextSelection | null;
  captureAiTableCell: () => TableCellTextSelection | null;
  selectAiTableCell: (key: string, from: number, to: number) => void;
  readonly clientHeight: number;
  readonly scrollHeight: number;
  scrollTop: number;
  contains: (target: Node | null) => boolean;
  captureSemanticAnchor: () => SemanticDocumentAnchor | null;
  focus: () => void;
  findNext: () => void;
  findPrevious: () => void;
  getBoundingClientRect: () => DOMRect;
  getBlockRange: (position: number) => { from: number; to: number } | null;
  getRangeClientRect: (from: number, to: number) => DOMRect | null;
  getSelectionAnchor: () => { clientX: number; clientY: number } | null;
  focusTableCellSelection: () => boolean;
  openSearch: () => void;
  openReplace: () => void;
  replaceRange: (edit: {
    from: number;
    to: number;
    insert: string;
    selectionFrom?: number;
    selectionTo?: number;
    announcement?: string;
  }) => void;
  replaceTableCellRange: (edit: {
    from: number;
    to: number;
    insert: string;
    selectionFrom?: number;
    selectionTo?: number;
    announcement?: string;
  }) => boolean;
  restoreSemanticAnchor: (anchor: SemanticDocumentAnchor) => void;
  redo: () => void;
  selectAll: () => void;
  setSelectionRange: (start: number, end: number, reveal?: boolean) => void;
  undo: () => void;
};

export type EditorFormattingContext = {
  bold: boolean;
  italic: boolean;
  code: boolean;
  link: boolean;
  block:
    | "paragraph"
    | "heading"
    | "bullet-list"
    | "ordered-list"
    | "task"
    | "quote"
    | "divider"
    | "code-block"
    | "callout"
    | "table"
    | "image"
    | "mermaid"
    | "formula";
  headingLevel: number | null;
};

type MarkdownCodeEditorProps = {
  ariaDescribedBy?: string;
  className?: string;
  commandPlatform: CommandPlatform;
  id: string;
  livePreviewEnabled?: boolean;
  lineDirection?: CodeViewLineDirection;
  mode: SingleEditorMode;
  writingLayout?: { fontSize: number | null; lineHeight: number };
  onChange: (value: string) => void;
  onDocumentChange?: (edit: DocumentEdit) => void;
  documentSnapshot?: DocumentTextSnapshot;
  onSlashMenu?: (
    lineFrom: number,
    trigger: HTMLElement,
  ) => void;
  onContextChange?: (context: EditorFormattingContext) => void;
  onLivePreviewFailure?: (failure: LivePreviewFailure) => void;
  onOpenMermaidStudio?: (from: number, to: number) => void;
  onOpenFormulaStudio?: (
    from: number,
    to: number,
    opener?: HTMLElement,
  ) => void;
  onOpenAudioTranscription?: (
    descriptor: AudioDescriptor,
    from: number,
    to: number,
  ) => void;
  onScroll: () => void;
  onSelectionChange: (pointer?: {
    clientX: number;
    clientY: number;
  }) => void;
  resolveLiveImage?: (source: string) => LiveImageResolution;
  resolveLiveAudio?: (
    source: string,
  ) => LiveAudioResolution | Promise<LiveAudioResolution>;
  transformPastedText?: (value: string) => string;
  value: string;
};

type DoubleClickAnchor = {
  position: number;
  clientX: number;
  clientY: number;
  capturedAt: number;
};

function sourcePositionAtMouse(view: EditorView, event: MouseEvent) {
  const documentWithWebKitCaret = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const caretPosition = document.caretPositionFromPoint?.(
    event.clientX,
    event.clientY,
  );
  const node = caretPosition?.offsetNode;
  const offset = caretPosition?.offset;
  if (node && offset !== undefined && view.contentDOM.contains(node)) {
    const nodeElement = node instanceof Element ? node : node.parentElement;
    const liveLink = nodeElement?.closest<HTMLElement>(".cm-live-link");
    const linkFrom = Number(liveLink?.dataset.liveLinkFrom);
    const urlFrom = Number(liveLink?.dataset.liveLinkUrlFrom);
    if (
      liveLink &&
      Number.isFinite(linkFrom) &&
      Number.isFinite(urlFrom) &&
      liveLink.contains(node)
    ) {
      const visualPrefix = document.createRange();
      visualPrefix.selectNodeContents(liveLink);
      visualPrefix.setEnd(node, offset);
      const labelFrom = linkFrom + 1;
      const labelTo = Math.max(labelFrom, urlFrom - 2);
      return Math.min(
        labelTo,
        labelFrom + visualPrefix.toString().length,
      );
    }
    try {
      return view.posAtDOM(node, offset);
    } catch {
      // Fall through to the WebKit and geometry-based caret APIs.
    }
  }

  const caretRange = documentWithWebKitCaret.caretRangeFromPoint?.(
    event.clientX,
    event.clientY,
  );
  if (caretRange && view.contentDOM.contains(caretRange.startContainer)) {
    try {
      return view.posAtDOM(caretRange.startContainer, caretRange.startOffset);
    } catch {
      // Fall through to CodeMirror's geometry mapping.
    }
  }
  return view.posAtCoords({ x: event.clientX, y: event.clientY });
}

function sourceLineRangeAtEventTarget(
  view: EditorView,
  event: MouseEvent,
) {
  const target = event.target;
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  const line = element?.closest<HTMLElement>(".cm-line");
  if (!line || !view.contentDOM.contains(line)) {
    const fallback = sourcePositionAtMouse(view, event);
    return fallback === null ? null : view.state.doc.lineAt(fallback);
  }
  try {
    const mappedPosition = view.posAtDOM(line, 0);
    const visibleText = line.textContent?.trim() ?? "";
    if (!visibleText) return view.state.doc.lineAt(mappedPosition);
    const mappedLine = view.state.doc.lineAt(mappedPosition);
    for (let distance = 0; distance <= 3; distance += 1) {
      for (const direction of distance === 0 ? [0] : [-1, 1]) {
        const lineNumber = mappedLine.number + distance * direction;
        if (lineNumber < 1 || lineNumber > view.state.doc.lines) continue;
        const candidate = view.state.doc.line(lineNumber);
        if (candidate.text.trim() === visibleText) return candidate;
      }
    }
    return mappedLine;
  } catch {
    const fallback = sourcePositionAtMouse(view, event);
    return fallback === null ? null : view.state.doc.lineAt(fallback);
  }
}

function pinEditorScroll(view: EditorView, top: number, frames = 3) {
  const apply = (remaining: number) => {
    if (!view.dom.isConnected) return;
    view.scrollDOM.scrollTop = top;
    if (remaining > 0) {
      requestAnimationFrame(() => apply(remaining - 1));
    }
  };
  apply(frames);
}

function applyMarkdownListEdit(
  view: EditorView,
  range: { from: number; to: number },
  plan: MarkdownListEditPlan | null,
) {
  if (!plan) return false;
  if (!plan.changed) {
    view.dispatch({
      effects: EditorView.announce.of(plan.announcement),
      annotations: Transaction.userEvent.of(plan.userEvent),
    });
    view.focus();
    return true;
  }
  const caret = range.from + plan.selectionOffset;
  view.dispatch({
    changes: { from: range.from, to: range.to, insert: plan.markdown },
    selection: { anchor: caret, head: caret },
    effects: [
      EditorView.announce.of(plan.announcement),
    ],
    annotations: [
      Transaction.addToHistory.of(true),
      Transaction.userEvent.of(plan.userEvent),
      isolateHistory.of("full"),
    ],
  });
  view.focus();
  return true;
}

function editActiveListItem(
  view: EditorView,
  operation:
    | "insert"
    | "soft-break"
    | "nest"
    | "outdent"
    | "move-up"
    | "move-down"
    | "delete-empty",
) {
  const selection = view.state.selection.main;
  if (!selection.empty) return false;
  const range = resolveMarkdownBlockRange(
    view.state.doc.toString(),
    selection.head,
  );
  if (range.kind !== "list") return false;
  const source = view.state.doc.sliceString(range.from, range.to);
  const position = selection.head - range.from;
  const plan = operation === "insert"
    ? planMarkdownListItemInsertion(source, position)
    : operation === "soft-break"
      ? planMarkdownListItemSoftBreak(source, position)
      : operation === "nest" || operation === "outdent"
        ? planMarkdownListIndentation(
            source,
            position,
            operation === "nest" ? "in" : "out",
          )
        : operation === "move-up" || operation === "move-down"
          ? planMarkdownListItemMove(
              source,
              position,
              operation === "move-up" ? "up" : "down",
            )
          : planMarkdownEmptyListItemDeletion(source, position);
  return applyMarkdownListEdit(view, range, plan);
}

function focusAdjacentRichTable(
  view: EditorView,
  direction: "up" | "down",
) {
  const selection = view.state.selection.main;
  if (!selection.empty) return false;
  const source = view.state.doc.toString();
  const current = resolveMarkdownBlockRange(source, selection.head);
  if (current.kind === "table") return false;
  const currentLine = view.state.doc.lineAt(selection.head);
  const boundaryLine = direction === "up"
    ? view.state.doc.lineAt(current.from)
    : view.state.doc.lineAt(Math.max(current.from, current.to - 1));
  if (currentLine.number !== boundaryLine.number) return false;

  const verticalTarget = view.moveVertically(
    selection,
    direction === "down",
  );
  if (
    verticalTarget.head >= current.from &&
    verticalTarget.head <= current.to
  ) {
    return false;
  }

  const adjacent = resolveAdjacentMarkdownBlockRange(
    source,
    current.from,
    direction === "up" ? -1 : 1,
  );
  if (adjacent?.kind !== "table") return false;

  view.dispatch({
    effects: [
      EditorView.scrollIntoView(adjacent.from, { y: "nearest" }),
      EditorView.announce.of(
        direction === "down"
          ? "جدول از سلول بالای سمت راست فعال شد"
          : "جدول از سلول پایین سمت راست فعال شد",
      ),
    ],
    annotations: Transaction.userEvent.of("select.table.enter.vertical"),
  });
  requestAnimationFrame(() => {
    const table = view.dom.querySelector<HTMLElement>(
      `.cm-rich-table[data-table-from="${adjacent.from}"]`,
    );
    const candidates = table
      ? [...table.querySelectorAll<HTMLTextAreaElement>(
          'textarea[data-table-column="0"]',
        )]
      : [];
    const target = direction === "down" ? candidates[0] : candidates.at(-1);
    if (!target) return;
    target.focus({ preventScroll: true });
    const caret = direction === "down" ? 0 : target.value.length;
    target.setSelectionRange(caret, caret);
    const cellEditor = target.closest<HTMLElement>(
      ".cm-rich-table-cell-editor",
    );
    if (cellEditor) cellEditor.dataset.editing = "false";
  });
  return true;
}

function syntaxContextAt(state: EditorState, position: number) {
  const names = new Set<string>();
  let node = syntaxTree(state).resolveInner(Math.min(position, state.doc.length), -1);
  let fencedFrom: number | null = null;
  for (;;) {
    names.add(node.name);
    if (node.name === "FencedCode" || node.name === "CodeBlock") {
      fencedFrom = node.from;
    }
    if (!node.parent) break;
    node = node.parent;
  }
  return { names, fencedFrom };
}

export function editorFormattingContext(state: EditorState): EditorFormattingContext {
  const selection = state.selection.main;
  const { names, fencedFrom } = syntaxContextAt(state, selection.head);
  const line = state.doc.lineAt(selection.head);
  const source = line.text;
  const heading = /^\s*(#{1,6})\s/u.exec(source);
  let looksLikeTable = false;
  if (source.includes("|")) {
    for (let number = line.number; number >= 1; number -= 1) {
      const candidate = state.doc.line(number).text;
      if (!candidate.includes("|")) break;
      if (/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/u.test(candidate)) {
        looksLikeTable = true;
        break;
      }
    }
  }
  let block: EditorFormattingContext["block"] = "paragraph";
  if (names.has("FencedCode") || names.has("CodeBlock")) {
    const openingLine = state.doc.lineAt(fencedFrom ?? line.from).text;
    block = /^\s*`{3,}\s*mermaid\b/iu.test(openingLine) ? "mermaid" : "code-block";
  } else if (documentFormulas(state.doc).some(formula =>
    formula.startOffset <= selection.head && selection.head <= formula.endOffset
  )) block = "formula";
  else if (names.has("HorizontalRule")) block = "divider";
  else if (names.has("Table") || looksLikeTable) block = "table";
  else if (names.has("Image")) block = "image";
  else if (/^\s*>\s*\[!(?:NOTE|TIP|IMPORTANT|WARNING)\]/iu.test(source)) block = "callout";
  else if (names.has("Blockquote")) block = "quote";
  else if (/^\s*(?:[-+*]|\d+[.)])\s+\[[ xX]\]/u.test(source)) block = "task";
  else if (/^\s*\d+[.)]\s/u.test(source)) block = "ordered-list";
  else if (/^\s*[-+*]\s/u.test(source)) block = "bullet-list";
  else if (heading) block = "heading";
  return {
    bold: names.has("StrongEmphasis"),
    italic: names.has("Emphasis"),
    code: names.has("InlineCode"),
    link: names.has("Link"),
    block,
    headingLevel: heading?.[1].length ?? null,
  };
}

const markdownHighlightStyle = HighlightStyle.define([
  {
    tag: [tags.heading1, tags.heading2, tags.heading3, tags.heading4],
    color: "var(--proof-blue-dark)",
    fontWeight: "700",
  },
  {
    tag: [tags.strong],
    color: "var(--ink-950)",
    fontWeight: "700",
  },
  { tag: [tags.emphasis], fontStyle: "italic" },
  {
    tag: [tags.link, tags.url],
    color: "var(--proof-blue-dark)",
    textDecoration: "underline",
  },
  {
    tag: [tags.monospace],
    color: "var(--proof-blue-dark)",
    fontFamily: '"Vazir Code", "Cascadia Code", Consolas, monospace',
  },
  { tag: [tags.quote], color: "var(--ink-700)" },
  {
    tag: [tags.processingInstruction, tags.meta],
    color: "var(--proof-blue)",
  },
  { tag: [tags.punctuation, tags.contentSeparator], color: "var(--ink-500)" },
]);

const persianEditorPhrases = EditorState.phrases.of({
  Find: "جست‌وجو",
  Replace: "جایگزین",
  next: "بعدی",
  previous: "قبلی",
  all: "همه",
  "match case": "تطبیق حروف",
  regexp: "عبارت منظم",
  "by word": "تمام‌واژه",
  replace: "جایگزین",
  "replace all": "جایگزینی همه",
  close: "بستن",
  "current match": "نتیجهٔ فعلی",
  "on line": "در خط",
  "replaced match on line $": "نتیجه در خط $ جایگزین شد",
  "replaced $ matches": "$ نتیجه جایگزین شد",
  "Go to line": "رفتن به خط",
  go: "رفتن",
});

type SearchOption = "caseSensitive" | "regexp" | "wholeWord";

const editorCommandPlatformFacet = Facet.define<CommandPlatform, CommandPlatform>({
  combine: (values) => values[0] ?? "windows",
});

function searchMatchersEqual(left: SearchQuery, right: SearchQuery) {
  return (
    left.search === right.search &&
    left.caseSensitive === right.caseSensitive &&
    left.literal === right.literal &&
    left.regexp === right.regexp &&
    left.wholeWord === right.wholeWord
  );
}

let searchFieldSequence = 0;

function createSearchIcon(
  symbol: "chevron_left" | "close" | "search",
  className = "",
) {
  const namespace = "http://www.w3.org/2000/svg";
  const vector = MATERIAL_SYMBOL_PATHS[symbol];
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("viewBox", vector.viewBox);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("raavi-find-icon");
  if (className) svg.classList.add(className);
  for (const pathData of vector.outline) {
    const path = document.createElementNS(namespace, "path");
    path.setAttribute("d", pathData);
    path.setAttribute("fill", "currentColor");
    svg.append(path);
  }
  return svg;
}

function createFindButton(
  className: string,
  label: string,
  content: string | SVGSVGElement,
  onClick: () => void,
) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.append(content);
  button.addEventListener("click", (event) => {
    event.preventDefault();
    onClick();
  });
  return button;
}

function formatPersianInteger(value: number) {
  return value.toLocaleString("fa-IR", { useGrouping: false });
}

class RaaviFindPanel implements Panel {
  readonly dom: HTMLElement;
  readonly top = true;

  private readonly view: EditorView;
  private readonly input: HTMLInputElement;
  private readonly clearButton: HTMLButtonElement;
  private readonly count: HTMLOutputElement;
  private readonly optionButtons: Record<SearchOption, HTMLButtonElement>;
  private readonly replaceRow: HTMLDivElement;
  private readonly replaceInput: HTMLInputElement;
  private readonly replaceButton: HTMLButtonElement;
  private readonly replaceAllButton: HTMLButtonElement;
  private query: SearchQuery;
  private matchCache: {
    doc: EditorState["doc"];
    query: SearchQuery;
    matches: Array<{ from: number; to: number }>;
  } | null = null;

  constructor(view: EditorView) {
    this.view = view;
    this.query = getSearchQuery(view.state);

    const row = document.createElement("div");
    row.className = "raavi-find-row";

    const closeButton = createFindButton(
      "raavi-find-control raavi-find-close",
      "بستن جست‌وجو",
      createSearchIcon("close"),
      () => closeSearchPanel(this.view),
    );
    closeButton.setAttribute("aria-keyshortcuts", "Escape");

    const regexpButton = this.createOptionButton(
      "regexp",
      ".*",
      "عبارت منظم",
    );
    const wordButton = this.createOptionButton(
      "wholeWord",
      "کلمه",
      "تطبیق تمام واژه",
    );
    const caseButton = this.createOptionButton(
      "caseSensitive",
      "Aa",
      "حساس به بزرگی و کوچکی حروف",
    );
    this.optionButtons = {
      caseSensitive: caseButton,
      regexp: regexpButton,
      wholeWord: wordButton,
    };

    this.count = document.createElement("output");
    this.count.className = "raavi-find-count";
    this.count.setAttribute("aria-live", "polite");
    this.count.setAttribute("aria-atomic", "true");
    this.count.setAttribute("aria-label", "موقعیت نتیجهٔ جست‌وجو");

    const previousButton = createFindButton(
      "raavi-find-control raavi-find-nav raavi-find-previous",
      "نتیجهٔ قبلی",
      createSearchIcon("chevron_left", "is-previous"),
      () => {
        findPrevious(this.view);
        this.renderResultCount();
      },
    );
    previousButton.setAttribute("aria-keyshortcuts", "Shift+F3");
    const nextButton = createFindButton(
      "raavi-find-control raavi-find-nav raavi-find-next",
      "نتیجهٔ بعدی",
      createSearchIcon("chevron_left"),
      () => {
        findNext(this.view);
        this.renderResultCount();
      },
    );
    nextButton.setAttribute("aria-keyshortcuts", "F3");

    const field = document.createElement("div");
    field.className = "raavi-search-field";
    const inputId = `raavi-find-query-${++searchFieldSequence}`;
    const label = document.createElement("label");
    label.className = "raavi-search-label";
    label.htmlFor = inputId;
    label.textContent = "جست‌وجو در سند";

    const control = document.createElement("div");
    control.className = "raavi-search-control";
    this.clearButton = createFindButton(
      "raavi-search-clear",
      "پاک‌کردن عبارت جست‌وجو",
      createSearchIcon("close"),
      () => {
        this.input.value = "";
        this.commitSearch();
        this.input.focus();
      },
    );
    this.input = document.createElement("input");
    this.input.id = inputId;
    this.input.className = "raavi-search-input";
    this.input.type = "search";
    this.input.name = "search";
    this.input.autocomplete = "off";
    this.input.spellcheck = false;
    this.input.value = this.query.search;
    this.input.placeholder = "عبارت جست‌وجو";
    this.input.setAttribute("aria-label", "جست‌وجو در سند");
    this.input.setAttribute("main-field", "true");
    this.input.setAttribute("aria-keyshortcuts", "Enter Shift+Enter F3 Shift+F3 Escape");
    this.input.addEventListener("input", (event) => {
      if (!(event as InputEvent).isComposing) this.commitSearch();
    });
    this.input.addEventListener("compositionend", () => this.commitSearch());

    const searchIcon = createSearchIcon("search");
    searchIcon.classList.add("raavi-search-leading-icon");
    control.append(this.clearButton, this.input, searchIcon);
    const helper = document.createElement("span");
    helper.className = "raavi-search-helper";
    helper.setAttribute("aria-hidden", "true");
    field.append(label, control, helper);

    row.append(
      closeButton,
      regexpButton,
      wordButton,
      caseButton,
      this.count,
      previousButton,
      nextButton,
      field,
    );

    this.replaceRow = document.createElement("div");
    this.replaceRow.className = "raavi-replace-row";
    this.replaceRow.hidden = true;

    this.replaceAllButton = createFindButton(
      "raavi-replace-action raavi-replace-all",
      "جایگزینی همهٔ نتیجه‌ها",
      "جایگزینی همه",
      () => {
        this.commitReplacement();
        replaceAll(this.view);
        this.renderResultCount();
      },
    );
    this.replaceAllButton.setAttribute("aria-keyshortcuts", "Alt+Enter");
    this.replaceButton = createFindButton(
      "raavi-replace-action raavi-replace-current",
      "جایگزینی نتیجهٔ فعلی",
      "جایگزینی",
      () => {
        this.commitReplacement();
        replaceNext(this.view);
        this.renderResultCount();
      },
    );
    this.replaceButton.setAttribute("aria-keyshortcuts", "Enter");

    const replaceField = document.createElement("div");
    replaceField.className = "raavi-replace-field";
    const replaceInputId = `raavi-replace-value-${searchFieldSequence}`;
    const replaceLabel = document.createElement("label");
    replaceLabel.className = "raavi-replace-label";
    replaceLabel.htmlFor = replaceInputId;
    replaceLabel.textContent = "جایگزینی با";
    const replaceControl = document.createElement("div");
    replaceControl.className = "raavi-replace-control";
    this.replaceInput = document.createElement("input");
    this.replaceInput.id = replaceInputId;
    this.replaceInput.className = "raavi-replace-input";
    this.replaceInput.type = "text";
    this.replaceInput.name = "replace";
    this.replaceInput.autocomplete = "off";
    this.replaceInput.spellcheck = false;
    this.replaceInput.value = this.query.replace;
    this.replaceInput.placeholder = "متن جایگزین";
    this.replaceInput.setAttribute("aria-label", "جایگزینی با");
    this.replaceInput.setAttribute("aria-keyshortcuts", "Enter Alt+Enter Escape");
    // The replacement cannot change which text matches. Avoid rebuilding
    // CodeMirror's highlights on every keystroke in a large result set.
    this.replaceInput.addEventListener("change", () => this.commitReplacement());
    replaceControl.append(this.replaceInput);
    const replaceHelper = document.createElement("span");
    replaceHelper.className = "raavi-replace-helper";
    replaceHelper.setAttribute("aria-hidden", "true");
    replaceField.append(replaceLabel, replaceControl, replaceHelper);
    this.replaceRow.append(
      this.replaceAllButton,
      this.replaceButton,
      replaceField,
    );

    this.dom = document.createElement("div");
    this.dom.className = "cm-search raavi-find-panel";
    this.dom.setAttribute("role", "search");
    this.dom.setAttribute("aria-label", "جست‌وجو در سند");
    this.dom.addEventListener("keydown", (event) => this.handleKeyDown(event));
    this.dom.append(row, this.replaceRow);
    raaviFindPanels.set(view, this);
    this.syncQueryControls();
    this.renderResultCount();
    this.setReplaceMode(replaceModeRequests.has(view), false);
    replaceModeRequests.delete(view);
  }

  mount() {
    this.input.select();
  }

  update(update: ViewUpdate) {
    const nextQuery = getSearchQuery(update.state);
    if (!nextQuery.eq(this.query)) {
      this.query = nextQuery;
      this.input.value = nextQuery.search;
      this.replaceInput.value = nextQuery.replace;
      this.syncQueryControls();
    }
    if (update.docChanged || update.selectionSet || !nextQuery.eq(getSearchQuery(update.startState))) {
      this.renderResultCount();
    }
  }

  destroy() {
    raaviFindPanels.delete(this.view);
  }

  setReplaceMode(enabled: boolean, focusField = true) {
    this.replaceRow.hidden = !enabled;
    this.dom.classList.toggle("is-replace", enabled);
    this.dom.setAttribute(
      "aria-label",
      enabled ? "جست‌وجو و جایگزینی در سند" : "جست‌وجو در سند",
    );
    if (!focusField) return;
    queueMicrotask(() => {
      if (enabled && this.query.search.length > 0) {
        this.replaceInput.focus();
        this.replaceInput.select();
      } else {
        this.input.focus();
        this.input.select();
      }
    });
  }

  private createOptionButton(
    option: SearchOption,
    visibleLabel: string,
    accessibleLabel: string,
  ) {
    const button = createFindButton(
      `raavi-find-option raavi-find-option-${option}`,
      accessibleLabel,
      visibleLabel,
      () => this.toggleOption(option),
    );
    button.setAttribute("aria-pressed", "false");
    return button;
  }

  private commitSearch() {
    const nextQuery = this.makeQuery({ search: this.input.value });
    this.setQuery(nextQuery);
  }

  private commitReplacement() {
    this.setQuery(this.makeQuery({ replace: this.replaceInput.value }));
  }

  private handleKeyDown(event: KeyboardEvent) {
    if (event.isComposing) return;
    const platform = this.view.state.facet(editorCommandPlatformFacet);
    const primary = platform === "mac" ? event.metaKey : event.ctrlKey;
    if (primary && !event.altKey && event.code === "KeyF") {
      event.preventDefault();
      this.setReplaceMode(false);
      return;
    }
    if (
      (platform !== "mac" &&
        event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        event.code === "KeyH") ||
      (platform === "mac" &&
        event.metaKey &&
        !event.ctrlKey &&
        event.altKey &&
        event.code === "KeyF")
    ) {
      event.preventDefault();
      this.setReplaceMode(true);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      this.commitReplacement();
      closeSearchPanel(this.view);
      return;
    }
    if (event.key === "F3") {
      event.preventDefault();
      (event.shiftKey ? findPrevious : findNext)(this.view);
      this.renderResultCount();
      return;
    }
    if (event.altKey && event.key === "Enter" && !this.replaceRow.hidden) {
      event.preventDefault();
      this.commitReplacement();
      replaceAll(this.view);
      this.renderResultCount();
      return;
    }
    if (event.key === "Enter" && event.target === this.replaceInput) {
      event.preventDefault();
      this.commitReplacement();
      replaceNext(this.view);
      this.renderResultCount();
      return;
    }
    if (event.key === "Enter" && event.target === this.input) {
      event.preventDefault();
      (event.shiftKey ? findPrevious : findNext)(this.view);
      this.renderResultCount();
    }
  }

  private makeQuery(overrides: Partial<{
    search: string;
    caseSensitive: boolean;
    regexp: boolean;
    wholeWord: boolean;
    replace: string;
  }>) {
    return new SearchQuery({
      search: overrides.search ?? this.query.search,
      caseSensitive: overrides.caseSensitive ?? this.query.caseSensitive,
      literal: this.query.literal,
      regexp: overrides.regexp ?? this.query.regexp,
      replace: overrides.replace ?? this.replaceInput.value,
      wholeWord: overrides.wholeWord ?? this.query.wholeWord,
    });
  }

  private setQuery(nextQuery: SearchQuery) {
    if (nextQuery.eq(this.query)) return;
    this.query = nextQuery;
    this.syncQueryControls();
    const previousQuery = getSearchQuery(this.view.state);
    const shouldSelectInitialMatch =
      nextQuery.search.length > 0 && nextQuery.search !== previousQuery.search;
    let initialMatch: { from: number; to: number } | null = null;
    if (shouldSelectInitialMatch && nextQuery.valid) {
      const selection = this.view.state.selection.main;
      let cursor = nextQuery.getCursor(this.view.state, selection.to);
      let first = cursor.next();
      if (first.done && selection.to > 0) {
        cursor = nextQuery.getCursor(this.view.state, 0, selection.from);
        first = cursor.next();
      }
      if (!first.done) initialMatch = first.value;
    }
    this.view.dispatch({
      effects: setSearchQuery.of(nextQuery),
      ...(initialMatch
        ? {
            selection: {
              anchor: initialMatch.from,
              head: initialMatch.to,
            },
            scrollIntoView: true,
          }
        : {}),
    });
  }

  private toggleOption(option: SearchOption) {
    const nextQuery = this.makeQuery({ [option]: !this.query[option] });
    this.setQuery(nextQuery);
    this.input.focus();
  }

  private syncQueryControls() {
    for (const option of Object.keys(this.optionButtons) as SearchOption[]) {
      const pressed = this.query[option];
      this.optionButtons[option].setAttribute("aria-pressed", String(pressed));
      this.optionButtons[option].classList.toggle("is-selected", pressed);
    }
    this.clearButton.disabled = this.query.search.length === 0;
    const replacementUnavailable =
      !this.query.valid || this.query.search.length === 0;
    this.replaceButton.disabled = replacementUnavailable;
    this.replaceAllButton.disabled = replacementUnavailable;
  }

  private renderResultCount() {
    if (!this.query.valid || this.query.search.length === 0) {
      this.count.value = "۰ از ۰";
      this.count.textContent = "۰ از ۰";
      this.replaceButton.disabled = true;
      this.replaceAllButton.disabled = true;
      return;
    }

    let matches: Array<{ from: number; to: number }>;
    if (
      this.matchCache &&
      this.matchCache.doc === this.view.state.doc &&
      searchMatchersEqual(this.matchCache.query, this.query)
    ) {
      matches = this.matchCache.matches;
    } else {
      matches = [];
      const cursor = this.query.getCursor(this.view.state);
      for (let next = cursor.next(); !next.done; next = cursor.next()) {
        matches.push(next.value);
      }
      this.matchCache = {
        doc: this.view.state.doc,
        query: this.query,
        matches,
      };
    }
    const selection = this.view.state.selection.main;
    const selectedIndex = matches.findIndex(
      (match) => match.from === selection.from && match.to === selection.to,
    );
    const nextIndex = matches.findIndex((match) => match.from >= selection.head);
    const currentIndex = selectedIndex >= 0
      ? selectedIndex
      : nextIndex >= 0
        ? nextIndex
        : 0;
    const visibleIndex = matches.length === 0 ? 0 : currentIndex + 1;
    const label = `${formatPersianInteger(visibleIndex)} از ${formatPersianInteger(matches.length)}`;
    this.count.value = label;
    this.count.textContent = label;
    const hasMatches = matches.length > 0;
    this.replaceButton.disabled = !hasMatches;
    this.replaceAllButton.disabled = !hasMatches;
  }
}

const raaviFindPanels = new WeakMap<EditorView, RaaviFindPanel>();
const replaceModeRequests = new WeakSet<EditorView>();

const persianEditorSetup = [
  lineNumbers(),
  highlightActiveLineGutter(),
  highlightSpecialChars(),
  history(),
  foldGutter(),
  dropCursor(),
  indentOnInput(),
  syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
  bracketMatching(),
  closeBrackets(),
  highlightActiveLine(),
  highlightSelectionMatches(),
  search({
    top: true,
    createPanel: (view) => new RaaviFindPanel(view),
  }),
  keymap.of([
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...foldKeymap,
    ...lintKeymap,
  ]),
];

export const MarkdownCodeEditor = forwardRef<
  MarkdownCodeEditorHandle,
  MarkdownCodeEditorProps
>(function MarkdownCodeEditor(
  {
    ariaDescribedBy,
    className,
    commandPlatform,
    id,
    livePreviewEnabled = true,
    lineDirection = "auto",
    mode,
    writingLayout,
    onSlashMenu,
    onChange,
    onDocumentChange,
    documentSnapshot,
    onContextChange,
    onLivePreviewFailure,
    onOpenMermaidStudio,
    onOpenFormulaStudio,
    onOpenAudioTranscription,
    onScroll,
    onSelectionChange,
    resolveLiveImage,
    resolveLiveAudio,
    transformPastedText,
    value,
  },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const imeCompositionActiveRef = useRef(false);
  const doubleClickAnchorRef = useRef<DoubleClickAnchor | null>(null);
  const multiClickLineRef = useRef<{
    from: number;
    to: number;
    clientX: number;
    clientY: number;
    scrollTop: number;
    capturedAt: number;
  } | null>(null);
  const handledDoubleClickRef = useRef<{
    from: number;
    to: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const initialValueRef = useRef(value);
  const externalUpdateRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onDocumentChangeRef = useRef(onDocumentChange);
  const appliedDocumentRevision = useRef(documentSnapshot?.revision);
  const onSlashMenuRef = useRef(onSlashMenu);
  const onContextChangeRef = useRef(onContextChange);
  const onScrollRef = useRef(onScroll);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const transformPastedTextRef = useRef(transformPastedText);
  const modeCompartmentRef = useRef(new Compartment());
  const initialModeRef = useRef(mode);
  const initialLivePreviewEnabledRef = useRef(livePreviewEnabled);
  const initialLineDirectionRef = useRef(lineDirection);
  const onLivePreviewFailureRef = useRef(onLivePreviewFailure);
  const onOpenMermaidStudioRef = useRef(onOpenMermaidStudio);
  const onOpenFormulaStudioRef = useRef(onOpenFormulaStudio);
  const onOpenAudioTranscriptionRef = useRef(onOpenAudioTranscription);
  const resolveLiveImageRef = useRef(resolveLiveImage);
  const resolveLiveAudioRef = useRef(resolveLiveAudio);
  const tableCellSelectionRef = useRef<
    (TableCellTextSelection & { element: HTMLTextAreaElement }) | null
  >(null);
  const activeTableCellRef = useRef<{
    blockFrom: number;
    element: HTMLTextAreaElement;
  } | null>(null);

  const readActiveTableCell = useCallback((target: EventTarget | null) => {
    if (!(target instanceof HTMLTextAreaElement)) return null;
    if (
      target.dataset.tableRow === undefined ||
      target.dataset.tableColumn === undefined
    ) {
      return null;
    }
    const shell = target.closest<HTMLElement>(
      ".cm-rich-table[data-table-from]",
    );
    const blockFrom = Number(shell?.dataset.tableFrom);
    if (!shell || !Number.isFinite(blockFrom)) return null;
    return { blockFrom, element: target };
  }, []);

  const readTableCellSelection = useCallback(
    (
      target: EventTarget | null,
      pointer?: { clientX: number; clientY: number },
    ) => {
      const activeCell = readActiveTableCell(target);
      if (!activeCell) return null;
      const editor = activeCell.element;
      const row = Number(editor.dataset.tableRow);
      const column = Number(editor.dataset.tableColumn);
      if (
        !Number.isInteger(row) ||
        !Number.isInteger(column)
      ) {
        return null;
      }
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      if (start === end) return null;
      const bounds = editor.getBoundingClientRect();
      return {
        key: `${activeCell.blockFrom}:${row}:${column}`,
        blockFrom: activeCell.blockFrom,
        row,
        column,
        value: editor.value,
        text: editor.value.slice(start, end),
        start,
        end,
        clientX: pointer?.clientX ?? bounds.left + bounds.width / 2,
        clientY: pointer?.clientY ?? bounds.top + bounds.height / 2,
        element: editor,
      };
    },
    [readActiveTableCell],
  );

  const syncTableCellSelection = useCallback(
    (
      target: EventTarget | null,
      pointer?: { clientX: number; clientY: number },
    ) => {
      const activeCell = readActiveTableCell(target);
      activeTableCellRef.current = activeCell;
      const host = hostRef.current;
      if (host) {
        if (activeCell) host.dataset.tableBlockActive = "true";
        else delete host.dataset.tableBlockActive;
      }
      tableCellSelectionRef.current = readTableCellSelection(target, pointer);
      onSelectionChangeRef.current(pointer);
    },
    [readActiveTableCell, readTableCellSelection],
  );

  onChangeRef.current = onChange;
  onDocumentChangeRef.current = onDocumentChange;
  onSlashMenuRef.current = onSlashMenu;
  onContextChangeRef.current = onContextChange;
  onScrollRef.current = onScroll;
  onSelectionChangeRef.current = onSelectionChange;
  transformPastedTextRef.current = transformPastedText;
  onLivePreviewFailureRef.current = onLivePreviewFailure;
  onOpenMermaidStudioRef.current = onOpenMermaidStudio;
  onOpenFormulaStudioRef.current = onOpenFormulaStudio;
  onOpenAudioTranscriptionRef.current = onOpenAudioTranscription;
  resolveLiveImageRef.current = resolveLiveImage;
  resolveLiveAudioRef.current = resolveLiveAudio;

  const livePreviewExtensionRef = useRef(
    createLivePreviewExtension({
      onFailure: (failure) => onLivePreviewFailureRef.current?.(failure),
      richWidgets: {
        openMermaidStudio: (from, to) =>
          onOpenMermaidStudioRef.current?.(from, to),
        openFormulaStudio: (from, to, opener) =>
          onOpenFormulaStudioRef.current?.(from, to, opener),
        resolveImage: (source) =>
          resolveLiveImageRef.current?.(source) ?? {
            status: "blocked",
            message: "منبع تصویر برای نمایش در ویرایشگر در دسترس نیست.",
          },
        resolveAudio: (source) =>
          resolveLiveAudioRef.current?.(source) ?? {
            status: "blocked",
            message: "فایل صوتی برای پخش در دسترس نیست.",
          },
        openAudioTranscription: (descriptor, from, to) =>
          onOpenAudioTranscriptionRef.current?.(descriptor, from, to),
      },
    }),
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let selectingByMouse = false;
    let keyboardNavigationPending = false;
    let keyboardRevealFrame: number | null = null;
    const scheduleKeyboardReadingBandReveal = (view: EditorView) => {
      if (keyboardRevealFrame !== null) {
        cancelAnimationFrame(keyboardRevealFrame);
      }
      keyboardRevealFrame = requestAnimationFrame(() => {
        keyboardRevealFrame = null;
        if (!view.dom.isConnected || !view.hasFocus) return;
        view.requestMeasure({
          read(measuredView) {
            const selection = measuredView.state.selection.main;
            const caret = measuredView.coordsAtPos(selection.head, 1);
            if (!caret) return 0;
            const viewport = measuredView.scrollDOM.getBoundingClientRect();
            const margin = keyboardReadingBandMargin(measuredView);
            const safeTop = viewport.top + margin;
            const safeBottom = viewport.bottom - margin;
            if (caret.top < safeTop) return caret.top - safeTop;
            if (caret.bottom > safeBottom) return caret.bottom - safeBottom;
            return 0;
          },
          write(delta, measuredView) {
            if (Math.abs(delta) < 1) return;
            measuredView.scrollDOM.scrollTop += delta;
          },
        });
      });
    };

    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        Prec.highest(keymap.of([
          // A hidden closing fence can fall inside CodeMirror's visual
          // boundary calculation. Stay on the editable code line.
          ...(["Home", "End"] as const).map(key => ({
            key,
            run: (view: EditorView) => {
              const { head } = view.state.selection.main;
              if (!view.domAtPos(head).node.parentElement?.closest(".cm-c")) return false;
              return (key === "Home" ? cursorLineStart : cursorLineEnd)(view);
            },
            shift: (view: EditorView) => {
              const { head } = view.state.selection.main;
              if (!view.domAtPos(head).node.parentElement?.closest(".cm-c")) return false;
              return (key === "Home" ? selectLineStart : selectLineEnd)(view);
            },
          })),
          {
            key: "Escape",
            run: (view) => {
              if (!view.state.field(tableSourceEditing, false)) return false;
              view.dispatch({ effects: editTableSource.of(null) });
              return true;
            },
          },
          {
            key: "Enter",
            run: (view) => view.composing || imeCompositionActiveRef.current
              ? false : editActiveListItem(view, "insert"),
          },
          {
            key: "Shift-Enter",
            run: (view) => view.composing || imeCompositionActiveRef.current
              ? false : editActiveListItem(view, "soft-break"),
          },
          {
            key: "Tab",
            run: (view) => view.composing || imeCompositionActiveRef.current
              ? true : editActiveListItem(view, "nest") || indentMore(view),
          },
          {
            key: "Shift-Tab",
            run: (view) => view.composing || imeCompositionActiveRef.current
              ? true : editActiveListItem(view, "outdent") || indentLess(view),
          },
          {
            key: "ArrowUp",
            run: (view) => view.composing || imeCompositionActiveRef.current
              ? false : focusAdjacentRichTable(view, "up"),
          },
          {
            key: "ArrowDown",
            run: (view) => view.composing || imeCompositionActiveRef.current
              ? false : focusAdjacentRichTable(view, "down"),
          },
          {
            key: "Backspace",
            run: (view) => view.composing || imeCompositionActiveRef.current
              ? false : editActiveListItem(view, "delete-empty"),
          },
        ])),
        persianEditorSetup,
        editorCommandPlatformFacet.of(commandPlatform),
        markdown({ base: markdownLanguage }),
        persianEditorPhrases,
        syntaxHighlighting(markdownHighlightStyle),
        viewportDirectionExtension,
        modeCompartmentRef.current.of(
          initialModeRef.current === "live" &&
            initialLivePreviewEnabledRef.current
            ? livePreviewExtensionRef.current
            : [],
        ),
        EditorView.perLineTextDirection.of(true),
        EditorView.lineWrapping,
        // The browser sees the rendered line boxes, including Markdown
        // widgets and wrapped RTL runs. Use its caret offsets for both ends
        // while CodeMirror manages the gesture and edge scrolling.
        EditorView.mouseSelectionStyle.of((view, start) => {
          if (!selectingByMouse || start.shiftKey || start.metaKey || start.altKey || start.ctrlKey) {
            return null;
          }
          const position = sourcePositionAtMouse(view, start);
          if (position === null) return null;
          let anchor = position;
          return {
            get(event) {
              const head = event === start ? anchor : sourcePositionAtMouse(view, event);
              return head === null ? view.state.selection : EditorSelection.single(anchor, head);
            },
            update(update) {
              if (update.docChanged) anchor = update.changes.mapPos(anchor);
            },
          };
        }),
        EditorView.scrollMargins.of((view) => {
          // CodeMirror uses these margins for drag autoscroll, too. Only
          // scroll a mouse selection when the pointer reaches the edge.
          if (selectingByMouse) return {};
          const safeMargin = keyboardReadingBandMargin(view);
          return { top: safeMargin, bottom: safeMargin };
        }),
        EditorView.contentAttributes.of({
          "aria-label": initialModeRef.current === "source"
            ? "کد Markdown"
            : "متن Markdown",
          ...(ariaDescribedBy
            ? { "aria-describedby": ariaDescribedBy }
            : {}),
          "data-editable-kind": "editor",
          dir: "auto",
          spellcheck: "true",
          "aria-keyshortcuts":
            initialModeRef.current === "source"
              ? "Tab Shift+Tab Control+A Meta+A Control+F Meta+F"
              : "Escape Tab Shift+Tab Shift+Enter Control+A Meta+A Control+F Meta+F",
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            doubleClickAnchorRef.current = null;
            handledDoubleClickRef.current = null;
            multiClickLineRef.current = null;
          }
          if (update.docChanged && !externalUpdateRef.current) {
            if (onDocumentChangeRef.current) {
              const changes: DocumentChange[] = [];
              update.changes.iterChanges((from, to, _fromB, _toB, inserted) => changes.push({ from, to, insert: inserted.toString() }));
              onDocumentChangeRef.current({ document: update.state.doc, previousLength: update.startState.doc.length, changes });
            } else onChangeRef.current(update.state.doc.toString());
          }
          if (update.selectionSet) {
            tableCellSelectionRef.current = null;
            activeTableCellRef.current = null;
            if (hostRef.current) {
              delete hostRef.current.dataset.tableBlockActive;
            }
            // Pointer drags dispatch many intermediate selections. Publishing
            // each one mounts/unmounts the floating toolbar and re-renders the
            // page while the pointer is still down. Defer that work until the
            // gesture ends; keyboard and multi-click selections still publish
            // immediately.
            if (!selectingByMouse || update.state.selection.main.empty) {
              onSelectionChangeRef.current();
            }
            if (keyboardNavigationPending) {
              scheduleKeyboardReadingBandReveal(update.view);
            }
          }
          if (
            update.docChanged ||
            (!selectingByMouse && (update.selectionSet || update.viewportChanged))
          ) {
            onContextChangeRef.current?.(editorFormattingContext(update.state));
          }
        }),
        Prec.highest(EditorView.domEventHandlers({
          // In prose an empty selection must never cut an entire paragraph
          // or overwrite the clipboard with the current source line.
          cut: (_event, view) => view.state.selection.ranges.every(range => range.empty),
          copy: (_event, view) => view.state.selection.ranges.every(range => range.empty),
          compositionstart: () => {
            imeCompositionActiveRef.current = true;
            return false;
          },
          compositionend: () => {
            imeCompositionActiveRef.current = false;
            return false;
          },
          mousedown: (event, view) => {
            if (
              event.button !== 0 ||
              event.ctrlKey ||
              event.metaKey ||
              event.altKey ||
              event.shiftKey
            ) {
              doubleClickAnchorRef.current = null;
              handledDoubleClickRef.current = null;
              multiClickLineRef.current = null;
              return false;
            }

            const previousAnchor = doubleClickAnchorRef.current;
            const repeatedClick = Boolean(
              event.detail === 2 &&
              previousAnchor &&
              performance.now() - previousAnchor.capturedAt <= 800 &&
              Math.hypot(
                event.clientX - previousAnchor.clientX,
                event.clientY - previousAnchor.clientY,
              ) <= 6,
            );
            if (!repeatedClick) {
              const position = sourcePositionAtMouse(view, event);
              if (position === null) return false;
              const line = sourceLineRangeAtEventTarget(view, event);
              multiClickLineRef.current = line
                ? {
                    from: line.from,
                    to: line.to,
                    clientX: event.clientX,
                    clientY: event.clientY,
                    scrollTop: view.scrollDOM.scrollTop,
                    capturedAt: performance.now(),
                  }
                : null;
              doubleClickAnchorRef.current = {
                position,
                clientX: event.clientX,
                clientY: event.clientY,
                capturedAt: performance.now(),
              };
              handledDoubleClickRef.current = null;
              return false;
            }

            const anchor = previousAnchor;
            doubleClickAnchorRef.current = null;
            if (!anchor || performance.now() - anchor.capturedAt > 800) {
              return false;
            }

            const line = view.state.doc.lineAt(anchor.position);
            const local = mixedScriptWordRangeAt(line.text, anchor.position - line.from);
            const word = local
              ? { from: line.from + local.from, to: line.from + local.to }
              : view.state.wordAt(anchor.position) ??
                (anchor.position > line.from
                  ? view.state.wordAt(anchor.position - 1)
                  : null);
            if (!word) return false;
            const from = Math.max(word.from, line.from);
            const to = Math.min(word.to, line.to);
            if (from >= to) return false;

            event.preventDefault();
            event.stopPropagation();
            handledDoubleClickRef.current = {
              from,
              to,
              clientX: anchor.clientX,
              clientY: anchor.clientY,
            };
            view.dispatch({
              selection: { anchor: from, head: to },
              annotations: Transaction.userEvent.of("select.pointer.word"),
            });
            const pinnedScrollTop = multiClickLineRef.current?.scrollTop;
            if (pinnedScrollTop !== undefined) {
              pinEditorScroll(view, pinnedScrollTop);
            }
            view.focus();
            onSelectionChangeRef.current({
              clientX: anchor.clientX,
              clientY: anchor.clientY,
            });
            return true;
          },
          dblclick: (event, view) => {
            const handledSelection = handledDoubleClickRef.current;
            if (!handledSelection) return false;
            handledDoubleClickRef.current = null;
            event.preventDefault();
            event.stopPropagation();
            const { doc, selection } = view.state;
            requestAnimationFrame(() => {
              if (!view.dom.isConnected || !view.hasFocus || view.state.doc !== doc ||
                  !view.state.selection.eq(selection)) return;
              view.dispatch({
                selection: {
                  anchor: handledSelection.from,
                  head: handledSelection.to,
                },
                annotations: Transaction.userEvent.of("select.pointer.word"),
              });
              const pinnedScrollTop = multiClickLineRef.current?.scrollTop;
              if (pinnedScrollTop !== undefined) {
                pinEditorScroll(view, pinnedScrollTop);
              }
              view.focus();
              onSelectionChangeRef.current({
                clientX: handledSelection.clientX,
                clientY: handledSelection.clientY,
              });
            });
            return true;
          },
          keydown: (event, view) => {
            if (
              !event.altKey &&
              !event.isComposing &&
              (["ArrowUp", "ArrowDown", "PageUp", "PageDown"].includes(event.key) ||
                ((event.ctrlKey || event.metaKey) &&
                  ["Home", "End"].includes(event.key)))
            ) {
              keyboardNavigationPending = true;
              queueMicrotask(() => {
                keyboardNavigationPending = false;
              });
            }
            if (
              event.key !== "/" ||
              event.ctrlKey ||
              event.metaKey ||
              event.altKey ||
              event.isComposing
            ) {
              return false;
            }
            const selection = view.state.selection.main;
            if (!selection.empty) return false;
            const line = view.state.doc.lineAt(selection.head);
            if (selection.head !== line.from || line.text.length > 0) return false;
            requestAnimationFrame(() => {
              if (!view.dom.isConnected) return;
              onSlashMenuRef.current?.(line.from, view.dom);
            });
            // Keep the normal input transaction. The parent keeps this same
            // slash menu open and ranks it as the slash query changes.
            return false;
          },
          keyup: () => {
            onSelectionChangeRef.current();
          },
          pointerup: (event) => {
            if (event.pointerType !== "mouse") {
              onSelectionChangeRef.current({
                clientX: event.clientX,
                clientY: event.clientY,
              });
            }
          },
          paste: (event, view) => {
            const transformer = transformPastedTextRef.current;
            const pasted = event.clipboardData?.getData("text/plain");
            if (!transformer || !pasted) return false;

            const transformed = transformer(pasted);
            if (transformed === pasted) return false;

            event.preventDefault();
            view.dispatch(
              view.state.replaceSelection(transformed),
            );
            return true;
          },
        })),
      ],
    });
    const view = new EditorView({ parent: host, state });
    viewRef.current = view;
    view.dom.dataset.editorMode = initialModeRef.current;
    view.dom.dataset.lineDirection = initialLineDirectionRef.current;
    syncKeyboardReadingBandSpace(view);
    onContextChangeRef.current?.(editorFormattingContext(view.state));

    const readingBandResizeObserver = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => syncKeyboardReadingBandSpace(view));
    readingBandResizeObserver?.observe(view.scrollDOM);

    const handleScroll = () => {
      onScrollRef.current();
    };
    const handleTableCellSelect = (event: Event) => {
      syncTableCellSelection(event.target);
    };
    const handleTableCellKeyUp = (event: KeyboardEvent) => {
      if (!(event.target instanceof HTMLTextAreaElement)) return;
      syncTableCellSelection(event.target);
    };
    const handleTableCellPointerUp = (event: PointerEvent) => {
      if (!(event.target instanceof HTMLTextAreaElement)) return;
      queueMicrotask(() => {
        syncTableCellSelection(event.target, {
          clientX: event.clientX,
          clientY: event.clientY,
        });
      });
    };
    const handleEditorPointerDown = (event: PointerEvent) => {
      const current = tableCellSelectionRef.current;
      const activeCell = activeTableCellRef.current;
      if (
        (!current && !activeCell) ||
        event.target === current?.element ||
        event.target === activeCell?.element
      ) {
        return;
      }
      tableCellSelectionRef.current = null;
      activeTableCellRef.current = null;
      delete host.dataset.tableBlockActive;
      onSelectionChangeRef.current();
    };
    const handleEditorMultiClick = (event: MouseEvent) => {
      const target =
        event.target instanceof Element
          ? event.target
          : event.target instanceof Node
            ? event.target.parentElement
            : null;
      if (target?.closest(".cm-rich-table-cell-editor")) {
        multiClickLineRef.current = null;
        return;
      }
      if (
        event.detail !== 3 ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      ) {
        return;
      }
      const remembered = multiClickLineRef.current;
      const line =
        remembered &&
        performance.now() - remembered.capturedAt <= 900 &&
        Math.hypot(
          event.clientX - remembered.clientX,
          event.clientY - remembered.clientY,
        ) <= 8
          ? remembered
          : sourceLineRangeAtEventTarget(view, event);
      if (!line || line.from >= line.to) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      doubleClickAnchorRef.current = null;
      handledDoubleClickRef.current = null;
      multiClickLineRef.current = null;
      view.dispatch({
        selection: { anchor: line.from, head: line.to },
        annotations: Transaction.userEvent.of("select.pointer.block"),
      });
      if (remembered) pinEditorScroll(view, remembered.scrollTop);
      view.focus();
      onSelectionChangeRef.current({
        clientX: event.clientX,
        clientY: event.clientY,
      });
    };
    // Let CodeMirror own the entire gesture, including the anchor at the
    // end of a wrapped line, the final range and edge autoscroll.
    const handleTextSelectionStart = (event: MouseEvent) => {
      if (
        event.button !== 0 || event.detail !== 1 ||
        !(event.target instanceof Element) ||
        !event.target.closest(".cm-line") ||
        event.target.closest("textarea,input,button,.cm-rich-block")
      ) return;
      selectingByMouse = true;
      if (view.state.field(selectionPreview, false) !== undefined) {
        const line = activeEditingLineRange(view.state, view.hasFocus);
        view.dispatch({ effects: holdPreviewForSelection.of({ line }) });
      }
    };
    const handleTextSelectionEnd = (event: Event) => {
      if (!selectingByMouse) return;
      selectingByMouse = false;
      if (view.state.field(selectionPreview, false)?.dragging) {
        view.dispatch({ effects: holdPreviewForSelection.of(null) });
      }
      onContextChangeRef.current?.(editorFormattingContext(view.state));
      onSelectionChangeRef.current(event instanceof MouseEvent
        ? { clientX: event.clientX, clientY: event.clientY }
        : undefined);
    };
    view.scrollDOM.addEventListener("scroll", handleScroll, { passive: true });
    host.addEventListener("mousedown", handleTextSelectionStart, true);
    host.addEventListener("mousedown", handleEditorMultiClick, true);
    window.addEventListener("blur", handleTextSelectionEnd);
    window.addEventListener("mouseup", handleTextSelectionEnd);
    host.addEventListener("select", handleTableCellSelect, true);
    host.addEventListener("keyup", handleTableCellKeyUp, true);
    host.addEventListener("pointerup", handleTableCellPointerUp, true);
    host.addEventListener("pointerdown", handleEditorPointerDown, true);

    return () => {
      if (keyboardRevealFrame !== null) {
        cancelAnimationFrame(keyboardRevealFrame);
      }
      readingBandResizeObserver?.disconnect();
      view.scrollDOM.removeEventListener("scroll", handleScroll);
      host.removeEventListener("mousedown", handleTextSelectionStart, true);
      host.removeEventListener("mousedown", handleEditorMultiClick, true);
      window.removeEventListener("blur", handleTextSelectionEnd);
      window.removeEventListener("mouseup", handleTextSelectionEnd);
      host.removeEventListener("select", handleTableCellSelect, true);
      host.removeEventListener("keyup", handleTableCellKeyUp, true);
      host.removeEventListener("pointerup", handleTableCellPointerUp, true);
      host.removeEventListener("pointerdown", handleEditorPointerDown, true);
      tableCellSelectionRef.current = null;
      activeTableCellRef.current = null;
      delete host.dataset.tableBlockActive;
      view.destroy();
      viewRef.current = null;
    };
  }, [
    ariaDescribedBy,
    commandPlatform,
    syncTableCellSelection,
  ]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dom.dataset.lineDirection = lineDirection;
  }, [lineDirection]);

  // CSS typography changes don't necessarily resize the editor's viewport.
  // Remeasure wrapped lines for cursor movement, pointer offsets and scrolling.
  useLayoutEffect(() => {
    if (mode === "live") viewRef.current?.requestMeasure();
  }, [mode, writingLayout?.fontSize, writingLayout?.lineHeight]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const scrollTop = view.scrollDOM.scrollTop;
    view.dispatch({
      effects: [
        modeCompartmentRef.current.reconfigure(
          mode === "live" && livePreviewEnabled
            ? livePreviewExtensionRef.current
            : [],
        ),
      ],
    });
    view.scrollDOM.scrollTop = scrollTop;
    view.requestMeasure({
      key: modeCompartmentRef.current,
      read: () => scrollTop,
      write: (preservedScrollTop, measuredView) => {
        if (viewRef.current === measuredView) {
          measuredView.scrollDOM.scrollTop = preservedScrollTop;
        }
      },
    });
    view.dom.dataset.editorMode = mode;
    view.contentDOM.setAttribute(
      "aria-label",
      mode === "source" ? "کد Markdown" : "متن Markdown",
    );
    view.contentDOM.setAttribute(
      "aria-keyshortcuts",
      mode === "source"
        ? "Tab Shift+Tab Control+A Meta+A Control+F Meta+F"
        : "Escape Tab Shift+Tab Shift+Enter Control+A Meta+A Control+F Meta+F",
    );
    if (mode === "source") delete view.dom.dataset.livePreviewFallback;
  }, [
    commandPlatform,
    livePreviewEnabled,
    mode,
  ]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const previousRevision = appliedDocumentRevision.current;
    appliedDocumentRevision.current = documentSnapshot?.revision;
    if (documentSnapshot?.document === view.state.doc) return;
    if (documentSnapshot?.changes && previousRevision !== undefined && documentSnapshot.revision === previousRevision + 1 && documentSnapshot.previousLength === view.state.doc.length) {
      externalUpdateRef.current = true;
      try {
        view.dispatch({ changes: documentSnapshot.changes, annotations: Transaction.addToHistory.of(false) });
      } finally { externalUpdateRef.current = false; }
      return;
    }
    const currentValue = view.state.doc.toString();
    if (currentValue === value) return;

    externalUpdateRef.current = true;
    view.dispatch({
      changes: { from: 0, to: currentValue.length, insert: value },
      annotations: Transaction.addToHistory.of(false),
    });
    externalUpdateRef.current = false;
  }, [value, documentSnapshot]);

  useImperativeHandle(
    ref,
    () => ({
      get element() {
        return hostRef.current;
      },
      get value() {
        return viewRef.current?.state.doc.toString() ?? value;
      },
      get selectionStart() {
        return viewRef.current?.state.selection.main.from ?? 0;
      },
      get selectionEnd() {
        return viewRef.current?.state.selection.main.to ?? 0;
      },
      get tableCellSelection() {
        const selection = tableCellSelectionRef.current;
        if (!selection?.element.isConnected) return null;
        return {
          key: selection.key,
          blockFrom: selection.blockFrom,
          row: selection.row,
          column: selection.column,
          value: selection.value,
          text: selection.text,
          start: selection.start,
          end: selection.end,
          clientX: selection.clientX,
          clientY: selection.clientY,
        };
      },
      get clientHeight() {
        return viewRef.current?.scrollDOM.clientHeight ?? 0;
      },
      captureAiTableCell() {
        const active = activeTableCellRef.current;
        if (!active?.element.isConnected) return null;
        const element = active.element;
        if (element.selectionStart === element.selectionEnd) element.setSelectionRange(0, element.value.length);
        const selection = readTableCellSelection(element);
        tableCellSelectionRef.current = selection;
        return selection;
      },
      selectAiTableCell(key, from, to) {
        const [blockFrom, row, column] = key.split(":").map(Number);
        if (![blockFrom, row, column].every(Number.isInteger)) return;
        const element = hostRef.current?.querySelector<HTMLTextAreaElement>(`[data-table-from="${blockFrom}"] textarea[data-table-row="${row}"][data-table-column="${column}"]`);
        if (!element) return;
        element.setSelectionRange(from, to);
        tableCellSelectionRef.current = readTableCellSelection(element);
        activeTableCellRef.current = readActiveTableCell(element);
      },
      get scrollHeight() {
        return viewRef.current?.scrollDOM.scrollHeight ?? 0;
      },
      get scrollTop() {
        return viewRef.current?.scrollDOM.scrollTop ?? 0;
      },
      set scrollTop(nextScrollTop: number) {
        if (viewRef.current) viewRef.current.scrollDOM.scrollTop = nextScrollTop;
      },
      contains(target) {
        return Boolean(target && hostRef.current?.contains(target));
      },
      captureSemanticAnchor() {
        const view = viewRef.current;
        if (!view || view.scrollDOM.clientHeight <= 0) return null;
        const bounds = view.scrollDOM.getBoundingClientRect();
        const probeY = bounds.top + Math.max(72, Math.min(bounds.height - 72, bounds.height * 0.42));
        const row = tableRowAtProbe(view, probeY);
        const position = row?.from ?? view.posAtCoords(
          { x: bounds.left + Math.max(1, bounds.width / 2), y: probeY },
          false,
        );
        const lineStart = view.state.doc.lineAt(position).from;
        const coordinates = row ?? view.coordsAtPos(lineStart, 1);
        const range = Math.max(0, view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight);
        return {
          sourceOffset: lineStart,
          viewportOffset: Math.round((coordinates?.top ?? probeY) - probeY),
          fallbackProgress: range > 0 ? Math.max(0, Math.min(1, view.scrollDOM.scrollTop / range)) : 0,
        };
      },
      focus() {
        viewRef.current?.focus();
      },
      findNext() {
        const view = viewRef.current;
        if (view) findNext(view);
      },
      findPrevious() {
        const view = viewRef.current;
        if (view) findPrevious(view);
      },
      getBoundingClientRect() {
        return (
          hostRef.current?.getBoundingClientRect() ?? new DOMRect()
        );
      },
      getBlockRange(position) {
        const view = viewRef.current;
        return view ? resolveMarkdownBlockRange(view.state.doc.toString(), position) : null;
      },
      getRangeClientRect(from, to) {
        const view = viewRef.current;
        if (!view) return null;
        const length = view.state.doc.length;
        const safeFrom = Math.max(0, Math.min(from, length));
        const safeTo = Math.max(safeFrom, Math.min(to, length));
        const start = view.coordsAtPos(safeFrom, 1);
        const end = view.coordsAtPos(safeTo, -1) ?? start;
        if (!start || !end) return null;
        const editorBounds = view.scrollDOM.getBoundingClientRect();
        const top = Math.max(editorBounds.top, Math.min(start.top, end.top));
        const bottom = Math.min(editorBounds.bottom, Math.max(start.bottom, end.bottom));
        if (bottom <= top) return null;
        return new DOMRect(
          editorBounds.left + 12,
          top,
          Math.max(40, editorBounds.width - 24),
          bottom - top,
        );
      },
      getSelectionAnchor() {
        const tableSelection = tableCellSelectionRef.current;
        if (tableSelection?.element.isConnected) {
          return {
            clientX: tableSelection.clientX,
            clientY: tableSelection.clientY,
          };
        }
        const view = viewRef.current;
        if (!view) return null;
        const selection = view.state.selection.main;
        const side = selection.head === selection.to ? -1 : 1;
        const rect = view.coordsAtPos(selection.head, side);
        if (!rect) return null;
        return {
          clientX: (rect.left + rect.right) / 2,
          clientY: (rect.top + rect.bottom) / 2,
        };
      },
      focusTableCellSelection() {
        const selection = tableCellSelectionRef.current;
        if (!selection?.element.isConnected) return false;
        selection.element.focus({ preventScroll: true });
        selection.element.setSelectionRange(selection.start, selection.end);
        return true;
      },
      openSearch() {
        const view = viewRef.current;
        if (!view) return;
        replaceModeRequests.delete(view);
        openSearchPanel(view);
        raaviFindPanels.get(view)?.setReplaceMode(false);
      },
      openReplace() {
        const view = viewRef.current;
        if (!view) return;
        replaceModeRequests.add(view);
        openSearchPanel(view);
        raaviFindPanels.get(view)?.setReplaceMode(true);
      },
      replaceRange({
        from,
        to,
        insert,
        selectionFrom,
        selectionTo,
        announcement,
      }) {
        const view = viewRef.current;
        if (!view) return;
        const length = view.state.doc.length;
        const safeFrom = Math.max(0, Math.min(from, length));
        const safeTo = Math.max(safeFrom, Math.min(to, length));
        const nextLength = length - (safeTo - safeFrom) + insert.length;
        const anchor = Math.max(
          0,
          Math.min(selectionFrom ?? safeFrom + insert.length, nextLength),
        );
        const head = Math.max(
          0,
          Math.min(selectionTo ?? anchor, nextLength),
        );
        view.dispatch({
          changes: { from: safeFrom, to: safeTo, insert },
          annotations: isolateHistory.of("full"),
          selection: { anchor, head },
          effects: announcement
            ? EditorView.announce.of(announcement)
            : undefined,
        });
        view.focus();
      },
      replaceTableCellRange({
        from,
        to,
        insert,
        selectionFrom,
        selectionTo,
        announcement,
      }) {
        const current = tableCellSelectionRef.current;
        const view = viewRef.current;
        if (!current?.element.isConnected) return false;
        const editor = current.element;
        const safeFrom = Math.max(0, Math.min(from, editor.value.length));
        const safeTo = Math.max(
          safeFrom,
          Math.min(to, editor.value.length),
        );
        editor.dataset.renderFormattedPreview = "true";
        editor.setRangeText(insert, safeFrom, safeTo, "preserve");
        view?.dispatch({ annotations: isolateHistory.of("before") });
        const nextLength = editor.value.length;
        const nextStart = Math.max(
          0,
          Math.min(selectionFrom ?? safeFrom + insert.length, nextLength),
        );
        const nextEnd = Math.max(
          nextStart,
          Math.min(selectionTo ?? nextStart, nextLength),
        );
        editor.focus({ preventScroll: true });
        editor.setSelectionRange(nextStart, nextEnd);
        editor.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            data: insert,
            inputType: "insertText",
          }),
        );
        editor.dispatchEvent(new Event("raavi:commit-table-edit"));
        view?.dispatch({ annotations: isolateHistory.of("after") });
        const nextEditor = hostRef.current?.querySelector<HTMLTextAreaElement>(`[data-table-from="${current.blockFrom}"] textarea[data-table-row="${current.row}"][data-table-column="${current.column}"]`) ?? editor;
        nextEditor.setSelectionRange(nextStart, nextEnd);
        tableCellSelectionRef.current = readTableCellSelection(nextEditor);
        activeTableCellRef.current = readActiveTableCell(nextEditor);
        if (hostRef.current) {
          hostRef.current.dataset.tableBlockActive = "true";
        }
        if (announcement && view) {
          view.dispatch({ effects: EditorView.announce.of(announcement) });
        }
        onSelectionChangeRef.current();
        return true;
      },
      restoreSemanticAnchor(anchor) {
        const view = viewRef.current;
        if (!view) return;
        const position = Math.max(0, Math.min(anchor.sourceOffset, view.state.doc.length));
        const align = () => {
          if (viewRef.current !== view) return;
          const bounds = view.scrollDOM.getBoundingClientRect();
          const probeY = bounds.top + Math.max(72, Math.min(bounds.height - 72, bounds.height * 0.42));
          const coordinates = tableRowAtSource(view, position)?.getBoundingClientRect() ?? view.coordsAtPos(position, 1);
          if (!coordinates) return;
          view.scrollDOM.scrollTop += coordinates.top - (probeY + anchor.viewportOffset);
        };
        if (tableRowAtSource(view, position)) {
          align();
          return;
        }
        view.dispatch({ effects: EditorView.scrollIntoView(position, { y: "center" }) });
        requestAnimationFrame(align);
      },
      redo() {
        const view = viewRef.current;
        if (view) redo(view);
      },
      selectAll() {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
      },
      setSelectionRange(start, end, reveal = true) {
        const view = viewRef.current;
        if (!view) return;
        const length = view.state.doc.length;
        const anchor = Math.max(0, Math.min(start, length));
        const head = Math.max(anchor, Math.min(end, length));
        view.dispatch({
          selection: { anchor, head },
          effects: reveal
            ? EditorView.scrollIntoView(head, { y: "center" })
            : undefined,
        });
      },
      undo() {
        const view = viewRef.current;
        if (view) undo(view);
      },
    }),
    [readActiveTableCell, readTableCellSelection, value],
  );

  return (
    <div
      ref={hostRef}
      id={id}
      className={`markdown-code-editor ${className ?? ""}`.trim()}
    >
    </div>
  );
});
