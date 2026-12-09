/* Study Compass — first-run welcome: language, appearance, name, what you'd like to use it for */
"use strict";

const GOALS = [
  { key: "course", zh: "课程学习", en: "Courses", icon: "pen" },
  { key: "research", zh: "科研与论文", en: "Research", icon: "brain" },
  { key: "career", zh: "职场技能", en: "Career skills", icon: "kanban" },
  { key: "reading", zh: "读书", en: "Reading", icon: "bookopen" },
  { key: "language", zh: "语言学习", en: "Languages", icon: "translate" },
  { key: "hobby", zh: "兴趣爱好", en: "Hobbies", icon: "camera" },
];
const THEME_INFO = [
  { key: "paper", zh: ["晨光", "暖纸色，衬线标题"], en: ["Morning", "Warm paper, serif headings"], c: ["#f6f1e9", "#efe8dc", "#4e6e58", "#d6ccbd"] },
  { key: "night", zh: ["夜读", "深色，适合晚上"], en: ["Night", "Dark, easy on the eyes"], c: ["#1b1916", "#201d1a", "#c9a66b", "#4a443c"] },
  { key: "clear", zh: ["清爽", "明亮简洁"], en: ["Clear", "Bright and simple"], c: ["#f3f5f8", "#ebeef3", "#3b74c9", "#d0d6de"] },
];

function showOnboarding(cfg = {}) {
  return new Promise((resolve) => {
    const state = { step: 0, lang: LANG, theme: document.documentElement.dataset.theme, name: cfg.name || "", goals: new Set(cfg.goals || []) };
    const el = document.createElement("div");
    el.className = "onb";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    document.body.appendChild(el);
    const STEPS = 4;

    const finish = async (skip = false) => {
      const goals = [...state.goals];
      try {
        await api.put("/api/settings", { lang: state.lang, name: state.name.trim(), goals, onboarded: true,
          ai: { target_lang: state.lang === "en" ? "English" : "简体中文" } });
        if (!skip) for (const g of goals) { const G = GOALS.find((x) => x.key === g); if (G) await fs.mkdir(`knowledge/${state.lang === "en" ? G.en : G.zh}`); }
      } catch { /* settings can be changed later */ }
      el.classList.add("leaving");
      setTimeout(() => { el.remove(); resolve(); }, 220);
    };

    const render = () => {
      const s = state.step;
      const t = (zh, en) => (state.lang === "en" ? en : zh);
      let body = "";
      if (s === 0) {
        body = `<h1>欢迎使用 Study Compass<span>Welcome to Study Compass</span></h1>
          <p class="lead">请选择界面语言 · Choose your language</p>
          <div class="onb-choices two">
            <button class="onb-choice ${state.lang === "zh" ? "on" : ""}" data-lang="zh"><b>中文</b><small>简体中文界面</small></button>
            <button class="onb-choice ${state.lang === "en" ? "on" : ""}" data-lang="en"><b>English</b><small>English interface</small></button>
          </div>`;
      } else if (s === 1) {
        body = `<h1>${t("选一个你喜欢的外观", "Pick a look you like")}</h1><p class="lead">${t("随时可以在设置里换。", "You can change it any time in Settings.")}</p>
          <div class="onb-choices three">${THEME_INFO.map((th) => `<button class="onb-choice theme ${state.theme === th.key ? "on" : ""}" data-theme-pick="${th.key}">
            <span class="mini" style="--a:${th.c[0]};--s:${th.c[1]};--b:${th.c[2]};--c:${th.c[3]}"></span><b>${th[state.lang][0]}</b><small>${th[state.lang][1]}</small></button>`).join("")}</div>`;
      } else if (s === 2) {
        body = `<h1>${t("我该怎么称呼你？", "What should I call you?")}</h1><p class="lead">${t("首页会用它和你打招呼，也可以不填。", "It's used to greet you on the home page. You can leave it empty.")}</p>
          <input class="input onb-input" id="onbName" value="${esc(state.name)}" placeholder="${t("你的名字或昵称", "Your name or nickname")}" autocomplete="nickname">`;
      } else {
        body = `<h1>${t("你主要想用它做什么？", "What would you like to use it for?")}</h1><p class="lead">${t("可以多选。我会在知识库里为你建好对应的分类。", "Pick any. I'll set up matching categories in your knowledge base.")}</p>
          <div class="onb-goals">${GOALS.map((g) => `<button class="onb-goal ${state.goals.has(g.key) ? "on" : ""}" data-goal="${g.key}" aria-pressed="${state.goals.has(g.key)}">${icon(g.icon)}<span>${state.lang === "en" ? g.en : g.zh}</span></button>`).join("")}</div>`;
      }
      el.innerHTML = `<div class="onb-card">
        <div class="onb-top"><span class="onb-dots">${[0, 1, 2, 3].map((i) => `<i class="${i === s ? "on" : i < s ? "done" : ""}"></i>`).join("")}</span>
          ${s > 0 ? `<button class="btn ghost sm" id="onbSkip">${t("以后再说", "Skip for now")}</button>` : ""}</div>
        <div class="onb-body">${body}</div>
        <div class="onb-foot">${s > 0 ? `<button class="btn ghost" id="onbBack">${icon("back")}${t("上一步", "Back")}</button>` : "<span></span>"}
          <button class="btn primary" id="onbNext">${s === STEPS - 1 ? t("开始使用", "Get started") : t("下一步", "Next")}</button></div>
      </div>`;
      $$("[data-lang]", el).forEach((b) => (b.onclick = () => { state.lang = b.dataset.lang; setLang(state.lang); render(); }));
      $$("[data-theme-pick]", el).forEach((b) => (b.onclick = () => { state.theme = b.dataset.themePick; setTheme(state.theme); render(); }));
      $$("[data-goal]", el).forEach((b) => (b.onclick = () => { const k = b.dataset.goal; state.goals.has(k) ? state.goals.delete(k) : state.goals.add(k); render(); }));
      const nameIn = $("#onbName", el);
      if (nameIn) { nameIn.oninput = () => (state.name = nameIn.value); nameIn.onkeydown = (e) => { if (e.key === "Enter") next(); }; setTimeout(() => nameIn.focus(), 50); }
      const next = () => { if (state.step < STEPS - 1) { state.step++; render(); } else finish(); };
      $("#onbNext", el).onclick = next;
      if ($("#onbBack", el)) $("#onbBack", el).onclick = () => { state.step--; render(); };
      if ($("#onbSkip", el)) $("#onbSkip", el).onclick = () => finish(true);
      $("#onbNext", el).focus({ preventScroll: true });
    };
    render();
  });
}
