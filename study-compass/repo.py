"""Study Compass — work with a project's Git repository.

Runs ordinary git commands in a folder you registered under a project's "On this computer".
Nothing here uses a shell, and the folder must be one you registered.
"""
from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path


class RepoError(Exception):
    pass


def _env():
    env = dict(os.environ)
    env["GIT_TERMINAL_PROMPT"] = "0"  # never hang waiting for a password in the background
    env.setdefault("LC_ALL", "C.UTF-8")
    return env


def git(cwd: Path, *args: str, timeout: int = 60, check: bool = True, both: bool = False) -> str:
    if not shutil.which("git"):
        raise RepoError("这台电脑上还没有安装 Git。从 https://git-scm.com 安装后再试。")
    try:
        r = subprocess.run(["git", "-c", "core.quotepath=off", *args], cwd=cwd, capture_output=True, timeout=timeout, env=_env(),
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0)
    except subprocess.TimeoutExpired as e:
        raise RepoError("Git 命令超时了。如果是推送或拉取，可能是网络问题或需要登录。") from e
    out = (r.stdout or b"").decode("utf-8", "replace")
    err = (r.stderr or b"").decode("utf-8", "replace")
    if check and r.returncode != 0:
        raise RepoError(_friendly(err or out))
    return (out + ("\n" + err if err else "")).strip() if both else out


def _friendly(msg: str) -> str:
    m = msg.strip()
    low = m.lower()
    if "could not read username" in low or "authentication failed" in low or "terminal prompts disabled" in low:
        return "推送或拉取需要登录 GitHub。先在终端里手动运行一次 git push 完成登录（Windows 会弹出登录窗口），之后这里就能用了。\n" + m[-300:]
    if "non-fast-forward" in low or "rejected" in low:
        return "远程仓库有你本地没有的提交。先点「拉取」，再推送。\n" + m[-300:]
    if "nothing to commit" in low:
        return "没有需要提交的改动。"
    if "please tell me who you are" in low:
        return "Git 还不知道你是谁。在终端运行：git config --global user.name \"你的名字\" 和 git config --global user.email \"你的邮箱\"。"
    if "not a git repository" in low:
        return "这个文件夹还不是 Git 仓库。"
    if "conflict" in low:
        return "合并时有冲突，需要先手动解决冲突的文件。\n" + m[-400:]
    return m[-600:] or "Git 命令没有成功"


def is_repo(cwd: Path) -> bool:
    return (cwd / ".git").exists() or git(cwd, "rev-parse", "--is-inside-work-tree", check=False).strip() == "true"


def status(cwd: Path) -> dict:
    if not cwd.is_dir():
        raise RepoError(f"在这台电脑上找不到这个文件夹：{cwd}")
    if not is_repo(cwd):
        return {"repo": False}
    raw = git(cwd, "status", "--porcelain=v1", "--branch", "-z", "--untracked-files=all")
    entries = raw.split("\0")
    branch, ahead, behind, upstream = "", 0, 0, ""
    files = []
    i = 0
    while i < len(entries):
        e = entries[i]
        i += 1
        if not e:
            continue
        if e.startswith("## "):
            head = e[3:]
            if "..." in head:
                branch, rest = head.split("...", 1)
                upstream = rest.split(" ")[0]
                if "ahead " in rest:
                    ahead = int(rest.split("ahead ")[1].split("]")[0].split(",")[0])
                if "behind " in rest:
                    behind = int(rest.split("behind ")[1].split("]")[0].split(",")[0])
            else:
                branch = head.replace("No commits yet on ", "").split(" ")[0]
            continue
        x, y, path = e[0], e[1], e[3:]
        if x in "RC":  # renamed: the next entry is the old name
            i += 1
        files.append({"path": path, "staged": x not in " ?", "kind": _kind(x, y)})
    log = []
    out = git(cwd, "log", "-n", "15", "--pretty=format:%h%x1f%an%x1f%ct%x1f%s", check=False)
    for line in out.splitlines():
        parts = line.split("\x1f")
        if len(parts) == 4:
            log.append({"hash": parts[0], "author": parts[1], "time": int(parts[2] or 0), "subject": parts[3]})
    branches = [b.strip() for b in git(cwd, "branch", "--format=%(refname:short)", check=False).splitlines() if b.strip()]
    remote = git(cwd, "remote", "get-url", "origin", check=False).strip()
    if remote.startswith("fatal") or "error" in remote:
        remote = ""
    return {"repo": True, "branch": branch, "upstream": upstream, "ahead": ahead, "behind": behind,
            "files": files, "log": log, "branches": branches, "remote": _web_url(remote), "name": cwd.name}


def _kind(x: str, y: str) -> str:
    if x == "?":
        return "new"
    c = x if x != " " else y
    return {"M": "changed", "A": "new", "D": "deleted", "R": "renamed", "C": "copied", "U": "conflict"}.get(c, "changed")


def _web_url(remote: str) -> str:
    if remote.startswith("git@github.com:"):
        remote = "https://github.com/" + remote[len("git@github.com:"):]
    if remote.endswith(".git"):
        remote = remote[:-4]
    return remote if remote.startswith("https://") else ""


def diff(cwd: Path, path: str = "", limit: int = 120_000) -> str:
    """Changes compared with the last commit; a new file is shown whole."""
    args = ["diff", "HEAD", "--no-color", "--"] + ([path] if path else [])
    out = git(cwd, *args, check=False)
    if out.startswith("fatal"):  # no commits yet
        out = git(cwd, "diff", "--cached", "--no-color", "--", *([path] if path else []), check=False)
    if path and not out.strip():
        f = (cwd / path)
        if f.is_file() and f.resolve().is_relative_to(cwd.resolve()):
            try:
                text = f.read_text(encoding="utf-8")
                out = f"新文件 {path}\n" + "\n".join("+" + line for line in text.splitlines())
            except (UnicodeDecodeError, OSError):
                out = f"新文件 {path}（不是文本文件）"
    if not path:
        untracked = [l[3:] for l in git(cwd, "status", "--porcelain", "--untracked-files=all", check=False).splitlines() if l.startswith("??")]
        for u in untracked[:20]:
            f = cwd / u
            try:
                if f.is_file() and f.stat().st_size < 60_000:
                    out += f"\n新文件 {u}\n" + "\n".join("+" + line for line in f.read_text(encoding="utf-8").splitlines()[:300])
            except (UnicodeDecodeError, OSError):
                pass
    return out[:limit]


def files(cwd: Path, limit: int = 4000) -> list[str]:
    out = git(cwd, "ls-files", "--cached", "--others", "--exclude-standard", check=False)
    return [l for l in out.splitlines() if l][:limit]


def read_files(cwd: Path, paths: list[str], each: int = 40_000, total: int = 120_000) -> list[dict]:
    out, used = [], 0
    root = cwd.resolve()
    for p in paths[:12]:
        f = (cwd / p).resolve()
        if not f.is_relative_to(root) or not f.is_file():
            continue
        try:
            text = f.read_text(encoding="utf-8")[:each]
        except (UnicodeDecodeError, OSError):
            continue
        if used + len(text) > total:
            text = text[: max(0, total - used)]
        used += len(text)
        out.append({"path": p, "text": text})
        if used >= total:
            break
    return out


def commit(cwd: Path, message: str, paths: list[str] | None = None) -> str:
    if not message.strip():
        raise RepoError("请先写一句提交说明")
    if paths:
        git(cwd, "add", "--", *paths)
    else:
        git(cwd, "add", "-A")
    return git(cwd, "commit", "-m", message.strip(), both=True)


def run(cwd: Path, op: str, arg: str = "") -> str:
    if op == "pull":
        return git(cwd, "pull", "--ff-only", timeout=120, both=True)
    if op == "push":
        st = status(cwd)
        if not st.get("upstream"):
            return git(cwd, "push", "-u", "origin", st.get("branch") or "HEAD", timeout=120, both=True)
        return git(cwd, "push", timeout=120, both=True)
    if op == "fetch":
        return git(cwd, "fetch", "--prune", timeout=120, both=True)
    if op == "switch":
        return git(cwd, "switch", arg, both=True)
    if op == "new-branch":
        return git(cwd, "switch", "-c", arg, both=True)
    if op == "init":
        out = git(cwd, "init")
        if not (cwd / ".gitignore").exists():
            (cwd / ".gitignore").write_text("__pycache__/\n*.pyc\n.venv/\nnode_modules/\n.DS_Store\nThumbs.db\n.env\n", encoding="utf-8")
        return out
    if op == "remote":
        if git(cwd, "remote", check=False).strip():
            return git(cwd, "remote", "set-url", "origin", arg)
        return git(cwd, "remote", "add", "origin", arg)
    raise RepoError("不认识的操作")
