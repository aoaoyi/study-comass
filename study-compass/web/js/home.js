/* Study Compass — home: today's date, your projects, recent edits */
"use strict";

const GENTLE = [
  "慢慢来，每一步都算数。",
  "今天也在一点点长出来。",
  "记下来的东西，会悄悄变成你的一部分。",
  "不必赶路，沿途的风景也是收获。",
  "学过的东西，总会在某一天帮到你。",
  "每一个小小的开始，都值得被记住。",
  "今天想了解点什么新东西？",
];

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "夜深了";
  if (h < 11) return "早上好";
  if (h < 13) return "中午好";
  if (h < 18) return "下午好";
  return "晚上好";
}

const SCENE = `<svg class="scene" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sky1)"/><stop offset="1" style="stop-color:var(--sky2)"/></linearGradient>
    <linearGradient id="veil" x1="0" x2="1"><stop offset="0" style="stop-color:var(--sky2);stop-opacity:.92"/><stop offset=".5" style="stop-color:var(--sky2);stop-opacity:.35"/><stop offset=".75" style="stop-color:var(--sky2);stop-opacity:0"/></linearGradient>
  </defs>
  <rect width="1200" height="300" style="fill:url(#sky)"/>
  <circle cx="935" cy="118" r="46" style="fill:var(--sun);opacity:.9"/>
  <circle cx="935" cy="118" r="78" style="fill:var(--sun);opacity:.18"/>
  <path d="M0 196C120 166 220 146 330 168C440 190 510 136 620 146C730 156 790 116 890 128C990 140 1070 166 1200 156V300H0Z" style="fill:var(--m1)"/>
  <path d="M0 226C140 202 250 188 370 207C480 224 570 184 690 194C810 204 910 182 1020 196C1100 206 1150 212 1200 208V300H0Z" style="fill:var(--m2)"/>
  <path d="M0 250C160 236 300 228 430 240C570 253 710 230 850 238C970 245 1090 250 1200 244V300H0Z" style="fill:var(--m3)"/>
  <rect y="262" width="1200" height="38" style="fill:var(--water)"/>
  <g style="stroke:var(--sky2);stroke-width:2;opacity:.7"><line x1="880" x2="990" y1="275" y2="275"/><line x1="905" x2="965" y1="284" y2="284"/><line x1="210" x2="330" y1="279" y2="279"/></g>
  <rect width="1200" height="300" style="fill:url(#veil)"/>
</svg>`;

function projectCard(p) {
  const ms = p.timeline.milestones || [];
  const pct = projectProgress(ms), nx = nextMilestone(ms);
  return `<a class="pcard" href="#/projects/${enc(p.id)}" style="--pc:${pcVar(p.id, p.project)};--tint:${tintVar(p.id, p.project)}">
    <span class="pname"><span class="dot"></span>${esc(p.project.name || p.id)}</span>
    ${p.project.description ? `<span class="desc">${esc(p.project.description)}</span>` : ""}
    <span class="now">${nx ? `<span>现在在做</span> ${esc(nx.title)}` : ms.length ? "每一步都走完了" : `<span>还没有安排步骤</span>`}</span>
    ${ms.length ? `<div class="bar"><div style="width:${pct}%"></div></div>` : ""}
  </a>`;
}

async function pageHome() {
  const [data, cfg] = await Promise.all([api.get("/api/overview"), api.get("/api/settings").catch(() => ({ name: "" }))]);
  const t = new Date();
  const doy = Math.floor((t - new Date(t.getFullYear(), 0, 0)) / DAY);
  const s = data.stats;
  const active = data.projects.filter((p) => p.project.status !== "已完成");
  setMain(`<div class="page">
    <section class="hero">
      ${SCENE}
      <div class="hero-text">
        <h1>${greeting()}${cfg.name ? `，${esc(cfg.name)}` : ""}</h1>
        <div class="date">${fullDate(t)}</div>
        <div class="line">${GENTLE[doy % GENTLE.length]}</div>
        <div class="stats">
          <a class="stat" href="#/knowledge"><b>${s.knowledge}</b>个知识点</a>
          <a class="stat" href="#/notes"><b>${s.notes}</b>篇笔记</a>
          <a class="stat" href="#/reading"><b>${s.books}</b>本书和文章</a>
          <a class="stat" href="#/photos"><b>${s.photos}</b>张照片</a>
        </div>
      </div>
    </section>

    <h2 class="section-title">我的项目 <a href="#/projects">全部项目</a></h2>
    <div class="pgrid">
      ${active.map(projectCard).join("")}
      <a class="pcard add" href="#/projects/new">${icon("plus")}开始一个新项目</a>
    </div>

    <h2 class="section-title">最近编辑</h2>
    <div class="card">
      ${data.recent.length ? `<ul class="recent">${data.recent.map((r) => {
        const k = KIND[r.kind] || KIND.notes;
        const sub = r.kind === "library" ? `读到 ${Math.round((r.progress || 0) * 100)}%` : `${k.label}${dirOf(r.path).split("/").length > 1 ? " · " + dirOf(r.path).split("/").slice(1).join(" / ") : ""}`;
        return `<li><a href="${r.kind === "library" ? `#/read/${enc(r.path)}` : hrefFor(r.path)}">
          <span class="kicon" style="--tint:${k.tint}">${icon(k.icon)}</span>
          <span class="t"><b>${esc(r.name)}</b><small>${esc(sub)}</small></span>
          <time>${ago(r.mtime)}</time></a></li>`;
      }).join("")}</ul>` : emptyState("写下第一篇笔记，它会出现在这里。", `<a class="btn primary" href="#/notes/new">${icon("pen")}写笔记</a>`)}
    </div>
  </div>`);
}

function msProgress(m) { return m.status === "done" ? 100 : Math.max(0, Math.min(100, Number(m.progress) || 0)); }
function projectProgress(ms) { return ms.length ? Math.round(ms.reduce((s, m) => s + msProgress(m), 0) / ms.length) : 0; }
function nextMilestone(ms) { return [...ms].filter((m) => m.status !== "done").sort((a, b) => String(a.start).localeCompare(String(b.start)))[0]; }
