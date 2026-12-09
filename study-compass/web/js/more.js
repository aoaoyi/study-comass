/* Study Compass — search and settings */
"use strict";

async function pageSearch(q) {
  setMain(`<div class="page" style="max-width:820px">
    <div class="page-head"><h1>搜索</h1></div>
    <div class="search-wrap">${icon("search")}<input class="search-box" id="sq" placeholder="搜索笔记、知识点、项目文档和书" value="${esc(q || "")}" aria-label="搜索"></div>
    <div id="hits" style="margin-top:18px"></div></div>`);
  const run = async () => {
    const term = $("#sq").value.trim();
    history.replaceState(null, "", `#/search/${enc(term)}`);
    if (!term) { $("#hits").innerHTML = ""; return; }
    const hits = await api.get(`/api/search?q=${enc(term)}`);
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const mark = (s) => esc(s).replace(re, (m) => `<mark>${m}</mark>`);
    $("#hits").innerHTML = hits.map((h) => {
      const kind = h.path.split("/")[0], k = KIND[kind] || KIND.notes;
      const plain = h.snippet.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a).replace(/[#*>`]/g, "");
      return `<a class="hit" href="${hrefFor(h.path)}"><span class="kicon" style="--tint:${k.tint}">${icon(k.icon)}</span>
        <span><b>${mark(h.name)}</b><small>${k.label}${dirOf(h.path).split("/").length > 1 ? " · " + esc(dirOf(h.path).split("/").slice(1).join(" / ")) : ""}</small><div class="snip">${mark(plain)}</div></span></a>`;
    }).join("") || emptyState(`没有找到「${term}」。换个短一点的词试试。`);
    hydrateIcons($("#hits"));
  };
  let t = null;
  $("#sq").oninput = () => { clearTimeout(t); t = setTimeout(run, 250); };
  $("#sq").focus();
  if (q) run();
}

const PRESETS = [
  { key: "claude", label: "Claude", provider: "anthropic", base_url: "https://api.anthropic.com", model: "claude-haiku-5-5", help: "在 console.anthropic.com 申请 API Key" },
  { key: "deepseek", label: "DeepSeek", provider: "openai", base_url: "https://api.deepseek.com", model: "deepseek-chat", help: "在 platform.deepseek.com 申请 API Key" },
  { key: "qwen", label: "通义千问", provider: "openai", base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus", help: "在阿里云百炼控制台申请 API Key" },
  { key: "kimi", label: "Kimi", provider: "openai", base_url: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k", help: "在 platform.moonshot.cn 申请 API Key" },
  { key: "ollama", label: "本地模型（Ollama）", provider: "ollama", base_url: "http://localhost:11434/v1", model: "qwen2.5", help: "装好 Ollama 并下载模型后即可使用，不需要 Key，也不联网" },
  { key: "custom", label: "其他（OpenAI 兼容）", provider: "openai", base_url: "", model: "", help: "填写服务商提供的接口地址、模型名和 Key" },
];

async function pageSettings() {
  const cfg = await api.get("/api/settings");
  const theme = document.documentElement.dataset.theme;
  const ai = cfg.ai;
  let preset = PRESETS.find((p) => p.provider === ai.provider && p.base_url === ai.base_url) || PRESETS.find((p) => p.key === "custom");
  setMain(`<div class="page" style="max-width:760px">
    <div class="page-head"><h1>设置</h1></div>

    <section class="card">
      <h2>你的名字</h2>
      <div class="row" style="flex-wrap:nowrap"><input class="input" id="sName" value="${esc(cfg.name)}" placeholder="首页会用它和你打招呼"><button class="btn" id="sNameSave">保存</button></div>
    </section>

    <section class="card">
      <h2>语言</h2>
      <div class="presets" id="langs"><button data-l="zh" class="${LANG === "zh" ? "on" : ""}">中文</button><button data-l="en" class="${LANG === "en" ? "on" : ""}">English</button></div>
    </section>

    <section class="card">
      <h2>外观</h2>
      <div class="themes">
        ${[["paper", "晨光", "暖纸色，衬线标题", "#f6f1e9", "#efe8dc", "#4e6e58", "#d6ccbd"], ["night", "夜读", "深色，适合晚上", "#1b1916", "#201d1a", "#c9a66b", "#4a443c"], ["clear", "清爽", "明亮简洁", "#f3f5f8", "#ebeef3", "#3b74c9", "#d0d6de"]].map(([k, n, d, a, s, b, c]) =>
          `<button class="theme-card ${theme === k ? "on" : ""}" data-theme-set="${k}"><div class="mini" style="--a:${a};--s:${s};--b:${b};--c:${c}"></div><b>${n}</b><small>${d}</small></button>`).join("")}
      </div>
    </section>

    <section class="card">
      <h2>AI 助手 <span class="aside">${ai.has_key ? "已设置" : "还没有设置"}</span></h2>
      <p class="muted" style="margin-top:-4px">用于阅读时的翻译和解释、知识库里的 AI 生成与追问、把书整理成知识点。选一个服务商，填入 API Key 就能用。</p>
      <div class="presets" id="presets">${PRESETS.map((p) => `<button data-p="${p.key}" class="${p.key === preset.key ? "on" : ""}">${esc(p.label)}</button>`).join("")}</div>
      <p class="faint" id="presetHelp" style="margin-top:-4px;font-size:13px">${esc(preset.help)}</p>
      <div class="field"><label for="aiBase">接口地址</label><input class="input" id="aiBase" value="${esc(ai.base_url)}"></div>
      <div class="field"><label for="aiModel">模型</label><input class="input" id="aiModel" value="${esc(ai.model)}"><div class="help">模型名以服务商官网为准，可以随时修改。</div></div>
      <div class="field" id="keyField"><label for="aiKey">API Key</label><input class="input" id="aiKey" type="password" placeholder="${ai.key_hint ? `已保存（${esc(ai.key_hint)}），不改就留空` : "粘贴你的 API Key"}" autocomplete="off">
        <div class="help">Key 只保存在你自己电脑上的 ${esc(cfg.config_path)}，不会放进数据文件夹，也不会上传到 GitHub。</div></div>
      <div class="field"><label for="aiLang">翻译成</label><select class="select" id="aiLang">${["简体中文", "繁體中文", "English", "日本語", "한국어", "Français", "Deutsch", "Español"].map((l) => `<option ${ai.target_lang === l ? "selected" : ""}>${l}</option>`).join("")}</select>
        <div class="help">选中文时，中文内容会翻译成英文。</div></div>
      <div class="row"><button class="btn primary" id="aiSave">保存</button><button class="btn" id="aiTest">测试连接</button><span id="aiTestOut" class="faint"></span></div>
    </section>

    <section class="card">
      <h2>数据</h2>
      <p class="muted" style="margin-top:0">所有内容都是普通文件，存在你电脑上的这个文件夹里，可以直接用文件管理器、Obsidian 或 Claude 打开。</p>
      <div class="note-box"><code style="word-break:break-all">${esc(INFO.vault || "")}</code></div>
      <h3 style="font-size:15px;margin:18px 0 6px">在 iPad 或手机上使用</h3>
      <p class="muted" style="margin:0">在电脑上用 <code>python server.py --lan</code> 启动，再用平板或手机打开窗口里显示的链接（同一个 Wi-Fi）。</p>
    </section>
    <section class="card" id="pubCard">
      <h2>发布与分享 <span class="aside">${cfg.github.has_token ? "已连接 GitHub" : "还没有连接"}</span></h2>
      <p class="muted" style="margin-top:4px">把设为公开的知识、笔记和项目发布成一个网站（GitHub Pages），任何拿到链接的人都能看，也会出现在其他人的「探索」里。私人内容永远不会被上传。</p>
      <div class="form-grid">
        <label>网站名称<input class="input" id="ghSite" value="${esc(cfg.github.site_name || "")}" placeholder="${esc((cfg.name || "我") + " 的知识花园")}"></label>
        <label>一句话介绍<input class="input" id="ghBio" value="${esc(cfg.github.bio || "")}" placeholder="例如：电子信息专业，在学机器学习和嵌入式"></label>
        <label>GitHub 仓库名<input class="input" id="ghRepo" value="${esc(cfg.github.repo || "study-compass-garden")}"></label>
        <label>GitHub token<input class="input" id="ghToken" type="password" autocomplete="off" placeholder="${cfg.github.has_token ? `已保存（${esc(cfg.github.token_hint)}），不改就留空` : "ghp_…"}"></label>
      </div>
      <p class="faint" style="font-size:12.5px">token 在 GitHub → Settings → Developer settings → Personal access tokens 里创建，勾选 public_repo 权限即可。它只保存在你电脑上的 ${esc(cfg.config_path)}。</p>
      <div class="row">
        <button class="btn" id="ghSave">保存</button>
        <button class="btn primary" id="ghPublish">${icon("globe")}发布公开内容</button>
        <a class="btn ghost" href="/api/publish/export" download>${icon("download")}导出网站文件</a>
        ${cfg.github.last_url ? `<a class="btn ghost" href="${esc(cfg.github.last_url)}" target="_blank" rel="noopener">${icon("open")}打开我的网站</a>` : ""}
      </div>
    </section>

    <section class="card">
      <h2>Study Compass <span class="aside">${esc(INFO.version || "")}</span></h2>
      <div class="row">
        ${INFO.git ? `<button class="btn" id="sUpdate">${icon("refresh")}检查更新</button>` : ""}
        <button class="btn" id="sGuide">重新打开新手引导</button>
        ${INFO.local ? `<button class="btn ghost" id="sQuit">${icon("power")}退出 Study Compass</button>` : ""}
      </div>
      <pre class="update-out" id="sUpdateOut" hidden></pre>
    </section>
  </div>`);

  $("#sNameSave").onclick = async () => { await api.put("/api/settings", { name: $("#sName").value.trim() }); toast("已保存"); };
  $("#ghSave").onclick = async () => {
    await api.put("/api/settings", { github: { site_name: $("#ghSite").value, bio: $("#ghBio").value, repo: $("#ghRepo").value, token: $("#ghToken").value } });
    toast(tr("已保存", "Saved")); pageSettings();
  };
  $("#ghPublish").onclick = async () => {
    await api.put("/api/settings", { github: { site_name: $("#ghSite").value, bio: $("#ghBio").value, repo: $("#ghRepo").value, token: $("#ghToken").value } });
    const pv = await api.get("/api/publish/preview");
    if (!pv.pages.length && !pv.projects.length) return toast(tr("还没有公开的内容。在页面或文件夹的「⋯ → 公开设置」里把想分享的内容设为公开。", "Nothing is public yet. Use ⋯ → Sharing on a page or folder to make it public."), 5000);
    const list = pv.pages.map((x) => `<li>${esc(x)}</li>`).join("") + pv.projects.map((x) => `<li>${tr("项目", "Project")}：${esc(x)}</li>`).join("");
    const dlg = openDialog({
      title: tr("确认发布", "Publish"), wide: true,
      body: `<p class="muted" style="margin-top:0">${tr(`下面这 ${pv.pages.length} 页${pv.projects.length ? `和 ${pv.projects.length} 个项目` : ""}会发布到你的网站，任何人都能看到。其他内容保持私人。`, `These ${pv.pages.length} pages${pv.projects.length ? ` and ${pv.projects.length} projects` : ""} will be published and visible to anyone. Everything else stays private.`)}</p>
        <ul class="pub-list">${list}</ul>`,
      foot: `<button class="btn ghost" data-close>${tr("取消", "Cancel")}</button><button class="btn primary" id="pubGo">${tr("发布", "Publish")}</button>`,
    });
    $("#pubGo", dlg).onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = tr("正在发布…", "Publishing…");
      try {
        const r = await api.post("/api/publish/github", {});
        dlg.querySelector("ul.pub-list").insertAdjacentHTML("beforebegin", `<div class="ok-box">${tr("发布好了。GitHub Pages 第一次生成网站需要一两分钟。", "Published. GitHub Pages takes a minute or two to build the site the first time.")}<br><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)}</a></div>`);
        e.target.textContent = tr("完成", "Done"); e.target.disabled = false; e.target.onclick = () => { dlg.close(); pageSettings(); };
      } catch (err) { toast(err.message, 6000); e.target.disabled = false; e.target.textContent = tr("发布", "Publish"); }
    };
  };
  $$("#langs [data-l]").forEach((b) => (b.onclick = async () => {
    const l = b.dataset.l;
    await api.put("/api/settings", { lang: l });
    if ((l === "en") !== EN()) location.reload();
  }));
  $("#sGuide").onclick = async () => { await showOnboarding(await api.get("/api/settings")); location.reload(); };
  if ($("#sQuit")) $("#sQuit").onclick = async () => {
    if (!(await confirmDialog(tr("退出 Study Compass？", "Quit Study Compass?"), tr("你的内容都已经保存在电脑上。下次从桌面图标打开即可。", "Everything is saved on your computer. Open it again from the desktop icon.")))) return;
    try { await api.post("/api/quit"); } catch { /* server is gone */ }
    document.body.innerHTML = `<div class="bye">${tr("已退出，可以关闭这个窗口了。", "Study Compass has quit. You can close this window.")}</div>`;
    setTimeout(() => window.close(), 400);
  };
  if ($("#sUpdate")) $("#sUpdate").onclick = async () => {
    const out = $("#sUpdateOut");
    out.hidden = false; out.textContent = tr("正在检查…", "Checking…");
    try {
      const r = await api.post("/api/update");
      out.textContent = r.output || "";
      if (r.updated) {
        const go = await confirmDialog(tr("有新版本，已经下载好了", "An update has been downloaded"), tr("重新启动后生效。你的笔记和设置不会受影响。", "Restart to use it. Your notes and settings are not affected."), tr("重新启动", "Restart"));
        if (go) { try { await api.post("/api/restart"); } catch { /* restarting */ } out.textContent = tr("正在重新启动…", "Restarting…"); setTimeout(function wait() { fetch("/api/info").then((x) => (x.ok ? location.reload() : setTimeout(wait, 800))).catch(() => setTimeout(wait, 800)); }, 1500); }
      } else toast(tr("已经是最新版本", "You're up to date"));
    } catch (e) { out.textContent = e.message; }
  };
  $$("[data-theme-set]").forEach((b) => (b.onclick = () => { setTheme(b.dataset.themeSet); pageSettings(); }));
  const applyPreset = (p) => {
    preset = p;
    $$("#presets button").forEach((b) => b.classList.toggle("on", b.dataset.p === p.key));
    $("#presetHelp").textContent = p.help;
    if (p.key !== "custom") { $("#aiBase").value = p.base_url; $("#aiModel").value = p.model; }
    $("#keyField").hidden = p.provider === "ollama";
  };
  $$("#presets button").forEach((b) => (b.onclick = () => applyPreset(PRESETS.find((p) => p.key === b.dataset.p))));
  $("#keyField").hidden = preset.provider === "ollama";
  const save = async () => {
    await api.put("/api/settings", { ai: { provider: preset.provider, base_url: $("#aiBase").value.trim(), model: $("#aiModel").value.trim(), api_key: $("#aiKey").value.trim(), target_lang: $("#aiLang").value } });
    $("#aiKey").value = "";
  };
  $("#aiSave").onclick = async () => { await save(); toast("AI 设置已保存"); pageSettings(); };
  $("#aiTest").onclick = async () => {
    await save();
    $("#aiTestOut").textContent = "正在连接…";
    try { await api.post("/api/ai/test"); $("#aiTestOut").textContent = "连接成功，可以用了"; }
    catch (e) { $("#aiTestOut").textContent = e.message; }
  };
}

function setTheme(t) {
  if (!["paper", "night", "clear"].includes(t)) t = "paper";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("sc.theme", t); } catch { /* private mode */ }
  mermaidReady = false;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
}
