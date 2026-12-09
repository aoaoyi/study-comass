/* Study Compass — knowledge base and notes: folders, pages, AI-written pages, importing files */
"use strict";

const SECTION = {
  knowledge: { title: "知识库", newLabel: "新知识点", empty: "还没有知识点", icon: "brain" },
  notes: { title: "笔记", newLabel: "新笔记", empty: "还没有笔记", icon: "note" },
};

function treePane(root, nodes, activePath) {
  const collapsed = new Set(JSON.parse(localStorage.getItem("sc.collapsed") || "[]"));
  const render = (list) => list.filter((n) => n.name !== "assets").map((n) => n.type === "dir"
    ? `<div class="group ${collapsed.has(n.path) ? "collapsed" : ""}" data-path="${esc(n.path)}">
        <div class="group-label" tabindex="0" data-menu="${esc(n.path)}" data-dir="1">${icon("chev", "chev")}<span class="t">${esc(n.name)}</span>${n.public ? `<span class="pubmark" title="公开">${icon("globe")}</span>` : ""}
          <span class="acts"><button class="icon-btn" data-add="${esc(n.path)}" title="在这里新建" aria-label="在这里新建">${icon("plus")}</button><button class="icon-btn" data-more="${esc(n.path)}" data-dir="1" aria-label="文件夹操作">${icon("more")}</button></span></div>
        <div class="children">${render(n.children) || `<div class="faint" style="padding:4px 10px;font-size:12.5px">空文件夹</div>`}</div></div>`
    : `<a class="list-item ${n.path === activePath ? "active" : ""}" data-menu="${esc(n.path)}" data-name="${esc(n.name.toLowerCase())}" href="#/${root}/${enc(n.path)}">${esc(stem(n.path))}${n.public ? `<span class="pubmark" title="公开">${icon("globe")}</span>` : ""}</a>`).join("");
  return render(nodes);
}

async function pageSection(root, path) {
  const S = SECTION[root];
  if (path === "new") { const p = await createPage(root, root); if (p) location.replace(`#/${root}/${enc(p)}`); else location.replace(`#/${root}`); return; }
  const nodes = await api.get(`/api/tree?root=${root}`);
  setMain(`<div class="split ${path ? "has-doc" : ""}">
    <aside class="pane" aria-label="${S.title}目录">
      <div class="pane-head"><h1>${S.title}</h1><span class="row">
        <button class="icon-btn" id="newFolder" title="新建文件夹" aria-label="新建文件夹">${icon("folderplus")}</button>
        <button class="icon-btn" id="newPage" title="${S.newLabel}" aria-label="${S.newLabel}">${icon("plus")}</button></span></div>
      <input class="search-mini" id="filter" placeholder="筛选" aria-label="筛选">
      <div id="tree">${treePane(root, nodes, path) || `<div class="faint" style="padding:8px">${S.empty}</div>`}</div>
    </aside>
    <div id="content"></div>
  </div>`);
  const refresh = () => router();

  $("#newPage").onclick = async () => { const p = await createPage(root, root); if (p) location.hash = `#/${root}/${enc(p)}`; };
  $("#newFolder").onclick = async () => { const n = await promptDialog("新建文件夹", `在${S.title}里新建`); if (n) { await fs.mkdir(`${root}/${safeName(n)}`); refresh(); } };
  $$("[data-add]").forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); const p = await createPage(root, b.dataset.add); if (p) location.hash = `#/${root}/${enc(p)}`; }));
  const menuFor = (p, isDir) => fileActions(p, { isDir, archive: root === "notes" && !isDir, roots: [root, root === "notes" ? "knowledge" : "notes"],
    onChange: (np) => { if (!isDir && p === path) location.hash = np ? hrefFor(np) : `#/${root}`; else refresh(); } });
  $$("[data-more]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); showMenu(b, menuFor(b.dataset.more, !!b.dataset.dir)); }));
  $$("[data-menu]").forEach((el) => el.addEventListener("contextmenu", (e) => { e.preventDefault(); showMenu(el, menuFor(el.dataset.menu, !!el.dataset.dir), { x: e.clientX, y: e.clientY }); }));
  $$(".group-label").forEach((l) => {
    const toggle = (e) => {
      if (e.target.closest("button")) return;
      const g = l.parentElement, set = new Set(JSON.parse(localStorage.getItem("sc.collapsed") || "[]"));
      g.classList.toggle("collapsed");
      g.classList.contains("collapsed") ? set.add(g.dataset.path) : set.delete(g.dataset.path);
      localStorage.setItem("sc.collapsed", JSON.stringify([...set]));
    };
    l.onclick = toggle;
    l.onkeydown = (e) => { if (e.key === "Enter") toggle(e); };
  });
  $("#filter").oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    $$("#tree .list-item").forEach((a) => (a.style.display = !q || a.dataset.name.includes(q) ? "" : "none"));
    if (q) $$("#tree .group").forEach((g) => g.classList.remove("collapsed"));
  };

  if (path) {
    return openEditor($("#content"), path, { backHref: `#/${root}`, backLabel: S.title, archive: root === "notes", ai: root === "knowledge", roots: [root, root === "notes" ? "knowledge" : "notes"] });
  }
  return root === "knowledge" ? knowledgeHome(nodes) : notesHome(nodes);
}

async function createPage(root, dir) {
  const label = root === "knowledge" ? "知识点名称" : "笔记标题";
  const name = await promptDialog(root === "knowledge" ? "新知识点" : "新笔记", label, root === "notes" ? tr(`${md(todayStr())}的笔记`, `Note ${md(todayStr())}`) : "", "创建");
  if (!name) return null;
  let path = `${dir}/${safeName(name)}.md`;
  if (await fs.exists(path)) path = `${dir}/${safeName(name)} ${hhmm().replace(":", "")}.md`;
  await fs.write(path, `# ${name}\n\n`);
  await loadLinks(true);
  return path;
}

async function knowledgeHome(nodes) {
  const cats = nodes.filter((n) => n.type === "dir" && n.name !== "assets");
  const loose = nodes.filter((n) => n.type === "file");
  const chips = (list) => `<div class="chips">${list.map((f) => `<a class="chip" href="#/knowledge/${enc(f.path)}">${esc(stem(f.path))}</a>`).join("")}</div>`;
  $("#content").innerHTML = `
    <section class="ask-card">
      <div class="seg" role="tablist">
        <button role="tab" data-mode="ask" class="on">${icon("search")}问我的知识库</button>
        <button role="tab" data-mode="gen">${icon("sparkle")}写一页新知识</button>
      </div>
      <p class="muted" id="askHint">从你的知识库和笔记里找到相关段落，再让 AI 根据它们回答，并标出出处。</p>
      <div class="row"><input class="input" id="askTopic" placeholder="例如：过拟合怎么判断？RAG 有哪几种检索方式？" style="flex:1"><button class="btn primary" id="askGo">${icon("send")}提问</button></div>
      <label class="check web-toggle"><input type="checkbox" id="askWeb"> ${icon("globe")}同时上网搜索</label>
      <div id="askOut" hidden></div>
    </section>
    <div class="row" style="margin:6px 0 22px"><button class="btn sm" id="importBtn">${icon("upload")}导入文件</button><a class="btn sm" href="#/graph">${icon("graph")}知识图谱</a><span class="faint" style="font-size:13px">把 Word、PDF、EPUB、TXT、网页等文件变成知识点</span></div>
    ${cats.map((c) => `<section class="shelf"><h2>${icon("folder")}${esc(c.name)} <span class="faint" style="font-family:var(--font-ui);font-size:13px;font-weight:400">${flatFiles(c.children).length}</span></h2>
      ${flatFiles(c.children).length ? chips(flatFiles(c.children)) : `<span class="faint">还是空的</span>`}</section>`).join("")}
    ${loose.length ? `<section class="shelf"><h2>未分类</h2>${chips(loose)}</section>` : ""}
    ${!cats.length && !loose.length ? emptyState("知识库还是空的。试试上面的 AI 生成，或者点左上角的加号新建。") : ""}`;
  hydrateIcons($("#content"));
  let mode = "ask";
  const HINT = {
    ask: ["从你的知识库和笔记里找到相关段落，再让 AI 根据它们回答，并标出出处。", "例如：过拟合怎么判断？RAG 有哪几种检索方式？", "提问", "send"],
    gen: ["输入一个关键词或问题，AI 会为你写一页知识文档，存进知识库。之后你可以修改，也可以继续追问。", "例如：贝叶斯定理、注意力机制、怎么写文献综述", "生成", "sparkle"],
  };
  const setMode = (m) => {
    mode = m;
    $$(".seg [data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === m));
    $("#askHint").textContent = HINT[m][0];
    $("#askTopic").placeholder = HINT[m][1];
    $("#askGo").innerHTML = `${icon(HINT[m][3])}${HINT[m][2]}`;
    if (m === "gen") $("#askOut").hidden = true;
  };
  $$(".seg [data-mode]").forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
  const go = () => {
    const q = $("#askTopic").value.trim();
    if (!q) return $("#askTopic").focus();
    const web = $("#askWeb").checked;
    if (mode === "ask") askKnowledge(q, $("#askOut"), { web });
    else generateKnowledge(q, { web, button: $("#askGo") });
  };
  $("#askGo").onclick = go;
  $("#askTopic").onkeydown = (e) => { if (e.key === "Enter") go(); };
  $("#importBtn").onclick = () => importToKnowledge();
}

async function notesHome(nodes) {
  const files = flatFiles(nodes).sort((a, b) => b.mtime - a.mtime);
  $("#content").innerHTML = `
    <div class="page-head"><div><h1>笔记</h1><div class="sub">课堂笔记、想法、草图都可以放在这里。整理好的笔记可以归档到知识库。</div></div>
      <a class="btn primary" href="#/notes/new">${icon("pen")}写笔记</a></div>
    ${files.length ? `<div class="card"><ul class="recent">${files.slice(0, 20).map((f) => `<li><a href="#/notes/${enc(f.path)}"><span class="kicon" style="--tint:var(--t2)">${icon("note")}</span>
      <span class="t"><b>${esc(stem(f.path))}</b><small>${esc(dirOf(f.path).split("/").slice(1).join(" / ") || "笔记")}</small></span><time>${ago(f.mtime)}</time></a></li>`).join("")}</ul></div>`
      : emptyState("还没有笔记。写下今天学到的一件事吧。")}`;
  hydrateIcons($("#content"));
}

// ------------------------------------------------------------ import files into the knowledge base
let pdfjsLib = null;
async function loadPdfJs() {
  if (!pdfjsLib) {
    pdfjsLib = await import("/vendor/pdfjs/pdf.min.mjs");
    pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
  }
  return pdfjsLib;
}
async function pdfToMarkdown(buf, title) {
  const lib = await loadPdfJs();
  const pdf = await lib.getDocument({ data: buf }).promise;
  const out = [`# ${title}`, ""];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    let line = "", lastY = null;
    const lines = [];
    for (const it of tc.items) {
      const y = Math.round(it.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ""; }
      line += it.str;
      lastY = y;
    }
    lines.push(line);
    // join wrapped lines into paragraphs
    let para = "";
    for (const l of lines.map((x) => x.trim())) {
      if (!l) { if (para) { out.push(para, ""); para = ""; } continue; }
      para += (para && /[A-Za-z0-9,]$/.test(para) ? " " : "") + l;
      if (/[。！？.!?：:]$/.test(l)) { out.push(para, ""); para = ""; }
    }
    if (para) out.push(para, "");
  }
  return out.join("\n");
}

async function importToKnowledge(dir = null) {
  dir = dir || (await pickFolder("导入到知识库的哪个分类？", ["knowledge"], "knowledge"));
  if (!dir) return;
  const dlg = openDialog({
    title: "导入文件到知识库",
    body: `<label class="dropzone" id="dz">${icon("upload")}<div>把文件拖到这里，或点击选择</div>
      <div class="formats">Word（.docx）、PDF、EPUB、TXT、Markdown、网页（.html）</div><input type="file" id="dzFile" multiple hidden accept=".docx,.pdf,.epub,.txt,.md,.markdown,.html,.htm"></label>
      <label class="check" style="margin-top:10px"><input type="checkbox" id="dzSplit" checked> 长文档按章节自动拆成多页</label>
      <ul class="recent" id="dzList" style="margin-top:12px"></ul>`,
    foot: `<button class="btn ghost" data-close>完成</button>`,
  });
  hydrateIcons(dlg);
  const handle = async (files) => {
    for (const f of files) {
      const li = document.createElement("li");
      li.innerHTML = `<a><span class="kicon">${icon("file")}</span><span class="t"><b>${esc(f.name)}</b><small>正在导入…</small></span></a>`;
      $("#dzList").appendChild(li);
      try {
        const title = f.name.replace(/\.[^.]+$/, "");
        let mdText;
        if (/\.pdf$/i.test(f.name)) mdText = await pdfToMarkdown(await f.arrayBuffer(), title);
        else {
          const r = await api.postBin(`/api/convert?name=${enc(f.name)}`, f);
          mdText = r.markdown ?? `# ${r.title || title}\n\n` + htmlToMd(r.html);
        }
        let path = null;
        if ($("#dzSplit").checked && mdText.length > 6000) {
          const plan = await api.post("/api/kb/split", { markdown: mdText, title });
          if (plan.parts.length >= 2) {
            const r = await api.post("/api/kb/split-save", { dir, title: plan.title || title, intro: plan.intro, parts: plan.parts, source: f.name });
            path = r.overview;
            $("small", li).innerHTML = `${tr(`已拆成 ${r.parts} 页`, `Split into ${r.parts} pages`)} <a href="${hrefFor(path)}">${tr("打开目录", "Open contents")}</a>`;
          }
        }
        if (!path) {
          path = `${dir}/${safeName(title)}.md`;
          if (await fs.exists(path)) path = `${dir}/${safeName(title)} ${hhmm().replace(":", "")}.md`;
          await fs.write(path, mdText);
          $("small", li).innerHTML = `已存为知识点 <a href="${hrefFor(path)}">打开</a>`;
        }
        $("a[href]", li)?.addEventListener("click", () => dlg.close());
      } catch (e) { $("small", li).textContent = e.message; }
    }
    loadLinks(true);
    if (location.hash.startsWith("#/knowledge")) router();
  };
  const dz = $("#dz");
  $("#dzFile").onchange = (e) => handle([...e.target.files]);
  dz.ondragover = (e) => { e.preventDefault(); dz.classList.add("over"); };
  dz.ondragleave = () => dz.classList.remove("over");
  dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove("over"); handle([...e.dataTransfer.files]); };
}
