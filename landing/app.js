(() => {
  const $ = (selector) => document.querySelector(selector);
  const draft = $("#draft");
  let sample = draft.value;
  const result = $("#result");
  const frame = $(".window");
  const format = new Intl.NumberFormat("fa");
  const reset = $("#reset");
  const save = $("#save");
  const hint = $("#hint");
  const status = $("#status");
  const previewLimit = 8000;
  let downloaded = sample;
  let requested = null;
  let warned = false;
  const scheme = $("#scheme");
  function applyTheme(dark) {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    scheme.setAttribute("aria-pressed", String(dark));
    scheme.title = dark ? "روشن کردن صفحه" : "تیره کردن صفحه";
    $("#scheme use").setAttribute("href", dark ? "#i-sun" : "#i-moon");
    $('meta[name="theme-color"]').content = dark ? "#13161b" : "#fcfdf9";
    frame.classList.toggle("dark", dark);
    $("#theme").setAttribute("aria-pressed", String(dark));
  }
  applyTheme(document.documentElement.dataset.theme === "dark");
  scheme.hidden = false;
  scheme.addEventListener("click", () => {
    applyTheme(document.documentElement.dataset.theme !== "dark");
    try { localStorage.setItem("raavi-landing-theme", document.documentElement.dataset.theme); } catch {}
  });

  // Match the web editor's handheld entry without treating narrow PC windows as phones.
  if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ||
      window.matchMedia("(pointer: coarse) and (max-width: 1024px)").matches) {
    $(".primary span").textContent = "نوشتن در راوی لایت";
    $("#lead").hidden = false;
    $(".primary").href = "https://raviweb.poorsmile.ir/light/";
  }

  const mobile = $(".primary").href.endsWith("/light/");
  if (mobile) {
    $(".actions").classList.add("handheld");
    $(".actions").prepend($(".primary"));
    $(".plain").href = $(".primary").href;
    $(".plain span").textContent = "باز کردن راوی لایت";
    $(".notice a").href = $(".primary").href;
  }

  const scenes = {
    smart: {
      original: $("#phrase").textContent,
      topic: "راوی هوشمند", icon: "stars",
      prompt: "این جمله را ساده‌تر کن.",
      answer: "چون باران می‌بارید، تصمیم گرفتیم به بازار برویم.",
      note: $("#explain").textContent,
      action: "اعمال پیشنهاد", success: "پیشنهاد در متن جایگزین شد."
    },
    persian: {
      original: "هواي بارانی را دوست داشتم،اما چترم را پيدا نمی كردم.",
      topic: "اصلاحات فارسی", icon: "edit",
      prompt: "فاصلهٔ ویرگول، نیم‌فاصله و حروف فارسی",
      answer: "هوای بارانی را دوست داشتم، اما چترم را پیدا نمی‌کردم.",
      note: "این اصلاحات در راوی روی دستگاه انجام می‌شوند و به اتصال حساب نیازی ندارند.",
      action: "اصلاح جمله", success: "نیم‌فاصله، حروف و نشانه‌گذاری اصلاح شدند."
    },
    reader: {
      original: "چون باران می‌بارید، تصمیم گرفتیم به بازار برویم.",
      topic: "یادداشت کنار متن", icon: "book",
      prompt: "یادداشتی برای جملهٔ رنگی",
      answer: "از کدام کوچه به بازار رسیدیم؟",
      note: "در راوی می‌توانید نظر و هایلایت را همراه خود فایل مارک‌داون ذخیره کنید.",
      action: "ثبت یادداشت", success: "یادداشت کنار این جمله ثبت شد."
    }
  };
  const state = {smart:0, persian:0, reader:0};
  let scene = "smart";
  const accept = $("#accept"), decline = $("#decline"), phrase = $("#phrase");
  function paintScene(){
    const example = scenes[scene], applied = state[scene] === 1, done = !!state[scene];
    const reading = scene === "reader";
    $(".spread").dataset.scene = scene;
    $(".spread").classList.toggle("applied",applied);
    $(".spread").classList.toggle("dismissed",state[scene] === -1);
    document.querySelectorAll("[data-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tab===scene)));
    phrase.textContent = applied && !reading ? example.answer : example.original;
    $("#topic").textContent = example.topic;
    $(".caption use").setAttribute("href","#i-"+example.icon);
    $("#explain").textContent = example.note;
    $(".prompt").textContent = !done ? example.prompt : applied ? example.success : "متن اصلی حفظ شد.";
    $(".answer").textContent = state[scene] === -1 ? example.original : applied && !reading ? "متن قبلی «" + example.original + "»" : example.answer;
    accept.textContent = done ? "بازگردانی" : example.action;
    decline.hidden = reading || done;
  }
  document.querySelectorAll("[data-tab]").forEach(button=>button.addEventListener("click",()=>{
    scene = button.dataset.tab;paintScene();
  }));
  accept.addEventListener("click",()=>{state[scene] = state[scene] ? 0 : 1;paintScene()});
  decline.addEventListener("click",()=>{state[scene] = -1;paintScene();accept.focus({preventScroll:true})});
  const play = $("#playground");
  function showEditor(){
    if (play.hidden && draft.value === sample) {
      const note = scene === "reader" && state.reader === 1 ? "\n\n**یادداشت** " + scenes.reader.answer : "";
      sample = "# " + $(".story h2").textContent + "\n\n" +
        [...document.querySelectorAll(".story p")].map(p=>p.textContent).join("\n\n") + note;
      draft.value = downloaded = sample;
      requested = null;
      render();
    }
    play.hidden = false;
    $("#write").setAttribute("aria-expanded","true");
    $("#write").firstChild.textContent = "بستن ";
    setView("edit");
    play.scrollIntoView({block:"center"});
  }
  $("#write").addEventListener("click",()=>{
    if(play.hidden) return showEditor();
    play.hidden = true;
    $("#write").setAttribute("aria-expanded","false");
    $("#write").firstChild.textContent = draft.value !== sample ? "ادامهٔ متن " : "ویرایش متن ";
  });
  document.querySelectorAll(".open-play").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();showEditor()}));
  const hints = {
    read: "راوی جهت هر بند را از روی متن تشخیص می‌دهد.",
    edit: "برای دیدن نتیجه، «مطالعه» یا «دوبرگی» را بزنید.",
    split: "نام شهر را تغییر دهید و نتیجه را ببینید.",
  };

  function warnBeforeLeaving(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  function updateStatus() {
    const changed = draft.value !== sample;
    const pending = changed && draft.value !== downloaded && Boolean(draft.value.trim());
    const long = draft.value.length > previewLimit;
    reset.disabled = !changed;
    save.disabled = !draft.value.trim();
    const checking = requested !== null && draft.value === requested;
    $("#confirm-save").hidden = !checking || !pending;
    const message = checking ? "درخواست دانلود فرستاده شد. پیش از خروج، فایل را بررسی کنید." : long
      ? "متن کامل است. سقف پیش‌نمایش ۸۰۰۰ نویسه است." + (pending ? " پیش از خروج، فایل را ذخیره کنید." : "")
      : pending ? "نوشته خودکار ذخیره نمی‌شود. پیش از خروج، «ذخیرهٔ فایل» را بزنید." : "";
    if (status.textContent !== message) status.textContent = message;
    $(".notice a").hidden = !long;
    $(".notice").classList.toggle("visible", Boolean(message));
    hint.textContent = changed && draft.value.trim()
      ? "نام فایل دانلودی raavi.md است." : hints[frame.dataset.mode];
    if (pending !== warned) {
      if (pending) window.addEventListener("beforeunload", warnBeforeLeaving);
      else window.removeEventListener("beforeunload", warnBeforeLeaving);
      warned = pending;
    }
  }

  function syncPreview() {
    if (frame.dataset.mode !== "split") return;
    const travel = draft.scrollHeight - draft.clientHeight;
    const ratio = travel > 0 ? draft.scrollTop / travel : 0;
    result.scrollTop = ratio * (result.scrollHeight - result.clientHeight);
  }

  function setView(view) {
    frame.dataset.mode = view;
    document.querySelectorAll("[data-view]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    });
    updateStatus();
    if (view === "edit") draft.focus({ preventScroll: true });
    if (view === "split") syncPreview();
  }
  $(".modes").addEventListener("click", (event) => {
    const button = event.target.closest("[data-view]");
    if (button) setView(button.dataset.view);
  });
  $(".try-edit").addEventListener("click", () => setView("edit"));
  if (window.matchMedia("(max-width:700px)").matches) setView("read");

  // This demo only renders text nodes and a small set of structural elements.
  function appendInline(node, text) {
    for (const part of text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)) {
      const bold = part.startsWith("**") && part.endsWith("**") && part.length > 4;
      const code = part.startsWith("`") && part.endsWith("`") && part.length > 2;
      if (bold || code) {
        const inline = document.createElement(bold ? "strong" : "code");
        inline.textContent = bold ? part.slice(2, -2) : part.slice(1, -1);
        node.append(inline);
      } else node.append(part);
    }
  }

  function render() {
    updateStatus();
    const value = draft.value;
    if (value.length > previewLimit) {
      result.textContent = "برای دیدن پیش‌نمایش این نوشته، فایل را دانلود و در راوی باز کنید.";
      $("#count").textContent = format.format(value.length) + " نویسه";
      return;
    }
    const content = document.createDocumentFragment();
    let list, block;
    for (const line of value.split("\n")) {
      if (block) {
        if (/^\s*`{3}\s*$/.test(line)) block = undefined;
        else block.append(line + "\n");
        continue;
      }
      if (/^\s*`{3}[^`]*$/.test(line)) {
        list = undefined;
        block = document.createElement("pre");
        block.dir = "ltr";
        content.append(block);
        continue;
      }
      const match = /^(#{1,2}|[-*])\s+/.exec(line);
      const kind = match?.[1];
      const text = line.slice(match?.[0].length || 0);
      const tag = kind === "#" ? "h2" : kind === "##" ? "h3" : kind ? "li" : "p";
      if (tag !== "li") list = undefined;
      if (!text.trim()) continue;
      if (tag === "li" && !list) {
        list = document.createElement("ul");
        content.append(list);
      }
      const node = document.createElement(tag);
      node.dir = "auto";
      appendInline(node, text);
      (list || content).append(node);
    }
    if (!content.childNodes.length) content.append("متن را در نمای نوشتن وارد کنید.");
    result.replaceChildren(content);
    $("#count").textContent = format.format(value.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}\u200c]*/gu)?.length || 0) + " واژه";
    syncPreview();
  }
  draft.addEventListener("input", () => { requested = null; render(); });
  draft.addEventListener("scroll", syncPreview);
  render();
  reset.addEventListener("click", () => {
    if (!window.confirm("متن نمونه را برگردانم؟ تغییرات شما پاک می‌شود.")) return;
    draft.value = sample;
    downloaded = sample;
    requested = null;
    render();
    draft.scrollTop = result.scrollTop = 0;
    $(".modes [aria-pressed=true]").focus();
  });
  $("#theme").addEventListener("click", (event) => {
    event.currentTarget.setAttribute("aria-pressed", String(frame.classList.toggle("dark")));
  });
  save.addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([draft.value], {type:"text/markdown;charset=utf-8"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "raavi.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    requested = draft.value;
    updateStatus();
  });
  $("#confirm-save").addEventListener("click", () => {
    if (requested === null || draft.value !== requested) return;
    downloaded = requested;
    requested = null;
    updateStatus();
    save.focus({preventScroll:true});
  });

  function showConnectionGuide() {
    $("#connect").open = true;
    $("#connect summary").focus({preventScroll:true});
  }
  $("#guide").addEventListener("click", showConnectionGuide);
  if(location.hash==="#connect") showConnectionGuide();
  if(location.hash==="#playground")showEditor();
  const gallery = $("#features");
  const topics = Array.from(gallery.querySelectorAll(".topics a"));
  const picker = gallery.querySelector("select");
  const pickerIcon = $(".topic-picker > svg use");
  const steps = $(".gallery-steps");
  const preview = $(".gallery-stage .shot");
  const shot = preview.querySelector("img");
  let current = 0;
  function showFrame(index) {
    topics[current].removeAttribute("aria-current");
    current = (index + topics.length) % topics.length;
    const topic = topics[current];
    topic.setAttribute("aria-current","true");
    picker.selectedIndex = current;
    pickerIcon.setAttribute("href", topic.querySelector("use").getAttribute("href"));
    preview.href = topic.href;
    shot.src = topic.dataset.preview || topic.href;
    shot.alt = topic.dataset.alt;
    preview.setAttribute("aria-label", "بزرگ‌نمایی تصویر " + topic.textContent);
    $("#gallery-copy").textContent = topic.dataset.copy;
    steps.querySelector("span").textContent = format.format(current + 1) + " از " + format.format(topics.length);
  }
  topics.forEach((topic, index) => {
    const option = new Option(topic.textContent, index);
    if (window.CSS?.supports("appearance", "base-select")) {
      option.prepend(topic.querySelector("svg").cloneNode(true));
    }
    picker.add(option);
    topic.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      showFrame(index);
    });
  });
  picker.addEventListener("change", () => showFrame(picker.selectedIndex));
  steps.firstElementChild.addEventListener("click", () => showFrame(current - 1));
  steps.querySelector("span + button").addEventListener("click", () => showFrame(current + 1));
  $(".gallery-zoom").addEventListener("click", () => preview.click());
  gallery.addEventListener("keydown", event => {
    if (event.target === picker || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    showFrame(current + (event.key === "ArrowLeft" ? 1 : -1));
    if (topics.includes(event.target)) topics[current].focus({preventScroll:true});
  });
  let touchStart;
  preview.addEventListener("touchstart", event => {
    touchStart = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  preview.addEventListener("touchend", event => {
    if (!touchStart) return;
    const dx = event.changedTouches[0].clientX - touchStart.clientX;
    const dy = event.changedTouches[0].clientY - touchStart.clientY;
    touchStart = null;
    if (Math.abs(dx) < 46 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    if (event.cancelable) event.preventDefault();
    showFrame(current + (dx > 0 ? 1 : -1));
  }, {passive:false});
  showFrame(0);
  picker.hidden = steps.hidden = false;
  gallery.classList.add("ready");

  const viewer = $("#viewer");
  const dialog = viewer.closest("dialog");
  const zoom = $(".magnify");
  const fullImage = $("#viewer img");
  let opener;
  function zoomImage(expanded) {
    viewer.classList.toggle("expanded", expanded);
    zoom.textContent = expanded ? "نمای کامل" : "بزرگ‌نمایی";
    if (expanded) {
      viewer.scrollLeft = (viewer.scrollWidth - viewer.clientWidth) * (current === 0 ? 0.95 : 0.5);
      viewer.scrollTop = (viewer.scrollHeight - viewer.clientHeight) * 0.4;
      viewer.focus({ preventScroll: true });
    }
  }
  preview.addEventListener("click", event => {
    if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    opener = document.activeElement === $(".gallery-zoom") ? document.activeElement : preview;
    fullImage.src = preview.href;
    fullImage.alt = shot.alt;
    zoomImage(false);
    dialog.showModal();
  });
  zoom.addEventListener("click", () => zoomImage(!viewer.classList.contains("expanded")));
  $(".close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => opener?.focus({preventScroll:true}));

  const header = $("header");
  const menu = $(".menu");
  const nav = $("#nav");
  function toggleMenu(open) {
    header.classList.toggle("open", open);
    menu.setAttribute("aria-expanded", String(open));
    if (open) $("#nav a").focus();
  }
  menu.addEventListener("click", () => toggleMenu(!header.classList.contains("open")));
  document.addEventListener("click", (event) => {
    if (!menu.contains(event.target) && header.classList.contains("open")) toggleMenu(false);
  });
  document.addEventListener("focusin", (event) => {
    if (header.classList.contains("open") && !nav.contains(event.target) && event.target !== menu) toggleMenu(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && header.classList.contains("open")) {
      toggleMenu(false);
      menu.focus();
    }
  });
})();
