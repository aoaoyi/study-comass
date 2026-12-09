/* Study Compass — navigation and routing */
"use strict";

const NAV = [
  { key: "home", label: "首页", icon: "home" },
  { key: "projects", label: "项目", icon: "kanban" },
  { key: "knowledge", label: "知识库", icon: "brain" },
  { key: "notes", label: "笔记", icon: "pen" },
  { key: "search", label: "搜索", icon: "search" },
  { key: "reading", label: "阅读", icon: "bookopen" },
  { key: "photos", label: "摄影", icon: "camera" },
  { key: "explore", label: "探索", icon: "compass" },
];
const TABS = ["home", "knowledge", "notes", "reading"];
const SECTION_OF = { graph: "knowledge", doc: "projects", read: "reading" };

function buildNav() {
  $("#nav").innerHTML = NAV.map((n) => `<a class="nav-item" data-section="${n.key}" href="#/${n.key}">${icon(n.icon)}<span>${n.label}</span></a>`).join("");
  $("#tabbar").innerHTML = TABS.map((k) => { const n = NAV.find((x) => x.key === k); return `<a data-section="${k}" href="#/${k}">${icon(n.icon)}<span>${n.label}</span></a>`; }).join("") +
    `<button id="moreBtn" data-section="more" aria-haspopup="true">${icon("grid")}<span>更多</span></button>`;
  const rest = [...NAV.filter((n) => !TABS.includes(n.key)), { key: "settings", label: "设置", icon: "settings" }];
  $("#moreSheet").innerHTML = rest.map((n) => `<a class="nav-item" href="#/${n.key}">${icon(n.icon)}<span>${n.label}</span></a>`).join("");
  const sheet = (open) => { $("#moreSheet").hidden = !open; $("#moreScrim").hidden = !open; };
  $("#moreBtn").onclick = () => sheet($("#moreSheet").hidden);
  $("#moreScrim").onclick = () => sheet(false);
  $("#moreSheet").onclick = () => sheet(false);
  hydrateIcons();
}

let lastHash = location.hash;
async function router() {
  pageTimers.forEach(clearInterval);
  pageTimers = [];
  leaveGuard = null;
  closeMenu();
  $("#drawer") && ($("#drawer").hidden = true);
  $("#lightbox")?.remove();
  lastHash = location.hash;
  const hash = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [section, ...rest] = hash.split("/");
  const arg = rest.join("/");
  const sec = section || "home";
  const navSec = SECTION_OF[sec] || sec;
  $$("[data-section]").forEach((b) => b.classList.toggle("active", b.dataset.section === navSec || (b.dataset.section === "more" && !TABS.includes(navSec))));
  try {
    if (sec === "home") await pageHome();
    else if (sec === "projects") await pageProjects(arg);
    else if (sec === "doc") await pageDoc(arg);
    else if (sec === "knowledge" || sec === "notes") await pageSection(sec, arg);
    else if (sec === "graph") await pageGraph();
    else if (sec === "explore") await pageExplore(arg);
    else if (sec === "search") await pageSearch(arg);
    else if (sec === "reading") await pageReading();
    else if (sec === "read") await pageRead(arg);
    else if (sec === "photos") await pagePhotos(arg);
    else if (sec === "settings") await pageSettings();
    else location.replace("#/home");
  } catch (e) {
    setMain(`<div class="page">${emptyState(tr(`这一页没有打开：${e.message}`, `This page could not open: ${e.message}`))}</div>`);
  }
  hydrateIcons();
  if (!arg || sec !== "knowledge") $("#mainScroll").scrollTop = 0;
}
window.addEventListener("hashchange", () => {
  if (leaveGuard && leaveGuard() && !confirm(tr("还有内容在保存，确定离开吗？", "Something is still saving. Leave anyway?"))) { history.replaceState(null, "", lastHash); return; }
  router();
});

buildNav();
(async () => {
  try { INFO = await api.get("/api/info"); } catch { /* offline */ }
  setTheme(document.documentElement.dataset.theme);
  let cfg = null;
  try { cfg = await api.get("/api/settings"); } catch { /* ignore */ }
  if (cfg) {
    if (cfg.lang && cfg.lang !== LANG) setLang(cfg.lang);
    if (!cfg.onboarded) { await showOnboarding(cfg); buildNav(); }
  }
  router();
})();
