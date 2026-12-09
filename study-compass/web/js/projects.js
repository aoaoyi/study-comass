/* Study Compass — projects: steps on a timeline, linked notes, quick notes, places on your computer */
"use strict";

const STATUS = {
  todo: { label: "还没开始", color: "var(--todo)" },
  doing: { label: "正在做", color: "var(--doing)" },
  done: { label: "完成了", color: "var(--done)" },
  paused: { label: "先放一放", color: "var(--paused)" },
};
const statusOf = (s) => STATUS[s === "blocked" ? "paused" : s] || STATUS.todo;
const PLACE_KINDS = { "文件夹": "folder", "配置文件": "gear", "数据": "database", "环境": "terminal", "其他": "file" };
const PROJECT_STATUS = ["计划中", "进行中", "暂停", "已完成"];

async function newProjectDialog() {
  return new Promise((resolve) => {
    let done = false;
    const dlg = openDialog({
      title: "开始一个新项目",
      body: `<div class="field"><label for="npName">项目名称</label><input class="input" id="npName" placeholder="例如：学会做数据分析"></div>
        <div class="field"><label for="npDesc">想做成什么样？</label><textarea class="textarea" id="npDesc" placeholder="一两句话就好，以后可以再改"></textarea></div>`,
      foot: `<button class="btn ghost" data-close>取消</button><button class="btn primary" id="npOk">创建</button>`,
    });
    $("#npName").focus();
    $("#npOk").onclick = async () => {
      const name = $("#npName").value.trim();
      if (!name) return $("#npName").focus();
      const id = (name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 30) || "p") + "-" + Date.now().toString(36).slice(-4);
      try {
        const r = await api.post("/api/projects", { id, name });
        r.project.description = $("#npDesc").value.trim();
        await api.put(`/api/projects/${enc(id)}/project`, r.project);
        done = true; dlg.close(); resolve(id);
      } catch (e) { toast(e.message); }
    };
    dlg.addEventListener("close", () => { if (!done) resolve(null); }, { once: true });
  });
}

async function pageProjects(id) {
  if (id === "new") {
    const nid = await newProjectDialog();
    location.replace(nid ? `#/projects/${enc(nid)}` : "#/projects");
    return;
  }
  if (id) return renderProject(id);
  const data = await api.get("/api/overview");
  const groups = { 进行中: [], 计划中: [], 暂停: [], 已完成: [] };
  data.projects.forEach((p) => (groups[p.project.status] || groups["进行中"]).push(p));
  setMain(`<div class="page">
    <div class="page-head"><div><h1>项目</h1><div class="sub">每个项目一页：要走的步骤、相关的笔记和资料、电脑上的文件位置。</div></div>
      <button class="btn primary" id="npBtn">${icon("plus")}新项目</button></div>
    ${data.projects.length ? Object.entries(groups).filter(([, l]) => l.length).map(([g, l]) => `<h2 class="section-title">${g}</h2><div class="pgrid">${l.map(projectCard).join("")}</div>`).join("")
      : emptyState("还没有项目。可以是一门课、一个比赛、一个想学会的技能。", `<button class="btn primary" id="npBtn2">${icon("plus")}开始第一个项目</button>`)}
  </div>`);
  const go = async () => { const nid = await newProjectDialog(); if (nid) location.hash = `#/projects/${enc(nid)}`; };
  $("#npBtn").onclick = go;
  if ($("#npBtn2")) $("#npBtn2").onclick = go;
}

function renderGantt(ms) {
  const items = (ms || []).filter((m) => m.start && m.end);
  if (!items.length) return emptyState("还没有安排步骤。展开下面的「编辑步骤」添加，或者让 Claude 帮你拆分。");
  const min = Math.min(...items.map((m) => D(m.start).getTime())) - 2 * DAY;
  const max = Math.max(...items.map((m) => D(m.end).getTime())) + 4 * DAY;
  const today = D(todayStr()).getTime();
  const labelW = 210, chartW = 800, rowH = 44, top = 34;
  const W = labelW + chartW + 44, H = top + items.length * rowH + 10;
  const x = (t) => labelW + ((t - min) / (max - min)) * chartW;
  const ticks = [];
  const d0 = new Date(min);
  if ((max - min) / DAY <= 120) {
    d0.setDate(d0.getDate() + ((8 - d0.getDay()) % 7));
    for (let t = d0.getTime(); t <= max; t += 7 * DAY) { const d = new Date(t); ticks.push([t, `${d.getMonth() + 1}/${d.getDate()}`]); }
  } else {
    d0.setDate(1); d0.setMonth(d0.getMonth() + 1);
    for (const d = new Date(d0); d.getTime() <= max; d.setMonth(d.getMonth() + 1)) ticks.push([d.getTime(), `${d.getMonth() + 1}月`]);
  }
  const rows = items.map((m, i) => {
    const y = top + i * rowH, st = statusOf(m.status);
    const x1 = x(D(m.start).getTime()), x2 = Math.max(x(D(m.end).getTime() + DAY), x1 + 6), pct = msProgress(m);
    const title = m.title.length > 13 ? m.title.slice(0, 12) + "…" : m.title;
    return `<g><title>${esc(m.title)}（${st.label}，${pct}%）${m.note ? "\n" + esc(m.note) : ""}</title>
      ${i % 2 ? "" : `<rect class="rowbg" x="0" y="${y}" width="${W}" height="${rowH}" rx="6"/>`}
      <text x="12" y="${y + 19}">${esc(title)}</text><text class="sub" x="12" y="${y + 36}">${md(m.start)} – ${md(m.end)}</text>
      <rect x="${x1}" y="${y + 13}" width="${x2 - x1}" height="18" rx="9" style="fill:${st.color};fill-opacity:.22"/>
      <rect x="${x1}" y="${y + 13}" width="${Math.max(((x2 - x1) * pct) / 100, pct ? 18 : 0)}" height="18" rx="9" style="fill:${st.color}"/>
      <text class="pct" x="${x2 + 8}" y="${y + 26}">${pct}%</text></g>`;
  }).join("");
  const tk = ticks.map(([t, l]) => `<g class="tick"><line x1="${x(t)}" x2="${x(t)}" y1="${top - 6}" y2="${H}"/><text x="${x(t)}" y="${top - 13}" text-anchor="middle">${l}</text></g>`).join("");
  const td = today >= min && today <= max ? `<g class="today"><line x1="${x(today)}" x2="${x(today)}" y1="${top - 8}" y2="${H}"/><text x="${x(today) + 5}" y="${top - 13}">今天</text></g>` : "";
  return `<svg class="gantt" viewBox="0 0 ${W} ${H}" width="100%" style="min-width:720px" role="img" aria-label="项目步骤时间线">${tk}${rows}${td}</svg>`;
}

function flatFiles(nodes, out = []) { for (const n of nodes || []) { if (n.type === "file") out.push(n); else flatFiles(n.children, out); } return out; }

async function renderProject(id) {
  let cur;
  try { cur = await api.get(`/api/projects/${enc(id)}`); }
  catch { setMain(`<div class="page">${emptyState("找不到这个项目。", `<a class="btn" href="#/projects">回到项目列表</a>`)}</div>`); return; }
  const dirty = { steps: false };
  let editPlace = -1;
  leaveGuard = () => dirty.steps;

  const draw = async () => {
    const p = cur.project, tl = cur.timeline, ms = tl.milestones || [];
    const pct = projectProgress(ms), nx = nextMilestone(ms);
    const wasOpen = $("details.fold")?.open;
    const refs = p.refs || [];
    setMain(`<div class="page" style="--pc:${pcVar(id, p)};--tint:${tintVar(id, p)}">
      <div class="doc-top"><a class="crumb" href="#/projects">${icon("back")}全部项目</a><span class="spacer"></span>
        <button class="btn sm ghost" id="editInfo">${icon("edit")}编辑信息</button>
        <button class="icon-btn" id="projMenu" aria-label="更多操作">${icon("more")}</button></div>
      <div class="page-head proj-head"><div>
        <h1><span class="dot"></span><span class="pn">${esc(p.name || id)}</span> <span class="pill">${esc(p.status || "")}</span> <button class="vis-chip" id="projVis" hidden></button></h1>
        <div class="sub">${esc(p.description || "还没有项目描述。")}</div>
        ${(p.tags || []).length ? `<div class="row" style="margin-top:10px">${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : ""}
      </div></div>
      <div id="infoForm"></div>

      <div class="now-card"><span class="big">${pct}%</span>
        <div class="t">${nx ? `<b>现在在做：${esc(nx.title)}</b><span>第 ${ms.indexOf(nx) + 1} 步，共 ${ms.length} 步${p.deadline ? ` · 目标日期 ${md(p.deadline)}` : ""}</span>`
          : `<b>${ms.length ? "所有步骤都完成了" : "先给这个项目安排几步吧"}</b><span>${ms.length ? "可以回顾一下这段旅程" : "把大目标拆成几个 1 到 3 周能完成的小步骤"}</span>`}</div></div>

      <section class="card" style="margin-bottom:16px">
            <h2><span>步骤</span> <span class="legend">${["todo", "doing", "done", "paused"].map((k) => `<span><i style="background:${STATUS[k].color}"></i>${STATUS[k].label}</span>`).join("")}</span></h2>
            <div class="gantt-wrap">${renderGantt(ms)}</div>
            <details class="fold" ${wasOpen || dirty.steps ? "open" : ""}>
              <summary>${icon("edit")}编辑步骤</summary>
              <div class="scroll-x"><table class="grid" id="msTable"><thead><tr><th style="min-width:150px">步骤</th><th style="width:140px">开始</th><th style="width:140px">结束</th><th style="width:104px">状态</th><th style="width:70px">进度</th><th style="min-width:110px">备注</th><th style="width:36px"></th></tr></thead>
              <tbody>${ms.map((m, i) => `<tr data-i="${i}">
                <td><input data-k="title" value="${esc(m.title)}" aria-label="步骤名称"></td>
                <td><input data-k="start" type="date" value="${esc(m.start)}" aria-label="开始"></td>
                <td><input data-k="end" type="date" value="${esc(m.end)}" aria-label="结束"></td>
                <td><select data-k="status" aria-label="状态">${["todo", "doing", "done", "paused"].map((k) => `<option value="${k}" ${(m.status === "blocked" ? "paused" : m.status) === k ? "selected" : ""}>${STATUS[k].label}</option>`).join("")}</select></td>
                <td><input data-k="progress" type="number" min="0" max="100" value="${esc(m.progress ?? 0)}" aria-label="进度"></td>
                <td><input data-k="note" value="${esc(m.note || "")}" aria-label="备注"></td>
                <td><button class="icon-btn" data-del="${i}" aria-label="删除这一步">${icon("x")}</button></td></tr>`).join("")}</tbody></table></div>
              <div class="row" style="margin-top:12px"><button class="btn sm" id="addMs">${icon("plus")}添加一步</button><button class="btn sm primary" id="saveTl">保存</button>
                <span class="faint" style="font-size:12.5px">${dirty.steps ? "有改动还没保存" : "Claude 帮你更新进度后，这里会自动刷新"}</span></div>
            </details>
      </section>
      <section class="card code-card" id="codeCard" style="margin-bottom:16px"></section>

      <div class="grid-2" style="grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr)">
        <div>
          <section class="card">
            <h2>项目文档 <span class="row"><button class="btn sm ghost" id="newDocFolder">${icon("folderplus")}文件夹</button><button class="btn sm" id="newDoc">${icon("plus")}新文档</button></span></h2>
            <div id="docTree"></div>
          </section>

          <section class="card">
            <h2>成长记录</h2>
            <div class="row" style="margin-bottom:16px"><input class="input" id="logText" placeholder="今天在这个项目上做了什么、想到了什么？" style="flex:1"><button class="btn primary" id="addLog">记下</button></div>
            <ul class="journey">${[...(tl.log || [])].reverse().slice(0, 40).map((l) => `<li class="${l.by === "claude" ? "by-claude" : ""}"><div class="meta">${esc(l.date)} · ${l.by === "claude" ? "Claude" : "我"}</div><div>${esc(l.text)}</div></li>`).join("") || `<li class="faint">还没有记录</li>`}</ul>
          </section>
        </div>

        <div>
          <section class="card">
            <h2>随手记</h2>
            <textarea class="textarea" id="quick" placeholder="看项目时想到什么就写下来，会存进这个项目的「随手记」文档"></textarea>
            <div class="row" style="margin-top:10px"><span class="faint" style="font-size:12.5px">Ctrl + Enter 保存</span><span class="spacer"></span><button class="btn sm primary" id="quickSave">保存</button></div>
          </section>

          <section class="card">
            <h2>项目资料 <button class="btn sm" id="addRef">${icon("plus")}添加</button></h2>
            <p class="faint" style="margin:-6px 0 10px;font-size:13px">把相关的笔记和知识点放在这里，随时点开参考。</p>
            ${refs.length ? `<ul class="recent">${refs.map((r, i) => { const k = KIND[r.split("/")[0]] || KIND.notes; return `<li><a href="#" data-ref="${i}">
              <span class="kicon" style="--tint:${k.tint}">${icon(k.icon)}</span><span class="t"><b>${esc(stem(r))}</b><small>${k.label}</small></span>
              <button class="icon-btn" data-unref="${i}" aria-label="移出项目资料">${icon("x")}</button></a></li>`; }).join("")}</ul>`
              : `<div class="faint" style="font-size:13.5px">还没有添加资料</div>`}
          </section>

          <section class="card">
            <h2>电脑上的位置</h2>
            ${(p.paths || []).length ? `<ul class="places">${p.paths.map((x, i) => `<li>
              <span class="kind">${icon(PLACE_KINDS[x.kind] || "file")}</span>
              <span style="min-width:0"><b>${esc(x.label)}</b><code>${esc(x.path)}</code></span>
              <span class="acts">${INFO.local ? `<button class="icon-btn" data-open="${i}" title="打开" aria-label="打开">${icon("open")}</button>` : ""}
                <button class="icon-btn" data-pmenu="${i}" aria-label="更多">${icon("more")}</button></span></li>`).join("")}</ul>`
              : `<div class="faint" style="font-size:13.5px">记下项目文件夹、配置文件、数据集的位置，以后一点就能打开。</div>`}
            <form class="place-form" id="placeForm">
              <input class="input" name="label" placeholder="名称，例如 项目代码" required>
              <select class="select" name="kind">${Object.keys(PLACE_KINDS).map((k) => `<option>${k}</option>`).join("")}</select>
              <input class="input" name="path" placeholder="D:\\projects\\my-project" required style="font-family:var(--font-mono);font-size:13px">
              <button class="btn" id="placeSubmit">${icon("plus")}添加</button>
            </form>
          </section>
        </div>
      </div>
    </div>`);
    bind();
    drawDocs();
    mountCode(id, p.paths);
    const pv = $("#projVis");
    const showVis = (pub) => { pv.hidden = false; pv.className = "vis-chip" + (pub ? " pub" : ""); pv.innerHTML = pub ? `${icon("globe")}${tr("公开", "Public")}` : `${icon("lock")}${tr("私人", "Private")}`; };
    api.get(`/api/visibility?path=${enc("projects/" + id)}`).then((r) => showVis(r.public)).catch(() => {});
    pv.onclick = () => visibilityDialog(`projects/${id}`, { isDir: true, onChange: (pub) => { showVis(pub); drawDocs(); } });
  };

  const drawDocs = () => {
    const box = $("#docTree");
    if (!box) return;
    const render = (nodes) => nodes.map((n) => n.type === "dir"
      ? `<div class="group"><div class="group-label">${icon("folder")}<span class="t">${esc(n.name)}</span><span class="acts"><button class="icon-btn" data-dmenu="${esc(n.path)}" data-dir="1" aria-label="文件夹操作">${icon("more")}</button></span></div><div class="children">${render(n.children)}</div></div>`
      : `<div class="row" style="flex-wrap:nowrap"><a class="list-item" style="flex:1" href="#/doc/${enc(n.path)}">${esc(stem(n.path))}<small>${ago(n.mtime)}</small></a><button class="icon-btn" data-dmenu="${esc(n.path)}" aria-label="文档操作">${icon("more")}</button></div>`).join("");
    box.innerHTML = cur.docs.length ? render(cur.docs) : `<div class="faint" style="font-size:13.5px">还没有文档</div>`;
    $$("[data-dmenu]", box).forEach((b) => (b.onclick = (e) => { e.preventDefault(); showMenu(b, fileActions(b.dataset.dmenu, { isDir: !!b.dataset.dir, archive: !b.dataset.dir, roots: [`projects/${id}/docs`.split("/")[0], "notes", "knowledge"].slice(1), onChange: reload })); }));
  };

  const reload = async () => { cur = await api.get(`/api/projects/${enc(id)}`); await draw(); };
  const saveTimeline = async (msg = "已保存") => {
    const keep = cur.project;
    cur = await api.put(`/api/projects/${enc(id)}/timeline`, cur.timeline);
    cur.project = keep;
    dirty.steps = false;
    await draw();
    toast(msg);
  };
  const saveProject = async (msg = "已保存") => {
    const keep = dirty.steps ? cur.timeline : null;
    cur = await api.put(`/api/projects/${enc(id)}/project`, cur.project);
    if (keep) cur.timeline = keep;
    await draw();
    toast(msg);
  };

  const bind = () => {
    $$("#msTable tbody tr").forEach((tr) => {
      const i = +tr.dataset.i;
      $$("[data-k]", tr).forEach((inp) => inp.addEventListener("change", () => {
        let v = inp.value;
        if (inp.dataset.k === "progress") v = Math.max(0, Math.min(100, Number(v) || 0));
        cur.timeline.milestones[i][inp.dataset.k] = v;
        if (inp.dataset.k === "status" && v === "done") cur.timeline.milestones[i].progress = 100;
        dirty.steps = true;
        $(".gantt-wrap").innerHTML = renderGantt(cur.timeline.milestones);
      }));
    });
    $$("[data-del]").forEach((b) => (b.onclick = () => { cur.timeline.milestones.splice(+b.dataset.del, 1); dirty.steps = true; draw(); }));
    $("#addMs").onclick = () => {
      const ms = (cur.timeline.milestones = cur.timeline.milestones || []);
      const last = ms[ms.length - 1];
      const start = last?.end ? ymd(new Date(D(last.end).getTime() + DAY)) : todayStr();
      ms.push({ id: "m" + Date.now().toString(36), title: "新的一步", start, end: ymd(new Date(D(start).getTime() + 6 * DAY)), status: "todo", progress: 0, note: "" });
      dirty.steps = true; draw();
    };
    $("#saveTl").onclick = () => saveTimeline();

    const addLog = async () => {
      const text = $("#logText").value.trim();
      if (!text) return;
      (cur.timeline.log = cur.timeline.log || []).push({ date: todayStr(), by: "me", text });
      await saveTimeline("记下了");
    };
    $("#addLog").onclick = addLog;
    $("#logText").onkeydown = (e) => { if (e.key === "Enter") addLog(); };

    const quick = async () => {
      const text = $("#quick").value.trim();
      if (!text) return;
      const qn = tr("随手记", "Quick notes");
      const path = `projects/${id}/docs/${qn}.md`;
      const head = (await fs.exists(path)) ? "" : `# ${qn}\n`;
      await api.postText(`/api/append?path=${enc(path)}`, `${head}\n### ${todayStr()} ${hhmm()}\n\n${text}\n`);
      $("#quick").value = "";
      toast("已存进「随手记」");
      cur = await api.get(`/api/projects/${enc(id)}`);
      drawDocs();
    };
    $("#quickSave").onclick = quick;
    $("#quick").onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); quick(); } };

    $("#addRef").onclick = async () => {
      const pick = await pickPage("把哪一页加入项目资料？", { allowNew: false, roots: ["notes", "knowledge"] });
      if (!pick) return;
      cur.project.refs = [...new Set([...(cur.project.refs || []), pick.path])];
      saveProject("已加入项目资料");
    };
    $$("[data-ref]").forEach((a) => (a.onclick = (e) => { if (e.target.closest("[data-unref]")) return; e.preventDefault(); previewPage(cur.project.refs[+a.dataset.ref]); }));
    $$("[data-unref]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); cur.project.refs.splice(+b.dataset.unref, 1); saveProject("已移出项目资料"); }));

    const form = $("#placeForm");
    form.onsubmit = (e) => {
      e.preventDefault();
      const row = { label: form.label.value.trim(), kind: form.kind.value, path: form.path.value.trim() };
      const paths = (cur.project.paths = cur.project.paths || []);
      if (editPlace >= 0) paths[editPlace] = row; else paths.push(row);
      const msg = editPlace >= 0 ? "已修改" : "已添加";
      editPlace = -1;
      saveProject(msg);
    };
    $$("[data-open]").forEach((b) => (b.onclick = async () => {
      try { await api.post(`/api/projects/${enc(id)}/open`, { path: cur.project.paths[+b.dataset.open].path }); } catch (e) { toast(e.message, 3500); }
    }));
    $$("[data-pmenu]").forEach((b) => (b.onclick = () => {
      const i = +b.dataset.pmenu, x = cur.project.paths[i];
      showMenu(b, [
        { label: "复制路径", icon: "copy", run: async () => { try { await navigator.clipboard.writeText(x.path); toast("已复制路径"); } catch { promptDialog("复制这个路径", "路径", x.path); } } },
        { label: "修改", icon: "edit", run: () => { editPlace = i; form.label.value = x.label; form.kind.value = x.kind in PLACE_KINDS ? x.kind : "其他"; form.path.value = x.path; $("#placeSubmit").textContent = "保存修改"; form.label.focus(); } },
        "-",
        { label: "移除", icon: "trash", danger: true, run: () => { cur.project.paths.splice(i, 1); saveProject("已移除（电脑上的文件不受影响）"); } },
      ]);
    }));

    $("#newDoc").onclick = async () => {
      const name = await promptDialog("新文档", "文档名称", "");
      if (!name) return;
      const path = `projects/${id}/docs/${safeName(name)}.md`;
      await fs.write(path, `# ${name}\n\n`);
      location.hash = `#/doc/${enc(path)}`;
    };
    $("#newDocFolder").onclick = async () => {
      const name = await promptDialog("新建文件夹", "文件夹名称", "");
      if (!name) return;
      await fs.mkdir(`projects/${id}/docs/${safeName(name)}`);
      reload();
    };
    $("#projMenu").onclick = (e) => showMenu(e.currentTarget, [
      { label: "删除这个项目", icon: "trash", danger: true, run: async () => {
        if (!(await confirmDialog(`删除「${cur.project.name}」？`, "项目的步骤、记录和文档都会被删除，不能恢复。电脑上登记的文件夹不受影响。", "删除", true))) return;
        await api.del(`/api/projects/${enc(id)}`);
        toast("已删除");
        location.hash = "#/projects";
      } },
    ]);
    $("#editInfo").onclick = () => {
      const p = cur.project;
      let color = colorIndex(id, p);
      $("#infoForm").innerHTML = `<div class="card" style="margin-bottom:16px">
        <div class="field"><label for="fName">名称</label><input class="input" id="fName" value="${esc(p.name)}"></div>
        <div class="field"><label for="fDesc">描述</label><textarea class="textarea" id="fDesc">${esc(p.description)}</textarea></div>
        <div class="grid-2"><div class="field"><label for="fStatus">状态</label><select class="select" id="fStatus">${PROJECT_STATUS.map((s) => `<option ${p.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
          <div class="field"><label for="fDeadline">目标日期（可不填）</label><input class="input" id="fDeadline" type="date" value="${esc(p.deadline || "")}"></div></div>
        <div class="field"><label>颜色</label><div class="color-pick">${[1, 2, 3, 4, 5, 6].map((n) => `<button type="button" data-c="${n}" style="--pc:var(--pc${n})" class="${n === color ? "on" : ""}" aria-label="颜色 ${n}"></button>`).join("")}</div></div>
        <div class="field"><label for="fTags">标签</label><input class="input" id="fTags" value="${esc((p.tags || []).join("，"))}" placeholder="用逗号分开"></div>
        <div class="row"><button class="btn primary" id="fSave">保存</button><button class="btn ghost" id="fCancel">取消</button></div></div>`;
      $$(".color-pick button").forEach((b) => (b.onclick = () => { color = +b.dataset.c; $$(".color-pick button").forEach((x) => x.classList.toggle("on", x === b)); }));
      $("#fCancel").onclick = () => ($("#infoForm").innerHTML = "");
      $("#fSave").onclick = () => {
        Object.assign(p, { name: $("#fName").value.trim() || p.name, status: $("#fStatus").value, color, description: $("#fDesc").value.trim(),
          tags: $("#fTags").value.split(/[,，、]/).map((s) => s.trim()).filter(Boolean) });
        if ($("#fDeadline").value) p.deadline = $("#fDeadline").value; else delete p.deadline;
        saveProject("项目信息已保存");
      };
      $("#fName").focus();
    };
  };

  await draw();

  // pick up changes made by Claude (or by hand) to project.json / timeline.json
  every(async () => {
    try {
      const st = await api.get(`/api/projects/${enc(id)}/stamp`);
      if (st["timeline.json"] === cur.stamp["timeline.json"] && st["project.json"] === cur.stamp["project.json"]) return;
      if (!dirty.steps && !$("#infoForm")?.innerHTML && !document.activeElement?.matches("input, textarea")) {
        cur = await api.get(`/api/projects/${enc(id)}`);
        await draw();
        toast("项目刚被更新，已刷新");
      } else cur.stamp = st;
    } catch { /* server stopped */ }
  }, 4000);
}

// read-only preview of a note or knowledge page in a side drawer
async function previewPage(path) {
  let f;
  try { f = await fs.read(path); } catch { toast("这一页已经不在了，可能被移动或删除"); return; }
  let dr = $("#drawer");
  if (!dr) { dr = document.createElement("aside"); dr.id = "drawer"; dr.className = "drawer"; document.body.appendChild(dr); }
  dr.innerHTML = `<div class="sp-head"><span>${esc(stem(path))}</span><span class="row"><a class="btn sm" href="${hrefFor(path)}">${icon("edit")}打开编辑</a><button class="icon-btn" id="drClose" aria-label="关闭">${icon("x")}</button></span></div>
    <div class="sp-body prose" id="drBody"></div>`;
  $("#drBody").innerHTML = mdToHtml(f.content);
  renderMermaid($("#drBody"));
  dr.hidden = false;
  $("#drClose").onclick = () => (dr.hidden = true);
  $$("a", dr).forEach((a) => a.addEventListener("click", () => (dr.hidden = true)));
}

async function pageDoc(path) {
  const pid = (path.match(/^projects\/([^/]+)\//) || [])[1];
  setMain(`<div class="page" id="docHost"></div>`);
  await openEditor($("#docHost"), path, { backHref: pid ? `#/projects/${enc(pid)}` : "#/projects", backLabel: "回到项目", archive: true, roots: ["notes", "knowledge"] });
}
