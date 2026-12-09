/* Study Compass — the code card on a project page: changes, commits, pull/push, and AI help with your code */
"use strict";

const CODE = {}; // per project: survives redraws of the project page

function codePlaces(places) {
  return (places || []).filter((x) => (x.kind || "") === "文件夹" || /[\\/]$/.test(x.path || "") || !/\.[a-z0-9]{1,5}$/i.test(x.path || ""));
}

async function mountCode(pid, places) {
  const host = $("#codeCard");
  if (!host) return;
  const folders = codePlaces(places);
  const S = (CODE[pid] ||= { place: null, st: null, msg: "", sel: null, diff: null, out: "", ask: "", askFiles: [], answer: "", files: null, busy: "" });
  if (!folders.length) {
    host.innerHTML = `<h2>${icon("terminal")}${tr("代码", "Code")}</h2>
      <p class="faint" style="margin:0">${tr("在下面的「电脑上的位置」里登记项目的代码文件夹，这里就能看到改动、提交和推送代码，也能让 AI 帮你看代码。", "Register the project's code folder under “On this computer” below to see changes, commit and push, and get AI help with your code here.")}</p>`;
    hydrateIcons(host);
    return;
  }
  if (!S.place || !folders.some((f) => f.path === S.place)) { S.place = folders[0].path; S.st = null; }
  const q = () => `?path=${enc(S.place)}`;
  const call = async (op, body) => api.post(`/api/code/${enc(pid)}/${op}${q()}`, body || {});
  const refresh = async () => {
    try { S.st = await api.get(`/api/code/${enc(pid)}/status${q()}`); S.err = ""; }
    catch (e) { S.st = null; S.err = e.message; }
    if (S.sel && !S.st?.files?.some((f) => S.sel.includes(f.path))) S.sel = null;
    draw();
  };
  const busy = async (label, fn) => {
    S.busy = label; draw();
    try { await fn(); } catch (e) { toast(e.message, 6000); S.out = e.message; }
    S.busy = ""; await refresh();
  };

  function draw() {
    const st = S.st;
    const placeSel = folders.length > 1 ? `<select class="select sm" id="cPlace">${folders.map((f) => `<option value="${esc(f.path)}" ${f.path === S.place ? "selected" : ""}>${esc(f.label || f.path)}</option>`).join("")}</select>` : `<span class="faint code-path">${esc(S.place)}</span>`;
    let body;
    if (S.err) body = `<p class="muted">${esc(S.err)}</p>`;
    else if (!st) body = `<p class="faint">${tr("正在读取…", "Reading…")}</p>`;
    else if (!st.repo) body = `<p class="muted">${tr("这个文件夹还不是 Git 仓库。初始化以后，就能记录每一次改动，也能推送到 GitHub。", "This folder isn't a Git repository yet. Once initialised, every change is recorded and you can push to GitHub.")}</p>
        <button class="btn primary" id="cInit">${tr("初始化 Git 仓库", "Initialise Git repository")}</button>`;
    else {
      const sel = S.sel || st.files.map((f) => f.path);
      const KIND = { new: tr("新", "new"), changed: tr("改", "mod"), deleted: tr("删", "del"), renamed: tr("名", "ren"), conflict: tr("冲突", "conflict"), copied: tr("复", "copy") };
      body = `
        <div class="code-bar">
          <label class="branch">${icon("flow")}<select class="select sm" id="cBranch" aria-label="${tr("分支", "Branch")}">${(st.branches.length ? st.branches : [st.branch]).map((b) => `<option ${b === st.branch ? "selected" : ""}>${esc(b)}</option>`).join("")}<option value="__new">${tr("＋ 新建分支…", "+ New branch…")}</option></select></label>
          ${st.ahead ? `<span class="badge">${tr(`${st.ahead} 个提交还没推送`, `${st.ahead} to push`)}</span>` : ""}
          ${st.behind ? `<span class="badge warn">${tr(`远程有 ${st.behind} 个新提交`, `${st.behind} new on remote`)}</span>` : ""}
          <span style="flex:1"></span>
          ${S.busy ? `<span class="faint">${esc(S.busy)}</span>` : ""}
          <button class="btn ghost sm" id="cRefresh" title="${tr("刷新", "Refresh")}">${icon("refresh")}</button>
          ${st.remote || st.upstream ? `<button class="btn sm" id="cPull">${icon("download")}${tr("拉取", "Pull")}</button><button class="btn sm" id="cPush">${icon("upload")}${tr("推送", "Push")}</button>`
            : `<button class="btn sm" id="cRemote">${icon("link")}${tr("连接 GitHub 仓库", "Connect a GitHub repo")}</button>`}
          ${st.remote ? `<a class="btn ghost sm" href="${esc(st.remote)}" target="_blank" rel="noopener">${icon("open")}GitHub</a>` : ""}
        </div>
        <div class="code-grid">
          <div>
            <h3>${tr("改动", "Changes")} <span class="faint">${st.files.length}</span></h3>
            ${st.files.length ? `<ul class="changes">${st.files.map((f) => `<li class="${S.diff?.file === f.path ? "on" : ""}">
                <input type="checkbox" data-f="${esc(f.path)}" ${sel.includes(f.path) ? "checked" : ""} aria-label="${tr("提交这个文件", "Include in commit")}">
                <button class="fname" data-d="${esc(f.path)}"><span class="k ${f.kind}">${KIND[f.kind] || ""}</span>${esc(f.path)}</button></li>`).join("")}</ul>
              <textarea class="textarea" id="cMsg" rows="3" placeholder="${tr("这次改了什么？例如：修复登录页的空指针", "What changed? e.g. Fix crash on the login page")}">${esc(S.msg)}</textarea>
              <div class="row" style="margin-top:8px">
                <button class="btn sm" id="cAiMsg">${icon("sparkle")}${tr("AI 写说明", "AI message")}</button>
                <button class="btn sm" id="cAiReview">${icon("check")}${tr("AI 检查改动", "AI review")}</button>
                <span style="flex:1"></span>
                <label class="check"><input type="checkbox" id="cLog" checked> ${tr("记到成长记录", "Add to journal")}</label>
                <button class="btn primary sm" id="cCommit">${tr("提交", "Commit")}</button>
              </div>`
              : `<p class="faint">${tr("没有未提交的改动。", "No uncommitted changes.")}</p>`}
          </div>
          <div>
            <h3>${tr("最近提交", "Recent commits")}</h3>
            ${st.log.length ? `<ul class="commits">${st.log.map((c) => `<li><code>${esc(c.hash)}</code><span class="s">${esc(c.subject)}</span><small class="faint">${esc(c.author)} · ${ago(c.time)}</small></li>`).join("")}</ul>` : `<p class="faint">${tr("还没有提交。", "No commits yet.")}</p>`}
          </div>
        </div>
        ${S.diff ? `<div class="diff-box"><div class="diff-head"><b>${esc(S.diff.file || tr("全部改动", "All changes"))}</b><button class="icon-btn" id="cDiffClose" aria-label="${tr("关闭", "Close")}">${icon("x")}</button></div><pre class="diff">${diffHtml(S.diff.text)}</pre></div>` : ""}
        ${S.out ? `<div class="code-out"><button class="icon-btn" id="cOutClose" aria-label="${tr("关闭", "Close")}">${icon("x")}</button>${S.outHtml ? `<div class="prose">${S.out}</div>` : `<pre>${esc(S.out)}</pre>`}</div>` : ""}
        <div class="code-ask">
          <h3>${icon("sparkle")}${tr("问问这段代码", "Ask about the code")}</h3>
          <div class="row" style="flex-wrap:wrap">
            <button class="btn ghost sm" id="cPick">${icon("file")}${S.askFiles.length ? tr(`已选 ${S.askFiles.length} 个文件`, `${S.askFiles.length} files`) : tr("选择相关文件", "Choose files")}</button>
            ${S.askFiles.map((f) => `<span class="tag">${esc(f)}</span>`).join("")}
          </div>
          <div class="row" style="flex-wrap:nowrap;margin-top:8px"><input class="input" id="cAsk" value="${esc(S.ask)}" placeholder="${tr("例如：这个函数为什么会报错？帮我加一个读取配置文件的功能", "e.g. Why does this function fail? Add a way to read a config file")}"><button class="btn primary" id="cAskGo">${tr("提问", "Ask")}</button></div>
          ${S.answer ? `<div class="prose code-answer">${S.answer}</div>` : ""}
        </div>`;
    }
    host.innerHTML = `<h2>${icon("terminal")}${tr("代码", "Code")} ${placeSel}</h2>${body}`;
    hydrateIcons(host);
    bind();
  }

  function bind() {
    $("#cPlace", host) && ($("#cPlace", host).onchange = (e) => { S.place = e.target.value; S.st = null; S.diff = null; S.sel = null; S.files = null; refresh(); });
    $("#cInit", host) && ($("#cInit", host).onclick = () => busy(tr("正在初始化…", "Initialising…"), async () => { S.out = (await call("init")).output; }));
    const st = S.st;
    if (!st?.repo) return;
    $("#cRefresh", host).onclick = refresh;
    $("#cPull", host) && ($("#cPull", host).onclick = () => busy(tr("正在拉取…", "Pulling…"), async () => { S.out = (await call("pull")).output || tr("已经是最新的", "Already up to date"); S.outHtml = false; }));
    $("#cPush", host) && ($("#cPush", host).onclick = () => busy(tr("正在推送…", "Pushing…"), async () => { S.out = (await call("push")).output || tr("推送完成", "Pushed"); S.outHtml = false; toast(tr("推送完成", "Pushed")); }));
    $("#cRemote", host) && ($("#cRemote", host).onclick = async () => {
      const url = await promptDialog(tr("连接 GitHub 仓库", "Connect a GitHub repo"), tr("在 GitHub 上新建一个空仓库，把地址粘贴到这里", "Create an empty repository on GitHub and paste its address here"), "https://github.com/");
      if (url) busy(tr("正在连接…", "Connecting…"), async () => { await call("remote", { arg: url.trim() }); toast(tr("已连接，可以推送了", "Connected. You can push now.")); });
    });
    $("#cBranch", host).onchange = async (e) => {
      if (e.target.value === "__new") {
        const name = await promptDialog(tr("新建分支", "New branch"), tr("分支名，例如 feature-login", "Branch name, e.g. feature-login"));
        if (name) busy(tr("正在新建分支…", "Creating branch…"), async () => { S.out = (await call("new-branch", { arg: name.trim() })).output; S.outHtml = false; });
        else draw();
      } else busy(tr("正在切换分支…", "Switching branch…"), async () => { S.out = (await call("switch", { arg: e.target.value })).output; S.outHtml = false; });
    };
    $$("[data-f]", host).forEach((c) => (c.onchange = () => { S.sel = $$("[data-f]", host).filter((x) => x.checked).map((x) => x.dataset.f); }));
    $$("[data-d]", host).forEach((b) => (b.onclick = async () => {
      const file = b.dataset.d;
      if (S.diff?.file === file) { S.diff = null; return draw(); }
      try { S.diff = { file, text: (await api.get(`/api/code/${enc(pid)}/diff${q()}&file=${enc(file)}`)).diff }; } catch (e) { toast(e.message); }
      draw();
    }));
    $("#cDiffClose", host) && ($("#cDiffClose", host).onclick = () => { S.diff = null; draw(); });
    $("#cOutClose", host) && ($("#cOutClose", host).onclick = () => { S.out = ""; draw(); });
    const msg = $("#cMsg", host);
    if (msg) msg.oninput = () => (S.msg = msg.value);
    $("#cAiMsg", host) && ($("#cAiMsg", host).onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = tr("AI 正在看改动…", "Reading changes…");
      try { S.msg = (await call("ai-commit")).text; } catch (err) { toast(err.message, 5000); }
      draw();
    });
    $("#cAiReview", host) && ($("#cAiReview", host).onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = tr("AI 正在检查…", "Reviewing…");
      try { S.out = DOMPurify.sanitize(mdToHtml((await call("ai-review")).text)); S.outHtml = true; } catch (err) { toast(err.message, 5000); }
      draw();
    });
    $("#cCommit", host) && ($("#cCommit", host).onclick = () => {
      const files = S.sel || st.files.map((f) => f.path);
      if (!S.msg.trim()) { toast(tr("先写一句提交说明，或者点「AI 写说明」", "Write a commit message first, or use AI message")); return $("#cMsg", host).focus(); }
      if (!files.length) return toast(tr("至少选一个文件", "Choose at least one file"));
      busy(tr("正在提交…", "Committing…"), async () => {
        await call("commit", { message: S.msg, files, log: $("#cLog", host).checked });
        S.msg = ""; S.sel = null; S.diff = null; S.out = "";
        toast(tr("已提交", "Committed"));
      });
    });
    $("#cPick", host).onclick = async () => {
      if (!S.files) { try { S.files = (await api.get(`/api/code/${enc(pid)}/files${q()}`)).files; } catch (e) { return toast(e.message); } }
      const picked = await pickCodeFiles(S.files, S.askFiles);
      if (picked) { S.askFiles = picked; draw(); }
    };
    const ask = async () => {
      S.ask = $("#cAsk", host).value.trim();
      if (!S.ask) return $("#cAsk", host).focus();
      S.answer = `<p class="faint">${tr("AI 正在读代码…", "Reading the code…")}</p>`; draw();
      try { S.answer = DOMPurify.sanitize(mdToHtml((await call("ai-ask", { question: S.ask, files: S.askFiles })).text)); }
      catch (e) { S.answer = `<p>${esc(e.message)}</p>`; }
      draw();
    };
    $("#cAskGo", host).onclick = ask;
    $("#cAsk", host).onkeydown = (e) => { if (e.key === "Enter") ask(); };
    $("#cAsk", host).oninput = (e) => (S.ask = e.target.value);
  }

  draw();
  if (!S.st || Date.now() - (S.at || 0) > 15000) { S.at = Date.now(); refresh(); }
}

function diffHtml(text) {
  return esc(text || "").split("\n").map((l) =>
    /^(\+\+\+|---|diff |index )/.test(l) ? `<span class="m">${l}</span>`
      : l.startsWith("@@") ? `<span class="h">${l}</span>`
      : l.startsWith("+") ? `<span class="a">${l}</span>`
      : l.startsWith("-") ? `<span class="r">${l}</span>` : l).join("\n");
}

function pickCodeFiles(all, current) {
  return new Promise((resolve) => {
    let chosen = new Set(current), done = false;
    const dlg = openDialog({
      title: tr("选择相关文件", "Choose files"), wide: true,
      body: `<p class="faint" style="margin-top:0">${tr("AI 会读这些文件来回答（最多 12 个）。文件列表本身它都能看到。", "AI reads these files to answer (up to 12). It can always see the list of files.")}</p>
        <input class="input" id="cfq" placeholder="${tr("输入文件名筛选", "Filter by name")}" autocomplete="off">
        <div class="file-pick" id="cfl"></div>`,
      foot: `<span class="faint" id="cfn"></span><span style="flex:1"></span><button class="btn ghost" data-close>${tr("取消", "Cancel")}</button><button class="btn primary" id="cfOk">${tr("确定", "OK")}</button>`,
    });
    const draw = () => {
      const qq = $("#cfq", dlg).value.trim().toLowerCase();
      const list = all.filter((f) => !qq || f.toLowerCase().includes(qq)).slice(0, 300);
      $("#cfl", dlg).innerHTML = list.map((f) => `<label><input type="checkbox" value="${esc(f)}" ${chosen.has(f) ? "checked" : ""}> ${esc(f)}</label>`).join("") || `<p class="faint">${tr("没有匹配的文件", "No matching files")}</p>`;
      $("#cfn", dlg).textContent = tr(`已选 ${chosen.size} 个`, `${chosen.size} selected`);
      $$("input[type=checkbox]", dlg).forEach((c) => (c.onchange = () => {
        if (c.checked && chosen.size >= 12) { c.checked = false; return toast(tr("最多选 12 个文件", "Up to 12 files")); }
        c.checked ? chosen.add(c.value) : chosen.delete(c.value);
        $("#cfn", dlg).textContent = tr(`已选 ${chosen.size} 个`, `${chosen.size} selected`);
      }));
    };
    $("#cfq", dlg).oninput = draw;
    draw();
    $("#cfOk", dlg).onclick = () => { done = true; dlg.close(); resolve([...chosen]); };
    dlg.addEventListener("close", () => { if (!done) resolve(null); }, { once: true });
  });
}
