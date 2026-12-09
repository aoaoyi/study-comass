/* Study Compass — photography: albums, uploads with thumbnails, captions, lightbox */
"use strict";

async function pagePhotos(album) {
  if (album) return renderAlbum(album);
  const albums = await api.get("/api/photos");
  setMain(`<div class="page">
    <div class="page-head"><div><h1>摄影</h1><div class="sub">按相册存放照片和图片，每张都可以写下当时的想法。</div></div>
      <button class="btn primary" id="newAlbum">${icon("plus")}新相册</button></div>
    <div class="albums">
      ${albums.map((a) => `<a class="album" href="#/photos/${enc(a.name)}" data-album="${esc(a.name)}">
        <div class="ac">${a.cover ? `<img src="${esc(a.cover)}" alt="" loading="lazy">` : icon("camera")}</div>
        <b>${esc(a.name)}</b><small>${a.count} 张${a.note ? ` · ${esc(a.note.slice(0, 30))}` : ""}</small></a>`).join("")}
      <a class="album add" href="#" id="newAlbum2"><div class="ac">${icon("plus")}</div><b>新相册</b><small>比如：旅行、日常、作品</small></a>
    </div>
  </div>`);
  const create = async (e) => {
    e?.preventDefault();
    const n = await promptDialog("新相册", "相册名称", "", "创建");
    if (!n) return;
    await api.post("/api/photos", { name: n });
    location.hash = `#/photos/${enc(safeName(n))}`;
  };
  $("#newAlbum").onclick = create;
  $("#newAlbum2").onclick = create;
  $$("[data-album]").forEach((a) => a.addEventListener("contextmenu", (e) => { e.preventDefault(); showMenu(a, albumActions(a.dataset.album, () => pagePhotos()), { x: e.clientX, y: e.clientY }); }));
}

function albumActions(name, refresh) {
  return [
    { label: "重命名", icon: "edit", run: async () => {
      const n = await promptDialog("重命名相册", "相册名称", name, "重命名");
      if (!n || n === name) return;
      try { const r = await api.put(`/api/photos/${enc(name)}`, { rename: n }); toast("已重命名"); location.hash = `#/photos/${enc(r.name)}`; refresh(); } catch (e) { toast(e.message); }
    } },
    "-",
    { label: "删除相册", icon: "trash", danger: true, run: async () => {
      if (!(await confirmDialog(`删除相册「${name}」？`, "只能删除空相册。照片可以先移动到别的相册。", "删除", true))) return;
      try { await api.del(`/api/photos/${enc(name)}`); toast("已删除"); location.hash = "#/photos"; } catch (e) { toast(e.message, 3500); }
    } },
  ];
}

async function makeThumb(file) {
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  } catch { return null; } // e.g. HEIC in browsers that cannot decode it
}

async function renderAlbum(name) {
  let data;
  try { data = await api.get(`/api/photos/${enc(name)}`); }
  catch { setMain(`<div class="page">${emptyState("找不到这个相册。", `<a class="btn" href="#/photos">回到摄影</a>`)}</div>`); return; }
  setMain(`<div class="page">
    <div class="doc-top"><a class="crumb" href="#/photos">${icon("back")}全部相册</a><span class="spacer"></span>
      <button class="icon-btn" id="albMenu" aria-label="相册操作">${icon("more")}</button></div>
    <div class="page-head"><div><h1>${esc(data.name)}</h1>
      <input class="input" id="albNote" value="${esc(data.note)}" placeholder="给这个相册写一句话" style="margin-top:10px;max-width:520px;border-color:transparent;background:transparent;padding-left:0"></div>
      <label class="btn primary">${icon("upload")}添加照片<input type="file" id="upFile" accept="image/*,.heic" multiple hidden></label></div>
    <div id="upState" class="faint"></div>
    <div class="photo-grid" id="grid">${data.photos.map((p, i) => `<button data-i="${i}" aria-label="查看照片 ${esc(p.caption || p.file)}"><img src="${esc(p.thumb)}" alt="${esc(p.caption)}" loading="lazy">${p.caption ? `<span class="cap">${esc(p.caption)}</span>` : ""}</button>`).join("")}</div>
    ${data.photos.length ? "" : `<label class="dropzone" id="dz">${icon("camera")}<div>把照片拖到这里，或点击选择</div><input type="file" id="upFile2" accept="image/*,.heic" multiple hidden></label>`}
  </div>`);
  $("#albMenu").onclick = (e) => showMenu(e.currentTarget, albumActions(name, () => {}));
  $("#albNote").onchange = (e) => api.put(`/api/photos/${enc(name)}`, { note: e.target.value }).then(() => toast("已保存"));
  const upload = async (files) => {
    files = files.filter((f) => /^image\//.test(f.type) || /\.heic$/i.test(f.name));
    let n = 0;
    for (const f of files) {
      $("#upState").textContent = `正在添加 ${++n} / ${files.length}…`;
      const date = f.lastModified ? ymd(new Date(f.lastModified)) : "";
      try {
        const r = await api.postBin(`/api/photos/${enc(name)}/upload?name=${enc(f.name)}`, f);
        const th = await makeThumb(f);
        if (th) await api.putText(`/api/photos/${enc(name)}/${enc(r.file)}/thumb`, th);
        void date;
      } catch (e) { toast(`${f.name}：${e.message}`); }
    }
    toast(`添加了 ${files.length} 张照片`);
    renderAlbum(name);
  };
  $("#upFile").onchange = (e) => upload([...e.target.files]);
  if ($("#upFile2")) $("#upFile2").onchange = (e) => upload([...e.target.files]);
  const page = $("#main");
  page.ondragover = (e) => { e.preventDefault(); };
  page.ondrop = (e) => { e.preventDefault(); upload([...e.dataTransfer.files]); };
  $$("#grid button").forEach((b) => (b.onclick = () => lightbox(name, data.photos, +b.dataset.i)));
}

async function lightbox(album, photos, i) {
  let lb = $("#lightbox");
  if (!lb) { lb = document.createElement("div"); lb.id = "lightbox"; lb.className = "lightbox"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-label", "照片"); document.body.appendChild(lb); }
  const close = () => { lb.remove(); document.removeEventListener("keydown", key); renderAlbum(album); };
  const show = () => {
    const p = photos[i];
    lb.innerHTML = `<div class="stage"><img src="${esc(p.url)}" alt="${esc(p.caption)}">
        ${i > 0 ? `<button class="nav-btn prev" aria-label="上一张">${icon("back")}</button>` : ""}
        ${i < photos.length - 1 ? `<button class="nav-btn next" aria-label="下一张">${icon("next")}</button>` : ""}</div>
      <aside>
        <div class="row"><span class="faint" style="font-size:13px">${i + 1} / ${photos.length}</span><span class="spacer"></span>
          <button class="icon-btn" id="lbMenu" aria-label="更多操作">${icon("more")}</button><button class="icon-btn" id="lbClose" aria-label="关闭">${icon("x")}</button></div>
        <label for="lbCap">想法</label><textarea id="lbCap" placeholder="这张照片背后的故事…">${esc(p.caption)}</textarea>
        <label for="lbDate">日期</label><input id="lbDate" type="date" value="${esc(p.date)}">
        <span class="faint" style="font-size:12px">${esc(p.file)}</span>
      </aside>`;
    $("#lbClose").onclick = close;
    $(".prev", lb)?.addEventListener("click", () => { i--; show(); });
    $(".next", lb)?.addEventListener("click", () => { i++; show(); });
    const saveMeta = () => api.put(`/api/photos/${enc(album)}/${enc(p.file)}`, { caption: $("#lbCap").value, date: $("#lbDate").value }).then(() => { p.caption = $("#lbCap").value; p.date = $("#lbDate").value; });
    $("#lbCap").onchange = saveMeta;
    $("#lbDate").onchange = saveMeta;
    $("#lbMenu").onclick = async (e) => {
      const albums = (await api.get("/api/photos")).map((a) => a.name).filter((n) => n !== album);
      const toAlbum = async (op) => {
        let target = null;
        if (!albums.length) target = await promptDialog(op === "move" ? "移动到新相册" : "复制到新相册", "相册名称", "");
        else target = await new Promise((resolve) => {
          let done = false;
          const dlg = openDialog({ title: op === "move" ? "移动到哪个相册？" : "复制到哪个相册？", body: `<div class="pick-list">${albums.map((n) => `<button data-a="${esc(n)}">${icon("camera")}<span>${esc(n)}</span></button>`).join("")}</div>`, foot: `<button class="btn ghost" data-close>取消</button>` });
          $$("[data-a]", dlg).forEach((b) => (b.onclick = () => { done = true; dlg.close(); resolve(b.dataset.a); }));
          dlg.addEventListener("close", () => { if (!done) resolve(null); }, { once: true });
        });
        if (!target) return;
        await api.post(`/api/photos/${enc(album)}/${enc(p.file)}/${op}`, { album: target });
        toast(op === "move" ? `已移动到「${target}」` : `已复制到「${target}」`);
        if (op === "move") { photos.splice(i, 1); if (!photos.length) return close(); i = Math.min(i, photos.length - 1); show(); }
      };
      showMenu(e.currentTarget, [
        { label: "移动到其他相册", icon: "move", run: () => toAlbum("move") },
        { label: "复制到其他相册", icon: "copy", run: () => toAlbum("copy") },
        { label: "下载原图", icon: "download", run: () => { const a = document.createElement("a"); a.href = p.url; a.download = p.file; a.click(); } },
        "-",
        { label: "删除照片", icon: "trash", danger: true, run: async () => {
          if (!(await confirmDialog("删除这张照片？", "删除后不能恢复。", "删除", true))) return;
          await api.del(`/api/photos/${enc(album)}/${enc(p.file)}`);
          photos.splice(i, 1);
          if (!photos.length) return close();
          i = Math.min(i, photos.length - 1); show();
        } },
      ]);
    };
  };
  const key = (e) => {
    if (document.activeElement?.matches("textarea, input")) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft" && i > 0) { i--; show(); }
    if (e.key === "ArrowRight" && i < photos.length - 1) { i++; show(); }
  };
  document.addEventListener("keydown", key);
  show();
}
