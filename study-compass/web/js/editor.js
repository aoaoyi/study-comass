/* Study Compass — rich-text editor (what you see is what you get; saved as Markdown) */
"use strict";

const TD = (() => {
  const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", emDelimiter: "*", hr: "---" });
  if (window.turndownPluginGfm) td.use(turndownPluginGfm.gfm);
  td.addRule("wikilink", {
    filter: (n) => n.nodeName === "A" && n.classList.contains("wikilink"),
    replacement: (_, n) => { const name = n.dataset.wl, label = n.dataset.label; return label && label !== name ? `[[${name}|${label}]]` : `[[${name}]]`; },
  });
  td.addRule("mermaid", {
    filter: (n) => n.nodeName === "FIGURE" && n.classList.contains("mmd"),
    replacement: (_, n) => "\n\n```mermaid\n" + unb64(n.dataset.src) + "\n```\n\n",
  });
  td.addRule("emptyPara", { filter: (n) => n.nodeName === "P" && !n.textContent.trim() && !n.querySelector("img"), replacement: () => "\n\n" });
  return td;
})();
const htmlToMd = (html) => TD.turndown(html).replace(/^(\s*)([-*+]|\d+\.) {2,}/gm, "$1$2 ").replace(/\n{3,}/g, "\n\n").trim() + "\n";

// keep pasted HTML to simple, readable structure
const KEEP = new Set(["P", "H1", "H2", "H3", "H4", "UL", "OL", "LI", "STRONG", "B", "EM", "I", "A", "BLOCKQUOTE", "CODE", "PRE", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "BR", "IMG", "HR"]);
function cleanPasted(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) {
        walk(child);
        if (["SCRIPT", "STYLE", "META", "LINK"].includes(child.nodeName)) { child.remove(); continue; }
        if (!KEEP.has(child.nodeName)) { child.replaceWith(...child.childNodes); continue; }
        for (const a of [...child.attributes]) {
          const keep = (child.nodeName === "A" && a.name === "href" && /^https?:/.test(a.value)) || (child.nodeName === "IMG" && a.name === "src" && /^(https?:|\/vault\/)/.test(a.value));
          if (!keep) child.removeAttribute(a.name);
        }
      } else if (child.nodeType === 8) child.remove();
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

const stampName = () => { const d = new Date(); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`; };
async function uploadImage(file) {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace("jpeg", "jpg");
  const ok = ["png", "jpg", "webp", "gif"].includes(ext) ? ext : "png";
  const r = await api.req("PUT", `/api/image?path=${enc(`assets/img-${stampName()}.${ok}`)}`, file, "bin");
  return r.url;
}

const FOLDER_LABEL = { get knowledge() { return tr("知识库", "Knowledge"); }, get notes() { return tr("笔记", "Notes"); }, get projects() { return tr("项目", "Projects"); }, get docs() { return tr("文档", "Pages"); } };

/**
 * Open a Markdown page in the rich editor inside `host`.
 * opts: { backHref, backLabel, roots, archive, ai (follow-up box), onMoved(newPath|null) }
 */
async function openEditor(host, path, opts = {}) {
  let file;
  try { file = await fs.read(path); }
  catch (e) { host.innerHTML = emptyState(`打不开这一页：${e.message}`); return; }
  await loadLinks();
  let dirty = false, saving = false, timer = null;
  leaveGuard = () => dirty;
  const crumbs = dirOf(path).split("/").map((x) => FOLDER_LABEL[x] || x).join(" / ");

  host.innerHTML = `<div class="doc">
    <div class="doc-top">
      ${opts.backHref ? `<a class="crumb" href="${opts.backHref}">${icon("back")}${esc(opts.backLabel || "返回")}</a>` : `<span class="crumb">${esc(crumbs)}</span>`}
      <button class="vis-chip" id="visChip" hidden></button>
      <span class="save-state" id="saveState">已保存</span>
      <button class="icon-btn" id="docMenu" aria-label="更多操作" title="重命名、移动、复制、删除">${icon("more")}</button>
    </div>
    <div class="toolbar" role="toolbar" aria-label="格式">
      <select id="tbBlock" aria-label="段落样式"><option value="p">正文</option><option value="h1">大标题</option><option value="h2">标题</option><option value="h3">小标题</option></select>
      <span class="sep"></span>
      <button class="icon-btn" data-cmd="bold" title="加粗 (Ctrl+B)" aria-label="加粗">${icon("bold")}</button>
      <button class="icon-btn" data-cmd="italic" title="斜体 (Ctrl+I)" aria-label="斜体">${icon("italic")}</button>
      <span class="sep"></span>
      <button class="icon-btn" data-cmd="insertUnorderedList" title="列表" aria-label="列表">${icon("list")}</button>
      <button class="icon-btn" data-cmd="insertOrderedList" title="编号列表" aria-label="编号列表">${icon("olist")}</button>
      <button class="icon-btn" id="tbTodo" title="待办清单" aria-label="待办清单">${icon("check")}</button>
      <button class="icon-btn" id="tbQuote" title="引用" aria-label="引用">${icon("quote")}</button>
      <span class="sep"></span>
      <button class="icon-btn" id="tbLink" title="链接到其他笔记或知识点" aria-label="链接">${icon("link")}</button>
      <button class="icon-btn" id="tbImage" title="插入图片" aria-label="插入图片">${icon("image")}</button>
      <button class="icon-btn" id="tbDraw" title="手绘" aria-label="手绘">${icon("brush")}</button>
      <button class="icon-btn" id="tbFlow" title="流程图" aria-label="流程图">${icon("flow")}</button>
      <button class="icon-btn" id="tbTable" title="表格" aria-label="表格">${icon("table")}</button>
      <input type="file" id="imgFile" accept="image/*" hidden>
    </div>
    <div class="editable prose" id="ed" contenteditable="true" spellcheck="false" data-placeholder="从这里开始写…"></div>
    ${opts.ai ? `<section class="followup" id="followup">
      <h3>${icon("sparkle")}继续追问</h3>
      <div class="row"><input class="input" id="fuQ" placeholder="对这一页还有什么想深入了解的？" style="flex:1"><button class="btn primary" id="fuGo">${icon("send")}问 AI</button></div>
      <div id="fuOut"></div></section>` : ""}
    <section class="mentions" id="mentions"></section>
  </div>`;
  const ed = $("#ed", host);
  const render = (text) => { ed.innerHTML = mdToHtml(text); $$("input[type=checkbox]", ed).forEach((c) => c.removeAttribute("disabled")); renderMermaid(ed); };
  render(file.content);
  document.execCommand("defaultParagraphSeparator", false, "p");

  const save = async () => {
    if (!dirty || saving) return;
    saving = true;
    $("#saveState", host).textContent = "保存中…";
    try {
      const r = await fs.write(path, htmlToMd(ed.innerHTML));
      file.mtime = r.mtime;
      dirty = false;
      $("#saveState", host).textContent = "已保存";
    } catch (e) { $("#saveState", host).textContent = "没有保存成功"; toast(e.message); }
    saving = false;
  };
  const changed = () => { dirty = true; $("#saveState", host).textContent = "编辑中"; clearTimeout(timer); timer = setTimeout(save, 800); };
  ed.addEventListener("input", (e) => { markdownShortcut(e); changed(); });
  ed.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
  });
  ed.addEventListener("blur", save);
  ed.addEventListener("click", (e) => {
    const cb = e.target.closest("input[type=checkbox]");
    if (cb) { setTimeout(() => { cb.toggleAttribute("checked", cb.checked); changed(); }); }
  });
  ed.addEventListener("dblclick", (e) => { const f = e.target.closest("figure.mmd"); if (f) editFlow(f).then((ok) => ok && changed()); });
  ed.addEventListener("paste", async (e) => {
    const dt = e.clipboardData;
    const img = [...dt.files].find((f) => f.type.startsWith("image/"));
    e.preventDefault();
    if (img) { const url = await uploadImage(img); document.execCommand("insertHTML", false, `<img src="${url}" alt="">`); return; }
    const html = dt.getData("text/html");
    if (html) document.execCommand("insertHTML", false, cleanPasted(html));
    else document.execCommand("insertText", false, dt.getData("text/plain"));
  });
  ed.addEventListener("drop", async (e) => {
    const img = [...(e.dataTransfer?.files || [])].find((f) => f.type.startsWith("image/"));
    if (!img) return;
    e.preventDefault();
    const url = await uploadImage(img);
    document.execCommand("insertHTML", false, `<img src="${url}" alt="">`);
  });

  // keep the selection so toolbar dialogs insert where the cursor was
  let saved = null;
  const keepSel = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) saved = s.getRangeAt(0).cloneRange(); };
  const restoreSel = () => { ed.focus(); if (saved) { const s = getSelection(); s.removeAllRanges(); s.addRange(saved); } };
  ed.addEventListener("keyup", keepSel);
  ed.addEventListener("mouseup", keepSel);
  const insertHTML = (html) => { restoreSel(); document.execCommand("insertHTML", false, html); changed(); };

  $$("[data-cmd]", host).forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); document.execCommand(b.dataset.cmd); changed(); }));
  $("#tbBlock", host).onchange = (e) => { restoreSel(); document.execCommand("formatBlock", false, e.target.value); e.target.value = "p"; changed(); };
  $("#tbQuote", host).onmousedown = (e) => { e.preventDefault(); document.execCommand("formatBlock", false, "blockquote"); changed(); };
  $("#tbTodo", host).onmousedown = (e) => { e.preventDefault(); document.execCommand("insertHTML", false, `<ul><li><input type="checkbox">&nbsp;</li></ul>`); changed(); };
  $("#tbTable", host).onclick = () => insertHTML(`<table><thead><tr><th>标题</th><th>标题</th><th>标题</th></tr></thead><tbody><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p><br></p>`);
  $("#tbLink", host).onclick = async () => {
    keepSel();
    const pick = await pickPage("链接到哪一页？");
    if (!pick) return;
    if (pick.isNew) { await fs.write(`knowledge/${tr("收件箱", "Inbox")}/${safeName(pick.name)}.md`, `# ${pick.name}\n\n`); await loadLinks(true); }
    insertHTML(`<a class="wikilink" contenteditable="false" data-wl="${esc(pick.name)}" href="#">${esc(pick.name)}</a>&nbsp;`);
  };
  $("#tbImage", host).onclick = () => { keepSel(); $("#imgFile", host).click(); };
  $("#imgFile", host).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; insertHTML(`<img src="${await uploadImage(f)}" alt="">`); e.target.value = ""; };
  $("#tbDraw", host).onclick = async () => {
    keepSel();
    const dataUrl = await Drawing.open();
    if (!dataUrl) return;
    const r = await api.putText(`/api/image?path=${enc(`assets/draw-${stampName()}.png`)}`, dataUrl);
    insertHTML(`<img src="${r.url}" alt="手绘">`);
  };
  $("#tbFlow", host).onclick = async () => {
    keepSel();
    const fig = document.createElement("figure");
    fig.className = "mmd";
    fig.contentEditable = "false";
    fig.dataset.src = b64("flowchart LR\n    A[开始] --> B[想法]\n    B --> C[行动]");
    if (await editFlow(fig)) insertHTML(fig.outerHTML + "<p><br></p>");
    renderMermaid(ed);
  };
  const showVis = (pub) => {
    const c = $("#visChip", host);
    if (!c) return;
    c.hidden = false;
    c.className = "vis-chip" + (pub ? " pub" : "");
    c.innerHTML = pub ? `${icon("globe")}${tr("公开", "Public")}` : `${icon("lock")}${tr("私人", "Private")}`;
    c.title = tr("点击修改公开设置", "Change sharing");
  };
  if (/^(knowledge|notes|projects)\//.test(path)) {
    api.get(`/api/visibility?path=${enc(path)}`).then((r) => showVis(r.public)).catch(() => {});
    $("#visChip", host).onclick = () => visibilityDialog(path, { onChange: showVis });
  }
  $("#docMenu", host).onclick = (e) => showMenu(e.currentTarget, fileActions(path, {
    roots: opts.roots || ["knowledge", "notes"], archive: opts.archive,
    onChange: (p) => { dirty = false; opts.onMoved ? opts.onMoved(p) : (location.hash = p ? hrefFor(p) : (opts.backHref || "#/home")); },
  }));

  // follow-up questions to AI, answers can be appended to the page
  if (opts.ai) {
    const ask = async () => {
      const q = $("#fuQ", host).value.trim();
      if (!q) return;
      const box = document.createElement("div");
      box.className = "fu-item";
      box.innerHTML = `<div class="fu-q">${esc(q)}</div><div class="fu-a prose faint">正在思考…</div>`;
      $("#fuOut", host).prepend(box);
      $("#fuQ", host).value = "";
      try {
        const r = await aiCall("followup", { doc: htmlToMd(ed.innerHTML), question: q });
        $(".fu-a", box).classList.remove("faint");
        $(".fu-a", box).innerHTML = mdToHtml(r.text);
        const acts = document.createElement("div");
        acts.className = "row";
        acts.innerHTML = `<button class="btn sm">${icon("plus")}加到这一页</button>`;
        box.appendChild(acts);
        $("button", acts).onclick = () => {
          ed.insertAdjacentHTML("beforeend", mdToHtml(`## ${q}\n\n${r.text}`));
          changed();
          acts.innerHTML = `<span class="faint">已加到页面末尾</span>`;
        };
      } catch (e) { $(".fu-a", box).textContent = e.message; }
    };
    $("#fuGo", host).onclick = ask;
    $("#fuQ", host).onkeydown = (e) => { if (e.key === "Enter") ask(); };
  }

  // pages that link here
  api.get(`/api/backlinks?name=${enc(stem(path))}`).then((bl) => {
    $("#mentions", host).innerHTML = bl.length ? `<h3>${icon("link")}提到这一页的地方</h3>` +
      bl.map((b) => `<a href="${hrefFor(b.path)}">${esc(b.name)}<small>${esc(b.snippet)}</small></a>`).join("") : "";
  }).catch(() => {});

  // pick up outside edits (for example Claude adding to this page) while you are not typing
  every(async () => {
    if (dirty || saving || document.activeElement === ed) return;
    try {
      const f = await fs.read(path);
      if (f.mtime !== file.mtime) { file = f; render(f.content); toast("这一页刚被更新，已刷新"); }
    } catch { /* moved or server stopped */ }
  }, 5000);
  return { save, isDirty: () => dirty };
}

// typing "# ", "## ", "- ", "1. ", "[] " or "> " at the start of a line formats it
function markdownShortcut(e) {
  if (e.inputType !== "insertText" || e.data !== " ") return;
  const sel = getSelection();
  if (!sel.rangeCount) return;
  let block = sel.anchorNode;
  while (block && block.nodeType !== 1) block = block.parentNode;
  block = block?.closest("p, div, li, h1, h2, h3");
  if (!block || block.id === "ed") return;
  const t = block.textContent.replace(/ /g, " ");
  const map = { "# ": "h1", "## ": "h2", "### ": "h3", "> ": "blockquote" };
  const clear = () => { block.innerHTML = "<br>"; const r = document.createRange(); r.setStart(block, 0); sel.removeAllRanges(); sel.addRange(r); };
  if (map[t] && block.tagName === "LI") {
    // a heading or quote typed in a list item leaves the list
    e.preventDefault?.();
    const list = block.parentElement, el = document.createElement(map[t]);
    el.innerHTML = "<br>";
    const rest = [];
    for (let n = block.nextElementSibling; n; n = n.nextElementSibling) rest.push(n);
    list.after(el);
    if (rest.length) { const tail = document.createElement(list.tagName); rest.forEach((n) => tail.appendChild(n)); el.after(tail); }
    block.remove();
    if (!list.children.length) list.remove();
    const r = document.createRange(); r.setStart(el, 0); sel.removeAllRanges(); sel.addRange(r);
    el.closest("#ed")?.dispatchEvent(new Event("input", { bubbles: true }));
  }
  else if (map[t]) { clear(); document.execCommand("formatBlock", false, map[t]); }
  else if (t === "- " || t === "* ") { clear(); document.execCommand("insertUnorderedList"); }
  else if (t === "1. ") { clear(); document.execCommand("insertOrderedList"); }
  else if (t === "[] " || t === "[ ] ") { clear(); document.execCommand("insertHTML", false, `<ul><li><input type="checkbox">&nbsp;</li></ul>`); }
}

// flowchart editor: plain-text description on the left, live picture on the right
function editFlow(fig) {
  return new Promise((resolve) => {
    let done = false;
    const dlg = openDialog({
      title: "流程图", wide: true,
      body: `<p class="faint" style="margin-top:0">每行写一步，用箭头连接，例如：A[读论文] --> B[做笔记]。右边会实时显示图。</p>
        <div class="mmd-edit"><textarea class="textarea" id="mmdSrc" spellcheck="false">${esc(unb64(fig.dataset.src))}</textarea><div class="pv" id="mmdPv"></div></div>`,
      foot: `<button class="btn ghost" data-close>取消</button><button class="btn primary" id="mmdOk">完成</button>`,
    });
    const pv = async () => { const f = document.createElement("figure"); f.className = "mmd"; f.dataset.src = b64($("#mmdSrc").value); $("#mmdPv").innerHTML = ""; $("#mmdPv").appendChild(f); await renderMermaid($("#mmdPv")); };
    let t = null;
    $("#mmdSrc").oninput = () => { clearTimeout(t); t = setTimeout(pv, 350); };
    pv();
    $("#mmdOk").onclick = () => { fig.dataset.src = b64($("#mmdSrc").value.trim()); renderMermaid(fig.parentElement || document.body); done = true; dlg.close(); resolve(true); };
    dlg.addEventListener("close", () => { if (!done) resolve(false); }, { once: true });
  });
}

// ------------------------------------------------------------ drawing board
const Drawing = (() => {
  const dlg = $("#drawDialog"), cv = $("#drawCanvas"), ctx = cv.getContext("2d");
  let tool = "pen", color = "#2d2a26", drawing = false, last = null, history = [], resolver = null;
  const reset = () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); history = []; };
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) * cv.width) / r.width, y: ((e.clientY - r.top) * cv.height) / r.height }; };
  const push = () => { history.push(ctx.getImageData(0, 0, cv.width, cv.height)); if (history.length > 40) history.shift(); };
  cv.addEventListener("pointerdown", (e) => { drawing = true; push(); last = pos(e); cv.setPointerCapture(e.pointerId); stroke(e); });
  cv.addEventListener("pointermove", (e) => { if (drawing) (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach(stroke); });
  ["pointerup", "pointercancel"].forEach((ev) => cv.addEventListener(ev, () => (drawing = false)));
  function stroke(e) {
    const p = pos(e), base = +$("#penSize").value * 1.4;
    ctx.strokeStyle = tool === "eraser" ? "#fff" : color;
    ctx.lineWidth = tool === "eraser" ? base * 6 : e.pointerType === "pen" && e.pressure ? base * (0.35 + e.pressure * 1.3) : base;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last = p;
  }
  const pickTool = (t) => { tool = t; $$(".draw-bar .tool").forEach((x) => x.classList.toggle("active", x.dataset.tool === t)); };
  $$(".draw-bar .tool").forEach((b) => (b.onclick = () => pickTool(b.dataset.tool)));
  $$(".draw-bar .swatch").forEach((b) => (b.onclick = () => { color = b.dataset.color; pickTool("pen"); $$(".draw-bar .swatch").forEach((x) => x.classList.toggle("active", x === b)); }));
  const undo = () => { const img = history.pop(); if (img) ctx.putImageData(img, 0, 0); };
  $("#drawUndo").onclick = undo;
  $("#drawClear").onclick = () => { push(); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); };
  dlg.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); undo(); } });
  const finish = (val) => { dlg.close(); if (resolver) resolver(val); resolver = null; };
  $("#drawCancel").onclick = () => finish(null);
  $("#drawSave").onclick = () => finish(cv.toDataURL("image/png"));
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); finish(null); });
  return { open: () => new Promise((res) => { resolver = res; reset(); pickTool("pen"); dlg.showModal(); }) };
})();
