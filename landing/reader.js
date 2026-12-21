(() => {
  const input = document.getElementById("local-md");
  const book = document.getElementById("book");
  const page = document.getElementById("book-text");
  const title = document.getElementById("book-name");
  if (!book.showModal || !window.marked?.lexer || !window.File?.prototype.text) return;

  // Build a passive document. No raw HTML, clickable URLs or remote resources.
  function element(parent, tag, dir) {
    const node = document.createElement(tag);
    if (dir) node.dir = dir;
    parent.append(node);
    return node;
  }
  function draw(parent, tokens, depth = 0) {
    if (depth > 48) throw new RangeError();
    for (const token of tokens) {
      const nest = (node, children = token.tokens) => draw(node, children, depth + 1);
      switch (token.type) {
        case "space": break;
        case "hr": case "br": element(parent, token.type); break;
        case "heading": nest(element(parent, "h" + token.depth, "auto")); break;
        case "paragraph": nest(element(parent, "p", "auto")); break;
        case "blockquote": nest(element(parent, "blockquote", "auto")); break;
        case "strong": case "em": case "del": nest(element(parent, token.type)); break;
        case "codespan": case "code":
          element(parent, token.type === "code" ? "pre" : "code", "ltr").textContent = token.text;
          break;
        case "list": {
          const list = element(parent, token.ordered ? "ol" : "ul");
          if (token.ordered) list.start = token.start;
          for (const item of token.items) {
            const li = element(list, "li", "auto");
            if (item.task) li.append(item.checked ? "☑ " : "☐ ");
            nest(li, item.tokens);
          }
          break;
        }
        case "table": {
          const table = element(element(parent, "div"), "table");
          for (const [i,row] of [token.header,...token.rows].entries()) {
            const tr = element(table, "tr");
            for (const cell of row) nest(element(tr, i ? "td" : "th", "auto"), cell.tokens);
          }
          break;
        }
        case "image": parent.append("〔" + (token.text || "تصویر") + "〕"); break;
        case "link": nest(element(parent, "bdi")); break;
        default:
          if (token.tokens) nest(parent);
          else parent.append(token.text ?? token.raw ?? "");
      }
    }
  }

  let serial = 0;
  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    const current = ++serial;
    title.textContent = file.name;
    page.textContent = "در حال خواندن فایل…";
    if (!book.open) book.showModal();
    page.scrollTop = 0;
    page.focus({preventScroll:true});
    if (!/\.(md|markdown|mdown|mkd)$/i.test(file.name)) {
      page.textContent = "یک فایل مارک‌داون با پسوند ‎.md‎ یا ‎.markdown‎ انتخاب کنید.";
      return;
    }
    if (file.size > 1024 * 1024) {
      page.textContent = "برای خواندن فایل‌های بزرگ‌تر از یک مگابایت، فایل را در برنامهٔ راوی باز کنید.";
      return;
    }
    try {
      const text = await file.text();
      if (current !== serial) return;
      if (!text.trim()) { page.textContent = "این فایل خالی است."; return; }
      if (text.includes("\0")) { page.textContent = "فایل را با کدگذاری UTF-8 ذخیره کنید و دوباره باز کنید."; return; }
      const result = document.createDocumentFragment();
      draw(result, window.marked.lexer(text, {gfm:true,breaks:true}));
      page.replaceChildren(result);
    } catch {
      if (current === serial) page.textContent = "خواندن فایل ممکن نشد. آن را در برنامهٔ راوی باز کنید.";
    }
  });
  const smaller = document.getElementById("smaller");
  const larger = document.getElementById("larger");
  let size = 18;
  function scale(delta) {
    size = Math.min(32, Math.max(14, size + delta));
    page.style.fontSize = size + "px";
    smaller.disabled = size === 14;
    larger.disabled = size === 32;
  }
  smaller.addEventListener("click", () => scale(-2));
  larger.addEventListener("click", () => scale(2));
  document.getElementById("close-book").addEventListener("click", () => book.close());
  book.addEventListener("close", () => {
    ++serial;
    page.replaceChildren();
    title.textContent = "";
  });
  document.querySelectorAll(".open-md").forEach(button => {
    button.hidden = false;
    button.addEventListener("click", () => input.click());
  });
})();
