---
name: project-code
description: Help the user write and manage code for one of their Study Compass projects — find the project's code folder, read before changing, make small tested changes, commit with clear messages, and keep the project timeline in step. Use when the user asks for coding help on a Study Compass project, says "帮我写代码" / "看看我的仓库" / "提交一下" / "help with my project code", or works in a folder registered under a Study Compass project.
---

# Project code (Study Compass)

The user is a student or working person growing their skills. Be a patient pair programmer: explain what you change and why in plain words, keep changes small enough to review, and leave the repository in a state they understand. Never pressure them about deadlines.

## Find the code

Every Study Compass project lists its folders in `<vault>/projects/<id>/project.json`:

```json
{ "name": "Sign language recognition", "paths": [
  { "label": "项目代码", "kind": "文件夹", "path": "D:\\projects\\signbridge" },
  { "label": "训练配置", "kind": "配置文件", "path": "D:\\projects\\signbridge\\configs\\train.yaml" }
] }
```

- The code folder is the `paths` entry with kind `文件夹` (folder). If there are several, ask which one.
- The vault is `vault/` inside the Study Compass folder unless the server was started with `--vault`. If you don't know where it is, ask once.
- If the project has no code folder yet, suggest the user add it in the app (project page → 电脑上的位置 / On this computer) so the in-app Code card works too.

## Before changing anything

1. Run `git status` and `git log --oneline -5` in the code folder. If there are uncommitted changes you did not make, ask before touching those files.
2. Read the README, the entry point, and the files the request involves. Note the language version, how it runs, and how it is tested.
3. Read `<vault>/projects/<id>/timeline.json` to see which step the user is on, so your work fits that step.
4. Restate the plan in two or three lines and confirm it when the change is bigger than one function or touches several files.

## While changing

- Follow the existing style, structure and libraries. Don't add a dependency without saying why and asking.
- Prefer several small commits over one large one. Each commit should leave the code runnable.
- Run the tests or the script after each change. If there are no tests and the logic is non-trivial, add a small one next to the code and show the user how to run it.
- Never write secrets (API keys, passwords, tokens) into files that git tracks. Put them in `.env` or a config outside the repo, and make sure `.gitignore` covers it.
- Explain any error you hit in plain language before fixing it; the user is learning.

## Committing and pushing

- Commit messages: one short line saying what changed and why, in the language the user writes in; add 2–5 bullet lines for larger changes.
- Commit only when the user agreed to the change. **Never push, force-push, rewrite history, delete branches or change remotes without asking first.**
- If `git push` asks for a login, tell the user to run it once in their own terminal (Windows shows a GitHub sign-in window); don't try to work around authentication.
- For experiments, suggest a branch (`git switch -c try-<idea>`) so `main` stays safe.

## Keep the timeline in step

After meaningful progress, use the `project-timeline` skill (or follow its format) to update `<vault>/projects/<id>/timeline.json`:

- Move the current step's `progress` forward honestly, and set `status` to `done` only when the user agrees it is done.
- Append one `log` entry with `"by": "claude"` describing what was built, e.g. `{"date": "2026-12-08", "by": "claude", "text": "Added data loader and unit test for landmark normalisation"}`.
- Show the user the change before writing it. The app redraws the timeline within a few seconds.

## What the app already does

The project page in Study Compass has a Code card for the same folder: changed files with diffs, commit (with an optional journal entry), pull, push, branch switching, "AI message", "AI review", and "Ask about the code" with chosen files. Point the user there for quick everyday commits; use this skill for real coding work.
