/* Study Compass — shared helpers: API, icons, dates, links, markdown, dialogs, menus */
"use strict";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const enc = encodeURIComponent;
const pad2 = (n) => String(n).padStart(2, "0");
const safeName = (s) => String(s).trim().replace(/[\\/:*?"<>|#[\]]+/g, "-").replace(/^\.+/, "").slice(0, 80);
const baseName = (p) => p.split("/").pop();
const stem = (p) => baseName(p).replace(/\.(md|txt|mmd)$/i, "");
const dirOf = (p) => p.split("/").slice(0, -1).join("/");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------ API
const api = {
  async req(method, url, body, type) {
    const opt = { method, headers: {} };
    if (body !== undefined) {
      if (type === "text") { opt.body = body; opt.headers["Content-Type"] = "text/plain; charset=utf-8"; }
      else if (type === "bin") { opt.body = body; opt.headers["Content-Type"] = "application/octet-stream"; }
      else { opt.body = JSON.stringify(body); opt.headers["Content-Type"] = "application/json"; }
    }
    let r;
    try { r = await fetch(url, opt); }
    catch { throw new Error("连不上 Study Compass，确认电脑上的程序还开着"); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || r.statusText); e.status = r.status; throw e; }
    return data;
  },
  get: (u) => api.req("GET", u),
  post: (u, b) => api.req("POST", u, b ?? {}),
  postText: (u, t) => api.req("POST", u, t, "text"),
  postBin: (u, b) => api.req("POST", u, b, "bin"),
  put: (u, b) => api.req("PUT", u, b),
  putText: (u, t) => api.req("PUT", u, t, "text"),
  del: (u) => api.req("DELETE", u),
};
const fs = {
  move: (from, to) => api.post("/api/fs/move", { from, to }),
  copy: (from, to) => api.post("/api/fs/copy", { from, to }),
  remove: (path) => api.post("/api/fs/delete", { path }),
  mkdir: (path) => api.post(`/api/mkdir?path=${enc(path)}`),
  read: (path) => api.get(`/api/file?path=${enc(path)}`),
  write: (path, text) => api.putText(`/api/file?path=${enc(path)}`, text),
  exists: async (path) => { try { await fs.read(path); return true; } catch { return false; } },
};

async function aiCall(task, body) {
  try {
    return await api.post(`/api/ai/${task}`, body);
  } catch (e) {
    if (/设置/.test(e.message)) toast(e.message + "", 4500);
    throw e;
  }
}

function toast(msg, ms = 2600) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), ms);
}

// ------------------------------------------------------------ icons (Lucide-style line icons)
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  kanban: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M8 7v9M12 7v5M16 7v7"/>',
  brain: '<path d="M9 18h6M10 21.5h4"/><path d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.5.4.8 1 .8 1.7V18h6v-2c0-.7.3-1.3.8-1.7A6.5 6.5 0 0 0 12 2.5z"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.3-4.3"/>',
  bookopen: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  camera: '<path d="M14.5 4h-5L7.5 6.5H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8.5a2 2 0 0 0-2-2h-3.5z"/><circle cx="12" cy="13" r="3.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  folderplus: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v5M9.5 13.5h5"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 15.5 13 10.5l2 2-5 5H8z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  open: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  brush: '<path d="M9.06 11.9 17 4a2.12 2.12 0 0 1 3 3l-7.94 7.94"/><path d="M7 14c-1.66 0-3 1.34-3 3 0 1.3-1 2-2 2 1 1.5 3 2 4 2 2.2 0 4-1.8 4-4 0-1.66-1.34-3-3-3z"/>',
  flow: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M6.5 10v3a3 3 0 0 0 3 3H14"/>',
  table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  graph: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="12" cy="18" r="2.5"/><circle cx="18" cy="14" r="1.8"/><path d="M7.3 7 10.8 16M7.4 5.8l9.2-.7M13.9 16.6l2.6-1.6M18.7 7.5l-.4 4.7"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  eraser: '<path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L11 21z"/><path d="M22 21H7M5 11l9 9"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
  italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  olist: '<path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
  quote: '<path d="M3 21c3 0 7-1 7-8V5H3v7h4c0 4-2 6-4 6zM14 21c3 0 7-1 7-8V5h-7v7h4c0 4-2 6-4 6z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  sparkle: '<path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  translate: '<path d="M4 5h8M8 3v2M10.5 5c-1 4-3.5 7-6.5 8.5M6.5 9c1.2 1.8 3 3.3 5 4.2"/><path d="m13 21 4-9 4 9M14.5 18h5"/>',
  highlighter: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  toc: '<path d="M4 6h16M4 12h10M4 18h13"/>',
  type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>',
  move: '<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  minus: '<path d="M5 12h14"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
};
const icon = (name, cls = "") => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
const hydrateIcons = (root = document) => $$("i[data-icon]", root).forEach((i) => { if (!i.firstElementChild) i.innerHTML = icon(i.dataset.icon); });

// ------------------------------------------------------------ dates
let LANG = (() => { try { return localStorage.getItem("sc.lang") || "zh"; } catch { return "zh"; } })();
const EN = () => LANG === "en";
const tr = (zh, en) => (EN() ? en : zh);
const WEEKDAY_ZH = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const WEEKDAY_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const weekday = (d) => (EN() ? WEEKDAY_EN : WEEKDAY_ZH)[d.getDay()];
const DAY = 864e5;
const D = (s) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayStr = () => ymd(new Date());
const md = (s) => { const d = D(s); return EN() ? `${MONTH_EN[d.getMonth()]} ${d.getDate()}` : `${d.getMonth() + 1}月${d.getDate()}日`; };
const fullDate = (d) => EN() ? `${weekday(d)}, ${MONTH_EN[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${weekday(d)}`;
const hhmm = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
function ago(t) {
  const s = Date.now() / 1000 - t;
  if (s < 60) return tr("刚刚", "just now");
  if (s < 3600) return tr(`${Math.floor(s / 60)} 分钟前`, `${Math.floor(s / 60)} min ago`);
  if (s < 86400) return tr(`${Math.floor(s / 3600)} 小时前`, `${Math.floor(s / 3600)} h ago`);
  if (s < 2 * 86400) return tr("昨天", "yesterday");
  const d = new Date(t * 1000);
  if (EN()) return d.getFullYear() === new Date().getFullYear() ? `${MONTH_EN[d.getMonth()]} ${d.getDate()}` : `${MONTH_EN[d.getMonth()]} ${d.getFullYear()}`;
  return d.getFullYear() === new Date().getFullYear() ? `${d.getMonth() + 1}月${d.getDate()}日` : `${d.getFullYear()}年${d.getMonth() + 1}月`;
}

// ------------------------------------------------------------ project colours
function colorIndex(id, proj) {
  const c = Number(proj?.color);
  if (c >= 1 && c <= 6) return c;
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 6) + 1;
}
const pcVar = (id, proj) => `var(--pc${colorIndex(id, proj)})`;
const tintVar = (id, proj) => `var(--t${colorIndex(id, proj)})`;
const KIND = {
  notes: { label: "笔记", icon: "note", tint: "var(--t2)" },
  knowledge: { label: "知识点", icon: "brain", tint: "var(--t1)" },
  projects: { label: "项目文档", icon: "file", tint: "var(--t4)" },
  library: { label: "阅读", icon: "bookopen", tint: "var(--t3)" },
};

// ------------------------------------------------------------ links between pages
let LINKS = null, linksAt = 0;
async function loadLinks(force = false) {
  if (force || !LINKS || Date.now() - linksAt > 6000) {
    try { LINKS = await api.get("/api/links"); linksAt = Date.now(); } catch { LINKS = LINKS || { files: [], projects: [] }; }
  }
  return LINKS;
}
function hrefFor(path) {
  if (path.startsWith("knowledge/")) return `#/knowledge/${enc(path)}`;
  if (path.startsWith("notes/")) return `#/notes/${enc(path)}`;
  if (path.startsWith("library/")) return `#/read/${enc(path.slice(8))}`;
  return `#/doc/${enc(path)}`;
}
function resolveLink(name) {
  if (!LINKS) return null;
  const n = name.trim();
  const files = LINKS.files.filter((f) => f.name === n);
  if (files.length) return hrefFor((files.find((f) => f.path.startsWith("knowledge/")) || files[0]).path);
  const p = LINKS.projects.find((x) => x.name === n || x.id === n);
  return p ? `#/projects/${enc(p.id)}` : null;
}

// ------------------------------------------------------------ markdown → HTML (for display and the editor)
if (window.marked) marked.setOptions({ gfm: true, breaks: false });
const b64 = (s) => btoa(unescape(encodeURIComponent(s)));
const unb64 = (s) => decodeURIComponent(escape(atob(s)));
function mdToHtml(text) {
  if (!window.marked) return `<pre>${esc(text)}</pre>`;
  // fence mermaid first so its contents are not touched
  const parts = String(text || "").split(/(```mermaid\n[\s\S]*?```)/);
  const out = parts.map((part, i) => {
    if (i % 2) {
      const src = part.replace(/^```mermaid\n/, "").replace(/```$/, "").trim();
      return `\n\n<figure class="mmd" contenteditable="false" data-src="${b64(src)}"></figure>\n\n`;
    }
    return part.split(/(```[\s\S]*?```|`[^`\n]*`)/).map((seg, j) => j % 2 ? seg : seg.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (_, name, label) => {
      const n = name.trim(), href = resolveLink(n);
      return `<a class="wikilink${href ? "" : " missing"}" contenteditable="false" data-wl="${esc(n)}" ${label ? `data-label="${esc(label)}"` : ""} href="${href || "#"}">${esc(label || n)}</a>`;
    })).join("");
  }).join("");
  return marked.parse(out);
}
let mermaidReady = false;
async function renderMermaid(root) {
  const figs = $$("figure.mmd", root);
  if (!figs.length) return;
  for (let i = 0; i < 40 && !window.mermaid; i++) await sleep(100);
  if (!window.mermaid) return;
  if (!mermaidReady) { mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: document.documentElement.dataset.theme === "night" ? "dark" : "neutral" }); mermaidReady = true; }
  for (const f of figs) {
    try {
      const { svg } = await mermaid.render("m" + Math.random().toString(36).slice(2), unb64(f.dataset.src));
      f.innerHTML = svg;
    } catch { f.innerHTML = `<span class="faint">流程图写法有误，双击修改</span>`; }
  }
}
// clicks on links to pages that do not exist yet offer to create them
document.addEventListener("click", async (e) => {
  const a = e.target.closest("a.wikilink");
  if (!a) return;
  e.preventDefault();
  await loadLinks();
  const href = resolveLink(a.dataset.wl);
  if (href) { location.hash = href; return; }
  const ok = await confirmDialog(`还没有「${a.dataset.wl}」这一页`, "要在知识库里新建它吗？", "新建");
  if (!ok) return;
  const path = `knowledge/${tr("收件箱", "Inbox")}/${safeName(a.dataset.wl)}.md`;
  await fs.write(path, `# ${a.dataset.wl}\n\n`);
  await loadLinks(true);
  location.hash = hrefFor(path);
});

// ------------------------------------------------------------ dialogs
function openDialog({ title, body, foot = "", wide = false, onOpen }) {
  const dlg = $("#dlg");
  dlg.className = "dlg" + (wide ? " wide" : "");
  $("#dlgBody").innerHTML = `<div class="dlg-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="关闭">${icon("x")}</button></div>
    <div class="dlg-body">${body}</div>${foot ? `<div class="dlg-foot">${foot}</div>` : ""}`;
  $$("[data-close]", dlg).forEach((b) => (b.onclick = () => dlg.close()));
  if (!dlg.open) dlg.showModal();
  onOpen && onOpen(dlg);
  return dlg;
}
const closeDialog = () => $("#dlg").close();
function promptDialog(title, label, value = "", okText = "确定") {
  return new Promise((resolve) => {
    let done = false;
    const dlg = openDialog({
      title, body: `<div class="field"><label for="pd">${esc(label)}</label><input class="input" id="pd" value="${esc(value)}" autocomplete="off"></div>`,
      foot: `<button class="btn ghost" data-close>取消</button><button class="btn primary" id="pdOk">${esc(okText)}</button>`,
    });
    const ok = () => { const v = $("#pd").value.trim(); if (!v) return $("#pd").focus(); done = true; dlg.close(); resolve(v); };
    $("#pdOk").onclick = ok;
    $("#pd").onkeydown = (e) => { if (e.key === "Enter") ok(); };
    dlg.addEventListener("close", () => { if (!done) resolve(null); }, { once: true });
    const inp = $("#pd"); inp.focus(); inp.setSelectionRange(0, inp.value.replace(/\.md$/, "").length);
  });
}
function confirmDialog(title, text, okText = "确定", danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const dlg = openDialog({ title, body: `<p class="muted" style="margin:0">${esc(text)}</p>`,
      foot: `<button class="btn ghost" data-close>取消</button><button class="btn ${danger ? "danger" : "primary"}" id="cdOk">${esc(okText)}</button>` });
    $("#cdOk").onclick = () => { done = true; dlg.close(); resolve(true); };
    dlg.addEventListener("close", () => { if (!done) resolve(false); }, { once: true });
  });
}

// pick a destination folder under one of the vault's top folders
async function pickFolder(title, roots = ["knowledge", "notes"], current = "") {
  const trees = {};
  for (const r of roots) trees[r] = await api.get(`/api/tree?root=${r}`);
  const label = { knowledge: "知识库", notes: "笔记", projects: "项目" };
  const render = (nodes) => nodes.filter((n) => n.type === "dir" && n.name !== "assets").map((n) =>
    `<button data-p="${esc(n.path)}" class="${n.path === current ? "on" : ""}">${icon("folder")}<span>${esc(n.name)}</span></button>
     <div style="margin-left:18px">${render(n.children)}</div>`).join("");
  return new Promise((resolve) => {
    let done = false;
    const dlg = openDialog({
      title, body: roots.map((r) => `<div class="pick-list"><button data-p="${r}" class="${r === current ? "on" : ""}">${icon(r === "knowledge" ? "brain" : r === "notes" ? "note" : "kanban")}<b>${label[r] || r}</b></button><div style="margin-left:18px">${render(trees[r])}</div></div>`).join(""),
      foot: `<button class="btn ghost" id="pfNew">${icon("folderplus")}新建文件夹</button><span class="spacer"></span><button class="btn ghost" data-close>取消</button><button class="btn primary" id="pfOk" disabled>放到这里</button>`,
    });
    let chosen = null;
    const bind = () => $$(".pick-list button", dlg).forEach((b) => (b.onclick = () => { chosen = b.dataset.p; $$(".pick-list button", dlg).forEach((x) => x.classList.toggle("on", x === b)); $("#pfOk").disabled = false; }));
    bind();
    $("#pfOk").onclick = () => { done = true; dlg.close(); resolve(chosen); };
    $("#pfNew").onclick = async () => {
      const parent = chosen || roots[0];
      const name = await promptDialog("新建文件夹", `在「${parent.split("/").map((x) => label[x] || x).join(" / ")}」里新建`, "");
      if (!name) { dlg.showModal(); return; }
      await fs.mkdir(`${parent}/${safeName(name)}`);
      resolve(await pickFolder(title, roots, `${parent}/${safeName(name)}`));
    };
    dlg.addEventListener("close", () => { if (!done) resolve(null); }, { once: true });
  });
}

// pick a page (note / knowledge / project doc) to link or attach
async function pickPage(title, { allowNew = true, roots = null } = {}) {
  const L = await loadLinks(true);
  const pool = L.files.filter((f) => !roots || roots.some((r) => f.path.startsWith(r + "/")));
  return new Promise((resolve) => {
    let done = false;
    const dlg = openDialog({
      title, body: `<input class="input" id="ppq" placeholder="输入名字查找" autocomplete="off"><div class="pick-list" id="ppl"></div>`,
      foot: `<button class="btn ghost" data-close>取消</button>`,
    });
    let items = [], sel = 0;
    const draw = () => {
      const q = $("#ppq").value.trim().toLowerCase();
      items = pool.filter((f) => !q || f.name.toLowerCase().includes(q)).slice(0, 40).map((f) => ({ ...f, kind: f.path.split("/")[0] }));
      if (allowNew && q && !pool.some((f) => f.name.toLowerCase() === q)) items.push({ name: $("#ppq").value.trim(), isNew: true });
      $("#ppl").innerHTML = items.map((f, i) => `<button data-i="${i}" class="${i === sel ? "on" : ""}">${icon(f.isNew ? "plus" : KIND[f.kind]?.icon || "file")}<span>${f.isNew ? `新建知识点：${esc(f.name)}` : esc(f.name)}</span>${f.isNew ? "" : `<small>${esc(dirOf(f.path))}</small>`}</button>`).join("") || `<p class="faint">没有找到</p>`;
      $$("#ppl button").forEach((b) => (b.onclick = () => choose(+b.dataset.i)));
    };
    const choose = (i) => { if (!items[i]) return; done = true; dlg.close(); resolve(items[i]); };
    $("#ppq").oninput = () => { sel = 0; draw(); };
    $("#ppq").onkeydown = (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(sel + 1, items.length - 1); draw(); }
      if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(sel - 1, 0); draw(); }
      if (e.key === "Enter") { e.preventDefault(); choose(sel); }
    };
    dlg.addEventListener("close", () => { if (!done) resolve(null); }, { once: true });
    draw();
    $("#ppq").focus();
  });
}

// ------------------------------------------------------------ "⋯" menu
let menuEl = null;
const outsideMenu = (e) => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); };
function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } document.removeEventListener("click", outsideMenu, true); }
function showMenu(anchor, items, at) {
  closeMenu();
  menuEl = document.createElement("div");
  menuEl.className = "menu";
  menuEl.setAttribute("role", "menu");
  menuEl.innerHTML = items.filter(Boolean).map((it, i) => it === "-" ? `<hr>` :
    `<button role="menuitem" data-i="${i}" class="${it.danger ? "danger" : ""}">${icon(it.icon || "file")}<span>${esc(it.label)}</span></button>`).join("");
  document.body.appendChild(menuEl);
  const list = items.filter(Boolean);
  $$("button", menuEl).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const it = list[+b.dataset.i]; closeMenu(); it.run(); }));
  menuEl.addEventListener("keydown", (e) => {
    const bs = $$("button", menuEl), i = bs.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
  });
  const r = at || anchor.getBoundingClientRect();
  const w = menuEl.offsetWidth, h = menuEl.offsetHeight;
  menuEl.style.left = Math.max(8, Math.min((at ? r.x : r.right - w), innerWidth - w - 8)) + "px";
  menuEl.style.top = ((at ? r.y : r.bottom + 4) + h > innerHeight - 8 ? Math.max(8, (at ? r.y : r.top) - h - 4) : (at ? r.y : r.bottom + 4)) + "px";
  $("button", menuEl)?.focus();
  setTimeout(() => document.addEventListener("click", outsideMenu, true));
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
document.addEventListener("scroll", closeMenu, true);

// standard actions for a Markdown page or a folder
function fileActions(path, { onChange, isDir = false, archive = false, roots = ["knowledge", "notes"] } = {}) {
  const name = isDir ? baseName(path) : stem(path);
  const after = (msg, newPath) => { toast(msg); loadLinks(true); onChange && onChange(newPath); };
  return [
    isDir && { label: "新建文件夹", icon: "folderplus", run: async () => {
      const n = await promptDialog("新建文件夹", `在「${name}」里新建`);
      if (n) { await fs.mkdir(`${path}/${safeName(n)}`); after("已新建文件夹", path); }
    } },
    { label: "重命名", icon: "edit", run: async () => {
      const n = await promptDialog("重命名", isDir ? "文件夹名称" : "新的名字", name, "重命名");
      if (!n || n === name) return;
      try {
        const r = await fs.move(path, `${dirOf(path)}/${safeName(n)}${isDir ? "" : ".md"}`);
        after(r.relinked ? `已重命名，并更新了 ${r.relinked} 处链接` : "已重命名", r.path);
      } catch (e) { toast(e.message); }
    } },
    { label: "移动到…", icon: "move", run: async () => {
      const to = await pickFolder(`把「${name}」移动到`, roots, dirOf(path));
      if (!to) return;
      try { const r = await fs.move(path, `${to}/${baseName(path)}`); after("已移动", r.path); } catch (e) { toast(e.message); }
    } },
    { label: "复制一份", icon: "copy", run: async () => {
      try { const r = await fs.copy(path, path); after("已复制", r.path); } catch (e) { toast(e.message); }
    } },
    !isDir && path.endsWith(".md") && { label: "拆分成多页…", icon: "scissors", run: async () => {
      try {
        const md = (await fs.read(path)).content;
        const r = await splitDialog({ markdown: md, title: name, dir: dirOf(path), original: path });
        if (r) after(tr(`已拆分成 ${r.parts} 页`, `Split into ${r.parts} pages`), r.overview);
      } catch (e) { toast(e.message); }
    } },
    /^(knowledge|notes|projects)\//.test(path) && { label: "公开设置…", icon: "globe", run: () => visibilityDialog(path, { isDir, onChange: () => onChange && onChange(path) }) },
    archive && { label: "归档到知识库", icon: "archive", run: async () => {
      const to = await pickFolder(`把「${name}」归档到知识库的哪个分类？`, ["knowledge"], "knowledge");
      if (!to) return;
      try { const r = await fs.move(path, `${to}/${baseName(path)}`); after("已归档到知识库", r.path); } catch (e) { toast(e.message); }
    } },
    "-",
    { label: "删除", icon: "trash", danger: true, run: async () => {
      if (!(await confirmDialog(`删除「${name}」？`, isDir ? "文件夹和里面的所有内容都会被删除，不能恢复。" : "删除后不能恢复。", "删除", true))) return;
      try { await fs.remove(path); after("已删除", null); } catch (e) { toast(e.message); }
    } },
  ];
}

// ------------------------------------------------------------ public / private
async function visibilityDialog(path, { isDir = false, onChange } = {}) {
  const cur = await api.get(`/api/visibility?path=${enc(path)}`);
  const isProject = /^projects\/[^/]+$/.test(path);
  return new Promise((resolve) => {
    const dlg = openDialog({
      title: tr("公开设置", "Sharing"),
      body: `<div class="vis-opts">
          <label class="vis-opt"><input type="radio" name="vis" value="private" ${cur.public ? "" : "checked"}>${icon("lock")}<span><b>${tr("私人", "Private")}</b><small>${tr("只保存在你的电脑上，不会被发布。", "Stays on your computer and is never published.")}</small></span></label>
          <label class="vis-opt"><input type="radio" name="vis" value="public" ${cur.public ? "checked" : ""}>${icon("globe")}<span><b>${tr("公开", "Public")}</b><small>${isProject
            ? tr("发布时会分享项目名称、描述、步骤和公开的项目文档；电脑上的位置和成长记录不会分享。", "Publishing shares the name, description, steps and project pages. Locations on your computer and the journal are never shared.")
            : isDir ? tr("这个文件夹里的所有页面都会在下次发布时出现在你的网站上。", "Every page in this folder will appear on your site the next time you publish.")
            : tr("下次发布时会出现在你的网站上，任何拿到链接的人都能看到。", "Appears on your site the next time you publish. Anyone with the link can read it.")}</small></span></label>
        </div>
        ${isDir ? `<label class="check" style="margin-top:12px"><input type="checkbox" id="visAll" checked> ${tr("里面单独设置过的页面也一起改", "Also apply to pages inside that have their own setting")}</label>` : ""}`,
      foot: `<button class="btn ghost" data-close>${tr("取消", "Cancel")}</button><button class="btn primary" id="visOk">${tr("保存", "Save")}</button>`,
    });
    hydrateIcons(dlg);
    $("#visOk", dlg).onclick = async () => {
      const value = $("input[name=vis]:checked", dlg).value;
      try {
        const r = await api.put("/api/visibility", { path, value, recursive: $("#visAll", dlg)?.checked });
        toast(r.public ? tr("已设为公开，发布后别人就能看到", "Set to public. It will be visible after you publish.") : tr("已设为私人", "Set to private"));
        dlg.close(); onChange && onChange(r.public); resolve(r.public);
      } catch (e) { toast(e.message); }
    };
  });
}

// ------------------------------------------------------------ page plumbing
let pageTimers = [];
const every = (fn, ms) => pageTimers.push(setInterval(fn, ms));
let leaveGuard = null;
let INFO = { local: true };
const setMain = (html) => { $("#main").innerHTML = html; hydrateIcons($("#main")); };
function emptyState(text, btn = "") { return `<div class="empty">${esc(text)}${btn ? `<div>${btn}</div>` : ""}</div>`; }
