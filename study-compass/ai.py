"""AI helpers: translate, explain, ask, and turn an article into knowledge cards.

Works with Claude (Anthropic API) or any OpenAI-compatible service
(DeepSeek, Qwen / DashScope, Kimi, a local Ollama, ...). Settings, including
the API key, live in ~/.study-compass/config.json — outside the vault and the repo.
"""
from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path

CONFIG_PATH = Path(os.environ.get("SC_CONFIG", Path.home() / ".study-compass" / "config.json"))

DEFAULTS = {
    "name": "",
    "lang": "zh",
    "onboarded": False,
    "goals": [],
    "github": {"token": "", "repo": "study-compass-garden", "site_name": "", "bio": ""},
    "ai": {"provider": "anthropic", "base_url": "https://api.anthropic.com", "model": "claude-haiku-5-5", "api_key": "",
           "target_lang": "简体中文"},
}


def load_config() -> dict:
    cfg = json.loads(json.dumps(DEFAULTS))
    try:
        saved = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        for k in ("name", "lang", "onboarded", "goals"):
            if k in saved:
                cfg[k] = saved[k]
        cfg["ai"].update(saved.get("ai", {}))
        cfg["github"].update(saved.get("github", {}))
    except (FileNotFoundError, json.JSONDecodeError):
        pass
    return cfg


def save_config(update: dict) -> dict:
    cfg = load_config()
    if "name" in update:
        cfg["name"] = str(update["name"])[:40]
    if update.get("lang") in ("zh", "en"):
        cfg["lang"] = update["lang"]
    if "onboarded" in update:
        cfg["onboarded"] = bool(update["onboarded"])
    if isinstance(update.get("goals"), list):
        cfg["goals"] = [str(g)[:40] for g in update["goals"]][:10]
    ai = update.get("ai") or {}
    for k in ("provider", "base_url", "model", "target_lang"):
        if k in ai and ai[k] is not None:
            cfg["ai"][k] = str(ai[k]).strip()
    if ai.get("api_key"):  # empty = keep the stored key
        cfg["ai"]["api_key"] = ai["api_key"].strip()
    if ai.get("clear_key"):
        cfg["ai"]["api_key"] = ""
    gh = update.get("github") or {}
    for k in ("repo", "site_name", "bio", "last_url"):
        if k in gh and gh[k] is not None:
            cfg["github"][k] = str(gh[k]).strip()[:300]
    if cfg["github"].get("repo"):
        cfg["github"]["repo"] = re.sub(r"[^A-Za-z0-9._-]", "-", cfg["github"]["repo"])[:90]
    if gh.get("token"):
        cfg["github"]["token"] = gh["token"].strip()
    if gh.get("clear_token"):
        cfg["github"]["token"] = ""
    CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    CONFIG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    try:
        os.chmod(CONFIG_PATH, 0o600)
    except OSError:
        pass
    return public_config(cfg)


def public_config(cfg: dict | None = None) -> dict:
    cfg = cfg or load_config()
    ai = dict(cfg["ai"])
    key = ai.pop("api_key", "")
    ai["has_key"] = bool(key) or ai["provider"] == "ollama"
    ai["key_hint"] = f"…{key[-4:]}" if len(key) > 8 else ""
    gh = dict(cfg.get("github", {}))
    tok = gh.pop("token", "")
    gh["has_token"] = bool(tok)
    gh["token_hint"] = f"…{tok[-4:]}" if len(tok) > 8 else ""
    return {"name": cfg.get("name", ""), "lang": cfg.get("lang", "zh"), "onboarded": cfg.get("onboarded", False),
            "goals": cfg.get("goals", []), "ai": ai, "github": gh, "config_path": str(CONFIG_PATH)}


class AIError(Exception):
    pass


def chat(system: str, user: str, max_tokens: int = 2000) -> str:
    ai = load_config()["ai"]
    provider = ai["provider"]
    key = ai.get("api_key", "")
    if not key and provider != "ollama":
        raise AIError("AI is not set up yet. Open Settings and add an API key to use translation and AI features." if ui_en()
                      else "还没有设置 AI。打开「设置」，填入 API Key 后就能用翻译和 AI 整理。")
    base = ai["base_url"].rstrip("/")
    if provider == "anthropic":
        url = base + "/v1/messages"
        body = {"model": ai["model"], "max_tokens": max_tokens, "system": system,
                "messages": [{"role": "user", "content": user}]}
        headers = {"x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"}
    else:  # openai-compatible, incl. ollama
        url = base + "/chat/completions"
        body = {"model": ai["model"], "max_tokens": max_tokens, "temperature": 0.3,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
        headers = {"content-type": "application/json"}
        if key:
            headers["authorization"] = f"Bearer {key}"
    req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            data = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:300]
        if e.code in (401, 403):
            raise AIError("API Key 无效或没有权限，请在「设置」里检查。") from e
        if e.code == 404:
            raise AIError("找不到这个模型或接口地址，请检查「设置」里的模型名和接口地址。") from e
        if e.code == 429:
            raise AIError("请求太频繁或额度用完了，稍后再试。") from e
        raise AIError(f"AI 服务返回错误 {e.code}：{detail}") from e
    except (urllib.error.URLError, TimeoutError) as e:
        raise AIError(f"连不上 AI 服务：{getattr(e, 'reason', e)}。检查网络或接口地址。") from e
    try:
        if provider == "anthropic":
            return "".join(b.get("text", "") for b in data["content"] if b.get("type") == "text").strip()
        return data["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError, TypeError) as e:
        raise AIError("AI 返回的内容看不懂，换个模型试试。") from e


def ui_en() -> bool:
    return load_config().get("lang") == "en"


def answer_in() -> str:
    return "Write your answer in English." if ui_en() else "用简体中文回答。"


def is_mostly_chinese(text: str) -> bool:
    cjk = len(re.findall(r"[一-鿿]", text))
    return cjk > len(text) * 0.25


def target_for(text: str) -> str:
    cfg_target = load_config()["ai"].get("target_lang") or "简体中文"
    if is_mostly_chinese(text) and "中文" in cfg_target:
        return "English"
    return cfg_target


def translate(text: str) -> str:
    target = target_for(text)
    return chat(
        f"You are a careful translator. Translate the user's text into {target}. "
        "Keep the meaning, tone and technical terms accurate; keep paragraph breaks. "
        "Output only the translation, with no notes or quotation marks.",
        text[:12000], max_tokens=4000)


def translate_batch(paragraphs: list[str]) -> list[str]:
    """Translate several paragraphs in one call; returns one translation per paragraph."""
    joined = "\n".join(f"<<{i + 1}>> {p}" for i, p in enumerate(paragraphs))
    target = target_for(" ".join(paragraphs))
    out = chat(
        f"Translate each numbered paragraph into {target}. Keep the same <<n>> markers, one per paragraph, "
        "in the same order, and output nothing else.",
        joined[:14000], max_tokens=6000)
    parts = re.split(r"<<(\d+)>>", out)
    result = {}
    for i in range(1, len(parts) - 1, 2):
        result[int(parts[i])] = parts[i + 1].strip()
    return [result.get(i + 1, "") for i in range(len(paragraphs))]


def explain(text: str, context: str = "") -> str:
    return chat(
        answer_in() + "你是耐心的学习助手。解释用户选中的内容：先一句话说清它是什么意思，"
        "再说为什么重要，必要时给一个简单例子。读者是学生或职场人，避免堆砌术语。不要使用 Markdown 标题。",
        f"选中的内容：\n{text[:6000]}\n\n上下文（可能不完整）：\n{context[:4000]}", max_tokens=1500)


def ask(question: str, text: str) -> str:
    return chat(
        answer_in() + "你是学习助手。根据用户提供的材料回答问题，简洁清楚。材料里没有的信息要说明是你的补充。",
        f"材料：\n{text[:20000]}\n\n问题：{question[:2000]}", max_tokens=2000)


def organize(title: str, text: str) -> dict:
    """Turn an article into a summary plus a few concept cards for the knowledge base."""
    out = chat(
        ("All text values in the JSON must be in English. " if ui_en() else "JSON 里的文字用简体中文。") +
        "你帮用户把一篇读物整理成个人知识库。只输出 JSON，不要其他文字。格式：\n"
        '{"summary": "3-5 句中文摘要", "takeaways": ["3-5 条要点"], '
        '"concepts": [{"name": "概念名（简短）", "category": "建议的分类，如 机器学习 / 经济学 / 写作", '
        '"explanation": "2-4 句中文解释", "points": ["2-4 条关键点"]}]}\n'
        "concepts 选 3 到 6 个最值得长期记住的概念。",
        f"标题：{title}\n\n正文：\n{text[:24000]}", max_tokens=4000)
    m = re.search(r"\{.*\}", out, re.S)
    if not m:
        raise AIError("AI 没有按格式返回，请再试一次。")
    try:
        data = json.loads(m.group(0))
    except json.JSONDecodeError as e:
        raise AIError("AI 返回的格式有误，请再试一次。") from e
    data.setdefault("summary", "")
    data.setdefault("takeaways", [])
    data["concepts"] = [c for c in data.get("concepts", []) if isinstance(c, dict) and c.get("name")][:8]
    return data


def generate_doc(topic: str, hint: str = "") -> str:
    """Write a study page about a topic, in Markdown, for the knowledge base."""
    if ui_en():
        return chat(
            "You are a teacher who explains things clearly. Write one study page for the user's personal knowledge base, in English Markdown:\n"
            "first line '# Title'; then the sections '## In one sentence', '## Key ideas', '## An example', '## Common mistakes', '## Where to go next'.\n"
            "Be accurate, concrete and easy to read for students and working people; say so where you are unsure. No preamble or closing remarks.",
            f"Topic: {topic[:300]}\n{('Extra request: ' + hint[:500]) if hint else ''}", max_tokens=3000)
    return chat(
        "你是一位擅长讲清楚道理的老师，为用户的个人知识库写一页学习笔记。用简体中文，Markdown 格式：\n"
        "第一行是「# 标题」；然后依次是「## 一句话理解」「## 核心概念」「## 举个例子」「## 常见误区」「## 延伸阅读方向」。\n"
        "内容准确、具体、好读，适合学生和职场人自学；不确定的地方直接说明。不要写开场白和结尾客套话。",
        f"主题：{topic[:300]}\n{('补充要求：' + hint[:500]) if hint else ''}", max_tokens=3000)


def followup(doc: str, question: str) -> str:
    """Answer a follow-up question about a knowledge page; the answer can be added to the page."""
    return chat(
        answer_in() + "你是学习助手。用户正在看自己知识库里的一页笔记，并追问了一个问题。"
        "回答时结合笔记内容，讲清楚、给例子；用 Markdown 段落和列表，但不要用一级或二级标题。",
        f"笔记内容：\n{doc[:16000]}\n\n追问：{question[:1000]}", max_tokens=2500)


# ----------------------------------------------------------------- knowledge base: answer from your own pages
def _sources_block(passages: list[dict], web: list[dict]) -> str:
    out = []
    for i, p in enumerate(passages, 1):
        where = p["title"] + (f" › {p['heading']}" if p.get("heading") and p["heading"] != p["title"] else "")
        out.append(f"[{i}] （我的知识库：{where}）\n{p['text']}")
    for j, w in enumerate(web, len(passages) + 1):
        out.append(f"[{j}] （网页：{w['title']} {w['url']}）\n{w.get('text') or w.get('snippet', '')}")
    return "\n\n".join(out)


def kb_answer(question: str, passages: list[dict], web: list[dict] | None = None) -> str:
    """Answer using the user's own pages (and web pages if looked up), citing each source as [n]."""
    web = web or []
    return chat(
        answer_in() + "你是用户的学习助手。下面是从用户自己的知识库" + ("和网上" if web else "") + "找到的资料，每段前有编号。"
        "根据这些资料回答问题：\n- 每个用到资料的句子后面用 [编号] 标出处，可以多个，如 [1][3]；\n"
        "- 资料里没有的内容可以补充，但要明确写「（补充，不在你的资料里）」；\n"
        "- 资料互相矛盾时指出来；\n- 用 Markdown 段落和列表，不用一级、二级标题，不写开场白。",
        f"资料：\n{_sources_block(passages, web)[:28000]}\n\n问题：{question[:1500]}", max_tokens=2500)


def _json(out: str, kind: str = "{"):
    m = re.search(r"\{.*\}" if kind == "{" else r"\[.*\]", out, re.S)
    if not m:
        raise AIError("AI 没有按格式返回，请再试一次。")
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError as e:
        raise AIError("AI 返回的格式有误，请再试一次。") from e


def outline(title: str, numbered: str) -> list[dict]:
    """Propose where sections start in a document that has no headings."""
    out = chat(
        ("Section titles must be in English. " if ui_en() else "小节标题用简体中文（原文是英文时可保留英文）。") +
        "下面是一篇文档按段落编号后的开头部分。把它分成 3 到 15 个有意义的小节，每节一个清楚的短标题（不超过 16 个字）。"
        '只输出 JSON 数组：[{"start": 段落编号, "title": "小节标题"}]，start 从小到大，第一节从 0 或正文开始处起。',
        f"文档：{title}\n\n{numbered[:24000]}", max_tokens=1500)
    data = _json(out, "[")
    return [d for d in data if isinstance(d, dict)]


def relations(pages: list[dict]) -> dict:
    """Read short digests of pages and say how they relate, for the knowledge graph."""
    listing = "\n".join(f"[{i}] {p['title']}：{p['text']}" for i, p in enumerate(pages))
    out = chat(
        ("Use English for labels and concept names. " if ui_en() else "关系和概念名用简体中文。") +
        "你在帮用户整理个人知识库的知识图谱。下面是每页知识的标题和开头。找出页面之间真正有意义的关系，"
        "关系用 2 到 6 个字描述，例如「是…的基础」「属于」「对比」「应用于」「导致」「例子」。再提炼 3 到 10 个贯穿多页的核心概念。\n"
        '只输出 JSON：{"relations": [{"from": 编号, "to": 编号, "label": "关系"}], '
        '"concepts": [{"name": "概念", "pages": [编号, ...]}]}。只写有把握的关系，每页最多 4 条。',
        listing[:26000], max_tokens=3500)
    data = _json(out)
    n = len(pages)
    rel = []
    for r in data.get("relations", []):
        try:
            a, b = int(r["from"]), int(r["to"])
        except (KeyError, TypeError, ValueError):
            continue
        if 0 <= a < n and 0 <= b < n and a != b:
            rel.append({"from": pages[a]["path"], "to": pages[b]["path"], "label": str(r.get("label", ""))[:20]})
    concepts = []
    for c in data.get("concepts", []):
        if isinstance(c, dict) and c.get("name"):
            ps = [pages[int(i)]["path"] for i in c.get("pages", []) if str(i).isdigit() and int(i) < n]
            if ps:
                concepts.append({"name": str(c["name"])[:30], "pages": ps})
    return {"relations": rel, "concepts": concepts}


def generate_doc_web(topic: str, web: list[dict], hint: str = "") -> str:
    """Like generate_doc, but grounded in pages found on the web, with a source list at the end."""
    src = "\n\n".join(f"[{i}] {w['title']} — {w['url']}\n{w.get('text') or w.get('snippet', '')}" for i, w in enumerate(web, 1))
    if ui_en():
        return chat(
            "You are a teacher who explains things clearly. Using the web sources below, write one study page in English Markdown: "
            "first line '# Title'; sections '## In one sentence', '## Key ideas', '## An example', '## Common mistakes', '## Where to go next'. "
            "Mark facts taken from a source with [n]. End with '## Sources' listing each source you used as '[n] [title](url)'. "
            "If sources disagree or look unreliable, say so. No preamble.",
            f"Topic: {topic[:300]}\n{('Extra request: ' + hint[:500]) if hint else ''}\n\nSources:\n{src[:24000]}", max_tokens=3500)
    return chat(
        "你是一位擅长讲清楚道理的老师。参考下面从网上找到的资料，为用户的个人知识库写一页学习笔记，用简体中文 Markdown：\n"
        "第一行「# 标题」；然后「## 一句话理解」「## 核心概念」「## 举个例子」「## 常见误区」「## 延伸阅读方向」。\n"
        "来自资料的事实后面用 [编号] 标出处。最后加「## 参考来源」，按「[编号] [标题](链接)」列出用到的资料。"
        "资料之间有矛盾或看起来不可靠时要说明。不要写开场白。",
        f"主题：{topic[:300]}\n{('补充要求：' + hint[:500]) if hint else ''}\n\n资料：\n{src[:24000]}", max_tokens=3500)


# ----------------------------------------------------------------- code helper
def commit_message(diff: str) -> str:
    return chat(
        ("Write the commit message in English. " if ui_en() else "提交说明用简体中文（代码名词保留英文）。") +
        "根据下面的改动写一条 Git 提交说明：第一行不超过 60 个字，说清楚做了什么；如果改动较多，空一行后用 2 到 5 条「- 」列出要点。"
        "只输出提交说明本身，不要加引号或解释。",
        diff[:24000], max_tokens=400).strip().strip("`").strip()


def review_diff(diff: str) -> str:
    return chat(
        answer_in() + "你是一位耐心、实在的代码审查者，用户是在学习编程的学生或职场人。检查下面的改动：\n"
        "1. 先用一两句话说这次改动做了什么；\n2. 列出可能的 bug、边界情况或安全问题（指出文件和大致位置），没有就说没有；\n"
        "3. 给 1 到 3 条最值得做的改进建议，必要时附简短代码。\n不要逐行复述代码，不要客套。",
        diff[:30000], max_tokens=2000)


def code_answer(question: str, tree: list[str], files: list[dict], status: str = "") -> str:
    ctx = "\n\n".join(f"### {f['path']}\n```\n{f['text']}\n```" for f in files)
    listing = "\n".join(tree[:400])
    return chat(
        answer_in() + "你是用户的编程助手。根据用户仓库的文件列表和他选中的文件回答问题。"
        "给出可以直接使用的代码时，说明放在哪个文件、哪个位置；改动较大时给出完整的函数。"
        "不确定的地方直接说明，并告诉用户还需要看哪个文件。",
        f"仓库文件列表：\n{listing}\n\n{('当前状态：' + status) if status else ''}\n\n选中的文件：\n{ctx[:110000]}\n\n问题：{question[:3000]}",
        max_tokens=4000)
