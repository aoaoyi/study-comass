/* Study Compass — Explore: read what other people share from their Study Compass, save what helps you */
"use strict";

// Content written by other people is cleaned before it is shown.
function safeHtml(md, linkFor) {
  md = md.replace(/\[\[([^\]|#\n]+)(#[^\]|\n]*)?(\|([^\]\n]+))?\]\]/g, (m, name, _h, _p, label) => {
    const href = linkFor(name.trim());
    return href ? `[${label || name}](${href})` : (label || name);
  });
  const clean = DOMPurify.sanitize(marked.parse(md), {
    FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select", "iframe", "object", "embed", "svg", "math"],
    FORBID_ATTR: ["style", "class", "id"],
    ALLOWED_URI_REGEXP: /^(?:https?:|#\/|mailto:)/i,
  });
  const box = document.createElement("div");
  box.innerHTML = clean;
  $$("a[href^='http']", box).forEach((a) => { a.target = "_blank"; a.rel = "noopener noreferrer"; });
  $$("img", box).forEach((i) => { i.loading = "lazy"; i.referrerPolicy = "no-referrer"; });
  return box.innerHTML;
}

const gardenHref = (o, r, rest = "") => `#/explore/${enc(o)}/${enc(r)}${rest}`;
const exploreCache = {};

async function pageExplore(arg) {
  const parts = (arg || "").split("/");
  if (parts.length >= 2 && parts[0] && parts[1]) {
    const [owner, repo, kind, ...more] = parts;
    if (kind === "p") return explorePage(owner, repo, more.join("/"));
    return exploreGarden(owner, repo);
  }
  setMain(`<div class="page">
    <div class="page-head"><div><h1>探索</h1>
      <div class="sub">看看其他人用 Study Compass 公开分享的项目和笔记。遇到有用的，可以收藏到自己的知识库。</div></div>
      <a class="btn" href="#/settings">${icon("globe")}分享我的内容</a></div>
    <div class="row" style="margin-bottom:18px"><input class="input" id="exQ" placeholder="搜索花园，例如 机器学习、考研、嵌入式" style="flex:1"><button class="btn primary" id="exGo">${icon("search")}搜索</button></div>
    <div id="exList"><p class="muted">正在加载…</p></div>
  </div>`);
  const load = async (q = "") => {
    const box = $("#exList");
    box.innerHTML = `<p class="muted">${tr("正在加载…", "Loading…")}</p>`;
    try {
      const { items } = await api.get(`/api/explore/list?q=${enc(q)}`);
      box.innerHTML = items.length ? `<div class="garden-grid">${items.map((g) => `
        <a class="garden-card" href="${gardenHref(g.owner, g.repo)}">
          <img src="${esc(g.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">
          <div><b>${esc(g.owner)}</b><small class="faint">${esc(g.repo)}</small>
          <p>${esc(g.description || "")}</p>
          <span class="faint">${g.stars ? `★ ${g.stars} · ` : ""}${tr("更新于", "Updated")} ${esc(g.updated)}</span></div></a>`).join("")}</div>`
        : emptyState(q ? tr(`没有找到和「${q}」有关的花园。`, `No gardens found for “${q}”.`) : tr("还没有人分享。你可以成为第一个：在设置里发布你的公开内容。", "Nobody has shared yet. Be the first: publish your public content in Settings."));
    } catch (e) { box.innerHTML = emptyState(e.message); }
    hydrateIcons(box);
  };
  $("#exGo").onclick = () => load($("#exQ").value.trim());
  $("#exQ").onkeydown = (e) => { if (e.key === "Enter") load($("#exQ").value.trim()); };
  load();
}

async function gardenSite(owner, repo) {
  const k = `${owner}/${repo}`;
  if (!exploreCache[k]) exploreCache[k] = await api.get(`/api/explore/site?owner=${enc(owner)}&repo=${enc(repo)}`);
  return exploreCache[k];
}

function gardenHead(owner, repo, site, back) {
  const discuss = `https://github.com/${enc(owner)}/${enc(repo)}/issues`;
  return `<div class="garden-head">
      <a class="crumb" href="${back}">${icon("back")}${back === "#/explore" ? tr("探索", "Explore") : esc(site.name)}</a>
      <div class="gh-row"><img src="https://github.com/${enc(owner)}.png?size=96" alt="" referrerpolicy="no-referrer">
        <div><h1>${esc(site.name)}</h1><div class="sub">${esc(site.bio || "")}</div>
        <div class="faint" style="font-size:13px">${esc(owner)} · ${tr("更新于", "Updated")} ${esc((site.updated || "").slice(0, 10))}</div></div></div>
      <div class="row">
        <a class="btn ghost sm" href="https://${enc(owner)}.github.io/${enc(repo)}/" target="_blank" rel="noopener">${icon("open")}${tr("打开网站", "Open site")}</a>
        <a class="btn ghost sm" href="${discuss}" target="_blank" rel="noopener">${icon("send")}${tr("留言讨论", "Discuss")}</a>
        <a class="btn ghost sm" href="https://github.com/${enc(owner)}/${enc(repo)}" target="_blank" rel="noopener">★ ${tr("在 GitHub 上收藏", "Star on GitHub")}</a>
      </div></div>`;
}

async function exploreGarden(owner, repo) {
  setMain(`<div class="page"><p class="muted">${tr("正在打开…", "Opening…")}</p></div>`);
  let site;
  try { site = await gardenSite(owner, repo); }
  catch (e) { setMain(`<div class="page">${emptyState(e.message, `<a class="btn" href="#/explore">${tr("回到探索", "Back to Explore")}</a>`)}</div>`); return; }
  const pageLink = (p) => `<li><a href="${gardenHref(owner, repo, "/p/" + enc(p.path))}"><span>${esc(p.title)}</span><small>${esc(p.updated || "")}</small></a></li>`;
  const sec = (name, list) => {
    if (!list.length) return "";
    const g = {};
    list.forEach((p) => (g[p.group || ""] ||= []).push(p));
    return `<h2>${name}</h2>${Object.keys(g).sort().map((k) => `${k ? `<div class="group-name">${esc(k)}</div>` : ""}<ul class="garden-list">${g[k].map(pageLink).join("")}</ul>`).join("")}`;
  };
  const ST = { todo: tr("还没开始", "Not started"), doing: tr("正在做", "In progress"), done: tr("完成了", "Done"), paused: tr("先放一放", "On hold") };
  setMain(`<div class="page">
    ${gardenHead(owner, repo, site, "#/explore")}
    ${site.projects?.length ? `<h2>${tr("项目", "Projects")}</h2><div class="garden-projects">${site.projects.map((pr) => {
      const n = (pr.steps || []).length, d = (pr.steps || []).filter((s) => s.status === "done").length;
      return `<div class="card"><b>${esc(pr.name)}</b><p class="muted" style="margin:4px 0 10px;font-size:14px">${esc(pr.description || "")}</p>
        ${n ? `<ol class="mini-steps">${pr.steps.map((s) => `<li class="${esc(s.status)}"><span></span>${esc(s.name)} <small class="faint">${ST[s.status] || ""}</small></li>`).join("")}</ol><div class="faint" style="font-size:12.5px">${tr(`${d} / ${n} 步`, `${d} of ${n} steps`)}</div>` : ""}
        ${(pr.docs || []).length ? `<ul class="garden-list" style="margin-top:10px">${site.pages.filter((p) => pr.docs.includes(p.path)).map(pageLink).join("")}</ul>` : ""}</div>`; }).join("")}</div>` : ""}
    ${sec(tr("知识", "Knowledge"), site.pages.filter((p) => p.section === "knowledge"))}
    ${sec(tr("笔记", "Notes"), site.pages.filter((p) => p.section === "notes"))}
  </div>`);
}

async function explorePage(owner, repo, path) {
  setMain(`<div class="page"><p class="muted">${tr("正在打开…", "Opening…")}</p></div>`);
  let site, md;
  try {
    site = await gardenSite(owner, repo);
    md = (await api.get(`/api/explore/page?owner=${enc(owner)}&repo=${enc(repo)}&path=${enc(path)}`)).markdown;
  } catch (e) { setMain(`<div class="page">${emptyState(e.message, `<a class="btn" href="${gardenHref(owner, repo)}">${tr("回到花园", "Back to garden")}</a>`)}</div>`); return; }
  const page = site.pages.find((p) => p.path === path) || { title: stem(path) };
  const byTitle = Object.fromEntries(site.pages.map((p) => [p.title.toLowerCase(), p]));
  const html = safeHtml(md, (name) => { const p = byTitle[name.toLowerCase()]; return p ? gardenHref(owner, repo, "/p/" + enc(p.path)) : null; });
  const back = (site.links || []).filter((l) => l.target === path).map((l) => site.pages.find((p) => p.path === l.source)).filter(Boolean);
  setMain(`<div class="page">
    ${gardenHead(owner, repo, site, gardenHref(owner, repo))}
    <div class="garden-page">
      <article class="prose reading-view">${md.trimStart().startsWith("# ") ? "" : `<h1>${esc(page.title)}</h1>`}${html}</article>
      <aside>
        <button class="btn primary" id="exSave">${icon("download")}${tr("收藏到我的知识库", "Save to my knowledge")}</button>
        <a class="btn ghost" style="margin-top:8px" href="https://github.com/${enc(owner)}/${enc(repo)}/issues/new?title=${enc(tr(`关于「${page.title}」`, `About “${page.title}”`))}" target="_blank" rel="noopener">${icon("send")}${tr("对这一页留言", "Comment on this page")}</a>
        ${back.length ? `<h3>${tr("提到这一页的地方", "Mentioned in")}</h3><ul class="garden-list">${back.map((p) => `<li><a href="${gardenHref(owner, repo, "/p/" + enc(p.path))}"><span>${esc(p.title)}</span></a></li>`).join("")}</ul>` : ""}
      </aside>
    </div></div>`);
  $("#exSave").onclick = async () => {
    const dir = await pickFolder(tr("收藏到知识库的哪个分类？", "Save to which category?"), ["knowledge", "notes"], "knowledge");
    if (!dir) return;
    try {
      const r = await api.post("/api/explore/save", { owner, repo, path, dir });
      await loadLinks(true);
      toast(tr("已收藏到你的知识库", "Saved to your knowledge base"));
      $("#exSave").outerHTML = `<a class="btn" href="${hrefFor(r.path)}">${icon("open")}${tr("打开我的副本", "Open my copy")}</a>`;
      hydrateIcons($("#main"));
    } catch (e) { toast(e.message); }
  };
}
