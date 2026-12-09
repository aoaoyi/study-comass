/* Study Compass — reading: import books and articles, read, translate, keep excerpts, turn them into knowledge */
"use strict";

const BOOK_TINTS = ["var(--t1)", "var(--t2)", "var(--t3)", "var(--t4)", "var(--t5)", "var(--t6)"];
const tintFor = (id) => BOOK_TINTS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % BOOK_TINTS.length];
const STATUS_LABEL = { unread: "未读", reading: "在读", done: "读完" };

async function pageReading(filter) {
  const items = await api.get("/api/library");
  const shelves = [...new Set(items.map((m) => m.shelf).filter(Boolean))];
  const f = filter || localStorage.getItem("sc.readFilter") || "all";
  const pass = (m) => f === "all" || (f === "reading" && m.status === "reading") || (f === "done" && m.status === "done") || (f === "article" && m.type === "article") || f === "shelf:" + (m.shelf || "");
  const list = items.filter(pass);
  const books = list.filter((m) => m.type === "book"), articles = list.filter((m) => m.type !== "book");
  setMain(`<div class="page">
    <div class="page-head"><div><h1>阅读</h1><div class="sub">导入书和文章，读的时候可以翻译、摘录，读完让 AI 帮你整理成知识点。</div></div>
      <button class="btn primary" id="impBtn">${icon("upload")}导入书或文章</button></div>
    <div class="row">
      <div class="tabs" role="tablist">${[["all", "全部"], ["reading", "在读"], ["done", "读完"], ["article", "文章"], ...shelves.map((s) => ["shelf:" + s, s])].map(([k, l]) =>
        `<button role="tab" data-f="${esc(k)}" class="${k === f ? "on" : ""}">${esc(l)}</button>`).join("")}</div>
    </div>
    ${!items.length ? `<div style="margin-top:22px">${emptyState("书架还是空的。可以导入 EPUB、PDF、Word、TXT，或者粘贴一篇网页文章的链接。", `<button class="btn primary" id="impBtn2">${icon("upload")}导入第一本</button>`)}</div>` : ""}
    ${books.length ? `<div class="shelfgrid">${books.map((m) => `<a class="book" href="#/read/${enc(m.id)}" data-id="${esc(m.id)}">
      <div class="cover" style="--tint:${tintFor(m.id)}">${m.cover ? `<img src="${esc(m.cover)}" alt="" loading="lazy">` : `<span class="ct">${esc(m.title)}</span><span class="ca">${esc(m.author || "")}</span>`}<span class="fmt">${esc(m.format.toUpperCase())}</span></div>
      <span class="bt">${esc(m.title)}</span>
      <span class="bm">${m.status === "done" ? "读完了" : m.progress ? `<span class="bar"><div style="width:${Math.round(m.progress * 100)}%"></div></span>${Math.round(m.progress * 100)}%` : "还没开始"}
        <button class="icon-btn" data-bmenu="${esc(m.id)}" aria-label="更多操作" style="margin-left:auto;width:30px;height:30px">${icon("more")}</button></span></a>`).join("")}</div>` : ""}
    ${articles.length ? `<h2 class="section-title">文章</h2><div class="card" style="padding:6px 16px"><ul class="articles">${articles.map((m) => `<li><a href="#/read/${enc(m.id)}" data-id="${esc(m.id)}">
      <b>${esc(m.title)}</b><small>${esc(m.author || m.format.toUpperCase())}${m.excerptCount ? ` · ${m.excerptCount} 条摘录` : ""}${m.progress ? ` · 读到 ${Math.round(m.progress * 100)}%` : ""}</small>
      <time><button class="icon-btn" data-bmenu="${esc(m.id)}" aria-label="更多操作">${icon("more")}</button></time></a></li>`).join("")}</ul></div>` : ""}
    ${items.length && !list.length ? `<div style="margin-top:22px">${emptyState("这里还没有内容")}</div>` : ""}
  </div>`);
  $$("[data-f]").forEach((b) => (b.onclick = () => { localStorage.setItem("sc.readFilter", b.dataset.f); pageReading(b.dataset.f); }));
  const imp = () => importReading();
  $("#impBtn").onclick = imp;
  if ($("#impBtn2")) $("#impBtn2").onclick = imp;
  $$("[data-bmenu]").forEach((b) => (b.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    const m = items.find((x) => x.id === b.dataset.bmenu);
    showMenu(b, bookActions(m, shelves, () => pageReading(f)));
  }));
  $$("[data-id]").forEach((a) => a.addEventListener("contextmenu", (e) => { e.preventDefault(); const m = items.find((x) => x.id === a.dataset.id); showMenu(a, bookActions(m, shelves, () => pageReading(f)), { x: e.clientX, y: e.clientY }); }));
}

function bookActions(m, shelves, refresh) {
  const upd = async (body, msg) => { await api.put(`/api/library/${enc(m.id)}`, body); toast(msg); refresh(); };
  return [
    { label: "重命名", icon: "edit", run: async () => { const t = await promptDialog("重命名", "标题", m.title, "重命名"); if (t) upd({ title: t }, "已重命名"); } },
    { label: "放到书架…", icon: "layers", run: async () => {
      const t = await promptDialog("放到哪个书架？", shelves.length ? `已有书架：${shelves.join("、")}；输入新名字可以新建` : "书架名称，例如 专业书、小说、论文", m.shelf || "", "放好");
      if (t !== null) upd({ shelf: t }, "已放到书架「" + t + "」");
    } },
    m.shelf && { label: "移出书架", icon: "x", run: () => upd({ shelf: "" }, "已移出书架") },
    { label: m.status === "done" ? "标为在读" : "标为读完", icon: "check", run: () => upd({ status: m.status === "done" ? "reading" : "done" }, "已更新") },
    "-",
    { label: "删除", icon: "trash", danger: true, run: async () => {
      if (!(await confirmDialog(`删除「${m.title}」？`, "书和摘录记录会被删除；已经写进读书笔记的内容会保留。", "删除", true))) return;
      await api.del(`/api/library/${enc(m.id)}`); toast("已删除"); refresh();
    } },
  ];
}

function importReading() {
  const dlg = openDialog({
    title: "导入书或文章",
    body: `<label class="dropzone" id="dz">${icon("upload")}<div>把文件拖到这里，或点击选择</div>
        <div class="formats">EPUB、PDF、Word（.docx）、TXT、Markdown、网页（.html）</div>
        <input type="file" id="dzFile" multiple hidden accept=".epub,.pdf,.docx,.txt,.md,.markdown,.html,.htm"></label>
      <div class="field" style="margin-top:18px"><label for="urlIn">或者粘贴一篇网页文章的链接</label>
        <div class="row" style="flex-wrap:nowrap"><input class="input" id="urlIn" placeholder="https://"><button class="btn" id="urlGo">导入</button></div></div>
      <ul class="recent" id="dzList"></ul>`,
    foot: `<button class="btn ghost" data-close>完成</button>`,
  });
  hydrateIcons(dlg);
  const row = (name) => { const li = document.createElement("li"); li.innerHTML = `<a><span class="kicon">${icon("bookopen")}</span><span class="t"><b>${esc(name)}</b><small>正在导入…</small></span></a>`; $("#dzList").appendChild(li); return li; };
  const done = (li, m) => { $("small", li).innerHTML = `已加入书架 <a href="#/read/${enc(m.id)}">开始读</a>`; $("a[href]", li).onclick = () => dlg.close(); };
  const handle = async (files) => {
    for (const f of files) {
      const li = row(f.name);
      try { done(li, await api.postBin(`/api/library/import?name=${enc(f.name)}`, f)); } catch (e) { $("small", li).textContent = e.message; }
    }
    dlg.addEventListener("close", () => { if (location.hash.startsWith("#/reading")) router(); }, { once: true });
  };
  const dz = $("#dz");
  $("#dzFile").onchange = (e) => handle([...e.target.files]);
  dz.ondragover = (e) => { e.preventDefault(); dz.classList.add("over"); };
  dz.ondragleave = () => dz.classList.remove("over");
  dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove("over"); handle([...e.dataTransfer.files]); };
  $("#urlGo").onclick = async () => {
    const url = $("#urlIn").value.trim();
    if (!url) return;
    const li = row(url);
    try { done(li, await api.post("/api/library/url", { url })); $("#urlIn").value = ""; } catch (e) { $("small", li).textContent = e.message; }
    dlg.addEventListener("close", () => { if (location.hash.startsWith("#/reading")) router(); }, { once: true });
  };
}

// ------------------------------------------------------------ reader
async function pageRead(id) {
  let item;
  try { item = await api.get(`/api/library/${enc(id)}`); }
  catch { setMain(`<div class="page">${emptyState("找不到这本书，可能已被删除。", `<a class="btn" href="#/reading">回到书架</a>`)}</div>`); return; }
  const size = +(localStorage.getItem("sc.readSize") || 18);
  setMain(`<div class="reader" id="reader" style="--read-size:${size}px">
    <div class="reader-bar">
      <a class="icon-btn" href="#/reading" aria-label="回到书架" title="回到书架">${icon("back")}</a>
      <span class="title">${esc(item.title)}</span>
      ${item.toc?.length ? `<button class="icon-btn" id="rToc" title="目录" aria-label="目录">${icon("toc")}</button>` : ""}
      ${item.kind !== "pdf" ? `<button class="icon-btn" id="rBi" title="对照翻译" aria-label="对照翻译">${icon("translate")}</button>` : ""}
      <button class="icon-btn" id="rEx" title="我的摘录" aria-label="我的摘录">${icon("highlighter")}</button>
      <button class="icon-btn" id="rAsk" title="问 AI" aria-label="问 AI">${icon("help")}</button>
      <button class="icon-btn" id="rOrg" title="整理成知识点" aria-label="整理成知识点">${icon("sparkle")}</button>
      <button class="icon-btn" id="rSmaller" title="字小一点" aria-label="字小一点">${icon("minus")}</button>
      <button class="icon-btn" id="rBigger" title="字大一点" aria-label="字大一点">${icon("plus")}</button>
      <span class="pct" id="rPct"></span>
    </div>
    <div class="reader-progress"><div id="rBar"></div></div>
    <div class="reader-body">
      <div class="reader-scroll" id="rScroll"><div id="rContent"></div></div>
      <aside class="side-panel" id="rPanel" hidden><div class="sp-head"><span id="rPanelTitle"></span><button class="icon-btn" id="rPanelClose" aria-label="关闭">${icon("x")}</button></div><div class="sp-body" id="rPanelBody"></div></aside>
    </div>
  </div>`);
  const scroll = $("#rScroll"), content = $("#rContent");
  const panel = (title, html) => { $("#rPanelTitle").textContent = title; $("#rPanelBody").innerHTML = html; $("#rPanel").hidden = false; hydrateIcons($("#rPanel")); };
  $("#rPanelClose").onclick = () => ($("#rPanel").hidden = true);
  const setSize = (d) => { const s = Math.max(14, Math.min(26, (+(localStorage.getItem("sc.readSize") || 18)) + d)); localStorage.setItem("sc.readSize", s); $("#reader").style.setProperty("--read-size", s + "px"); };
  $("#rSmaller").onclick = () => setSize(-1);
  $("#rBigger").onclick = () => setSize(1);

  // ---- content
  let pdfDoc = null;
  if (item.kind === "pdf") await renderPdf(item, content, scroll);
  else {
    content.innerHTML = `<article class="reading">${item.kind === "md" ? mdToHtml(item.content) : item.content}</article>`;
    renderMermaid(content);
  }

  // ---- progress (saved quietly, never nagging)
  const report = () => {
    const max = scroll.scrollHeight - scroll.clientHeight;
    const p = max > 0 ? Math.min(1, scroll.scrollTop / max) : 1;
    $("#rBar").style.width = (p * 100).toFixed(1) + "%";
    $("#rPct").textContent = Math.round(p * 100) + "%";
    return p;
  };
  let saveT = null;
  scroll.addEventListener("scroll", () => {
    const p = report();
    clearTimeout(saveT);
    saveT = setTimeout(() => api.put(`/api/library/${enc(id)}`, { progress: +p.toFixed(4), position: scroll.scrollTop }).catch(() => {}), 1200);
  });
  setTimeout(() => { if (item.position) scroll.scrollTop = item.position; report(); }, item.kind === "pdf" ? 600 : 50);

  // ---- table of contents
  if ($("#rToc")) $("#rToc").onclick = () => {
    panel("目录", `<nav class="toc">${item.toc.map((h) => `<a href="#" data-h="${esc(h.id)}" class="l${h.level}">${esc(h.text || "（无标题）")}</a>`).join("")}</nav>`);
    $$("[data-h]", $("#rPanel")).forEach((a) => (a.onclick = (e) => { e.preventDefault(); const t = content.querySelector("#" + CSS.escape(a.dataset.h)); if (t) scroll.scrollTo({ top: t.offsetTop - 20, behavior: "smooth" }); if (innerWidth < 760) $("#rPanel").hidden = true; }));
  };

  // ---- selection bubble: translate / explain / excerpt / ask
  let bubble = null;
  const hideBubble = () => { if (bubble) { bubble.remove(); bubble = null; } };
  const selectedText = () => String(getSelection()).trim();
  const showBubble = () => {
    const sel = getSelection();
    const text = selectedText();
    if (!text || text.length < 2 || !content.contains(sel.anchorNode)) return hideBubble();
    const r = sel.getRangeAt(0).getBoundingClientRect();
    hideBubble();
    bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.innerHTML = `<button data-a="translate">${icon("translate")}翻译</button><button data-a="explain">${icon("help")}解释</button><button data-a="excerpt">${icon("highlighter")}摘录</button>`;
    document.body.appendChild(bubble);
    const w = bubble.offsetWidth;
    bubble.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + "px";
    bubble.style.top = (r.top > 60 ? r.top - 48 : r.bottom + 8) + "px";
    $$("button", bubble).forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); const a = b.dataset.a, node = sel.anchorNode; hideBubble(); sel.removeAllRanges(); act(a, text, node); }));
  };
  content.addEventListener("mouseup", () => setTimeout(showBubble, 10));
  content.addEventListener("touchend", () => setTimeout(showBubble, 250));
  scroll.addEventListener("scroll", hideBubble);
  document.addEventListener("selectionchange", () => { if (!selectedText()) hideBubble(); });

  const contextOf = (node) => { const el = node?.nodeType === 1 ? node : node?.parentElement; return el?.closest("p, li, blockquote, section")?.textContent?.slice(0, 1500) || ""; };
  const act = async (a, text, node) => {
    if (a === "excerpt") {
      panel("摘录", `<div class="quote">${esc(text)}</div><div class="field"><label for="exNote">写点想法（可不写）</label><textarea class="textarea" id="exNote"></textarea></div>
        <button class="btn primary" id="exSave">保存摘录</button>`);
      $("#exSave").onclick = async () => { const r = await api.post(`/api/library/${enc(id)}/excerpts`, { text, note: $("#exNote").value, position: scroll.scrollTop }); toast("已摘录，也写进了读书笔记"); item.excerpts = [...(item.excerpts || []), r.excerpt]; showExcerpts(); };
      return;
    }
    panel(a === "translate" ? "翻译" : "解释", `<div class="quote">${esc(text)}</div><div class="ai-out loading" id="aiOut">AI 正在${a === "translate" ? "翻译" : "思考"}…</div><div class="ai-actions" id="aiAct" hidden>
      <button class="btn sm" id="aiKeep">${icon("highlighter")}连同${a === "translate" ? "译文" : "解释"}一起摘录</button><button class="btn sm ghost" id="aiCopy">${icon("copy")}复制</button></div>`);
    try {
      const r = a === "translate" ? await aiCall("translate", { text }) : await aiCall("explain", { text, context: contextOf(node) });
      $("#aiOut").classList.remove("loading");
      $("#aiOut").textContent = r.text;
      $("#aiAct").hidden = false;
      $("#aiKeep").onclick = async () => { const res = await api.post(`/api/library/${enc(id)}/excerpts`, { text, translation: r.text, position: scroll.scrollTop }); item.excerpts = [...(item.excerpts || []), res.excerpt]; toast("已摘录"); };
      $("#aiCopy").onclick = async () => { try { await navigator.clipboard.writeText(r.text); toast("已复制"); } catch { /* ignore */ } };
    } catch (e) { $("#aiOut").classList.remove("loading"); $("#aiOut").innerHTML = `${esc(e.message)}${/设置/.test(e.message) ? ` <a href="#/settings">去设置</a>` : ""}`; }
  };

  // ---- excerpts list
  const showExcerpts = () => {
    const ex = [...(item.excerpts || [])].reverse();
    const note = `notes/读书笔记/${safeName(item.title)}.md`;
    panel(`我的摘录（${ex.length}）`, (ex.length ? ex.map((e) => `<div class="excerpt"><p>${esc(e.text)}</p>${e.translation ? `<div class="tr2">${esc(e.translation)}</div>` : ""}${e.note ? `<div class="muted" style="font-size:14px;margin-top:6px">${esc(e.note)}</div>` : ""}
      <div class="meta"><a href="#" data-goto="${e.position || 0}">回到原文</a><button class="icon-btn" data-delex="${esc(e.id)}" aria-label="删除摘录">${icon("trash")}</button></div></div>`).join("")
      : `<p class="faint">选中文字，点「摘录」就会保存在这里，同时写进读书笔记。</p>`) + `<div style="margin-top:16px"><a class="btn sm" href="${hrefFor(note)}">${icon("note")}打开读书笔记</a></div>`);
    $$("[data-goto]", $("#rPanel")).forEach((a) => (a.onclick = (e) => { e.preventDefault(); scroll.scrollTo({ top: +a.dataset.goto, behavior: "smooth" }); }));
    $$("[data-delex]", $("#rPanel")).forEach((b) => (b.onclick = async () => { await api.del(`/api/library/${enc(id)}/excerpts/${enc(b.dataset.delex)}`); item.excerpts = item.excerpts.filter((x) => x.id !== b.dataset.delex); showExcerpts(); }));
  };
  $("#rEx").onclick = showExcerpts;

  // ---- ask about the whole text
  $("#rAsk").onclick = () => {
    panel("问 AI", `<p class="faint" style="margin-top:0">问任何关于这本书或这篇文章的问题。</p><textarea class="textarea" id="askQ" placeholder="例如：这一章的核心观点是什么？"></textarea>
      <div class="row" style="margin-top:10px"><button class="btn primary" id="askGo">${icon("send")}提问</button></div><div class="ai-out" id="askOut" style="margin-top:16px"></div>`);
    $("#askGo").onclick = async () => {
      const q = $("#askQ").value.trim();
      if (!q) return;
      $("#askOut").className = "ai-out loading"; $("#askOut").textContent = "AI 正在阅读…";
      try { const r = await api.post(`/api/library/${enc(id)}/ask`, { question: q }); $("#askOut").className = "ai-out"; $("#askOut").textContent = r.text; }
      catch (e) { $("#askOut").className = "ai-out"; $("#askOut").textContent = e.message; }
    };
  };

  // ---- turn the reading into knowledge cards (reviewed before saving)
  $("#rOrg").onclick = async () => {
    panel("整理成知识点", `<div class="ai-out loading">AI 正在通读全文，提炼要点和概念…</div>`);
    try {
      const r = await api.post(`/api/library/${enc(id)}/organize`);
      panel("整理成知识点", `<h3 style="font-size:15px;margin-bottom:6px">摘要</h3><p style="margin-top:0">${esc(r.summary)}</p>
        ${r.takeaways?.length ? `<ul>${r.takeaways.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
        <h3 style="font-size:15px;margin:16px 0 8px">建议存进知识库的概念</h3>
        ${r.concepts.map((c, i) => `<label class="concept"><input type="checkbox" checked data-ci="${i}"><span><b>${esc(c.name)}</b><p>${esc(c.explanation)}</p>
          <span class="cat">分类 <input value="${esc(c.category || "收件箱")}" data-cat="${i}" aria-label="分类"></span></span></label>`).join("")}
        <button class="btn primary" id="orgSave" style="margin-top:6px">${icon("brain")}存进知识库</button>`);
      $("#orgSave").onclick = async () => {
        const concepts = r.concepts.map((c, i) => ({ ...c, category: $(`[data-cat="${i}"]`).value.trim() || "收件箱" })).filter((_, i) => $(`[data-ci="${i}"]`).checked);
        const res = await api.post(`/api/library/${enc(id)}/save-knowledge`, { concepts, summary: r.summary, takeaways: r.takeaways });
        loadLinks(true);
        panel("整理好了", `<p>新增或补充了 ${res.created.length} 个知识点，摘要写进了读书笔记。</p>
          <ul class="recent">${res.created.map((p) => `<li><a href="${hrefFor(p)}"><span class="kicon">${icon("brain")}</span><span class="t"><b>${esc(stem(p))}</b><small>${esc(dirOf(p).split("/").slice(1).join(" / "))}</small></span></a></li>`).join("")}</ul>
          <a class="btn sm" href="${hrefFor(res.note)}">${icon("note")}打开读书笔记</a>`);
      };
    } catch (e) { panel("整理成知识点", `<p>${esc(e.message)}${/设置/.test(e.message) ? ` <a href="#/settings">去设置</a>` : ""}</p>`); }
  };

  // ---- side-by-side translation, paragraph by paragraph as you scroll
  if ($("#rBi")) {
    let on = false, cache = null, observer = null, queue = [], busy = false;
    const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return "p" + (h >>> 0).toString(36) + s.length; };
    const run = async () => {
      if (busy || !queue.length) return;
      busy = true;
      const batch = queue.splice(0, 8);
      const need = batch.filter((el) => !cache[hash(el.textContent)]);
      try {
        if (need.length) {
          const r = await aiCall("translate-batch", { paragraphs: need.map((el) => el.textContent.trim()) });
          const upd = {};
          need.forEach((el, i) => { if (r.items[i]) upd[hash(el.textContent)] = r.items[i]; });
          Object.assign(cache, upd);
          api.put(`/api/library/${enc(id)}/translations`, upd).catch(() => {});
        }
        batch.forEach((el) => { const tr = el.nextElementSibling; if (tr?.classList.contains("tr")) { tr.classList.remove("loading"); tr.textContent = cache[hash(el.textContent)] || "（没有译出来）"; } });
      } catch (e) {
        batch.forEach((el) => { const tr = el.nextElementSibling; if (tr?.classList.contains("tr")) tr.remove(); delete el.dataset.tr; });
        toast(e.message, 4000);
        toggle(false);
      }
      busy = false;
      run();
    };
    const toggle = async (state) => {
      on = state;
      $("#rBi").classList.toggle("on", on);
      if (!on) { observer?.disconnect(); $$(".tr", content).forEach((x) => x.remove()); $$("[data-tr]", content).forEach((x) => delete x.dataset.tr); return; }
      cache = cache || (await api.get(`/api/library/${enc(id)}/translations`).catch(() => ({})));
      observer = new IntersectionObserver((entries) => {
        for (const en of entries) {
          const el = en.target;
          if (!en.isIntersecting || el.dataset.tr || el.textContent.trim().length < 2) continue;
          el.dataset.tr = "1";
          const tr = document.createElement("div");
          tr.className = "tr loading";
          tr.textContent = cache[hash(el.textContent)] || "翻译中…";
          if (cache[hash(el.textContent)]) tr.classList.remove("loading");
          el.after(tr);
          if (!cache[hash(el.textContent)]) queue.push(el);
        }
        run();
      }, { root: scroll, rootMargin: "300px 0px" });
      $$(".reading p, .reading li, .reading h1, .reading h2, .reading h3, .reading blockquote", content).forEach((el) => observer.observe(el));
      toast("对照翻译已打开，滚动到哪里就翻译到哪里");
    };
    $("#rBi").onclick = () => toggle(!on);
  }
}

async function renderPdf(item, content, scroll) {
  content.innerHTML = `<div class="pdf-pages" id="pdfPages"><p class="faint">正在打开 PDF…</p></div>`;
  let lib;
  try { lib = await loadPdfJs(); } catch { $("#pdfPages").innerHTML = emptyState("PDF 阅读组件没有加载成功，检查 web/vendor/pdfjs 文件夹。"); return; }
  const pdf = await lib.getDocument(item.pdf).promise;
  const box = $("#pdfPages");
  box.innerHTML = "";
  const width = Math.min(scroll.clientWidth - 32, 900);
  const first = await pdf.getPage(1);
  const base = first.getViewport({ scale: 1 });
  const scale = width / base.width;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const div = document.createElement("div");
    div.className = "pdf-page";
    div.style.width = base.width * scale + "px";
    div.style.height = base.height * scale + "px";
    div.dataset.n = i;
    box.appendChild(div);
    pages.push(div);
  }
  const render = async (div) => {
    if (div.dataset.done) return;
    div.dataset.done = "1";
    const page = await pdf.getPage(+div.dataset.n);
    const vp = page.getViewport({ scale });
    const ratio = devicePixelRatio || 1;
    const canvas = document.createElement("canvas");
    canvas.width = vp.width * ratio; canvas.height = vp.height * ratio;
    canvas.style.width = vp.width + "px"; canvas.style.height = vp.height + "px";
    div.appendChild(canvas);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null }).promise;
    const tl = document.createElement("div");
    tl.className = "textLayer";
    div.style.setProperty("--scale-factor", scale);
    div.appendChild(tl);
    try { await new lib.TextLayer({ textContentSource: page.streamTextContent(), container: tl, viewport: vp }).render(); } catch { /* scanned page: no text */ }
  };
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && render(e.target)), { root: scroll, rootMargin: "800px 0px" });
  pages.forEach((p) => io.observe(p));
}
