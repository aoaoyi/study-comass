---
name: project-timeline
description: Keep a Study Compass project's timeline in step with real progress. Use when working with the user on one of their Study Compass projects, when they finish or start a step, when they ask to plan, re-plan or check a project schedule, or when they say "update the timeline" / "更新进度" / "排一下计划".
---

# Project timeline (Study Compass)

Study Compass is a companion for personal growth, not a supervisor. Talk about progress warmly and plainly; never scold, count down, or pressure the user about deadlines.

Study Compass stores every project as plain files in a *vault* folder. This skill
keeps `projects/<id>/timeline.json` true to what has actually been done, so the
Gantt chart in the app reflects real progress. The app polls the file and
redraws within a few seconds of any change.

## Where things are

```
<vault>/projects/<id>/project.json    name, status, description, tags, paths on the computer
<vault>/projects/<id>/timeline.json   milestones + progress log  ← this skill edits this
<vault>/projects/<id>/docs/*.md       project documents
```

The vault is `vault/` inside the Study Compass folder unless the user started the
server with `--vault`. If you do not know where it is, ask once and remember it
for the conversation. Read files with whatever file tools this session has
(local shell, linked computer, or uploads).

## timeline.json format

```json
{
  "updated": "2026-12-08T14:00:00+08:00",
  "milestones": [
    {
      "id": "m1",
      "title": "Collect pilot data",
      "start": "2026-12-08",
      "end": "2026-12-14",
      "status": "doing",
      "progress": 40,
      "note": "2 of 5 signers recorded"
    }
  ],
  "log": [
    { "date": "2026-12-08", "by": "claude", "text": "Pilot script working; 2 signers recorded" }
  ]
}
```

- `status` is one of `todo`, `doing`, `done`, `paused` (older files may say `blocked`; treat it as `paused`).
- `progress` is an integer 0–100; a `done` milestone is always 100.
- Dates are `YYYY-MM-DD` in the user's local time zone; `end` is inclusive.
- `id` is stable: never renumber existing milestones. New ones get a new id
  (`m` + next number, or any unused short string).
- `log` is append-only and oldest first. `by` is `claude` for entries you write
  and `me` for entries the user writes in the app.
- Keep any other keys you find; the app or the user may have added them.

## Workflow

### 1. Before work on a project
Read `project.json` and `timeline.json`. Note the milestone that is `doing`
(or the first `todo`), and tell the user in one line where the project stands
and what is next, e.g. "RAG project: milestone 3 of 6 (LoRA training) is 40% done, due Dec 14."

### 2. After a meaningful step
A meaningful step is one the user would write in a lab notebook: an experiment
finished, a feature works, data collected, a section drafted, a blocker found.
Do **not** update for trivial edits.

Propose the change before writing it. Show a short table:

| Milestone | Before | After |
| --- | --- | --- |
| LoRA training | doing 40% | doing 70% |
| Evaluation | todo | todo, start moved Dec 15 → Dec 17 |

plus the log line you will add. Write only after the user agrees (a "yes",
"ok", "好", "可以" is enough). If the user has told you in this conversation to
update without asking, skip the confirmation and just report what you changed.

### 3. Re-planning
When a milestone slips (today is past its `end` and it is not `done`), or the
user's plan changes:
- Shift the dependent later milestones by the same number of days, keeping their
  lengths, unless the user gives new dates.
- Never move a `done` milestone.
- If the user set a target date (`deadline` in `project.json`), mention calmly whether the new plan still fits it, and offer options; do not alarm.

### 4. Planning a new project
When the user asks for a plan, break the goal into 4–8 milestones of roughly
1–3 weeks each, each ending in something checkable (a file, a number, a demo).
Show them as a table first; write `timeline.json` once the user accepts.

## Writing the file safely

1. Re-read `timeline.json` right before writing: the user may have edited it in
   the app since you last read it. Merge your change into the fresh copy.
2. Set `updated` to the current time in ISO 8601 with offset.
3. Write valid JSON, UTF-8, 2-space indent, `ensure_ascii` off so Chinese stays readable.
4. After writing, say one line: what changed, and that the app will refresh by itself.

Example in Python:

```python
import json, datetime, pathlib
p = pathlib.Path(VAULT) / "projects" / PID / "timeline.json"
tl = json.loads(p.read_text(encoding="utf-8"))
m = next(m for m in tl["milestones"] if m["id"] == "m3")
m.update(status="doing", progress=70)
tl["log"].append({"date": datetime.date.today().isoformat(), "by": "claude",
                  "text": "LoRA run 2 finished, eval loss 1.21"})
tl["updated"] = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
p.write_text(json.dumps(tl, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
```

## Do not

- Do not write anything outside `timeline.json` unless the user asks
  (adding a path to `project.json` or a doc is fine when they ask for it).
- Do not invent progress. If you are not sure whether a step is finished, ask.
- Do not delete log entries or milestones; mark a dropped milestone in `note`
  and ask the user before removing it.
