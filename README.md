<div align="center">

# visual-plan

*The design of one change, on one interactive page. See it, answer it, lock it.*

[![Agent Skill](https://img.shields.io/badge/Agent_Skill-SKILL.md-1d1b17?style=flat-square)](SKILL.md)
[![Claude Code](https://img.shields.io/badge/Claude_Code-supported-d97757?style=flat-square)](#installation)
[![Codex](https://img.shields.io/badge/Codex-supported-10a37f?style=flat-square)](#installation)
[![Node.js](https://img.shields.io/badge/Node.js-no_dependencies-3c873a?style=flat-square)](#the-pack)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue?style=flat-square)](LICENSE)

⭐ If it saves you from one 10-page plan, star it on GitHub.

[Features](#features) • [Installation](#installation) • [Usage](#usage) • [How it works](#how-it-works) • [Example](#example)

![A long text plan scrolls in a terminal and stops on one buried decision. Then the same design as a visual plan: a map with a zoom into one box, a decision answered in one tap, a redline edit, a comment, the answers sent to the agent, and the design locked](docs/demo.gif)

</div>

Coding agents got good at building. Now they write 10-page plans, and the two decisions that are actually
yours are buried on page 7. **visual-plan** is an agent skill that writes the design for one change as a
single self-contained HTML page: a map of the target design you can click into, your open decisions as
controls on the part they change, and a lock. The implementation plan (tasks, files, tests) comes after
the lock, as a separate document.

## Features

- **Zoomable map of the target design.** One overview diagram; a box that holds a core rule zooms in (map → zoom → detail) to its input, inside, output and one example. The page is a kickoff: its size follows the change, and the less critical detail waits for the implementation plan.
- **A working mockup, when the change has a screen.** Each option is a live page inside the plan, with a tab for each option and a switch for phone, tablet and full width. You use it, then answer.
- **Only your decisions, as controls.** Each open decision has its context, one-line options with the recommendation first, and a panel per option (how, gains, costs, effort, reversible). Nothing is preselected.
- **Select, then comment or edit.** Select any text; a small toolbar offers Comment and, on a plan field, Edit. A comment stays on the text as a highlight. An edit is typed in place and shows as a redline.
- **Your review pane.** One collapsible pane lists your decisions, comments, and edits in page order. Jump from an entry to its place, and back; change or remove entries there.
- **Send and Lock.** A bar at the bottom says where you are ("2 of 3 decisions to answer", with a link to the next one) and holds the one action that fits: send your answers, send your comments, or lock the design. It returns every pick, "Other…" answer, edit, struck row, and comment as a single markdown message. Sent entries stay on the page, greyed, and are not sent twice. Lock appears only when no decision is open and nothing is unsent, and it takes a second tap.
- **What the agent changed.** When a revised page loads, new and changed parts carry a mark in the margin, and a count in the bar steps through them. A changed part can show its earlier text; removed parts are listed in the pane.
- **Plain words, linted.** Prose follows ASD-STE100 Simplified Technical English, and the pack checks it, along with "no code in the plan", retired terms; it also reports the page's size and its change since the last pack, and warns when the page grows while the design does not, so a brief does not bloat across edit rounds.
- **Built in a subagent.** The page builder writes, packs, and lints the page in its own context and returns only a path and the open decisions, so your main session stays clean.
- **One file.** The output is one self-contained `plan.html`: no build, no framework, nothing fetched to show it. It works wherever it is opened.
- **Design, not tasks.** Built around the target state. No task lists, no code sketches, no who-does-what.

<p align="center"><img src="docs/map.png" alt="The overview map of the example plan: six boxes for the parts of the design, joined by labelled arrows, each one a click away from its own zoom" width="92%"></p>

## Installation

With the [skills](https://skills.sh) CLI, for any supported agent:

```bash
npx skills add AlmogBaku/visual-plan
```

Or clone it into your agent's skills folder. For Claude Code:

```bash
git clone https://github.com/AlmogBaku/visual-plan ~/.claude/skills/visual-plan
```

For Codex and other agents, clone it wherever your agent loads skills from. The entry point is `SKILL.md`.

> [!NOTE]
> The pack needs only [Node.js](https://nodejs.org). There is nothing to `npm install`: the one parser it uses (js-yaml) is vendored.

## Usage

Ask your agent for it by name, in the session where you are designing a change:

```text
/visual-plan for adding "send later" to the composer
make a visual plan for moving auth to the new gateway
```

The agent reads the code the change touches and settles what the page will say. Then a **subagent** (the
page builder) writes `plan.yaml`, packs it, and fixes every lint error, and hands back only the path and
the list of open decisions. The YAML, the HTML, and the lint rounds never enter your main session's
context. You pick options (or type your own answer), then comment on or edit any text on the page, and send it all to the agent from the
page, or copy it from the page and paste the markdown into the chat; the agent answers there first, then updates the page. When
nothing is open, you lock it, and only then does the implementation plan get written.

> [!NOTE]
> On the bundled example, the page builder reads and writes about 15k tokens (references plus the content file) and returns about 0.2k. Runtimes without subagents build the page inline.

> [!TIP]
> Planning skills can call it too. Any skill that wants an interactive kickoff can ask visual-plan for the page and name where the locked HTML is saved.

### The pack

The agent writes data, never HTML. The pack lints the content file and composes it with the runtime:

```bash
node runtime/pack.mjs plan.yaml                  # → plan.html
node runtime/pack.mjs plan.yaml --out page.html  # choose the output file
node runtime/pack.mjs plan.yaml --strict         # warnings fail the build
node runtime/pack.mjs plan.yaml --reviewer       # → plan.reviewer.html, a one-read brief for the code reviewer
```

It also accepts `plan.json`, or `plan.js` with `window.PLAN = {...}`.

### The server

A page sends your response to the agent only when it is served. The skill has its own small server, for
this machine, and it needs only node:

```bash
node runtime/serve.mjs plan.html   # prints http://127.0.0.1:<port>/plan.html
node runtime/serve.mjs wait <port> # prints the next response you send from the page
node runtime/serve.mjs stop <port>
```

It listens on 127.0.0.1 only, and it stops by itself an hour after the tab is closed. To read the page
from another machine, serve it with a sharing skill. A page opened from disk still works: it gives you
the response to copy and paste.

## How it works

A page tells one story, top to bottom. These blocks are always written, in this order:

| Block | Holds |
|---|---|
| **opening** | What breaks and for whom, what this page is, and one "Done when" sentence |
| **today** | How it works today, in one sentence; the parts the plan replaces, folded, with file references |
| **map** | The overview diagram of the target design, as a node tree; one real example followed step by step when it makes the design clear |
| **decisions** | Open decisions as questions with options; settled decisions as a folded table |
| **scope** | What is out |

Every block has a title that says its point, so the titles alone tell the design. Extras are written only
when a test is true for the plan, and then folded to one line: terms, traces, constraints, data models,
risks and behaviour changes, reused parts. A design reference, a working mockup with one tab for each option, stays open.

A page has two states. **Open**: one or more decisions wait for you, and the page has no Lock button.
**Locked**: every decision is settled and dated. A plan moves from open to locked by your answers, never
by the agent's choice, and a change after the lock reopens it.

The full contract lives in the skill:

```text
SKILL.md                  what the page is and is not, the steps, the two states
references/building-blocks.md    each block: what it holds, and the mistake it exists to prevent
references/nodes.md       the node tree and its views: diagram, ports, calls, machine, table, options, section
references/words.md       the STE writing rules and the badge vocabulary
runtime/                  visualplan.css, visualplan.js, and pack.mjs (lint + compose)
```

## Example

`examples/` holds a full synthetic plan: **Send later** for a made-up mail app, PostBox, with three open
decisions and two working mockups. Pack it and open it:

```bash
node runtime/pack.mjs examples/example.yaml   # a complex change
node runtime/pack.mjs examples/short.yaml     # a small change: one diagram, one decision
open examples/example.html      # xdg-open on Linux
```

<p align="center"><img src="docs/zoom.png" alt="A zoom into one box of the map: its input, the parts inside it, its output, and one real example" width="85%"></p>

---

<div align="center">

Made by [@AlmogBaku](https://github.com/AlmogBaku) · from the talk *FML. My Plan Slopped to 10 Pages: Visual Plans to the Rescue*

</div>
