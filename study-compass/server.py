#!/usr/bin/env python3
"""Study Compass — a local-first companion for learning and personal growth.

Runs a small web server on 127.0.0.1 using only the Python standard library.
Your data lives as plain files (Markdown, JSON, images, books) in a "vault"
folder, so you, git and Claude can all read and edit it directly.

    python server.py                 # data in ./vault (created from vault.example on first run)
    python server.py --vault D:/StudyVault --port 8765
    python server.py --lan           # also open it on your iPad / phone (same Wi-Fi)
"""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import platform
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import webbrowser
from datetime import datetime
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ai  # noqa: E402
import kb  # noqa: E402
import library  # noqa: E402
import publish  # noqa: E402
import repo  # noqa: E402
import websearch  # noqa: E402

APP_ROOT = Path(__file__).resolve().parent
WEB_DIR = APP_ROOT / "web"
EXAMPLE_VAULT = APP_ROOT / "vault.example"
VERSION = "0.5.0"

TEXT_EXTS = {".md", ".txt", ".mmd"}
SERVE_EXTS = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
              ".webp": "image/webp", ".svg": "image/svg+xml", ".pdf": "application/pdf", ".heic": "image/heic"}
PHOTO_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic"}
PROJECT_ID = re.compile(r"^[A-Za-z0-9_\-]{1,64}$")
ITEM_ID = re.compile(r"^[A-Za-z0-9_\-]{1,80}$")
MAX_BODY = 300 * 1024 * 1024
WIKILINK = re.compile(r"\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]")

VAULT: Path = APP_ROOT / "vault"
LAN_MODE = False
TOKEN = ""
LOCK = threading.Lock()

mimetypes.add_type("text/javascript", ".mjs")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")


# ---------------------------------------------------------------- helpers
def now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def today() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def safe_path(rel: str) -> Path:
    """Resolve a vault-relative path and refuse anything outside the vault."""
    if not rel or "\x00" in rel:
        raise ValueError("empty path")
    rel = rel.replace("\\", "/").lstrip("/")
    p = (VAULT / rel).resolve()
    vault = VAULT.resolve()
    if p != vault and vault not in p.parents:
        raise ValueError("path escapes vault")
    return p


def rel_of(p: Path) -> str:
    return p.resolve().relative_to(VAULT.resolve()).as_posix()


def atomic_write(p: Path, data: bytes) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_bytes(data)
    os.replace(tmp, p)


def read_json(p: Path, default):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def write_json(p: Path, obj) -> None:
    atomic_write(p, (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))


def safe_name(s: str) -> str:
    return re.sub(r'[\\/:*?"<>|#\[\]]+', "-", s).strip().strip(".")[:80] or "untitled"


def project_dir(pid: str) -> Path:
    if not PROJECT_ID.match(pid):
        raise ValueError("bad project id")
    return VAULT / "projects" / pid


def item_dir(bid: str) -> Path:
    if not ITEM_ID.match(bid):
        raise ValueError("bad id")
    d = VAULT / "library" / bid
    if not (d / "meta.json").exists():
        raise FileNotFoundError
    return d


def album_dir(name: str) -> Path:
    d = safe_path("photos/" + name)
    if d.parent != (VAULT / "photos").resolve():
        raise ValueError("bad album")
    return d


def tree(root: Path) -> list:
    out = []
    if not root.exists():
        return out
    for child in sorted(root.iterdir(), key=lambda c: (c.is_file(), c.name.lower())):
        if child.name.startswith(".") or child.name.endswith(".tmp"):
            continue
        if child.is_dir():
            out.append({"type": "dir", "name": child.name, "path": rel_of(child), "children": tree(child)})
        elif child.suffix.lower() in TEXT_EXTS:
            st = child.stat()
            out.append({"type": "file", "name": child.name, "path": rel_of(child), "mtime": st.st_mtime, "size": st.st_size})
    return out


def md_files(sub: str = ""):
    base = VAULT / sub if sub else VAULT
    if not base.exists():
        return
    for p in base.rglob("*.md"):
        if p.is_file() and "library" not in p.relative_to(VAULT).parts[:1]:
            yield p


def open_in_os(target: Path) -> None:
    system = platform.system()
    if system == "Windows":
        if target.is_dir():
            os.startfile(str(target))  # type: ignore[attr-defined]
        else:
            subprocess.Popen(["explorer", "/select,", str(target)])
    elif system == "Darwin":
        subprocess.Popen(["open", "-R", str(target)] if target.is_file() else ["open", str(target)])
    else:
        subprocess.Popen(["xdg-open", str(target if target.is_dir() else target.parent)])


def jpeg_date(data: bytes) -> str:
    """Best-effort EXIF DateTimeOriginal from a JPEG, as YYYY-MM-DD."""
    m = re.search(rb"(\d{4}):(\d{2}):(\d{2}) \d{2}:\d{2}:\d{2}", data[:200000])
    if m:
        y, mo, d = (x.decode() for x in m.groups())
        if 1990 < int(y) < 2100:
            return f"{y}-{mo}-{d}"
    return ""


# ---------------------------------------------------------------- handler
# ---------------------------------------------------------------- side data that follows pages around
META_FILES = ("graph.json", "visibility.json")


def move_meta(old: str, new: str | None):
    """Keep graph relations and public/private marks pointing at the right page after a move, rename or delete."""
    def fix(path):
        if path == old:
            return new
        if isinstance(path, str) and path.startswith(old + "/"):
            return None if new is None else new + path[len(old):]
        return path

    for name in META_FILES:
        f = VAULT / ".study" / name
        if not f.exists():
            continue
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except ValueError:
            continue
        if name == "graph.json":
            rels = []
            for r in data.get("relations", []):
                a, b = fix(r.get("from")), fix(r.get("to"))
                if a and b:
                    rels.append({**r, "from": a, "to": b})
            data["relations"] = rels
            for c in data.get("concepts", []):
                c["pages"] = [x for x in (fix(p) for p in c.get("pages", [])) if x]
        else:
            data["items"] = {fix(k): v for k, v in data.get("items", {}).items() if fix(k)}
        atomic_write(f, json.dumps(data, ensure_ascii=False, indent=1).encode("utf-8"))


def load_visibility() -> dict:
    try:
        return json.loads((VAULT / ".study" / "visibility.json").read_text(encoding="utf-8")).get("items", {})
    except (OSError, ValueError):
        return {}


def is_public(rel: str, vis: dict | None = None) -> bool:
    """A page is public if it, or the nearest folder above it that has a setting, is marked public."""
    vis = load_visibility() if vis is None else vis
    parts = rel.split("/")
    for i in range(len(parts), 0, -1):
        v = vis.get("/".join(parts[:i]))
        if v in ("public", "private"):
            return v == "public"
    return False


KB_INDEX = None


def kb_index():
    global KB_INDEX
    if KB_INDEX is None or KB_INDEX.vault != VAULT:
        KB_INDEX = kb.Index(VAULT)
    return KB_INDEX


class Handler(SimpleHTTPRequestHandler):
    server_version = "StudyCompass/" + VERSION
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".js": "text/javascript"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def log_message(self, fmt, *args):
        if os.environ.get("SC_DEBUG"):
            super().log_message(fmt, *args)

    def end_headers(self):
        if self.path.startswith(("/", "/index.html")) and not self.path.startswith(("/api/", "/vault/")):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    # ---- plumbing
    def send_json(self, obj, status=HTTPStatus.OK):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def fail(self, msg, status=HTTPStatus.BAD_REQUEST):
        self.send_json({"error": msg}, status)

    def body_bytes(self) -> bytes:
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            raise ValueError("文件太大了（上限 300 MB）")
        return self.rfile.read(n) if n else b""

    def body_json(self):
        raw = self.body_bytes()
        return json.loads(raw.decode("utf-8")) if raw else {}

    def is_local(self) -> bool:
        ip = self.client_address[0]
        return ip in ("127.0.0.1", "::1") or ip.startswith("::ffff:127.")

    def cookie(self, name):
        for part in (self.headers.get("Cookie") or "").split(";"):
            k, _, v = part.strip().partition("=")
            if k == name:
                return v
        return None

    def same_origin(self) -> bool:
        origin = self.headers.get("Origin")
        return origin is None or urlparse(origin).netloc == self.headers.get("Host", "")

    # ---- routing
    def route(self, method: str):
        url = urlparse(self.path)
        path = unquote(url.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        try:
            if not self.is_local():
                if not LAN_MODE:
                    return self.fail("forbidden", HTTPStatus.FORBIDDEN)
                if q.get("token") == TOKEN:
                    self.send_response(HTTPStatus.SEE_OTHER)
                    self.send_header("Set-Cookie", f"sc_token={TOKEN}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000")
                    self.send_header("Location", url.path or "/")
                    self.end_headers()
                    return
                if self.cookie("sc_token") != TOKEN:
                    return self.fail("需要访问口令：请用电脑上 Study Compass 窗口里显示的完整链接打开", HTTPStatus.UNAUTHORIZED)
            elif path.startswith(("/api/", "/vault/")):
                # guard against DNS rebinding: only answer to our own loopback host name
                host = self.headers.get("Host", "").rsplit(":", 1)[0].strip("[]")
                if host not in ("127.0.0.1", "localhost", "::1"):
                    return self.fail("unexpected host", HTTPStatus.FORBIDDEN)
            if path.startswith("/api/"):
                if method != "GET" and not self.same_origin():
                    return self.fail("cross-origin request refused", HTTPStatus.FORBIDDEN)
                return self.api(method, [p for p in path[5:].split("/") if p], q)
            if path.startswith("/vault/") and method == "GET":
                return self.serve_vault_file(path[7:])
            if method == "GET":
                return super().do_GET()
            return self.fail("not found", HTTPStatus.NOT_FOUND)
        except FileNotFoundError:
            self.fail("找不到这个文件，它可能已被移动或删除", HTTPStatus.NOT_FOUND)
        except (ai.AIError, websearch.WebError, publish.PublishError, repo.RepoError) as e:
            self.fail(str(e), HTTPStatus.BAD_GATEWAY)
        except (ValueError, json.JSONDecodeError) as e:
            self.fail(str(e))
        except Exception as e:  # keep the server alive
            self.fail(f"出错了：{e}", HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_GET(self):
        self.route("GET")

    def do_POST(self):
        self.route("POST")

    def do_PUT(self):
        self.route("PUT")

    def do_DELETE(self):
        self.route("DELETE")

    def serve_vault_file(self, rel):
        p = safe_path(rel)
        ctype = SERVE_EXTS.get(p.suffix.lower())
        if not ctype or not p.is_file():
            return self.fail("not found", HTTPStatus.NOT_FOUND)
        data = p.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Content-Security-Policy", "script-src 'none'; sandbox")
        self.send_header("Cache-Control", "private, max-age=3600")
        self.end_headers()
        self.wfile.write(data)

    # ---- API
    def api(self, method, parts, q):
        head = parts[0] if parts else ""
        handler = getattr(self, f"api_{head}", None)
        if handler is None:
            return self.fail("unknown endpoint", HTTPStatus.NOT_FOUND)
        return handler(method, parts[1:], q)

    def api_info(self, method, rest, q):
        return self.send_json({"vault": str(VAULT.resolve()), "version": VERSION, "os": platform.system(),
                               "local": self.is_local(), "lan": LAN_MODE, "git": (APP_ROOT / ".git").exists()})

    def api_quit(self, method, rest, q):
        if method != "POST" or not self.is_local():
            return self.fail("forbidden", HTTPStatus.FORBIDDEN)
        self.send_json({"ok": True})
        threading.Thread(target=self.server.shutdown, daemon=True).start()

    def api_update(self, method, rest, q):
        """git pull the app folder (only the program; your vault/ and config are never touched)."""
        if method != "POST" or not self.is_local():
            return self.fail("forbidden", HTTPStatus.FORBIDDEN)
        if not (APP_ROOT / ".git").exists() or not shutil.which("git"):
            return self.fail("这个文件夹不是用 git 安装的，请按 README 重新用 git clone 安装后再用自动更新")
        try:
            before = subprocess.run(["git", "rev-parse", "HEAD"], cwd=APP_ROOT, capture_output=True, text=True, timeout=20).stdout.strip()
            r = subprocess.run(["git", "pull", "--ff-only"], cwd=APP_ROOT, capture_output=True, text=True, timeout=120)
            after = subprocess.run(["git", "rev-parse", "HEAD"], cwd=APP_ROOT, capture_output=True, text=True, timeout=20).stdout.strip()
        except (OSError, subprocess.TimeoutExpired) as e:
            return self.fail(f"检查更新失败：{e}")
        out = (r.stdout + r.stderr).strip()
        if r.returncode != 0:
            return self.fail("更新没有成功（可能是网络问题，或者你改过程序文件）：\n" + out[-800:])
        return self.send_json({"updated": before != after, "output": out[-2000:]})

    def api_restart(self, method, rest, q):
        if method != "POST" or not self.is_local():
            return self.fail("forbidden", HTTPStatus.FORBIDDEN)
        self.send_json({"ok": True})

        # start the new copy first (it keeps retrying the port for a few seconds), then stop this one
        env = dict(os.environ, SC_RESTART="1")
        args = [a for a in sys.argv[1:] if a not in ("--app", "--no-browser")] + ["--no-browser"]
        subprocess.Popen([sys.executable, str(APP_ROOT / "server.py"), *args], cwd=APP_ROOT, env=env,
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0)
        threading.Thread(target=self.server.shutdown, daemon=True).start()

    # settings & AI -------------------------------------------------------
    def api_settings(self, method, rest, q):
        if method == "GET":
            return self.send_json(ai.public_config())
        if method == "PUT":
            return self.send_json(ai.save_config(self.body_json()))
        return self.fail("method not allowed", HTTPStatus.METHOD_NOT_ALLOWED)

    def api_ai(self, method, rest, q):
        if method != "POST":
            return self.fail("method not allowed", HTTPStatus.METHOD_NOT_ALLOWED)
        b = self.body_json()
        task = rest[0] if rest else b.get("task", "")
        if task == "test":
            return self.send_json({"text": ai.chat("Reply with the single word: OK", "ping", max_tokens=10)})
        if task == "translate":
            return self.send_json({"text": ai.translate(b.get("text", ""))})
        if task == "translate-batch":
            return self.send_json({"items": ai.translate_batch([str(x) for x in b.get("paragraphs", [])][:12])})
        if task == "explain":
            return self.send_json({"text": ai.explain(b.get("text", ""), b.get("context", ""))})
        if task == "ask":
            return self.send_json({"text": ai.ask(b.get("question", ""), b.get("text", ""))})
        if task == "generate":
            if b.get("web"):
                found = websearch.research(b.get("topic", ""))
                return self.send_json({"text": ai.generate_doc_web(b.get("topic", ""), found, b.get("hint", "")),
                                       "web": [{"title": w["title"], "url": w["url"]} for w in found]})
            return self.send_json({"text": ai.generate_doc(b.get("topic", ""), b.get("hint", ""))})
        if task == "websearch":
            return self.send_json({"results": websearch.search(b.get("query", ""), 8)})
        if task == "followup":
            return self.send_json({"text": ai.followup(b.get("doc", ""), b.get("question", ""))})
        return self.fail("unknown AI task")

    # knowledge base: split, ask, graph ------------------------------------
    def api_kb(self, method, rest, q):
        op = rest[0] if rest else ""
        roots = tuple(r for r in q.get("roots", "knowledge,notes").split(",") if r in ("knowledge", "notes", "projects")) or ("knowledge",)
        if op == "search" and method == "GET":
            return self.send_json({"results": kb_index().search(q.get("q", ""), k=int(q.get("k", 10)), roots=roots)})
        if op == "graph" and method == "GET":
            g = kb.graph(VAULT, kb_index(), roots=roots, meta=kb.load_meta(VAULT))
            vis = load_visibility()
            for n in g["nodes"]:
                n["public"] = is_public(n["id"], vis)
            return self.send_json(g)
        if method != "POST":
            return self.fail("method not allowed", HTTPStatus.METHOD_NOT_ALLOWED)
        b = self.body_json()
        en = ai.ui_en()
        if op == "split":
            return self.send_json(kb.split_markdown(b.get("markdown", ""), b.get("title", ""), en=en))
        if op == "split-ai":
            md = b.get("markdown", "")
            base = kb.split_markdown(md, b.get("title", ""), en=en)
            body = md
            if md.lstrip().startswith("# "):
                body = md.lstrip().split("\n", 1)[1] if "\n" in md.lstrip() else ""
            paras, shown = kb.outline_input(body)
            marks = ai.outline(base["title"], shown)
            return self.send_json(kb.split_at(paras, marks, base["title"]))
        if op == "split-save":
            return self.kb_split_save(b, en)
        if op == "ask":
            question = str(b.get("question", "")).strip()
            if not question:
                raise ValueError("请先输入问题")
            passages = kb_index().search(question, k=8, roots=roots)
            found, web_error = [], ""
            if b.get("web"):
                try:
                    found = websearch.research(question, n=5, read=3)
                except websearch.WebError as e:
                    web_error = str(e)
            sources = [{"n": i, "kind": "page", **p} for i, p in enumerate(passages, 1)]
            sources += [{"n": j, "kind": "web", "title": w["title"], "url": w["url"], "text": (w.get("text") or w.get("snippet", ""))[:600]}
                        for j, w in enumerate(found, len(passages) + 1)]
            if not passages and not found:
                return self.send_json({"answer": "", "sources": [], "empty": True, "web_error": web_error})
            try:
                answer = ai.kb_answer(question, passages, found)
                return self.send_json({"answer": answer, "sources": sources, "web_error": web_error})
            except ai.AIError as e:
                return self.send_json({"answer": "", "sources": sources, "ai_error": str(e), "web_error": web_error})
        if op == "relate":
            g = kb.graph(VAULT, kb_index(), roots=roots)
            folder = str(b.get("folder", "")).strip("/")
            pages = [n for n in g["nodes"] if not folder or n["id"].startswith(folder + "/")]
            pages.sort(key=lambda n: -n["degree"])
            pages = pages[:80]
            if len(pages) < 2:
                raise ValueError("至少需要两页知识才能整理关系")
            found = ai.relations(kb.page_digest(VAULT, [n["id"] for n in pages]))
            meta = kb.load_meta(VAULT)
            ids = {n["id"] for n in pages}
            meta["relations"] = [r for r in meta.get("relations", []) if not (r["from"] in ids and r["to"] in ids)] + found["relations"]
            meta["concepts"] = [c for c in meta.get("concepts", []) if not set(c.get("pages", [])) & ids] + found["concepts"]
            kb.save_meta(VAULT, meta)
            return self.send_json({"relations": len(found["relations"]), "concepts": len(found["concepts"])})
        return self.fail("unknown operation")

    def kb_split_save(self, b, en):
        """Write a split document as a folder: an overview page plus one page per section."""
        dir_ = safe_path(b.get("dir", "knowledge"))
        title = safe_name(b.get("title") or ("Untitled" if en else "未命名"))
        parts = [p for p in b.get("parts", []) if isinstance(p, dict) and str(p.get("markdown", "")).strip()]
        if not parts:
            raise ValueError("没有可以保存的小节")
        folder = dir_ / title
        i = 2
        while folder.exists():
            folder = dir_ / f"{title} {i}"
            i += 1
        folder.mkdir(parents=True)
        width = max(2, len(str(len(parts))))
        names = []
        for n, part in enumerate(parts, 1):
            name = safe_name(f"{str(n).zfill(width)} {part.get('title') or n}")[:80]
            names.append(name)
        overview = folder / f"{title}.md"
        back = (f"> Part {{n}} of [[{title}]]" if en else f"> [[{title}]] 的第 {{n}} 部分")
        nav_prev, nav_next = ("Previous", "Next") if en else ("上一节", "下一节")
        for n, (part, name) in enumerate(zip(parts, names), 1):
            nav = []
            if n > 1:
                nav.append(f"{nav_prev}：[[{names[n - 2]}]]" if not en else f"{nav_prev}: [[{names[n - 2]}]]")
            if n < len(parts):
                nav.append(f"{nav_next}：[[{names[n]}]]" if not en else f"{nav_next}: [[{names[n]}]]")
            text = f"# {part.get('title') or name}\n\n{back.format(n=n)}\n\n{part['markdown'].strip()}\n"
            if nav:
                text += "\n---\n\n" + " · ".join(nav) + "\n"
            atomic_write(folder / f"{name}.md", text.encode("utf-8"))
        intro = str(b.get("intro", "")).strip()
        lines = [f"# {title}", ""]
        if b.get("source"):
            lines += [(f"Imported from {b['source']}, split into {len(parts)} parts." if en else f"导入自 {b['source']}，拆分成 {len(parts)} 个部分。"), ""]
        if intro:
            lines += [intro, ""]
        lines += ["## Contents" if en else "## 目录", ""] + [f"- [[{nm}]]" for nm in names]
        atomic_write(overview, ("\n".join(lines) + "\n").encode("utf-8"))
        moved = ""
        src = b.get("original")
        if src:
            orig = safe_path(src)
            if orig.exists() and orig.suffix.lower() == ".md":
                if b.get("keep_original", True):
                    dst = folder / safe_name(f"{title}（{'full text' if en else '全文'}）.md")
                    old_rel = rel_of(orig)
                    orig.rename(dst)
                    move_meta(old_rel, rel_of(dst))
                    moved = rel_of(dst)
                else:
                    move_meta(rel_of(orig), None)
                    orig.unlink()
        return self.send_json({"folder": rel_of(folder), "overview": rel_of(overview), "parts": len(parts), "original": moved})

    # overview ------------------------------------------------------------
    def api_overview(self, method, rest, q):
        projects = []
        base = VAULT / "projects"
        if base.exists():
            for d in sorted(base.iterdir()):
                if (d / "project.json").exists():
                    projects.append({"id": d.name, "project": read_json(d / "project.json", {}),
                                     "timeline": read_json(d / "timeline.json", {"milestones": [], "log": []})})
        recent = []
        for p in md_files():
            rel = rel_of(p)
            kind = rel.split("/")[0]
            if kind in ("notes", "knowledge", "projects"):
                recent.append({"path": rel, "name": p.stem, "kind": kind, "mtime": p.stat().st_mtime})
        for m in library.list_items(VAULT / "library")[:20]:
            if m.get("lastRead"):
                t = datetime.fromisoformat(m["lastRead"]).timestamp()
                recent.append({"path": m["id"], "name": m["title"], "kind": "library", "mtime": t, "progress": m.get("progress", 0)})
        recent.sort(key=lambda r: -r["mtime"])
        photos = sum(1 for p in (VAULT / "photos").rglob("*") if p.suffix.lower() in PHOTO_EXTS and ".thumb" not in p.name) if (VAULT / "photos").exists() else 0
        stats = {
            "knowledge": sum(1 for _ in md_files("knowledge")),
            "notes": sum(1 for _ in md_files("notes")),
            "books": len(library.list_items(VAULT / "library")),
            "photos": photos,
        }
        return self.send_json({"projects": projects, "recent": recent[:10], "today": today(), "stats": stats})

    # projects ------------------------------------------------------------
    def api_projects(self, method, rest, q):
        if not rest and method == "GET":
            return self.send_json(self.list_projects())
        if not rest and method == "POST":
            return self.create_project(self.body_json())
        pid = rest[0]
        d = project_dir(pid)
        if len(rest) == 1 and method == "GET":
            if not (d / "project.json").exists():
                raise FileNotFoundError
            return self.send_json(self.load_project(pid))
        if len(rest) == 2 and rest[1] in ("project", "timeline") and method == "PUT":
            obj = self.body_json()
            if rest[1] == "timeline":
                obj["updated"] = now_iso()
            write_json(d / f"{rest[1]}.json", obj)
            return self.send_json(self.load_project(pid))
        if len(rest) == 2 and rest[1] == "stamp":
            return self.send_json(self.project_stamp(pid))
        if len(rest) == 2 and rest[1] == "open" and method == "POST":
            if not self.is_local():
                raise ValueError("只能在运行 Study Compass 的那台电脑上打开文件夹")
            return self.open_registered(pid, self.body_json().get("path", ""))
        if len(rest) == 1 and method == "DELETE":
            shutil.rmtree(d)
            return self.send_json({"ok": True})
        return self.fail("unknown endpoint", HTTPStatus.NOT_FOUND)

    def load_project(self, pid):
        d = project_dir(pid)
        return {"id": pid, "project": read_json(d / "project.json", {}),
                "timeline": read_json(d / "timeline.json", {"milestones": [], "log": []}),
                "docs": tree(d / "docs"), "stamp": self.project_stamp(pid)}

    def project_stamp(self, pid):
        d = project_dir(pid)
        return {n: (d / n).stat().st_mtime if (d / n).exists() else 0 for n in ("project.json", "timeline.json")}

    def list_projects(self):
        out = []
        base = VAULT / "projects"
        if base.exists():
            for d in sorted(base.iterdir()):
                if (d / "project.json").exists():
                    proj = read_json(d / "project.json", {})
                    ms = read_json(d / "timeline.json", {"milestones": []}).get("milestones", [])
                    out.append({"id": d.name, "name": proj.get("name", d.name), "status": proj.get("status", ""),
                                "color": proj.get("color"), "milestones": len(ms),
                                "done": sum(1 for m in ms if m.get("status") == "done")})
        return out

    def create_project(self, body):
        pid = (body.get("id") or "").strip()
        name = (body.get("name") or pid).strip()
        d = project_dir(pid)
        if d.exists():
            raise ValueError("已经有同名的项目文件夹了，换一个 ID")
        write_json(d / "project.json", {"name": name, "status": "进行中", "description": "", "tags": [], "paths": [], "created": now_iso()})
        write_json(d / "timeline.json", {"updated": now_iso(), "milestones": [], "log": [{"date": today(), "by": "me", "text": "开始这个项目"}]})
        atomic_write(d / "docs" / "项目说明.md", f"# {name}\n\n".encode("utf-8"))
        return self.send_json(self.load_project(pid), HTTPStatus.CREATED)

    # code: the project's Git repository -------------------------------------
    def api_code(self, method, rest, q):
        """/api/code/<project>/<op>?path=<a folder registered under the project>"""
        if not self.is_local():
            return self.fail("只能在运行 Study Compass 的那台电脑上操作代码仓库", HTTPStatus.FORBIDDEN)
        if len(rest) < 2:
            return self.fail("unknown operation")
        pid, op = rest[0], rest[1]
        reg = q.get("path", "").strip()
        proj = read_json(project_dir(pid) / "project.json", {})
        if reg not in {str(p.get("path", "")).strip() for p in proj.get("paths", [])}:
            raise ValueError("这个文件夹没有登记在项目里")
        cwd = Path(os.path.expandvars(os.path.expanduser(reg)))
        if not cwd.is_dir():
            raise ValueError(f"在这台电脑上找不到这个文件夹：{reg}")
        if method == "GET":
            if op == "status":
                return self.send_json(repo.status(cwd))
            if op == "diff":
                return self.send_json({"diff": repo.diff(cwd, q.get("file", ""))})
            if op == "files":
                return self.send_json({"files": repo.files(cwd)})
            return self.fail("unknown operation")
        b = self.body_json()
        if op == "commit":
            out = repo.commit(cwd, str(b.get("message", "")), [str(x) for x in b.get("files", [])] or None)
            if b.get("log"):
                tl_path = project_dir(pid) / "timeline.json"
                with LOCK:
                    tl = read_json(tl_path, {"milestones": [], "log": []})
                    tl.setdefault("log", []).append({"date": today(), "by": "me", "text": ("提交代码：" if not ai.ui_en() else "Committed: ") + str(b["message"]).split("\n")[0][:120]})
                    tl["updated"] = now_iso()
                    write_json(tl_path, tl)
            return self.send_json({"output": out})
        if op in ("pull", "push", "fetch", "switch", "new-branch", "init", "remote"):
            arg = str(b.get("arg", "")).strip()
            if op in ("switch", "new-branch") and not re.match(r"^[\w./-]{1,100}$", arg):
                raise ValueError("分支名只能包含字母、数字、- _ . /")
            if op == "remote" and not re.match(r"^(https://|git@)[\w.@:/~-]+$", arg):
                raise ValueError("远程地址看起来不对，应该像 https://github.com/你的名字/仓库名.git")
            return self.send_json({"output": repo.run(cwd, op, arg)})
        if op == "ai-commit":
            d = repo.diff(cwd)
            if not d.strip():
                raise ValueError("没有改动")
            return self.send_json({"text": ai.commit_message(d)})
        if op == "ai-review":
            d = repo.diff(cwd)
            if not d.strip():
                raise ValueError("没有改动可以检查")
            return self.send_json({"text": ai.review_diff(d)})
        if op == "ai-ask":
            st = repo.status(cwd)
            summary = f"分支 {st.get('branch')}，{len(st.get('files', []))} 个文件有改动" if st.get("repo") else ""
            return self.send_json({"text": ai.code_answer(str(b.get("question", "")), repo.files(cwd) if st.get("repo") else [],
                                                          repo.read_files(cwd, [str(x) for x in b.get("files", [])]), summary)})
        return self.fail("unknown operation")

    def open_registered(self, pid, path):
        proj = read_json(project_dir(pid) / "project.json", {})
        if path not in {str(p.get("path", "")).strip() for p in proj.get("paths", [])}:
            raise ValueError("这个路径没有登记在项目里")
        target = Path(os.path.expandvars(os.path.expanduser(path)))
        if not target.exists():
            return self.fail(f"在这台电脑上找不到：{path}", HTTPStatus.NOT_FOUND)
        open_in_os(target)
        return self.send_json({"ok": True})

    # files ---------------------------------------------------------------
    def api_tree(self, method, rest, q):
        nodes = tree(safe_path(q.get("root", "knowledge")))
        vis = load_visibility()

        def mark(items):
            for n in items:
                n["public"] = is_public(n["path"], vis)
                if n.get("children"):
                    mark(n["children"])
        mark(nodes)
        return self.send_json(nodes)

    # public / private ----------------------------------------------------
    def api_visibility(self, method, rest, q):
        if method == "GET":
            path = q.get("path", "")
            return self.send_json({"items": load_visibility(), "public": is_public(path) if path else None})
        if method != "PUT":
            return self.fail("method not allowed", HTTPStatus.METHOD_NOT_ALLOWED)
        b = self.body_json()
        path = str(b.get("path", "")).strip("/")
        if not path or path.split("/")[0] not in ("knowledge", "notes", "projects"):
            raise ValueError("只有知识库、笔记和项目可以公开")
        safe_path(path)
        value = b.get("value")
        with LOCK:
            items = load_visibility()
            if value in ("public", "private"):
                items[path] = value
            else:
                items.pop(path, None)
            # a folder setting replaces the settings of what is inside it
            if b.get("recursive"):
                for k in [k for k in items if k.startswith(path + "/")]:
                    del items[k]
            d = VAULT / ".study"
            d.mkdir(exist_ok=True)
            atomic_write(d / "visibility.json", json.dumps({"items": items}, ensure_ascii=False, indent=1).encode("utf-8"))
        return self.send_json({"path": path, "public": is_public(path, items)})

    def api_explore(self, method, rest, q):
        op = rest[0] if rest else ""
        token = ai.load_config().get("github", {}).get("token", "")
        try:
            if op == "list" and method == "GET":
                return self.send_json({"items": publish.explore_list(q.get("q", ""), int(q.get("page", 1) or 1), token)})
            if op == "site" and method == "GET":
                return self.send_json(publish.explore_site(q.get("owner", ""), q.get("repo", "")))
            if op == "page" and method == "GET":
                return self.send_json({"markdown": publish.explore_page(q.get("owner", ""), q.get("repo", ""), q.get("path", ""))})
            if op == "save" and method == "POST":
                b = self.body_json()
                owner, repo, path = b.get("owner", ""), b.get("repo", ""), b.get("path", "")
                md = publish.explore_page(owner, repo, path)
                md = re.sub(r"\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|([^\]\n]+))?\]\]", lambda m: m.group(2) or m.group(1), md)
                dest_dir = safe_path(b.get("dir") or "knowledge")
                if rel_of(dest_dir).split("/")[0] not in ("knowledge", "notes"):
                    raise ValueError("只能收藏到知识库或笔记")
                title = safe_name(Path(path).stem)
                dest = dest_dir / f"{title}.md"
                i = 2
                while dest.exists():
                    dest = dest_dir / f"{title} {i}.md"
                    i += 1
                src = f"https://{owner}.github.io/{repo}/#/p/{quote(path, safe='')}"
                en = ai.ui_en()
                head = (f"> Saved from [{owner}/{repo}]({src}) on {datetime.now():%Y-%m-%d}\n\n" if en
                        else f"> 收藏自 [{owner}/{repo}]({src})，{datetime.now():%Y-%m-%d}\n\n")
                lines = md.split("\n", 1)
                text = (lines[0] + "\n\n" + head + (lines[1] if len(lines) > 1 else "")) if lines[0].startswith("# ") else head + md
                dest_dir.mkdir(parents=True, exist_ok=True)
                atomic_write(dest, text.encode("utf-8"))
                return self.send_json({"path": rel_of(dest)})
        except publish.PublishError as e:
            return self.fail(str(e))
        return self.fail("unknown operation")

    def read_project(self, pid):
        d = project_dir(pid)
        return read_json(d / "project.json", {}), read_json(d / "timeline.json", {"milestones": []})

    def site_files(self):
        cfg = ai.load_config()
        prof = {"name": cfg.get("name", ""), "lang": cfg.get("lang", "zh"), **cfg.get("github", {})}
        prof.pop("token", None)
        vis = load_visibility()
        return publish.build(VAULT, APP_ROOT, lambda r: is_public(r, vis), self.list_projects, self.read_project, prof)

    def api_publish(self, method, rest, q):
        op = rest[0] if rest else ""
        if op == "preview" and method == "GET":
            vis = load_visibility()
            sel = publish.collect(VAULT, lambda r: is_public(r, vis), self.list_projects)
            return self.send_json({"pages": sel["pages"], "projects": [p["name"] for p in sel["projects"]]})
        if op == "export" and method == "GET":
            data = publish.zip_site(self.site_files())
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/zip")
            self.send_header("Content-Disposition", 'attachment; filename="study-compass-site.zip"')
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return None
        if op == "github" and method == "POST":
            if not self.is_local():
                return self.fail("forbidden", HTTPStatus.FORBIDDEN)
            cfg = ai.load_config()
            gh = cfg.get("github", {})
            files = self.site_files()
            site = json.loads(files["site.json"])
            if not site["pages"] and not site["projects"]:
                raise ValueError("还没有公开的内容。先把想分享的页面或项目设为公开。")
            try:
                r = publish.GitHub(gh.get("token", "")).publish(
                    gh.get("repo") or "study-compass-garden", files,
                    gh.get("bio") or f"{site['name']} · Study Compass",
                    f"Publish {len(site['pages'])} pages from Study Compass")
            except publish.PublishError as e:
                return self.fail(str(e))
            ai.save_config({"github": {"last_url": r["url"]}})
            return self.send_json(r)
        return self.fail("unknown operation")

    def api_file(self, method, rest, q):
        p = safe_path(q.get("path", ""))
        if p.suffix.lower() not in TEXT_EXTS:
            raise ValueError("只能编辑 .md / .txt 文件")
        if method == "GET":
            return self.send_json({"path": rel_of(p), "content": p.read_text(encoding="utf-8"), "mtime": p.stat().st_mtime})
        if method == "PUT":
            atomic_write(p, self.body_bytes())
            return self.send_json({"path": rel_of(p), "mtime": p.stat().st_mtime})
        if method == "DELETE":
            old_rel = rel_of(p)
            p.unlink()
            move_meta(old_rel, None)
            return self.send_json({"ok": True})
        if method == "POST" and rest == ["rename"]:
            new = safe_path(self.body_json().get("to", ""))
            if new.suffix.lower() not in TEXT_EXTS or new.exists():
                raise ValueError("新名字不可用（可能已存在）")
            new.parent.mkdir(parents=True, exist_ok=True)
            old_rel = rel_of(p)
            p.rename(new)
            move_meta(old_rel, rel_of(new))
            return self.send_json({"path": rel_of(new)})
        return self.fail("method not allowed", HTTPStatus.METHOD_NOT_ALLOWED)

    def api_fs(self, method, rest, q):
        """Move / rename, copy and delete files or folders inside the vault."""
        if method != "POST" or not rest:
            return self.fail("method not allowed", HTTPStatus.METHOD_NOT_ALLOWED)
        b = self.body_json()
        src = safe_path(b.get("from") or b.get("path") or "")
        vault = VAULT.resolve()
        if src == vault or src.parent == vault:
            raise ValueError("顶层文件夹（项目、知识库、笔记等）不能移动或删除")
        if not src.exists():
            raise FileNotFoundError
        op = rest[0]
        if op == "delete":
            old_rel = rel_of(src)
            shutil.rmtree(src) if src.is_dir() else src.unlink()
            move_meta(old_rel, None)
            return self.send_json({"ok": True})
        dst = safe_path(b.get("to") or "")
        if dst == vault or dst.parent == vault and src.is_file():
            raise ValueError("请选择一个具体的文件夹")
        if src.is_dir() and (dst == src or src in dst.parents):
            raise ValueError("不能把文件夹移动到它自己里面")
        if src.is_file() and src.suffix.lower() in TEXT_EXTS and dst.suffix.lower() != src.suffix.lower():
            dst = dst.with_name(dst.name + src.suffix)
        if op == "copy" and dst.exists():
            stem, suf = (dst.stem, dst.suffix) if dst.is_file() else (dst.name, "")
            i = 1
            while dst.exists():
                dst = dst.with_name(f"{stem} 副本{'' if i == 1 else ' ' + str(i)}{suf}")
                i += 1
        elif dst.exists():
            raise ValueError("目标位置已经有同名的文件或文件夹")
        dst.parent.mkdir(parents=True, exist_ok=True)
        if op == "copy":
            shutil.copytree(src, dst) if src.is_dir() else shutil.copy2(src, dst)
            return self.send_json({"path": rel_of(dst)})
        if op == "move":
            old_stem = src.stem
            old_rel = rel_of(src)
            src.rename(dst)
            move_meta(old_rel, rel_of(dst))
            updated = 0
            if dst.is_file() and dst.suffix.lower() == ".md" and dst.stem != old_stem:
                updated = self.relink(old_stem, dst.stem)
            return self.send_json({"path": rel_of(dst), "relinked": updated})
        return self.fail("unknown operation")

    def relink(self, old: str, new: str) -> int:
        """After a rename, point [[old]] links at the new name."""
        pat = re.compile(r"\[\[" + re.escape(old) + r"(\|[^\]\n]*)?\]\]")
        n = 0
        for p in md_files():
            text = p.read_text(encoding="utf-8")
            new_text = pat.sub(lambda m: f"[[{new}{m.group(1) or ''}]]", text)
            if new_text != text:
                atomic_write(p, new_text.encode("utf-8"))
                n += 1
        return n

    def api_append(self, method, rest, q):
        p = safe_path(q.get("path", ""))
        if p.suffix.lower() not in TEXT_EXTS:
            raise ValueError("只能写入 .md / .txt 文件")
        with LOCK:
            p.parent.mkdir(parents=True, exist_ok=True)
            with open(p, "ab") as f:
                f.write(self.body_bytes())
        return self.send_json({"path": rel_of(p), "mtime": p.stat().st_mtime})

    def api_mkdir(self, method, rest, q):
        p = safe_path(q.get("path", ""))
        p.mkdir(parents=True, exist_ok=True)
        return self.send_json({"path": rel_of(p)})

    def api_rmdir(self, method, rest, q):
        p = safe_path(q.get("path", ""))
        if p == VAULT.resolve() or p.parent == VAULT.resolve():
            raise ValueError("不能删除顶层文件夹")
        if any(p.iterdir()):
            raise ValueError("文件夹里还有内容，先把里面的内容移走或删除")
        p.rmdir()
        return self.send_json({"ok": True})

    def api_image(self, method, rest, q):
        p = safe_path(q.get("path", ""))
        if p.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp", ".gif"):
            raise ValueError("只支持 png / jpg / webp / gif 图片")
        raw = self.body_bytes()
        if raw[:5] == b"data:":
            raw = base64.b64decode(raw.split(b",", 1)[1])
        atomic_write(p, raw)
        return self.send_json({"path": rel_of(p), "url": "/vault/" + rel_of(p)})

    def api_search(self, method, rest, q):
        term = q.get("q", "").strip().lower()
        hits = []
        if term:
            for p in md_files():
                try:
                    text = p.read_text(encoding="utf-8")
                except (UnicodeDecodeError, OSError):
                    continue
                i = text.lower().find(term)
                if term in p.stem.lower() or i >= 0:
                    a = max(0, i - 40)
                    snippet = (text[a:i + len(term) + 70] if i >= 0 else text[:110]).replace("\n", " ")
                    hits.append({"path": rel_of(p), "name": p.stem, "snippet": snippet})
                if len(hits) >= 60:
                    break
            for m in library.list_items(VAULT / "library"):
                if term in (m["title"] + " " + (m.get("author") or "")).lower():
                    hits.append({"path": "library/" + m["id"], "name": m["title"], "snippet": m.get("author") or "阅读"})
        return self.send_json(hits)

    def api_links(self, method, rest, q):
        files = [{"name": p.stem, "path": rel_of(p)} for p in md_files()]
        projects = [{"name": p["name"], "id": p["id"]} for p in self.list_projects()]
        return self.send_json({"files": files, "projects": projects})

    def api_backlinks(self, method, rest, q):
        name = q.get("name", "").strip()
        out = []
        if name:
            for p in md_files():
                try:
                    text = p.read_text(encoding="utf-8")
                except (UnicodeDecodeError, OSError):
                    continue
                for m in WIKILINK.finditer(text):
                    if m.group(1).strip() == name:
                        a = max(0, m.start() - 40)
                        snippet = WIKILINK.sub(lambda x: x.group(1), text[a:m.end() + 40]).replace("\n", " ")
                        out.append({"path": rel_of(p), "name": p.stem, "snippet": snippet})
                        break
        return self.send_json(out)

    def api_convert(self, method, rest, q):
        """Turn an uploaded file into readable HTML (or Markdown) so it can be saved as a knowledge page."""
        name = q.get("name", "file")
        ext = Path(name).suffix.lower()
        if ext not in {".epub", ".docx", ".txt", ".md", ".markdown", ".html", ".htm"}:
            raise ValueError("可以导入 Word（.docx）、EPUB、TXT、Markdown 或网页文件；PDF 会在浏览器里直接提取文字")
        tmp = VAULT / ".tmp" / secrets.token_hex(6)
        tmp.mkdir(parents=True)
        try:
            src = tmp / f"original{ext}"
            src.write_bytes(self.body_bytes())
            if ext == ".epub":
                info = library.convert_epub(src, tmp)
            elif ext == ".docx":
                info = library.convert_docx(src, tmp)
            elif ext == ".txt":
                info = library.convert_txt(src, tmp)
            elif ext in (".md", ".markdown"):
                info = library.convert_markdown(src, tmp)
            else:
                info = library.convert_html_source(library.decode_text(src.read_bytes()), tmp)
            if info["kind"] == "md":
                return self.send_json({"title": info["title"] or Path(name).stem, "markdown": (tmp / "content.md").read_text(encoding="utf-8")})
            html_text = (tmp / "content.html").read_text(encoding="utf-8")
            # images extracted from EPUBs need a permanent home
            if (tmp / "img").exists() and any((tmp / "img").iterdir()):
                dest = VAULT / "assets" / "imported" / tmp.name
                dest.mkdir(parents=True, exist_ok=True)
                for f in (tmp / "img").iterdir():
                    shutil.copy2(f, dest / f.name)
                html_text = html_text.replace(f"/vault/library/{tmp.name}/img/", f"/vault/assets/imported/{tmp.name}/")
            return self.send_json({"title": info["title"] or Path(name).stem, "html": html_text})
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    # library (reading) ---------------------------------------------------
    def api_library(self, method, rest, q):
        lib = VAULT / "library"
        lib.mkdir(exist_ok=True)
        if not rest and method == "GET":
            return self.send_json(library.list_items(lib))
        if rest == ["import"] and method == "POST":
            return self.send_json(library.import_file(lib, q.get("name", "file"), self.body_bytes()), HTTPStatus.CREATED)
        if rest == ["url"] and method == "POST":
            return self.send_json(library.import_url(lib, self.body_json().get("url", "").strip()), HTTPStatus.CREATED)
        d = item_dir(rest[0])
        meta = library.read_meta(d)
        sub = rest[1] if len(rest) > 1 else ""
        if not sub and method == "GET":
            content = ""
            for name in ("content.html", "content.md"):
                if (d / name).exists():
                    content = (d / name).read_text(encoding="utf-8")
            pdf = f"/vault/library/{meta['id']}/original.pdf" if meta["kind"] == "pdf" else ""
            return self.send_json({**meta, "content": content, "pdf": pdf})
        if not sub and method == "PUT":
            b = self.body_json()
            for k in ("title", "author", "status", "progress", "position", "shelf"):
                if k in b:
                    meta[k] = b[k]
            if "progress" in b or "position" in b:
                meta["lastRead"] = now_iso()
                if meta.get("status") == "unread":
                    meta["status"] = "reading"
            library.write_meta(d, meta)
            return self.send_json({k: v for k, v in meta.items() if k != "toc"})
        if not sub and method == "DELETE":
            shutil.rmtree(d)
            return self.send_json({"ok": True})
        if sub == "excerpts" and method == "POST":
            return self.add_excerpt(d, meta, self.body_json())
        if sub == "excerpts" and method == "DELETE" and len(rest) == 3:
            meta["excerpts"] = [e for e in meta.get("excerpts", []) if e.get("id") != rest[2]]
            library.write_meta(d, meta)
            return self.send_json({"ok": True})
        if sub == "translations":
            f = d / "translations.json"
            if method == "GET":
                return self.send_json(read_json(f, {}))
            if method == "PUT":
                cur = read_json(f, {})
                cur.update(self.body_json())
                write_json(f, cur)
                return self.send_json({"ok": True})
        if sub == "organize" and method == "POST":
            text = library.plain_text(d)
            if len(text) < 200:
                raise ValueError("这份读物的文字太少，或者是扫描版 PDF，AI 暂时整理不了")
            return self.send_json(ai.organize(meta["title"], text))
        if sub == "save-knowledge" and method == "POST":
            return self.save_knowledge(meta, self.body_json())
        if sub == "ask" and method == "POST":
            b = self.body_json()
            return self.send_json({"text": ai.ask(b.get("question", ""), b.get("text") or library.plain_text(d, 30000))})
        return self.fail("unknown endpoint", HTTPStatus.NOT_FOUND)

    def reading_note(self, meta) -> Path:
        p = VAULT / "notes" / "读书笔记" / f"{safe_name(meta['title'])}.md"
        if not p.exists():
            src = f"\n来源：{meta['source']}\n" if meta.get("source") else ""
            atomic_write(p, f"# {meta['title']}\n{src}\n".encode("utf-8"))
        return p

    def add_excerpt(self, d, meta, b):
        text = (b.get("text") or "").strip()
        if not text:
            raise ValueError("没有选中文字")
        ex = {"id": secrets.token_hex(4), "text": text[:4000], "note": (b.get("note") or "").strip(),
              "translation": (b.get("translation") or "").strip(), "created": now_iso(), "position": b.get("position", 0)}
        meta.setdefault("excerpts", []).append(ex)
        library.write_meta(d, meta)
        block = "\n" + "\n".join("> " + line for line in ex["text"].splitlines()) + "\n"
        if ex["translation"]:
            block += f"\n{ex['translation']}\n"
        if ex["note"]:
            block += f"\n我的想法：{ex['note']}\n"
        with LOCK:
            note = self.reading_note(meta)
            with open(note, "ab") as f:
                f.write(block.encode("utf-8"))
        return self.send_json({"excerpt": ex, "note": rel_of(note)}, HTTPStatus.CREATED)

    def save_knowledge(self, meta, b):
        created = []
        names = []
        for c in b.get("concepts", []):
            name = safe_name(c.get("name", ""))
            cat = safe_name(c.get("category") or "收件箱")
            names.append(name)
            p = VAULT / "knowledge" / cat / f"{name}.md"
            points = "\n".join(f"- {x}" for x in c.get("points", []))
            section = f"\n## 来自《{meta['title']}》\n\n{c.get('explanation', '')}\n\n{points}\n"
            if p.exists():
                with open(p, "ab") as f:
                    f.write(section.encode("utf-8"))
            else:
                atomic_write(p, f"# {name}\n{section}".encode("utf-8"))
            created.append(rel_of(p))
        summary = b.get("summary", "")
        takeaways = "\n".join(f"- {x}" for x in b.get("takeaways", []))
        links = "、".join(f"[[{n}]]" for n in names)
        with LOCK:
            note = self.reading_note(meta)
            with open(note, "ab") as f:
                f.write(f"\n## 整理摘要\n\n{summary}\n\n{takeaways}\n\n相关知识点：{links}\n".encode("utf-8"))
        return self.send_json({"created": created, "note": rel_of(note)})

    # photos --------------------------------------------------------------
    def api_photos(self, method, rest, q):
        root = VAULT / "photos"
        root.mkdir(exist_ok=True)
        if not rest and method == "GET":
            albums = []
            for d in sorted(root.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
                if d.is_dir():
                    meta = read_json(d / "album.json", {"photos": {}})
                    files = sorted([p for p in d.iterdir() if p.suffix.lower() in PHOTO_EXTS and ".thumb" not in p.name],
                                   key=lambda p: p.stat().st_mtime, reverse=True)
                    cover = files[0] if files else None
                    thumb = cover.with_name(cover.stem + ".thumb.jpg") if cover else None
                    albums.append({"name": d.name, "count": len(files), "note": meta.get("note", ""),
                                   "cover": "/vault/" + rel_of(thumb if thumb and thumb.exists() else cover) if cover else ""})
            return self.send_json(albums)
        if not rest and method == "POST":
            name = safe_name(self.body_json().get("name", ""))
            album_dir(name).mkdir(parents=True, exist_ok=True)
            return self.send_json({"name": name}, HTTPStatus.CREATED)
        d = album_dir(rest[0])
        meta_path = d / "album.json"
        meta = read_json(meta_path, {"photos": {}, "note": ""})
        if len(rest) == 1 and method == "GET":
            if not d.exists():
                raise FileNotFoundError
            photos = []
            for p in d.iterdir():
                if p.suffix.lower() in PHOTO_EXTS and ".thumb" not in p.name:
                    info = meta["photos"].get(p.name, {})
                    thumb = p.with_name(p.stem + ".thumb.jpg")
                    photos.append({"file": p.name, "url": "/vault/" + rel_of(p),
                                   "thumb": "/vault/" + rel_of(thumb) if thumb.exists() else "/vault/" + rel_of(p),
                                   "caption": info.get("caption", ""), "date": info.get("date", ""), "mtime": p.stat().st_mtime})
            photos.sort(key=lambda x: (x["date"] or "", x["mtime"]), reverse=True)
            return self.send_json({"name": d.name, "note": meta.get("note", ""), "photos": photos})
        if len(rest) == 1 and method == "PUT":
            b = self.body_json()
            if "note" in b:
                meta["note"] = b["note"]
                write_json(meta_path, meta)
            if b.get("rename"):
                new = album_dir(safe_name(b["rename"]))
                if new.exists():
                    raise ValueError("已经有这个名字的相册")
                d.rename(new)
                return self.send_json({"name": new.name})
            return self.send_json({"ok": True})
        if len(rest) == 1 and method == "DELETE":
            if any(p.suffix.lower() in PHOTO_EXTS for p in d.iterdir()):
                raise ValueError("相册里还有照片，先删除照片再删相册")
            shutil.rmtree(d)
            return self.send_json({"ok": True})
        if len(rest) == 2 and rest[1] == "upload" and method == "POST":
            name = safe_name(q.get("name", "photo.jpg"))
            ext = Path(name).suffix.lower()
            if ext not in PHOTO_EXTS:
                raise ValueError("只支持 jpg、png、webp、gif、heic 照片")
            target = d / name
            i = 1
            while target.exists():
                target = d / f"{Path(name).stem}-{i}{ext}"
                i += 1
            data = self.body_bytes()
            atomic_write(target, data)
            meta["photos"][target.name] = {"caption": "", "date": q.get("date") or jpeg_date(data) or today()}
            write_json(meta_path, meta)
            return self.send_json({"file": target.name}, HTTPStatus.CREATED)
        if len(rest) == 3 and rest[2] == "thumb" and method == "PUT":
            p = d / safe_name(rest[1])
            raw = self.body_bytes()
            if raw[:5] == b"data:":
                raw = base64.b64decode(raw.split(b",", 1)[1])
            atomic_write(p.with_name(p.stem + ".thumb.jpg"), raw)
            return self.send_json({"ok": True})
        if len(rest) == 2 and method == "PUT":
            b = self.body_json()
            info = meta["photos"].setdefault(rest[1], {})
            for k in ("caption", "date"):
                if k in b:
                    info[k] = str(b[k])[:2000]
            write_json(meta_path, meta)
            return self.send_json({"ok": True})
        if len(rest) == 3 and rest[2] in ("move", "copy") and method == "POST":
            p = d / safe_name(rest[1])
            if not p.exists():
                raise FileNotFoundError
            to = album_dir(safe_name(self.body_json().get("album", "")))
            if to == d:
                raise ValueError("已经在这个相册里了")
            to.mkdir(parents=True, exist_ok=True)
            target = to / p.name
            i = 1
            while target.exists():
                target = to / f"{p.stem}-{i}{p.suffix}"
                i += 1
            thumb = p.with_name(p.stem + ".thumb.jpg")
            op = shutil.move if rest[2] == "move" else shutil.copy2
            op(str(p), str(target))
            if thumb.exists():
                op(str(thumb), str(target.with_name(target.stem + ".thumb.jpg")))
            to_meta = read_json(to / "album.json", {"photos": {}, "note": ""})
            to_meta["photos"][target.name] = dict(meta["photos"].get(p.name, {}))
            write_json(to / "album.json", to_meta)
            if rest[2] == "move":
                meta["photos"].pop(p.name, None)
                write_json(meta_path, meta)
            return self.send_json({"file": target.name, "album": to.name})
        if len(rest) == 2 and method == "DELETE":
            p = d / safe_name(rest[1])
            p.unlink(missing_ok=True)
            p.with_name(p.stem + ".thumb.jpg").unlink(missing_ok=True)
            meta["photos"].pop(rest[1], None)
            write_json(meta_path, meta)
            return self.send_json({"ok": True})
        return self.fail("unknown endpoint", HTTPStatus.NOT_FOUND)


# ---------------------------------------------------------------- main
def lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "本机IP"
    finally:
        s.close()


def already_running(url: str) -> bool:
    try:
        import urllib.request
        with urllib.request.urlopen(url + "api/info", timeout=2) as r:
            return b"version" in r.read()
    except OSError:
        return False


def find_app_browser():
    """Edge or Chrome, which can show a page as a standalone app window."""
    system = platform.system()
    if system == "Windows":
        roots = [os.environ.get(k, "") for k in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA")]
        rels = [r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"]
        cands = [os.path.join(r, rel) for rel in rels for r in roots if r]
    elif system == "Darwin":
        cands = ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
                 "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                 "/Applications/Chromium.app/Contents/MacOS/Chromium"]
    else:
        cands = [shutil.which(n) or "" for n in ("microsoft-edge", "google-chrome", "chromium", "chromium-browser")]
    return next((c for c in cands if c and os.path.exists(c)), None)


def open_app_window(url: str) -> None:
    exe = find_app_browser()
    if not exe:
        webbrowser.open(url)
        return
    profile = Path.home() / ".study-compass" / "window"
    subprocess.Popen([exe, f"--app={url}", "--window-size=1320,880", f"--user-data-dir={profile}",
                      "--no-first-run", "--no-default-browser-check"],
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def main():
    global VAULT, LAN_MODE, TOKEN
    ap = argparse.ArgumentParser(description="Study Compass local server")
    ap.add_argument("--vault", default=os.environ.get("SC_VAULT", str(APP_ROOT / "vault")), help="folder that holds your data")
    ap.add_argument("--port", type=int, default=int(os.environ.get("SC_PORT", 8765)))
    ap.add_argument("--no-browser", action="store_true", help="do not open a browser window")
    ap.add_argument("--lan", action="store_true", help="also allow devices on your Wi-Fi (iPad, phone), protected by an access token")
    ap.add_argument("--app", action="store_true", help="open in its own app window (Edge / Chrome) instead of a browser tab")
    args = ap.parse_args()

    VAULT = Path(args.vault).expanduser().resolve()
    if not VAULT.exists():
        if EXAMPLE_VAULT.exists():
            shutil.copytree(EXAMPLE_VAULT, VAULT)
            print(f"已从示例创建数据文件夹：{VAULT}")
        else:
            VAULT.mkdir(parents=True)
    for sub in ("projects", "knowledge", "notes", "assets", "library", "photos"):
        (VAULT / sub).mkdir(exist_ok=True)

    LAN_MODE = args.lan
    TOKEN = os.environ.get("SC_TOKEN") or secrets.token_urlsafe(9)
    url = f"http://127.0.0.1:{args.port}/"
    opener = open_app_window if args.app else webbrowser.open
    httpd = None
    for attempt in range(20 if os.environ.get("SC_RESTART") else 1):
        try:
            httpd = ThreadingHTTPServer(("0.0.0.0" if LAN_MODE else "127.0.0.1", args.port), Handler)
            break
        except OSError:
            if attempt < 19 and os.environ.get("SC_RESTART"):
                import time
                time.sleep(0.25)
    if httpd is None:
        # already running (e.g. the desktop icon was clicked twice): just open a window
        if already_running(url):
            print(f"Study Compass 已经在运行：{url}")
            if not args.no_browser:
                opener(url)
            return
        sys.exit(f"端口 {args.port} 被别的程序占用了，可以用 --port 换一个，例如 python server.py --port 8770")
    print(f"Study Compass 已启动：{url}")
    print(f"数据文件夹：{VAULT}")
    if LAN_MODE:
        print(f"iPad / 手机（同一 Wi-Fi）打开：http://{lan_ip()}:{args.port}/?token={TOKEN}")
        print("这个链接带访问口令，不要发给别人；每次启动口令都会变化（可用环境变量 SC_TOKEN 固定）")
    print("按 Ctrl+C 退出")
    if not args.no_browser:
        threading.Timer(0.6, lambda: opener(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已退出")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    sys.exit(main())
