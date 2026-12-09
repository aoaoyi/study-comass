"""Study Compass — publish the pages you marked public as a small website (GitHub Pages).

Only public pages leave your computer. Links that point at private pages become plain text,
images are copied only when a public page uses them, and a project shares its description and
steps — never its folder locations on your computer or its journal.
"""
from __future__ import annotations

import base64
import io
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

TOPIC = "study-compass-garden"
WIKILINK = re.compile(r"\[\[([^\]|#\n]+)(#[^\]|\n]*)?(\|[^\]\n]+)?\]\]")
IMAGE = re.compile(r"!\[([^\]]*)\]\(([^)\s]+)(\s+\"[^\"]*\")?\)")
HTML_IMG = re.compile(r'(<img[^>]+src=")([^"]+)(")')


class PublishError(Exception):
    pass


def collect(vault: Path, is_public, list_projects) -> dict:
    """Everything that would be published: pages, projects, images."""
    pages = []
    for root in ("knowledge", "notes", "projects"):
        base = vault / root
        if not base.exists():
            continue
        for p in sorted(base.rglob("*.md")):
            rel = p.relative_to(vault).as_posix()
            if any(x.startswith(".") for x in rel.split("/")):
                continue
            if root == "projects" and "/docs/" not in rel:
                continue
            if is_public(rel):
                pages.append(rel)
    projects = []
    for pr in list_projects():
        if is_public(f"projects/{pr['id']}"):
            projects.append(pr)
    return {"pages": pages, "projects": projects}


def _clean_project(pid: str, pr: dict, tl: dict, docs: list[str]) -> dict:
    """The parts of a project that are fine to share: no folder locations, notes to self or journal."""
    keep = {k: pr.get(k) for k in ("name", "description", "color", "tags", "status", "target") if pr.get(k) not in (None, "")}
    keep["id"] = pid
    keep["steps"] = [{"name": m.get("title") or m.get("name") or "", **{k: m.get(k) for k in ("status", "start", "end", "progress") if m.get(k) not in (None, "")}}
                     for m in tl.get("milestones", [])]
    keep["docs"] = docs
    return keep


def build(vault: Path, app_root: Path, is_public, list_projects, read_project, profile: dict) -> dict[str, bytes]:
    """Return {site path: bytes} for the whole website."""
    sel = collect(vault, is_public, list_projects)
    pub = set(sel["pages"])
    by_name = {}
    for rel in pub:
        by_name.setdefault(Path(rel).stem.lower(), rel)
    files: dict[str, bytes] = {}
    index, links = [], []

    def fix_links(text: str, rel: str) -> str:
        def wl(m):
            target = by_name.get(m.group(1).strip().lower())
            label = (m.group(3) or "|")[1:] or m.group(1)
            if target:
                links.append((rel, target))
                return m.group(0)
            return label  # private or missing page: keep only the words
        text = WIKILINK.sub(wl, text)

        def img(src: str) -> str | None:
            if re.match(r"^(https?:|data:)", src):
                return src
            path = urllib.parse.unquote(src.split("?")[0]).lstrip("/")
            if path.startswith("vault/"):
                path = path[6:]
            f = (vault / path).resolve()
            try:
                f.relative_to(vault.resolve())
            except ValueError:
                return None
            if f.is_file() and f.suffix.lower() in (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"):
                files["files/" + path] = f.read_bytes()
                return "files/" + path
            return None

        text = IMAGE.sub(lambda m: (lambda s: f"![{m.group(1)}]({s})" if s else "")(img(m.group(2))), text)
        text = HTML_IMG.sub(lambda m: (lambda s: m.group(1) + s + m.group(3) if s else "")(img(m.group(2))), text)
        return text

    for rel in sorted(pub):
        p = vault / rel
        text = p.read_text(encoding="utf-8")
        text = fix_links(text, rel)
        files["content/" + rel] = text.encode("utf-8")
        parts = rel.split("/")
        plain = re.sub(r"[#>*_`\[\]()!-]", " ", text)
        index.append({
            "path": rel, "title": p.stem, "section": parts[0],
            "group": parts[2] if parts[0] == "projects" else (parts[1] if len(parts) > 2 else ""),
            "updated": datetime.fromtimestamp(p.stat().st_mtime, timezone.utc).strftime("%Y-%m-%d"),
            "excerpt": re.sub(r"\s+", " ", plain.split("\n", 1)[-1]).strip()[:160],
        })
    projects = []
    for pr in sel["projects"]:
        proj, tl = read_project(pr["id"])
        docs = [r for r in sorted(pub) if r.startswith(f"projects/{pr['id']}/docs/")]
        projects.append(_clean_project(pr["id"], proj, tl, docs))
    site = {
        "generator": "study-compass", "version": 1,
        "name": profile.get("site_name") or profile.get("name") or "Study Compass",
        "bio": profile.get("bio", ""), "author": profile.get("name", ""), "lang": profile.get("lang", "zh"),
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "pages": index, "projects": projects,
        "links": [{"source": a, "target": b} for a, b in sorted(set(links)) if a != b],
    }
    files["site.json"] = json.dumps(site, ensure_ascii=False, indent=1).encode("utf-8")
    site_dir = app_root / "web" / "site"
    for f in site_dir.rglob("*"):
        if f.is_file():
            files[f.relative_to(site_dir).as_posix()] = f.read_bytes()
    files["vendor/marked.min.js"] = (app_root / "web" / "vendor" / "marked.min.js").read_bytes()
    files[".nojekyll"] = b""
    return files


def zip_site(files: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for path, data in sorted(files.items()):
            z.writestr(path, data)
    return buf.getvalue()


# ------------------------------------------------------------------ GitHub
class GitHub:
    def __init__(self, token: str):
        if not token:
            raise PublishError("还没有填写 GitHub token。在「设置 → 发布与分享」里填写。")
        self.token = token

    def call(self, method: str, path: str, body=None, ok=(200, 201, 204)):
        url = path if path.startswith("http") else os.environ.get("SC_GITHUB_API", "https://api.github.com") + path
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(url, data=data, method=method, headers={
            "Authorization": f"Bearer {self.token}", "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "study-compass"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read()
                return r.status, (json.loads(raw) if raw else {})
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                msg = json.loads(raw).get("message", raw)
            except ValueError:
                msg = raw
            if e.code in ok:
                return e.code, {}
            if e.code == 401:
                raise PublishError("GitHub token 无效或已过期，请在设置里重新填写。") from e
            if e.code == 403:
                raise PublishError(f"GitHub token 没有足够的权限（需要 public_repo，或者仓库的 Contents、Pages 和 Administration 写权限）：{msg}") from e
            return e.code, {"message": msg}
        except urllib.error.URLError as e:
            raise PublishError(f"连不上 GitHub：{e.reason}") from e

    def login(self) -> str:
        st, me = self.call("GET", "/user")
        if st != 200:
            raise PublishError(f"无法读取 GitHub 账号：{me.get('message', st)}")
        return me["login"]

    def publish(self, repo: str, files: dict[str, bytes], description: str, message: str) -> dict:
        owner = self.login()
        st, info = self.call("GET", f"/repos/{owner}/{repo}")
        if st == 404:
            st, info = self.call("POST", "/user/repos", {
                "name": repo, "description": description[:300], "auto_init": True, "has_issues": True,
                "homepage": f"https://{owner}.github.io/{repo}/"})
            if st not in (200, 201):
                raise PublishError(f"创建仓库失败：{info.get('message', st)}")
            # discussions double as a comment board for visitors (ignore if the token can't enable them)
            self.call("PATCH", f"/repos/{owner}/{repo}", {"has_discussions": True})
        branch = info.get("default_branch") or "main"
        self.call("PUT", f"/repos/{owner}/{repo}/topics", {"names": [TOPIC]})
        st, ref = self.call("GET", f"/repos/{owner}/{repo}/git/ref/heads/{branch}")
        parent = ref.get("object", {}).get("sha") if st == 200 else None
        tree = []
        for path, data in sorted(files.items()):
            st, blob = self.call("POST", f"/repos/{owner}/{repo}/git/blobs",
                                 {"content": base64.b64encode(data).decode("ascii"), "encoding": "base64"})
            if st not in (200, 201):
                raise PublishError(f"上传 {path} 失败：{blob.get('message', st)}")
            tree.append({"path": path, "mode": "100644", "type": "blob", "sha": blob["sha"]})
        st, t = self.call("POST", f"/repos/{owner}/{repo}/git/trees", {"tree": tree})
        if st not in (200, 201):
            raise PublishError(f"创建文件列表失败：{t.get('message', st)}")
        st, c = self.call("POST", f"/repos/{owner}/{repo}/git/commits",
                          {"message": message, "tree": t["sha"], "parents": [parent] if parent else []})
        if st not in (200, 201):
            raise PublishError(f"提交失败：{c.get('message', st)}")
        if parent:
            st, r = self.call("PATCH", f"/repos/{owner}/{repo}/git/refs/heads/{branch}", {"sha": c["sha"], "force": True})
        else:
            st, r = self.call("POST", f"/repos/{owner}/{repo}/git/refs", {"ref": f"refs/heads/{branch}", "sha": c["sha"]})
        if st not in (200, 201):
            raise PublishError(f"更新分支失败：{r.get('message', st)}")
        st, pages = self.call("POST", f"/repos/{owner}/{repo}/pages", {"source": {"branch": branch, "path": "/"}}, ok=(200, 201, 409))
        return {"owner": owner, "repo": repo, "url": f"https://{owner}.github.io/{repo}/",
                "repo_url": f"https://github.com/{owner}/{repo}", "files": len(files)}


# ------------------------------------------------------------------ explore other people's gardens
RAW = os.environ.get("SC_GITHUB_RAW", "https://raw.githubusercontent.com")
NAME = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$")


def _fetch(url: str, token: str = "", limit: int = 4_000_000) -> bytes:
    headers = {"User-Agent": "study-compass", "Accept": "application/vnd.github+json"}
    if token and url.startswith(os.environ.get("SC_GITHUB_API", "https://api.github.com")):
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.read(limit)
    except urllib.error.HTTPError as e:
        if e.code == 403:
            raise PublishError("GitHub 暂时限制了访问次数。在「设置 → 发布与分享」里填写 token 后，额度会高很多。") from e
        if e.code == 404:
            raise PublishError("找不到这个花园，可能已经被删除或改名。") from e
        raise PublishError(f"GitHub 返回错误 {e.code}") from e
    except urllib.error.URLError as e:
        raise PublishError(f"连不上 GitHub：{e.reason}") from e


def explore_list(query: str = "", page: int = 1, token: str = "") -> list[dict]:
    q = f"topic:{TOPIC} " + re.sub(r"[^\w\s一-鿿-]", " ", query)[:80]
    api = os.environ.get("SC_GITHUB_API", "https://api.github.com")
    data = json.loads(_fetch(f"{api}/search/repositories?" + urllib.parse.urlencode(
        {"q": q.strip(), "sort": "updated", "order": "desc", "per_page": 30, "page": max(1, min(page, 10))}), token))
    out = []
    for r in data.get("items", []):
        out.append({"owner": r["owner"]["login"], "repo": r["name"], "avatar": r["owner"].get("avatar_url", ""),
                    "description": r.get("description") or "", "stars": r.get("stargazers_count", 0),
                    "updated": (r.get("pushed_at") or "")[:10], "homepage": r.get("homepage") or "",
                    "url": r.get("html_url", ""), "discussions": bool(r.get("has_discussions"))})
    return out


def _check(owner: str, repo: str):
    if not NAME.match(owner or "") or not NAME.match(repo or ""):
        raise PublishError("花园地址不正确")


def explore_site(owner: str, repo: str) -> dict:
    _check(owner, repo)
    try:
        site = json.loads(_fetch(f"{RAW}/{owner}/{repo}/HEAD/site.json"))
    except ValueError as e:
        raise PublishError("这个仓库不是用 Study Compass 发布的花园") from e
    if site.get("generator") != "study-compass":
        raise PublishError("这个仓库不是用 Study Compass 发布的花园")
    site["pages"] = [p for p in site.get("pages", []) if isinstance(p, dict) and isinstance(p.get("path"), str)][:2000]
    return site


def explore_page(owner: str, repo: str, path: str) -> str:
    _check(owner, repo)
    if ".." in path or not re.match(r"^(knowledge|notes|projects)/.+\.md$", path):
        raise PublishError("页面地址不正确")
    md = _fetch(f"{RAW}/{owner}/{repo}/HEAD/content/" + urllib.parse.quote(path), limit=2_000_000).decode("utf-8", "replace")
    # images in a garden are stored next to the site; point them at the garden
    base = f"{RAW}/{owner}/{repo}/HEAD/"
    md = re.sub(r"(!\[[^\]]*\]\()(files/[^)\s]+)", lambda m: m.group(1) + base + urllib.parse.quote(m.group(2)), md)
    md = re.sub(r'(<img[^>]+src=")(files/[^"]+)', lambda m: m.group(1) + base + urllib.parse.quote(m.group(2)), md)
    return md
