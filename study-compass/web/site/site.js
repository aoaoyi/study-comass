/* A small reader for pages shared from Study Compass. */
"use strict";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let SITE = null;
const EN = () => (SITE?.lang || "zh") === "en";
const T = (zh, en) => (EN() ? en : zh);
const byName = {};
const href = (path) => "#/p/" + encodeURIComponent(path);

function render(md) {
  md = md.replace(/\[\[([^\]|#\n]+)(#[^\]|\n]*)?(\|([^\]\n]+))?\]\]/g, (m, name, _h, _p, label) => {
    const p = byName[name.trim().toLowerCase()];
    return p ? `[${label || name}](${href(p.path)})` : (label || name);
  });
  const html = marked.parse(md);
  // keep only safe markup
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  doc.querySelectorAll("script,iframe,object,embed,style,link,meta,form").forEach((e) => e.remove());
  doc.querySelectorAll("*").forEach((el) => [...el.attributes].forEach((a) => {
    if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
  }));
  doc.querySelectorAll("a[href^='http']").forEach((a) => { a.target = "_blank"; a.rel = "noopener noreferrer"; });
  return doc.body.firstChild.innerHTML;
}

const SECTIONS = () => [["", T("首页", "Home")], ["projects", T("项目", "Projects")], ["knowledge", T("知识", "Knowledge")], ["notes", T("笔记", "Notes")]];

function list(pages) {
  return `<ul class="list">${pages.map((p) => `<li><a href="${href(p.path)}"><span>${esc(p.title)}</span><small>${esc(p.updated)}</small></a></li>`).join("")}</ul>`;
}
function projectCard(pr) {
  const n = pr.steps.length, done = pr.steps.filter((s) => s.status === "done").length;
  return `<a class="card" href="#/project/${encodeURIComponent(pr.id)}"><b>${esc(pr.name)}</b><p>${esc(pr.description || "")}</p>
    ${n ? `<div class="bar"><i style="width:${Math.round((done / n) * 100)}%"></i></div><p class="faint" style="margin-top:6px">${T(`${done} / ${n} 步`, `${done} of ${n} steps`)}</p>` : ""}</a>`;
}
function grouped(pages) {
  const g = {};
  pages.forEach((p) => (g[p.group || ""] ||= []).push(p));
  return Object.keys(g).sort().map((k) => `${k ? `<div class="group">${esc(k)}</div>` : ""}${list(g[k])}`).join("");
}

async function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [sec, ...rest] = h.split("/");
  const arg = rest.join("/");
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.s === (sec === "p" ? (arg.split("/")[0]) : sec === "project" ? "projects" : sec)));
  const main = $("#main");
  window.scrollTo(0, 0);
  if (!sec) {
    const recent = [...SITE.pages].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 12);
    main.innerHTML = `<section class="hero"><h1>${esc(SITE.name)}</h1>${SITE.bio ? `<p class="muted">${esc(SITE.bio)}</p>` : ""}</section>
      ${SITE.projects.length ? `<h2>${T("项目", "Projects")}</h2><div class="grid">${SITE.projects.map(projectCard).join("")}</div>` : ""}
      ${recent.length ? `<h2>${T("最近更新", "Recently updated")}</h2>${list(recent)}` : ""}`;
  } else if (sec === "projects") {
    main.innerHTML = `<h1>${T("项目", "Projects")}</h1><div class="grid">${SITE.projects.map(projectCard).join("") || `<p class="muted">${T("还没有公开的项目。", "No public projects yet.")}</p>`}</div>`;
  } else if (sec === "knowledge" || sec === "notes") {
    const pages = SITE.pages.filter((p) => p.section === sec);
    main.innerHTML = `<h1>${sec === "knowledge" ? T("知识", "Knowledge") : T("笔记", "Notes")}</h1>${pages.length ? grouped(pages) : `<p class="muted">${T("这里还是空的。", "Nothing here yet.")}</p>`}`;
  } else if (sec === "project") {
    const pr = SITE.projects.find((x) => x.id === arg);
    if (!pr) { main.innerHTML = `<p>${T("找不到这个项目。", "Project not found.")}</p>`; return; }
    const ST = { todo: T("还没开始", "Not started"), doing: T("正在做", "In progress"), done: T("完成了", "Done"), paused: T("先放一放", "On hold") };
    main.innerHTML = `<h1>${esc(pr.name)}</h1><p class="muted">${esc(pr.description || "")}</p>
      ${pr.tags?.length ? `<div class="tags">${pr.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
      ${pr.steps.length ? `<h2>${T("步骤", "Steps")}</h2><ol class="steps">${pr.steps.map((s) => `<li><span class="dot ${esc(s.status)}"></span><div><b>${esc(s.name)}</b> <span class="faint">${ST[s.status] || ""}${s.end ? " · " + esc(s.end) : ""}</span></div></li>`).join("")}</ol>` : ""}
      ${pr.docs.length ? `<h2>${T("项目文档", "Project pages")}</h2>${list(SITE.pages.filter((p) => pr.docs.includes(p.path)))}` : ""}`;
  } else if (sec === "p") {
    const page = SITE.pages.find((p) => p.path === arg);
    if (!page) { main.innerHTML = `<p>${T("找不到这一页。", "Page not found.")}</p>`; return; }
    main.innerHTML = `<p class="faint">…</p>`;
    const md = await (await fetch("content/" + page.path.split("/").map(encodeURIComponent).join("/"))).text();
    const back = SITE.links.filter((l) => l.target === page.path).map((l) => SITE.pages.find((p) => p.path === l.source)).filter(Boolean);
    const out = SITE.links.filter((l) => l.source === page.path).map((l) => SITE.pages.find((p) => p.path === l.target)).filter(Boolean);
    main.innerHTML = `<div class="page"><article class="prose">${md.trimStart().startsWith("# ") ? "" : `<h1>${esc(page.title)}</h1>`}${render(md)}</article>
      <aside class="side"><p class="faint">${T("更新于", "Updated")} ${esc(page.updated)}${page.group ? " · " + esc(page.group) : ""}</p>
      ${out.length ? `<h3>${T("这一页链接到", "Links to")}</h3><ul>${out.map((p) => `<li><a href="${href(p.path)}">${esc(p.title)}</a></li>`).join("")}</ul>` : ""}
      ${back.length ? `<h3>${T("提到这一页的地方", "Mentioned in")}</h3><ul>${back.map((p) => `<li><a href="${href(p.path)}">${esc(p.title)}</a></li>`).join("")}</ul>` : ""}</aside></div>`;
    document.title = `${page.title} · ${SITE.name}`;
    return;
  }
  document.title = SITE.name;
}

(async () => {
  SITE = await (await fetch("site.json", { cache: "no-cache" })).json();
  SITE.pages.forEach((p) => (byName[p.title.toLowerCase()] ||= p));
  document.documentElement.lang = EN() ? "en" : "zh-CN";
  $("#siteName").textContent = SITE.name;
  $("#nav").innerHTML = SECTIONS().map(([k, l]) => `<a href="#/${k}" data-s="${k}">${l}</a>`).join("");
  $("#footText").textContent = T(`用 Study Compass 分享 · 更新于 ${SITE.updated.slice(0, 10)}`, `Shared with Study Compass · updated ${SITE.updated.slice(0, 10)}`);
  const m = location.hostname.match(/^([\w-]+)\.github\.io$/);
  if (m) $("#repoLink").href = `https://github.com/${m[1]}/${location.pathname.split("/")[1] || ""}`;
  else $("#repoWrap").hidden = true;
  window.addEventListener("hashchange", route);
  route();
})();
