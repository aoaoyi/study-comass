"""Study Compass — look things up on the web for the AI.

Search results come from Bing's normal results page (reachable in mainland China too), with
DuckDuckGo as a fallback. The top pages are then opened and their main text is passed to the AI,
so its answer can cite real sources. Only your search words leave the computer — never your notes.
"""
from __future__ import annotations

import html
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/124.0 Safari/537.36")


class WebError(Exception):
    pass


def _get(url: str, timeout: float = 10, limit: int = 1_500_000) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        ctype = r.headers.get("content-type", "")
        if "html" not in ctype and "text" not in ctype:
            return ""
        raw = r.read(limit)
        charset = r.headers.get_content_charset() or "utf-8"
    m = re.search(rb'<meta[^>]+charset=["\']?([\w-]+)', raw[:4000], re.I)
    if m:
        charset = m.group(1).decode("ascii", "ignore") or charset
    return raw.decode(charset, "replace")


def _strip(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def _bing(query: str, n: int) -> list[dict]:
    page = _get("https://www.bing.com/search?" + urllib.parse.urlencode({"q": query, "setlang": "zh-Hans", "count": n + 4}))
    out = []
    for block in re.findall(r'<li class="b_algo"[^>]*>(.*?)</li>', page, re.S):
        a = re.search(r'<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', block, re.S)
        if not a:
            continue
        url = html.unescape(a.group(1))
        # Bing sometimes wraps results in a redirect: /ck/a?...&u=a1<base64>
        if "bing.com/ck/a" in url:
            u = urllib.parse.parse_qs(urllib.parse.urlparse(url).query).get("u", [""])[0]
            if u.startswith("a1"):
                import base64
                try:
                    url = base64.urlsafe_b64decode(u[2:] + "=" * (-len(u[2:]) % 4)).decode("utf-8")
                except (ValueError, UnicodeDecodeError):
                    continue
        p = re.search(r'<p[^>]*>(.*?)</p>', block, re.S) or re.search(r'class="b_caption"[^>]*>(.*?)</div>', block, re.S)
        out.append({"title": _strip(a.group(2)), "url": url, "snippet": _strip(p.group(1)) if p else ""})
        if len(out) >= n:
            break
    return out


def _ddg(query: str, n: int) -> list[dict]:
    page = _get("https://html.duckduckgo.com/html/?" + urllib.parse.urlencode({"q": query}))
    out = []
    for a, snip in re.findall(r'<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>.*?</a>.*?class="result__snippet"[^>]*>(.*?)</a>', page, re.S):
        url = html.unescape(a)
        if "uddg=" in url:
            url = urllib.parse.unquote(urllib.parse.parse_qs(urllib.parse.urlparse(url).query).get("uddg", [url])[0])
        title = re.search(r'href="' + re.escape(a) + r'"[^>]*>(.*?)</a>', page, re.S)
        out.append({"title": _strip(title.group(1)) if title else url, "url": url, "snippet": _strip(snip)})
        if len(out) >= n:
            break
    return out


def search(query: str, n: int = 6) -> list[dict]:
    query = query.strip()[:200]
    if not query:
        return []
    errors = []
    for engine in (_bing, _ddg):
        try:
            res = [r for r in engine(query, n) if r["url"].startswith(("http://", "https://"))]
            if res:
                return res
        except Exception as e:  # noqa: BLE001 — any network problem means: try the next engine
            errors.append(str(e))
    raise WebError("联网搜索没有结果，可能是网络连不上搜索引擎。" + (f"（{errors[-1][:120]}）" if errors else ""))


class _Text(HTMLParser):
    SKIP = {"script", "style", "nav", "header", "footer", "aside", "form", "noscript", "svg", "button"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth, self.parts, self.in_main = 0, [], 0

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.depth += 1
        if tag in ("p", "li", "h1", "h2", "h3", "h4", "tr", "br", "div"):
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SKIP and self.depth:
            self.depth -= 1

    def handle_data(self, data):
        if not self.depth:
            self.parts.append(data)


def page_text(url: str, chars: int = 3500) -> str:
    try:
        src = _get(url, timeout=8)
    except Exception:  # noqa: BLE001
        return ""
    m = re.search(r"<(article|main)[^>]*>(.*?)</\1>", src, re.S | re.I)
    p = _Text()
    try:
        p.feed(m.group(2) if m else src)
    except Exception:  # noqa: BLE001
        return ""
    lines = [re.sub(r"\s+", " ", x).strip() for x in "".join(p.parts).split("\n")]
    text = "\n".join(x for x in lines if len(x) > 25)
    return text[:chars]


def research(query: str, n: int = 5, read: int = 3) -> list[dict]:
    """Search, then read the first few pages. Returns [{title, url, snippet, text}]."""
    results = search(query, n)
    with ThreadPoolExecutor(max_workers=read) as ex:
        texts = list(ex.map(page_text, [r["url"] for r in results[:read]]))
    for r, t in zip(results, texts + [""] * len(results)):
        r["text"] = t or r["snippet"]
    return results
