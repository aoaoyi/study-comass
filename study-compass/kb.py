"""Study Compass — knowledge-base helpers: split long documents, find passages, build the knowledge graph.

Standard library only. Works in Chinese and English: Chinese text is indexed as overlapping
two-character pieces, other text as words, and passages are ranked with BM25.
"""
from __future__ import annotations

import json
import math
import re
import threading
from collections import Counter
from pathlib import Path

# ----------------------------------------------------------------- splitting
HEADING = re.compile(r"^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$")
FENCE = re.compile(r"^\s*(```|~~~)")


def _headings(lines):
    """(line index, level, text) for every heading outside code blocks."""
    out, in_code = [], False
    for i, line in enumerate(lines):
        if FENCE.match(line):
            in_code = not in_code
            continue
        if not in_code:
            m = HEADING.match(line)
            if m:
                out.append((i, len(m.group(1)), m.group(2).strip()))
    return out


def _paragraphs(text):
    return [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]


def _by_size(text, target=3000, label="第 {} 部分"):
    parts, cur = [], []
    for p in _paragraphs(text):
        cur.append(p)
        if sum(len(x) for x in cur) >= target:
            parts.append("\n\n".join(cur)); cur = []
    if cur:
        if parts and sum(len(x) for x in cur) < target / 3:
            parts[-1] += "\n\n" + "\n\n".join(cur)
        else:
            parts.append("\n\n".join(cur))
    return [{"title": label.format(i + 1), "markdown": p} for i, p in enumerate(parts)]


def split_markdown(md: str, title: str = "", en: bool = False, min_chars: int = 250, max_parts: int = 80) -> dict:
    """Split a Markdown document into sections.

    Picks the highest heading level that occurs at least twice, so a book splits into chapters and
    a paper into its sections. Very short sections are merged into the one before them. A long text
    without headings is cut into parts of about 3000 characters at paragraph breaks.
    Returns {"title", "intro", "parts": [{"title", "markdown"}], "method"}.
    """
    md = md.replace("\r\n", "\n").strip()
    lines = md.split("\n")
    heads = _headings(lines)
    doc_title = title
    # a single top heading at the very start is the document's title, not a section
    if heads and heads[0][1] == 1 and not any(h[1] == 1 for h in heads[1:]) and not "".join(lines[: heads[0][0]]).strip():
        doc_title = doc_title or heads[0][2]
        lines = lines[heads[0][0] + 1:]
        heads = _headings(lines)
    doc_title = doc_title or ("Untitled" if en else "未命名")

    level = next((lv for lv in range(1, 7) if sum(1 for h in heads if h[1] == lv) >= 2), None)
    if level is None:
        body = "\n".join(lines).strip()
        if len(body) < 4500:
            return {"title": doc_title, "intro": "", "parts": [], "method": "none"}
        return {"title": doc_title, "intro": "", "parts": _by_size(body, label="Part {}" if en else "第 {} 部分")[:max_parts], "method": "size"}

    cuts = [h for h in heads if h[1] == level]
    intro = "\n".join(lines[: cuts[0][0]]).strip()
    parts = []
    for n, (i, _, text) in enumerate(cuts):
        end = cuts[n + 1][0] if n + 1 < len(cuts) else len(lines)
        body = "\n".join(lines[i + 1:end]).strip()
        # deeper headings move up so each part reads as its own page
        body = re.sub(r"^#{%d,6}" % (level + 1), lambda m: "#" * max(2, len(m.group(0)) - level + 1), body, flags=re.M)
        parts.append({"title": text, "markdown": body})
    merged = []
    for p in parts:
        if merged and len(p["markdown"]) < min_chars:
            merged[-1]["markdown"] += f"\n\n## {p['title']}\n\n{p['markdown']}".rstrip()
        else:
            merged.append(p)
    if merged and len(merged) > 1 and len(merged[0]["markdown"]) < min_chars:
        first = merged.pop(0)
        merged[0]["markdown"] = f"## {first['title']}\n\n{first['markdown']}\n\n" + merged[0]["markdown"]
    if len(merged) < 2:
        return {"title": doc_title, "intro": "", "parts": [], "method": "none"}
    return {"title": doc_title, "intro": intro, "parts": merged[:max_parts], "method": "headings"}


def outline_input(md: str, limit: int = 400) -> tuple[list[str], str]:
    """Number the paragraphs and keep only their beginnings, so AI can propose where sections start."""
    paras = _paragraphs(md)
    shown = "\n".join(f"[{i}] {re.sub(r'\s+', ' ', p)[:70]}" for i, p in enumerate(paras[:limit]))
    return paras, shown


def split_at(paras: list[str], marks: list[dict], doc_title: str) -> dict:
    """Cut numbered paragraphs at the starts AI proposed."""
    starts = sorted({(int(m["start"]), str(m.get("title") or "").strip()) for m in marks
                     if str(m.get("start", "")).isdigit() and 0 <= int(m["start"]) < len(paras)})
    if not starts:
        return {"title": doc_title, "intro": "", "parts": [], "method": "none"}
    intro = "\n\n".join(paras[: starts[0][0]])
    parts = []
    for n, (s, t) in enumerate(starts):
        e = starts[n + 1][0] if n + 1 < len(starts) else len(paras)
        parts.append({"title": t or f"{n + 1}", "markdown": "\n\n".join(paras[s:e])})
    return {"title": doc_title, "intro": intro, "parts": parts, "method": "ai"}


# ----------------------------------------------------------------- retrieval
CJK = re.compile(r"[㐀-鿿豈-﫿]+")
WORD = re.compile(r"[a-z0-9][a-z0-9_\-+.#]*[a-z0-9+#]|[a-z0-9]")
STOP = set("the a an of to in and or for on with is are was were be by as at it this that from into about how what why which who "
           "的 了 和 是 在 我 有 就 不 人 都 一 一个 上 也 很 到 说 要 去 你 会 着 没有 看 好 自己 这".split())
STOP_BIGRAMS = {"什么", "怎么", "如何", "为什", "么是", "是什", "一个", "这个", "那个", "我们", "可以", "以及", "就是", "还是", "因为", "所以"}


def tokens(text: str) -> list[str]:
    text = text.lower()
    out = []
    for w in WORD.findall(CJK.sub(" ", text)):
        if w not in STOP:
            out.append(w)
    for run in CJK.findall(text):
        if len(run) == 1:
            if run not in STOP:
                out.append(run)
        else:
            out.extend(b for b in (run[i:i + 2] for i in range(len(run) - 1)) if b not in STOP_BIGRAMS)
    return out


def _plain(md: str) -> str:
    md = re.sub(r"```.*?```", " ", md, flags=re.S)
    md = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", md)
    md = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", md)
    md = re.sub(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]", lambda m: m.group(2) or m.group(1), md)
    md = re.sub(r"<[^>]+>", " ", md)
    md = re.sub(r"^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s*)?", "", md, flags=re.M)
    md = re.sub(r"[*_`>~|]+", " ", md)
    return md


def chunk_page(md: str, size: int = 520) -> list[dict]:
    """Passages of about `size` characters, each remembering the heading it sits under."""
    out, heading, buf = [], "", []

    def flush():
        if buf:
            text = re.sub(r"[ \t]+", " ", _plain("\n".join(buf))).strip()
            if len(text) > 12:
                out.append({"heading": heading, "text": text})
            buf.clear()

    in_code = False
    for line in md.split("\n"):
        if FENCE.match(line):
            in_code = not in_code
        m = None if in_code else HEADING.match(line)
        if m:
            flush()
            heading = m.group(2).strip()
            continue
        buf.append(line)
        if sum(len(x) for x in buf) >= size and not line.strip():
            flush()
    flush()
    return out


class Index:
    """Passages from the knowledge base (and notes), refreshed per file when it changes."""

    def __init__(self, vault: Path, roots=("knowledge", "notes")):
        self.vault, self.roots = vault, roots
        self.files: dict[str, dict] = {}
        self.lock = threading.Lock()

    def refresh(self):
        seen = set()
        for root in self.roots:
            base = self.vault / root
            if not base.exists():
                continue
            for p in base.rglob("*.md"):
                if any(part.startswith(".") for part in p.relative_to(self.vault).parts):
                    continue
                rel = p.relative_to(self.vault).as_posix()
                seen.add(rel)
                mt = p.stat().st_mtime
                if rel in self.files and self.files[rel]["mtime"] == mt:
                    continue
                try:
                    md = p.read_text(encoding="utf-8")
                except (OSError, UnicodeDecodeError):
                    continue
                title = p.stem
                chunks = chunk_page(md)
                ttoks = tokens(title)
                for c in chunks:
                    c["toks"] = Counter(tokens(c["heading"] + " " + c["heading"] + " " + c["text"]))
                    c["len"] = max(sum(c["toks"].values()), 40)
                    c["title"] = set(ttoks)
                doc = Counter(tokens(_plain(md)) + ttoks * 3)
                self.files[rel] = {"mtime": mt, "title": title, "chunks": chunks, "doc": doc}
        for rel in list(self.files):
            if rel not in seen:
                del self.files[rel]

    def search(self, query: str, k: int = 8, roots=None, per_page: int = 3) -> list[dict]:
        with self.lock:
            self.refresh()
            q = [t for t in tokens(query)]
            if not q:
                return []
            allc = [(rel, c) for rel, f in self.files.items() if not roots or rel.split("/")[0] in roots for c in f["chunks"]]
            if not allc:
                return []
            n = len(allc)
            avg = sum(c["len"] for _, c in allc) / n
            qset = set(q)
            df = Counter()
            for _, c in allc:
                for t in qset:
                    if t in c["toks"]:
                        df[t] += 1
            scored = []
            for rel, c in allc:
                s = 0.0
                for t in qset:
                    tf = c["toks"].get(t, 0)
                    idf = math.log(1 + (n - df[t] + 0.5) / (df[t] + 0.5))
                    if tf:
                        s += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * c["len"] / avg))
                    if t in c["title"]:
                        s += 0.9 * idf
                if s > 0:
                    scored.append((s, rel, c))
            scored.sort(key=lambda x: -x[0])
            out, count = [], Counter()
            for s, rel, c in scored:
                if count[rel] >= per_page:
                    continue
                count[rel] += 1
                out.append({"path": rel, "title": self.files[rel]["title"], "heading": c["heading"],
                            "text": c["text"][:900], "score": round(s, 3)})
                if len(out) >= k:
                    break
            return out

    def similar_pairs(self, roots=("knowledge",), per_node: int = 2, threshold: float = 0.16) -> list[tuple[str, str, float]]:
        """Pairs of pages that talk about the same things (TF-IDF cosine on their strongest words)."""
        with self.lock:
            self.refresh()
            docs = {rel: f["doc"] for rel, f in self.files.items() if rel.split("/")[0] in roots}
        n = len(docs)
        if n < 2:
            return []
        df = Counter()
        for d in docs.values():
            df.update(d.keys())
        vecs = {}
        for rel, d in docs.items():
            w = {t: (1 + math.log(c)) * math.log(n / df[t]) for t, c in d.items() if df[t] < n}
            top = dict(sorted(w.items(), key=lambda x: -x[1])[:60])
            norm = math.sqrt(sum(v * v for v in top.values())) or 1
            vecs[rel] = {t: v / norm for t, v in top.items()}
        rels = list(vecs)
        pairs = {}
        for a in rels:
            cand = []
            va = vecs[a]
            for b in rels:
                if a == b:
                    continue
                vb = vecs[b]
                s = sum(v * vb[t] for t, v in va.items() if t in vb)
                if s >= threshold:
                    cand.append((s, b))
            for s, b in sorted(cand, reverse=True)[:per_node]:
                key = tuple(sorted((a, b)))
                pairs[key] = max(pairs.get(key, 0), s)
        return [(a, b, round(s, 3)) for (a, b), s in pairs.items()]


# ----------------------------------------------------------------- graph
WIKILINK = re.compile(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]+)?\]\]")


def graph(vault: Path, index: Index, roots=("knowledge",), meta: dict | None = None) -> dict:
    """Nodes are pages; edges are your own links, AI-found relations and pages with similar content."""
    meta = meta or {}
    files = []
    for root in roots:
        base = vault / root
        if base.exists():
            files += [p for p in base.rglob("*.md") if not any(x.startswith(".") for x in p.relative_to(vault).parts)]
    by_name = {}
    for p in files:
        by_name.setdefault(p.stem.lower(), p.relative_to(vault).as_posix())
    nodes, edges, seen = [], [], set()

    def add(a, b, kind, label="", w=1.0):
        if a == b:
            return
        key = (min(a, b), max(a, b), kind)
        if key in seen:
            return
        seen.add(key)
        edges.append({"source": a, "target": b, "kind": kind, "label": label, "w": w})

    for p in files:
        rel = p.relative_to(vault).as_posix()
        parts = rel.split("/")
        nodes.append({"id": rel, "title": p.stem, "group": parts[1] if len(parts) > 2 else "", "root": parts[0], "size": p.stat().st_size})
        try:
            text = p.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        for m in WIKILINK.finditer(text):
            target = by_name.get(m.group(1).strip().lower())
            if target:
                add(rel, target, "link")
    ids = {n["id"] for n in nodes}
    for r in meta.get("relations", []):
        if r.get("from") in ids and r.get("to") in ids:
            add(r["from"], r["to"], "ai", r.get("label", ""))
    for a, b, s in index.similar_pairs(roots=roots):
        if (min(a, b), max(a, b), "link") not in seen and (min(a, b), max(a, b), "ai") not in seen:
            add(a, b, "similar", "", s)
    deg = Counter()
    for e in edges:
        deg[e["source"]] += 1
        deg[e["target"]] += 1
    for n in nodes:
        n["degree"] = deg[n["id"]]
    return {"nodes": nodes, "edges": edges, "concepts": meta.get("concepts", [])}


def page_digest(vault: Path, rels: list[str], chars: int = 260) -> list[dict]:
    out = []
    for rel in rels:
        try:
            md = (vault / rel).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        out.append({"path": rel, "title": Path(rel).stem, "text": re.sub(r"\s+", " ", _plain(md))[:chars]})
    return out


def load_meta(vault: Path) -> dict:
    try:
        return json.loads((vault / ".study" / "graph.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"relations": [], "concepts": []}


def save_meta(vault: Path, meta: dict):
    d = vault / ".study"
    d.mkdir(exist_ok=True)
    (d / "graph.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
