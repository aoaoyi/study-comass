/* Study Compass — knowledge base: ask your own pages, split long documents, knowledge graph */
"use strict";

// ------------------------------------------------------------ ask the knowledge base
function citeHtml(md, sources) {
  const byN = Object.fromEntries(sources.map((s) => [s.n, s]));
  const html = marked.parse(md || "");
  return html.replace(/\[(\d{1,2})\]/g, (m, n) => (byN[n] ? `<a class="cite ${byN[n].kind}" data-n="${n}" tabindex="0">${n}</a>` : m));
}

function sourceList(sources) {
  return `<ol class="sources">${sources.map((s) => s.kind === "web"
    ? `<li id="src${s.n}"><span class="sn">${s.n}</span><div><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(s.title)}</b></a>
        <small class="faint">${esc(new URL(s.url).hostname)}</small><p>${esc(s.text.slice(0, 220))}…</p></div></li>`
    : `<li id="src${s.n}"><span class="sn">${s.n}</span><div><a href="${hrefFor(s.path)}"><b>${esc(s.title)}</b></a>
        ${s.heading && s.heading !== s.title ? `<small class="faint">${esc(s.heading)}</small>` : ""}<p>${esc(s.text.slice(0, 220))}${s.text.length > 220 ? "…" : ""}</p></div></li>`).join("")}</ol>`;
}

async function askKnowledge(question, out, { web = false } = {}) {
  out.hidden = false;
  out.innerHTML = `<div class="kb-answer"><p class="muted">${web ? tr("正在查你的知识库，并上网搜索…", "Searching your knowledge base and the web…") : tr("正在查你的知识库…", "Searching your knowledge base…")}</p></div>`;
  let r;
  try { r = await api.post("/api/kb/ask?roots=knowledge,notes", { question, web }); }
  catch (e) { out.innerHTML = `<div class="kb-answer"><p>${esc(e.message)}</p></div>`; return; }
  if (r.empty) {
    out.innerHTML = `<div class="kb-answer"><p>${tr("你的知识库和笔记里还没有和这个问题相关的内容。", "Nothing in your knowledge base or notes matches this question yet.")}</p>
      ${r.web_error ? `<p class="faint">${esc(r.web_error)}</p>` : ""}
      <div class="row"><button class="btn" id="kbGen">${icon("sparkle")}${tr("让 AI 写一页新知识", "Ask AI to write a new page")}</button>
      ${web ? "" : `<button class="btn ghost" id="kbWeb">${icon("globe")}${tr("上网找找", "Search the web")}</button>`}</div></div>`;
    hydrateIcons(out);
    $("#kbGen", out).onclick = () => generateKnowledge(question, { web });
    if ($("#kbWeb", out)) $("#kbWeb", out).onclick = () => askKnowledge(question, out, { web: true });
    return;
  }
  const body = r.answer
    ? `<div class="prose kb-prose">${citeHtml(r.answer, r.sources)}</div>`
    : `<p class="muted">${esc(r.ai_error || "")} ${tr("下面是在你的资料里找到的相关段落：", "Here are the matching passages from your notes:")}</p>`;
  out.innerHTML = `<div class="kb-answer">
      ${body}
      ${r.web_error ? `<p class="faint" style="font-size:13px">${esc(r.web_error)}</p>` : ""}
      <h3>${tr("出处", "Sources")}</h3>${sourceList(r.sources)}
      ${r.answer ? `<div class="row" style="margin-top:12px"><button class="btn sm" id="kbSave">${icon("download")}${tr("存成知识点", "Save as a page")}</button></div>` : ""}
    </div>`;
  hydrateIcons(out);
  $$(".cite", out).forEach((c) => {
    const go = () => { const li = $(`#src${c.dataset.n}`, out); li.scrollIntoView({ block: "nearest", behavior: "smooth" }); li.classList.add("flash"); setTimeout(() => li.classList.remove("flash"), 1200); };
    c.onclick = go; c.onkeydown = (e) => { if (e.key === "Enter") go(); };
    const s = r.sources.find((x) => String(x.n) === c.dataset.n);
    if (s) c.title = s.kind === "web" ? s.title : s.title + (s.heading ? ` › ${s.heading}` : "");
  });
  if ($("#kbSave", out)) $("#kbSave", out).onclick = async () => {
    const dir = await pickFolder(tr("存到知识库的哪个分类？", "Save to which category?"), ["knowledge"], "knowledge");
    if (!dir) return;
    const refs = r.sources.map((s) => s.kind === "web" ? `${s.n}. [${s.title}](${s.url})` : `${s.n}. [[${s.title}]]${s.heading && s.heading !== s.title ? ` · ${s.heading}` : ""}`).join("\n");
    let path = `${dir}/${safeName(question.slice(0, 40))}.md`;
    if (await fs.exists(path)) path = `${dir}/${safeName(question.slice(0, 40))} ${hhmm().replace(":", "")}.md`;
    await fs.write(path, `# ${question}\n\n${r.answer.trim()}\n\n## ${tr("出处", "Sources")}\n\n${refs}\n`);
    await loadLinks(true);
    location.hash = `#/knowledge/${enc(path)}`;
  };
}

async function generateKnowledge(topic, { web = false, button = null } = {}) {
  const dir = await pickFolder(tr("存到知识库的哪个分类？", "Save to which category?"), ["knowledge"], "knowledge");
  if (!dir) return;
  const label = button?.innerHTML;
  if (button) { button.disabled = true; button.textContent = web ? tr("正在搜索并写…", "Searching and writing…") : tr("正在写…", "Writing…"); }
  try {
    const r = await aiCall("generate", { topic, web });
    const title = (r.text.match(/^#\s+(.+)$/m) || [, topic])[1].trim();
    let path = `${dir}/${safeName(title)}.md`;
    if (await fs.exists(path)) path = `${dir}/${safeName(title)} ${hhmm().replace(":", "")}.md`;
    const note = web ? tr("\n\n---\n\n由 AI 参考网上资料生成，引用请核对原文。\n", "\n\n---\n\nWritten by AI from web sources. Check the originals before citing.\n")
      : tr("\n\n---\n\n由 AI 生成，可以随意修改。\n", "\n\n---\n\nWritten by AI. Feel free to edit.\n");
    await fs.write(path, r.text.trim() + note);
    await loadLinks(true);
    location.hash = `#/knowledge/${enc(path)}`;
  } catch (e) {
    toast(e.message, 4500);
    if (button) { button.disabled = false; button.innerHTML = label; }
  }
}

// ------------------------------------------------------------ split a long document into pages
async function splitDialog({ markdown, title, dir, original = null, source = "" }) {
  let plan;
  try { plan = await api.post("/api/kb/split", { markdown, title }); } catch (e) { toast(e.message); return null; }
  return new Promise((resolve) => {
    let done = false;
    const dlg = openDialog({
      title: tr("拆分成多页", "Split into pages"), wide: true,
      body: `<div id="spBody"></div>`,
      foot: `<button class="btn ghost" data-close>${tr("取消", "Cancel")}</button><button class="btn primary" id="spOk">${tr("拆分", "Split")}</button>`,
    });
    const draw = () => {
      const how = { headings: tr("按文档里的标题拆分", "Split at the document's headings"), size: tr("文档没有标题，按长度平均拆分", "No headings found, so it's split by length"), ai: tr("按 AI 建议的小节拆分", "Split where AI suggested"), none: "" }[plan.method];
      $("#spBody", dlg).innerHTML = plan.parts.length
        ? `<p class="muted" style="margin-top:0">${how}。${tr(`会在「${esc(plan.title)}」文件夹里建一页目录和 ${plan.parts.length} 页内容，页与页之间互相链接，也会出现在知识图谱里。`, `A folder “${esc(plan.title)}” will hold a contents page and ${plan.parts.length} pages, linked to each other and shown in the knowledge graph.`)}</p>
           <ol class="split-list">${plan.parts.map((p, i) => `<li><input class="input" data-i="${i}" value="${esc(p.title)}" aria-label="${tr("小节标题", "Section title")}"><small class="faint">${p.markdown.length.toLocaleString()} ${tr("字", "chars")}</small></li>`).join("")}</ol>`
        : `<p>${tr("这篇文档没有找到可以拆分的章节。", "No sections were found to split this document.")}</p>`;
      $("#spBody", dlg).insertAdjacentHTML("beforeend", `<div class="row" style="margin-top:12px">
          <button class="btn sm" id="spAi">${icon("sparkle")}${tr("让 AI 按内容重新分", "Let AI choose the sections")}</button>
          ${original ? `<label class="check"><input type="checkbox" id="spKeep" checked> ${tr("保留一份完整原文", "Keep the full original")}</label>` : ""}</div>`);
      hydrateIcons(dlg);
      $$("[data-i]", dlg).forEach((inp) => (inp.oninput = () => (plan.parts[+inp.dataset.i].title = inp.value)));
      $("#spOk", dlg).disabled = plan.parts.length < 2;
      $("#spAi", dlg).onclick = async (e) => {
        e.target.disabled = true; e.target.textContent = tr("AI 正在读…", "AI is reading…");
        try { plan = await api.post("/api/kb/split-ai", { markdown, title }); } catch (err) { toast(err.message, 4500); }
        draw();
      };
    };
    draw();
    $("#spOk", dlg).onclick = async () => {
      try {
        const r = await api.post("/api/kb/split-save", { dir, title: plan.title, intro: plan.intro, parts: plan.parts, original, source, keep_original: $("#spKeep", dlg)?.checked ?? true });
        done = true; dlg.close(); await loadLinks(true); resolve(r);
      } catch (e) { toast(e.message); }
    };
    dlg.addEventListener("close", () => { if (!done) resolve(null); }, { once: true });
  });
}

// ------------------------------------------------------------ knowledge graph
const GRAPH_COLORS = ["#4e6e58", "#b5734a", "#5b7aa6", "#9a6b9e", "#b39548", "#5f9690", "#a85c5c", "#6c6f9c"];

async function pageGraph() {
  setMain(`<div class="page-head"><div><h1>${tr("知识图谱", "Knowledge graph")}</h1>
      <div class="sub">${tr("每个点是一页知识，线是它们之间的关系。拖动画布移动，滚轮或双指缩放，点一个点查看它。", "Each dot is a page; lines are how they connect. Drag to move, scroll or pinch to zoom, tap a dot to see it.")}</div></div>
      <div class="row"><a class="btn ghost" href="#/knowledge">${icon("back")}${tr("知识库", "Knowledge")}</a>
      <button class="btn primary" id="gRelate">${icon("sparkle")}${tr("让 AI 整理关系", "Let AI find relations")}</button></div></div>
    <div class="graph-wrap card">
      <div class="graph-tools">
        <input class="input sm" id="gFind" placeholder="${tr("找一页", "Find a page")}" style="width:180px">
        <label class="check"><input type="checkbox" data-k="link" checked> <i class="lg link"></i>${tr("我的链接", "My links")}</label>
        <label class="check"><input type="checkbox" data-k="ai" checked> <i class="lg ai"></i>${tr("AI 整理的关系", "AI relations")}</label>
        <label class="check"><input type="checkbox" data-k="similar" checked> <i class="lg similar"></i>${tr("内容相近", "Similar content")}</label>
        <label class="check"><input type="checkbox" id="gNotes"> ${tr("包括笔记", "Include notes")}</label>
        <button class="btn ghost sm" id="gFit" style="margin-left:auto">${tr("适应窗口", "Fit to view")}</button>
      </div>
      <svg id="graph" role="img" aria-label="${tr("知识图谱", "Knowledge graph")}"></svg>
      <aside class="graph-side" id="gSide" hidden></aside>
      <div class="graph-legend" id="gLegend"></div>
    </div>
    <div id="gConcepts"></div>`);
  const svg = $("#graph");
  let data, sim, show = { link: true, ai: true, similar: true };
  const load = async () => {
    const roots = $("#gNotes").checked ? "knowledge,notes" : "knowledge";
    data = await api.get(`/api/kb/graph?roots=${roots}`);
    draw();
  };
  $("#gRelate").onclick = async (e) => {
    const b = e.currentTarget, label = b.innerHTML;
    b.disabled = true; b.textContent = tr("AI 正在读你的知识库…", "AI is reading your knowledge base…");
    try {
      const r = await api.post("/api/kb/relate?roots=knowledge", {});
      toast(tr(`找到 ${r.relations} 条关系、${r.concepts} 个核心概念`, `Found ${r.relations} relations and ${r.concepts} key ideas`));
      await load();
    } catch (err) { toast(err.message, 4500); }
    b.disabled = false; b.innerHTML = label;
  };
  $$(".graph-tools [data-k]").forEach((c) => (c.onchange = () => { show[c.dataset.k] = c.checked; draw(); }));
  $("#gNotes").onchange = load;

  function draw() {
    if (sim) sim.stop();
    const W = svg.clientWidth || 900, H = svg.clientHeight || 560;
    const groups = [...new Set(data.nodes.map((n) => n.group || ""))];
    const color = (g) => GRAPH_COLORS[groups.indexOf(g) % GRAPH_COLORS.length];
    $("#gLegend").innerHTML = groups.map((g) => `<span><i style="background:${color(g)}"></i>${esc(g || tr("未分类", "Uncategorized"))}</span>`).join("");
    if (!data.nodes.length) {
      svg.innerHTML = "";
      $("#gLegend").innerHTML = `<span class="faint">${tr("知识库还是空的。", "Your knowledge base is empty.")}</span>`;
      return;
    }
    const nodes = data.nodes.map((n, i) => ({ ...n, x: W / 2 + Math.cos(i * 2.4) * (60 + i * 6), y: H / 2 + Math.sin(i * 2.4) * (60 + i * 6), vx: 0, vy: 0 }));
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
    const edges = data.edges.filter((e) => show[e.kind] && byId[e.source] && byId[e.target]).map((e) => ({ ...e, s: byId[e.source], t: byId[e.target] }));
    const r = (n) => 7 + Math.min(10, Math.sqrt(n.degree) * 2.6);
    let view = { x: 0, y: 0, k: 1 };
    svg.innerHTML = `<defs><marker id="arr" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--accent)"/></marker></defs>
      <g id="gv"><g class="edges">${edges.map((e, i) => `<line class="e ${e.kind}" data-i="${i}" ${e.kind === "ai" ? 'marker-end="url(#arr)"' : ""}/>${e.label ? `<text class="el" data-i="${i}">${esc(e.label)}</text>` : ""}`).join("")}</g>
      <g class="nodes">${nodes.map((n, i) => `<g class="n" data-i="${i}" tabindex="0"><circle r="${r(n)}" fill="${color(n.group)}"/>${n.public ? `<circle class="pub" r="${r(n) + 3.5}"/>` : ""}<text dy="${r(n) + 13}">${esc(n.title.length > 18 ? n.title.slice(0, 17) + "…" : n.title)}</text></g>`).join("")}</g></g>`;
    const gv = $("#gv", svg), lines = $$("line.e", svg), labels = $$("text.el", svg), gs = $$("g.n", svg);
    // zooming spreads the dots apart; dots and labels keep their size
    const X = (n) => n.x * view.k + view.x, Y = (n) => n.y * view.k + view.y;
    const place = () => {
      edges.forEach((e, i) => {
        const sx = X(e.s), sy = Y(e.s), tx = X(e.t), ty = Y(e.t);
        const dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) || 1, rt = r(e.t) + 2;
        const l = lines[i];
        l.setAttribute("x1", sx); l.setAttribute("y1", sy);
        l.setAttribute("x2", tx - (e.kind === "ai" ? dx / d * rt : 0)); l.setAttribute("y2", ty - (e.kind === "ai" ? dy / d * rt : 0));
      });
      labels.forEach((t) => { const e = edges[t.dataset.i]; t.setAttribute("x", (X(e.s) + X(e.t)) / 2); t.setAttribute("y", (Y(e.s) + Y(e.t)) / 2 - 3); });
      gs.forEach((g, i) => g.setAttribute("transform", `translate(${X(nodes[i])},${Y(nodes[i])})`));
    };
    const applyView = place;
    // a small force layout: nodes repel, edges pull, everything drifts to the middle
    let alpha = 1, raf = 0, dragging = null;
    const step = () => {
      const k = Math.sqrt((W * H) / Math.max(nodes.length, 1)) * 0.55;
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j]; let dx = a.x - b.x, dy = a.y - b.y; const d2 = dx * dx + dy * dy || 0.01;
        if (d2 > 160000) continue;
        const f = (k * k) / d2 * 0.06 * alpha; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
      }
      edges.forEach((e) => {
        const dx = e.t.x - e.s.x, dy = e.t.y - e.s.y, d = Math.hypot(dx, dy) || 1;
        const want = e.kind === "similar" ? k * 1.1 : k * 0.8, f = (d - want) / d * 0.05 * alpha * (e.kind === "similar" ? 0.5 : 1);
        e.s.vx += dx * f; e.s.vy += dy * f; e.t.vx -= dx * f; e.t.vy -= dy * f;
      });
      nodes.forEach((n) => {
        n.vx += (W / 2 - n.x) * 0.004 * alpha; n.vy += (H / 2 - n.y) * 0.004 * alpha;
        if (n === dragging) { n.vx = n.vy = 0; return; }
        n.x += (n.vx *= 0.6); n.y += (n.vy *= 0.6);
      });
      alpha *= 0.985;
    };
    let fitted = false;
    const fit = () => {
      const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
      const x0 = Math.min(...xs) - 90, x1 = Math.max(...xs) + 90, y0 = Math.min(...ys) - 40, y1 = Math.max(...ys) + 50;
      const k = Math.min(1.6, Math.max(0.2, Math.min(W / (x1 - x0), H / (y1 - y0))));
      view = { k, x: (W - (x0 + x1) * k) / 2, y: (H - (y0 + y1) * k) / 2 };
      applyView();
    };
    const tick = () => {
      step(); place();
      if (!fitted && alpha < 0.12 && !dragging) { fitted = true; fit(); }
      if (alpha > 0.02) raf = requestAnimationFrame(tick);
    };
    sim = { stop: () => cancelAnimationFrame(raf), heat: () => { alpha = Math.max(alpha, 0.35); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { while (alpha > 0.02) step(); place(); fitted = true; setTimeout(fit); }
    else { for (let i = 0; i < 60; i++) step(); place(); raf = requestAnimationFrame(tick); }
    applyView();

    // highlight a node and its neighbours; show its details on the side
    const focus = (i) => {
      const n = nodes[i];
      const near = new Set([n.id]);
      edges.forEach((e) => { if (e.s === n) near.add(e.t.id); if (e.t === n) near.add(e.s.id); });
      svg.classList.toggle("focused", i != null);
      gs.forEach((g, j) => g.classList.toggle("on", near.has(nodes[j].id)));
      lines.forEach((l, j) => l.classList.toggle("on", edges[j].s === n || edges[j].t === n));
      labels.forEach((t) => t.classList.toggle("on", edges[t.dataset.i].s === n || edges[t.dataset.i].t === n));
      const rel = edges.filter((e) => e.s === n || e.t === n);
      const side = $("#gSide");
      side.hidden = false;
      const kindName = { link: tr("链接", "Link"), ai: "AI", similar: tr("内容相近", "Similar") };
      side.innerHTML = `<button class="icon-btn close" aria-label="${tr("关闭", "Close")}">${icon("x")}</button>
        <h3>${esc(n.title)}</h3><small class="faint">${esc(n.group || tr("未分类", "Uncategorized"))}${n.public ? " · " + tr("公开", "Public") : ""}</small>
        <a class="btn sm primary" style="margin:12px 0" href="${hrefFor(n.id)}">${icon("open")}${tr("打开", "Open")}</a>
        ${rel.length ? `<ul class="rel">${rel.map((e) => { const o = e.s === n ? e.t : e.s; const dir = e.kind === "ai" ? (e.s === n ? "→" : "←") : "·";
          return `<li><span class="tagk ${e.kind}">${e.label ? esc(e.label) : kindName[e.kind]}</span> ${dir} <a href="#" data-go="${nodes.indexOf(o)}">${esc(o.title)}</a></li>`; }).join("")}</ul>`
          : `<p class="faint">${tr("还没有和其他页面连起来。", "Not connected to other pages yet.")}</p>`}`;
      hydrateIcons(side);
      $(".close", side).onclick = () => { side.hidden = true; svg.classList.remove("focused"); gs.forEach((g) => g.classList.remove("on")); lines.forEach((l) => l.classList.remove("on")); labels.forEach((t) => t.classList.remove("on")); };
      $$("[data-go]", side).forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); center(+a.dataset.go); focus(+a.dataset.go); }));
    };
    const center = (i) => { view.x = W / 2 - nodes[i].x * view.k; view.y = H / 2 - nodes[i].y * view.k; applyView(); };

    // pointer: drag a node, pan the canvas, click to focus
    const pt = (ev) => { const b = svg.getBoundingClientRect(); return { x: (ev.clientX - b.left - view.x) / view.k, y: (ev.clientY - b.top - view.y) / view.k }; };
    let pan = null, moved = false, downOn = null;
    const touches = new Map();
    let pinch = null;
    svg.onpointerdown = (ev) => {
      touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (touches.size === 2) {
        // two fingers: pinch to zoom
        const [a, b] = [...touches.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: view.k };
        dragging = null; pan = null; moved = true;
        return;
      }
      const g = ev.target.closest("g.n");
      moved = false; downOn = g ? +g.dataset.i : null;
      svg.setPointerCapture(ev.pointerId);
      if (g) { dragging = nodes[+g.dataset.i]; sim.heat(); }
      else pan = { x: ev.clientX - view.x, y: ev.clientY - view.y };
    };
    svg.onpointermove = (ev) => {
      if (touches.has(ev.pointerId)) touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pinch && touches.size === 2) {
        const [a, b] = [...touches.values()];
        const bx = svg.getBoundingClientRect(), mx = (a.x + b.x) / 2 - bx.left, my = (a.y + b.y) / 2 - bx.top;
        const k = Math.min(4, Math.max(0.2, pinch.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
        view.x = mx - (mx - view.x) * (k / view.k); view.y = my - (my - view.y) * (k / view.k); view.k = k; applyView();
        return;
      }
      if (dragging) { const p = pt(ev); if (Math.abs(p.x - dragging.x) + Math.abs(p.y - dragging.y) > 2 / view.k) moved = true; dragging.x = p.x; dragging.y = p.y; place(); }
      else if (pan) { view.x = ev.clientX - pan.x; view.y = ev.clientY - pan.y; moved = true; applyView(); }
    };
    svg.onpointercancel = (ev) => { touches.delete(ev.pointerId); if (touches.size < 2) pinch = null; dragging = null; pan = null; };
    svg.onpointerup = (ev) => {
      touches.delete(ev.pointerId);
      if (pinch) { if (touches.size < 2) pinch = null; dragging = null; pan = null; return; }
      if (downOn != null && !moved) focus(downOn);
      dragging = null; pan = null;
    };
    svg.onwheel = (ev) => {
      ev.preventDefault();
      const b = svg.getBoundingClientRect(), mx = ev.clientX - b.left, my = ev.clientY - b.top;
      const k = Math.min(4, Math.max(0.2, view.k * (ev.deltaY < 0 ? 1.12 : 0.89)));
      view.x = mx - (mx - view.x) * (k / view.k); view.y = my - (my - view.y) * (k / view.k); view.k = k; applyView();
    };
    $("#gFit").onclick = fit;
    gs.forEach((g) => (g.onkeydown = (ev) => { if (ev.key === "Enter") focus(+g.dataset.i); }));
    $("#gFind").oninput = () => {
      const q = $("#gFind").value.trim().toLowerCase();
      if (!q) return;
      const i = nodes.findIndex((n) => n.title.toLowerCase().includes(q));
      if (i >= 0) { center(i); focus(i); }
    };
    const cs = data.concepts || [];
    $("#gConcepts").innerHTML = cs.length ? `<section class="card" style="margin-top:14px"><h2>${tr("核心概念", "Key ideas")}</h2><div class="concepts">${cs.map((c) =>
      `<div><b>${esc(c.name)}</b><div class="chips">${c.pages.filter((p) => byId[p]).map((p) => `<a class="chip" href="#" data-p="${esc(p)}">${esc(byId[p].title)}</a>`).join("")}</div></div>`).join("")}</div></section>` : "";
    $$("#gConcepts [data-p]").forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); const i = nodes.findIndex((n) => n.id === a.dataset.p); center(i); focus(i); }));
  }
  await load();
  window.addEventListener("hashchange", () => sim && sim.stop(), { once: true });
}
