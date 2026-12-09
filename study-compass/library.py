"""Import e-books and articles into a clean, readable HTML form.

Supported: EPUB, PDF (kept as-is, rendered by pdf.js in the browser), DOCX,
TXT, Markdown, HTML files, and web articles fetched from a URL.
Only the Python standard library is used.
"""
from __future__ import annotations

import hashlib
import html
import json
import posixpath
import re
import secrets
import shutil
import urllib.request
import zipfile
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse
from xml.etree import ElementTree as ET

SUPPORTED = {".epub", ".pdf", ".docx", ".txt", ".md", ".markdown", ".html", ".htm"}
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"}

BLOCK_TAGS = {"p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "ul", "ol", "li", "pre", "hr",
              "table", "thead", "tbody", "tr", "th", "td", "figure", "figcaption"}
INLINE_TAGS = {"em", "i", "strong", "b", "code", "sup", "sub", "br", "a", "img", "u", "s", "mark"}
SKIP_TAGS = {"script", "style", "nav", "header", "footer", "aside", "form", "noscript", "svg", "button",
             "iframe", "select", "textarea", "input", "template", "canvas", "video", "audio", "object", "head"}
RENAME = {"b": "strong", "i": "em"}


def now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def decode_text(raw: bytes) -> str:
    for enc in ("utf-8-sig", "gb18030", "big5", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", "replace")


# ------------------------------------------------------------------ HTML cleaning
class Cleaner(HTMLParser):
    """Keeps reading content (headings, paragraphs, lists, tables, images) and drops everything else."""

    def __init__(self, image_resolver=None):
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self.skip = 0
        self.stack: list[str] = []
        self.image_resolver = image_resolver
        self.headings: list[dict] = []
        self.pending_text = False

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if self.skip:
            if tag in SKIP_TAGS:
                self.skip += 1
            return
        if tag in SKIP_TAGS:
            self.skip = 1
            return
        a = dict(attrs)
        if tag == "img":
            src = a.get("src") or a.get("data-src") or ""
            if self.image_resolver:
                src = self.image_resolver(src)
            if src:
                self.out.append(f'<img src="{html.escape(src)}" alt="{html.escape(a.get("alt") or "")}" loading="lazy">')
            return
        if tag == "br":
            self.out.append("<br>")
            return
        if tag == "hr":
            self.out.append("<hr>")
            return
        tag = RENAME.get(tag, tag)
        if tag in BLOCK_TAGS or tag in INLINE_TAGS:
            if tag == "a":
                href = a.get("href") or ""
                if href.startswith(("http://", "https://")):
                    self.out.append(f'<a href="{html.escape(href)}" target="_blank" rel="noopener">')
                    self.stack.append("a")
                return
            if tag in ("h1", "h2", "h3"):
                hid = f"h{len(self.headings) + 1}"
                self.headings.append({"id": hid, "level": int(tag[1]), "text": ""})
                self.out.append(f'<{tag} id="{hid}">')
            else:
                self.out.append(f"<{tag}>")
            self.stack.append(tag)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if self.skip:
            if tag in SKIP_TAGS:
                self.skip -= 1
            return
        tag = RENAME.get(tag, tag)
        if tag in self.stack:
            while self.stack:
                t = self.stack.pop()
                self.out.append(f"</{t}>")
                if t == tag:
                    break
        elif tag in ("div", "section", "article", "main"):
            self.out.append("\n")

    def handle_data(self, data):
        if self.skip or not data:
            return
        if self.headings and self.stack and self.stack[-1] in ("h1", "h2", "h3"):
            self.headings[-1]["text"] += data.strip()
        # text that sits directly in a div gets its own paragraph
        if not self.stack and data.strip():
            self.out.append(f"<p>{html.escape(data.strip())}</p>")
        else:
            self.out.append(html.escape(data))

    def result(self) -> str:
        while self.stack:
            self.out.append(f"</{self.stack.pop()}>")
        text = "".join(self.out)
        text = re.sub(r"<p>\s*</p>", "", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()


def clean_html(source: str, image_resolver=None) -> tuple[str, list]:
    c = Cleaner(image_resolver)
    c.feed(source)
    c.close()
    return c.result(), c.headings


def pick_main(source: str) -> str:
    """For web pages: prefer <article>, then <main>, then <body>."""
    for tag in ("article", "main", "body"):
        m = re.search(rf"<{tag}\b[^>]*>(.*)</{tag}>", source, re.S | re.I)
        if m and len(re.sub(r"<[^>]+>", "", m.group(1)).strip()) > 400:
            return m.group(1)
    return source


def html_title(source: str) -> str:
    for pat in (r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)',
                r"<title[^>]*>(.*?)</title>", r"<h1[^>]*>(.*?)</h1>"):
        m = re.search(pat, source, re.S | re.I)
        if m:
            t = html.unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip()
            if t:
                return t[:120]
    return ""


# ------------------------------------------------------------------ formats
def convert_epub(src: Path, dest: Path) -> dict:
    z = zipfile.ZipFile(src)
    container = ET.fromstring(z.read("META-INF/container.xml"))
    ns_c = {"c": "urn:oasis:names:tc:opendocument:xmlns:container"}
    opf_path = container.find(".//c:rootfile", ns_c).get("full-path")
    opf_dir = posixpath.dirname(opf_path)
    opf = ET.fromstring(z.read(opf_path))
    ns = {"opf": "http://www.idpf.org/2007/opf", "dc": "http://purl.org/dc/elements/1.1/"}
    title = (opf.findtext(".//dc:title", default="", namespaces=ns) or "").strip()
    author = (opf.findtext(".//dc:creator", default="", namespaces=ns) or "").strip()
    manifest = {}
    cover_id = None
    for item in opf.findall(".//opf:manifest/opf:item", ns):
        manifest[item.get("id")] = {"href": item.get("href"), "type": item.get("media-type", ""), "props": item.get("properties", "")}
        if "cover-image" in (item.get("properties") or ""):
            cover_id = item.get("id")
    for meta in opf.findall(".//opf:metadata/opf:meta", ns):
        if meta.get("name") == "cover" and meta.get("content") in manifest:
            cover_id = cover_id or meta.get("content")

    (dest / "img").mkdir(exist_ok=True)
    names = set(z.namelist())
    book_id = dest.name

    def extract_image(path_in_zip: str) -> str:
        if path_in_zip not in names:
            return ""
        ext = Path(path_in_zip).suffix.lower()
        if ext not in IMAGE_TYPES:
            return ""
        out = hashlib.md5(path_in_zip.encode("utf-8")).hexdigest()[:12] + ext
        target = dest / "img" / out
        if not target.exists():
            target.write_bytes(z.read(path_in_zip))
        return f"/vault/library/{book_id}/img/{out}"

    cover = ""
    if cover_id:
        cover = extract_image(posixpath.normpath(posixpath.join(opf_dir, manifest[cover_id]["href"])))

    parts, toc = [], []
    for ref in opf.findall(".//opf:spine/opf:itemref", ns):
        item = manifest.get(ref.get("idref"))
        if not item or "html" not in item["type"]:
            continue
        chap_path = posixpath.normpath(posixpath.join(opf_dir, unquote(item["href"])))
        if chap_path not in names:
            continue
        chap_dir = posixpath.dirname(chap_path)
        raw = decode_text(z.read(chap_path))

        def resolver(s, chap_dir=chap_dir):
            if not s or s.startswith(("http:", "https:", "data:")):
                return ""
            return extract_image(posixpath.normpath(posixpath.join(chap_dir, unquote(s.split("#")[0]))))

        body, heads = clean_html(raw, resolver)
        if not re.sub(r"<[^>]+>", "", body).strip() and "<img" not in body:
            continue
        n = len(parts)
        # make heading ids unique across chapters
        for h in heads:
            new = f"c{n}{h['id']}"
            body = body.replace(f'id="{h["id"]}"', f'id="{new}"', 1)
            toc.append({"id": new, "level": h["level"], "text": h["text"][:80]})
        parts.append(f'<section class="chapter" data-ch="{n}">{body}</section>')
    (dest / "content.html").write_text("\n".join(parts), encoding="utf-8")
    return {"title": title, "author": author, "cover": cover, "toc": toc, "kind": "html"}


def convert_docx(src: Path, dest: Path) -> dict:
    z = zipfile.ZipFile(src)
    W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    doc = ET.fromstring(z.read("word/document.xml"))
    title = ""
    try:
        core = ET.fromstring(z.read("docProps/core.xml"))
        title = (core.findtext("{http://purl.org/dc/elements/1.1/}title") or "").strip()
    except KeyError:
        pass

    def runs(p):
        out = []
        for r in p.iter(f"{W}r"):
            t = "".join(x.text or "" for x in r.iter(f"{W}t"))
            if not t:
                continue
            t = html.escape(t)
            rpr = r.find(f"{W}rPr")
            if rpr is not None and rpr.find(f"{W}b") is not None:
                t = f"<strong>{t}</strong>"
            if rpr is not None and rpr.find(f"{W}i") is not None:
                t = f"<em>{t}</em>"
            out.append(t)
        return "".join(out)

    parts, toc, in_list = [], [], False
    body = doc.find(f"{W}body")
    for el in list(body):
        if el.tag == f"{W}tbl":
            if in_list:
                parts.append("</ul>"); in_list = False
            rows = []
            for tr in el.iter(f"{W}tr"):
                cells = ["<td>" + " ".join(runs(p) for p in tc.iter(f"{W}p")) + "</td>" for tc in tr.iter(f"{W}tc")]
                rows.append("<tr>" + "".join(cells) + "</tr>")
            parts.append("<table>" + "".join(rows) + "</table>")
            continue
        if el.tag != f"{W}p":
            continue
        text = runs(el)
        ppr = el.find(f"{W}pPr")
        style = ""
        is_list = False
        if ppr is not None:
            ps = ppr.find(f"{W}pStyle")
            style = (ps.get(f"{W}val") if ps is not None else "") or ""
            is_list = ppr.find(f"{W}numPr") is not None
        if not text.strip():
            continue
        level = None
        m = re.match(r"(?i)heading\s*([1-6])|^([1-6])$|^标题\s*([1-6])", style)
        if style.lower() == "title":
            level = 1
        elif m:
            level = int(next(g for g in m.groups() if g))
        if is_list and level is None:
            if not in_list:
                parts.append("<ul>"); in_list = True
            parts.append(f"<li>{text}</li>")
            continue
        if in_list:
            parts.append("</ul>"); in_list = False
        if level and level <= 3:
            hid = f"h{len(toc) + 1}"
            toc.append({"id": hid, "level": level, "text": re.sub(r"<[^>]+>", "", text)[:80]})
            parts.append(f'<h{level} id="{hid}">{text}</h{level}>')
        else:
            parts.append(f"<p>{text}</p>")
    if in_list:
        parts.append("</ul>")
    (dest / "content.html").write_text('<section class="chapter" data-ch="0">' + "\n".join(parts) + "</section>", encoding="utf-8")
    return {"title": title, "author": "", "cover": "", "toc": toc, "kind": "html"}


CHAPTER_LINE = re.compile(r"^\s*(第[0-9零一二三四五六七八九十百千]+[章节回卷部篇]|Chapter\s+\d+|CHAPTER\s+\d+|序章|楔子|前言|后记)\b.{0,40}$")


def convert_txt(src: Path, dest: Path) -> dict:
    text = decode_text(src.read_bytes()).replace("\r\n", "\n")
    blocks = re.split(r"\n\s*\n", text) if "\n\n" in text else text.split("\n")
    parts, toc = [], []
    for block in blocks:
        line = block.strip()
        if not line:
            continue
        if len(line) < 50 and CHAPTER_LINE.match(line):
            hid = f"h{len(toc) + 1}"
            toc.append({"id": hid, "level": 2, "text": line})
            parts.append(f'<h2 id="{hid}">{html.escape(line)}</h2>')
        else:
            parts.append("<p>" + html.escape(line).replace("\n", "<br>") + "</p>")
    (dest / "content.html").write_text('<section class="chapter" data-ch="0">' + "\n".join(parts) + "</section>", encoding="utf-8")
    return {"title": "", "author": "", "cover": "", "toc": toc, "kind": "html"}


def convert_markdown(src: Path, dest: Path) -> dict:
    text = decode_text(src.read_bytes())
    (dest / "content.md").write_text(text, encoding="utf-8")
    m = re.search(r"^#\s+(.+)$", text, re.M)
    return {"title": m.group(1).strip() if m else "", "author": "", "cover": "", "toc": [], "kind": "md"}


def convert_html_source(source: str, dest: Path, base_url: str = "") -> dict:
    title = html_title(source)

    def resolver(s):
        if not s or s.startswith("data:"):
            return ""
        return urljoin(base_url, s) if base_url else (s if s.startswith("http") else "")

    body, heads = clean_html(pick_main(source), resolver)
    (dest / "content.html").write_text(f'<section class="chapter" data-ch="0">{body}</section>', encoding="utf-8")
    return {"title": title, "author": "", "cover": "", "toc": [{"id": h["id"], "level": h["level"], "text": h["text"][:80]} for h in heads], "kind": "html"}


# ------------------------------------------------------------------ library store
def new_id(title: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9]+", "-", title).strip("-").lower()[:24]
    return f"{slug or 'item'}-{secrets.token_hex(3)}"


def import_file(library: Path, filename: str, data: bytes) -> dict:
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED:
        raise ValueError("暂不支持这种格式。可以导入 EPUB、PDF、Word（.docx）、TXT、Markdown 或网页文件。")
    stem = Path(filename).stem
    bid = new_id(stem)
    dest = library / bid
    dest.mkdir(parents=True)
    original = dest / f"original{ext}"
    original.write_bytes(data)
    try:
        if ext == ".epub":
            info = convert_epub(original, dest)
        elif ext == ".pdf":
            info = {"title": "", "author": "", "cover": "", "toc": [], "kind": "pdf"}
        elif ext == ".docx":
            info = convert_docx(original, dest)
        elif ext == ".txt":
            info = convert_txt(original, dest)
        elif ext in (".md", ".markdown"):
            info = convert_markdown(original, dest)
        else:
            info = convert_html_source(decode_text(data), dest)
    except Exception as e:
        shutil.rmtree(dest, ignore_errors=True)
        raise ValueError(f"这个文件没能读出来：{e}") from e
    meta = {
        "id": bid, "title": info["title"] or stem, "author": info["author"], "format": ext.lstrip("."),
        "kind": info["kind"], "cover": info["cover"], "toc": info["toc"], "type": "book" if ext in (".epub", ".pdf", ".txt") else "article",
        "added": now_iso(), "status": "unread", "progress": 0, "position": 0, "lastRead": "", "excerpts": [],
    }
    write_meta(dest, meta)
    return meta


def import_url(library: Path, url: str) -> dict:
    if not url.startswith(("http://", "https://")):
        raise ValueError("请输入以 http:// 或 https:// 开头的网址")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (StudyCompass reader)"})
    with urllib.request.urlopen(req, timeout=20) as r:
        raw = r.read(8 * 1024 * 1024)
        charset = r.headers.get_content_charset()
    source = raw.decode(charset, "replace") if charset else decode_text(raw)
    host = urlparse(url).netloc
    bid = new_id(host)
    dest = library / bid
    dest.mkdir(parents=True)
    info = convert_html_source(source, dest, url)
    meta = {
        "id": bid, "title": info["title"] or host, "author": host, "format": "web", "kind": "html", "cover": "",
        "toc": info["toc"], "type": "article", "source": url, "added": now_iso(), "status": "unread",
        "progress": 0, "position": 0, "lastRead": "", "excerpts": [],
    }
    write_meta(dest, meta)
    return meta


def read_meta(d: Path) -> dict:
    return json.loads((d / "meta.json").read_text(encoding="utf-8"))


def write_meta(d: Path, meta: dict) -> None:
    tmp = d / "meta.json.tmp"
    tmp.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(d / "meta.json")


def list_items(library: Path) -> list:
    out = []
    if library.exists():
        for d in library.iterdir():
            if (d / "meta.json").exists():
                m = read_meta(d)
                m.pop("toc", None)
                m["excerptCount"] = len(m.pop("excerpts", []))
                out.append(m)
    out.sort(key=lambda m: m.get("lastRead") or m.get("added") or "", reverse=True)
    return out


def plain_text(d: Path, limit: int = 60000) -> str:
    """Readable text of an item, for AI summaries."""
    for name in ("content.html", "content.md"):
        f = d / name
        if f.exists():
            t = f.read_text(encoding="utf-8")
            if name.endswith(".html"):
                t = re.sub(r"</(p|h\d|li|blockquote|tr)>", "\n", t)
                t = html.unescape(re.sub(r"<[^>]+>", "", t))
            return re.sub(r"\n{3,}", "\n\n", t).strip()[:limit]
    return ""
