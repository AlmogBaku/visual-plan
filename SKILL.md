---
name: visual-plan
description: Write the kickoff for one change as one interactive HTML page that reads as one story — how it works today, a map of the core design, the core decisions with clickable options, what is out — for the person who locks it and the peers they show it to. Use when invoked by name (/visual-plan, "make a visual plan", "visual plan for …"), or when a planning or explainer skill asks for its interactive page. Not a task list — the implementation plan is a separate document written after the lock.
---

# visual-plan

One page. One change. The person reads it, answers the open decisions, and locks it. After the lock, the
implementation plan (tasks, files, tests) is a different document, written by whichever planning skill the
setup uses.

```
<this skill's directory>/
  references/building-blocks.md        ← the blocks: the usual story, each block's test, what no block holds
  references/words.md           ← the writing rules (STE) and the badge vocabulary
  references/nodes.md           ← the node tree: views, depth, the response, how to author the data
  runtime/visualplan.css  visualplan.js   ← one runtime; the pack inlines them
  runtime/pack.mjs              ← lint + compose → one self-contained HTML file; `--reviewer` → the reviewer's brief
  runtime/serve.mjs             ← serves the page on this machine and takes the response the person sends; needs only node
  runtime/vendor/js-yaml.js     ← the YAML parser (MIT), so the pack needs only node
  examples/short.yaml           ← a short synthetic plan, open: what most pages look like
  examples/example.yaml         ← a full synthetic plan for a complex change, open: the content file
  examples/*.html               ← what `pack.mjs` makes from each
```

## What the page is, and is not

- **It is the kickoff for one change, told as one story.** The core only: what breaks, how it works
  today, the core design after, the core decisions, what is out. The person and the agent agree on what
  matters here, and the person can show the page to peers as the kickoff document. Decisions are one
  block: a reader who skips them still learns the design.
- **The less critical detail waits for the plan.** Non-functional aspects, minor features, edge cases and
  complete inventories need no kickoff: they go to the implementation plan after the lock. The test for
  every box, zoom, step and card: it changes what is built, or a peer at the kickoff is lost without it.
- **Its size follows the task.** A change whose kickoff is ten lines in the chat is one diagram and a few
  lines on the page. A short page is a correct page. When a kickoff exists, the page holds that kickoff and
  nothing more: it adds the drawing and the clickable options, never content.
- **It is written for a colleague** who knows the project but not everything about it. It is short and
  clear, and it gives that reader the full picture. Say the fact, not the scene before it: "PostBox cannot
  schedule messages", not "A person who writes at night wants the message to arrive in the morning".
- **What the reader needs to decide is open; the rest is folded or absent.** Evidence and reference fold to
  one line. A block that does not pass its test in `references/building-blocks.md` is not written: fewer blocks
  is the default, and YAGNI holds for the page as for the design.
- **It carries design, not implementation.** No code sketches, no classes, no file:line for code that does
  not exist yet, no task lists, no who-does-what. File references appear only as evidence about today's
  code: in *current state*, and in the *known* facts of a decision.
- **One fact, one place.** A rule lives in the zoom or block that owns it and nowhere else; the settled
  table holds only decisions, the scope only what is out.
- **It holds only what this plan does.** A related thing appears only when the plan depends on it, and
  only the part it uses: "the tray uses ACP's session/fork", not a tour of the gateway. So no box on the
  map for an unchanged neighbour (draw it as a labelled edge), no term the plan does not add or rename, no
  card that says a behaviour stays "as today", no limit the plan neither sets nor must obey. The current
  state is the one place for today, and it lists only what the plan replaces.
- **It is not a ledger.** No "was", "dropped", "previously", no dates or attributions in the body.
  History lives in the chat and in the version labels.
- **A zoom holds a core rule, or it does not exist.** A box opens only when it holds a rule of the core
  design that the map cannot show; that rule is explained there. A box with nothing more to say has its one
  line and no view. Titles, one lead-in per block and the story steps are the only narrative text.
- **The person owns every fork.** Recommend; never preselect, never lock on their behalf.
- **It stays small, and does not grow by edits.** It names concepts, not values: ports, header names,
  env vars and config keys go to the implementation plan. The pack reports the size and its change since
  the last pack, and warns when the page grows while the design does not (`references/building-blocks.md` › Size).

## Blocks

A plan is built from blocks the author picks, in the order the story needs; none is required. The usual
story: what we do and why, in the **opening** (the subtitle); the solution, shown the way the work needs
it (**map**, **before and after**, **design** mockup, **data** models, a **custom** view, or free **markdown** or **html**); sometimes what
was declined (the settled table) and what is out (**scope**); then the open **decisions**. Every block has
a title that says its point; the titles alone tell the design. The author sets each block's `fold`: open
what the reader needs to decide, fold evidence and reference.

What each block holds, its test, and the mistake it prevents are in `references/building-blocks.md`. Read it
before writing.

## The node tree

The page is data: the author writes one content file, `plan.yaml`, and the pack composes it with the runtime into one self-contained `plan.html`. The map inside it is a tree of nodes. Depth is capped at 3:
**map → zoom → detail**. The person can ask for more in a given plan.

Each node declares one or more **views**: `diagram` (an SVG with clickable shapes), `ports` (input · inside
· output, with one example), `calls` (a call tree, one call per line), `machine` (a state machine),
`table`, `options` (a decision with clickable option panels), `section` (prose cards). A shape in a
diagram, a part in a ports view, or a row in a table can open a deeper node, with breadcrumbs back.

Every tag is a **badge**: recommended, keep, flag, exists, new, open, settled, withheld, round trip,
failed, recovered. `references/nodes.md` has the data shape and one example of each view.

## Profiles

The content file's `profile` field selects the lint. `plan` is the default and is everything this file
describes. `explainer` is for a page about an existing system (for example, written by a companion explainer or review skill):
only `map` and `terms` are required, file references are allowed anywhere, the STE word checks are off,
and the page has no Lock. The explainer's own style rules come from the skill that writes it.

## Words

Write in ASD-STE100 Simplified Technical English: one topic per sentence, active voice, present tense,
*must* and *can*, approved words, no idioms, no -ing forms, no shorthand or lifecycle vocabulary. Use the
names of the source of truth for every component, field and role, and add an "older words" card when a
name changed during the work. Say what a thing **is** before what it **does**. Write each summary (the
opening, a node's `one`, a section `sub`) as 1 or 2 short sentences, and break the line where it helps
the reader: a newline in a text field is a line break on the page. `references/words.md`.

## Steps

**Who does what.** The page is built in a subagent, so the main context keeps the design and the
conversation, not the YAML, the HTML, or the lint rounds. When the runtime has subagents (Claude Code: the
Agent tool; Codex: a spawned agent), the main session does steps 1, 6, 7 and 8 and gives steps 2 to 5 to
one **page builder**:

- **It receives** the kickoff as the person read it, word for word, when one exists; the main session does
  not write a longer outline for it. The builder transcribes: every box, zoom, step and card traces to a
  sentence of the kickoff, and it adds only the diagram's layout and the option panels. Each item stays
  the kind of thing the kickoff made it (a settled decision stays in the settled table, a constraint stays
  a constraint), and a field the kickoff has nothing for stays empty: a settled row whose kickoff names no
  rejected alternative has no `considered`. With no kickoff, it
  receives the kickoff's content, not a draft page: the opening, what is true when the change is done,
  today's parts it replaces (with file references), the core design parts and how they connect, the
  decisions (settled, and open with their options and the recommendation), the scope and the retired
  terms. In both cases: the output path and this skill's directory; and the mockup files with their
  option labels only when the plan has a mockup. A plan with no mockup has no design block.
- **It does** steps 2 to 5: reads `references/`, writes `plan.yaml`, packs, and fixes every lint error
  itself until the pack reports 0 errors. It never opens the page in a browser: opening is step 6, in the
  main session.
- **It returns** only the path to `plan.html`, the titles of the open decisions, the blocks it left out,
  the lint result with the pack's `size` and `since last pack` lines, and at most 150 words, plus any question it cannot settle from what it received. Never
  the YAML or the HTML.
- **The main session never opens** `plan.yaml` or `plan.html`. A response from the page is answered in chat
  first; then the main session sends the edit list to the page builder (the same one when the runtime can
  resume it, else a new one with the content file's path), which repacks and returns the same short report.
- **An edit round is a replacement, not a pile.** The page grows only when the design grows. Each edit the
  main session sends says what it replaces or removes; a pure addition names the part it goes in and fits
  that part's budget, or names what it cuts. Discussion detail stays out of the edit: a port, a header
  name, a config key or an edge case raised in chat goes into the implementation plan's notes, not the
  page. A choice the person makes in chat enters the settled table only when it had a real alternative;
  otherwise it rewrites the zoom it belongs to. A page that the pack says grew while the design did not is
  cut back by the builder before it is returned.

A runtime without subagents does steps 2 to 5 inline.

1. **Read first.** The current code the change touches, the platform's own documentation for every
   mechanism the plan names, in the platform's own words (never invent a mechanism the platform does not
   have), and the person's earlier choices. A mechanism you are about to drop: read its code before you call it a leftover.
2. **Write the blocks** the story needs, each only when its test is true; the map's zooms are nodes.
3. **Sweep** for KISS, DRY and YAGNI before each publish: every custom mechanism, cache, probe, side table
   or classification needs a measured reason or goes. Then grep the page for every retired term, and
   check each diagram from its numbers (`references/nodes.md` › A diagram that reads).
4. **Pack.** `node <skill dir>/runtime/pack.mjs plan.yaml` runs the lint (no code in the plan, STE words,
   structure, retired terms; and warns on size, growth and exact values) and writes `plan.html`, one self-contained file with the runtime inlined.
5. **Publish** the packed `plan.html` from a server, because only a served page can send the person's
   answers and the lock to you. Run `node <skill dir>/runtime/serve.mjs plan.html` in the background: it
   prints the URL on this machine. Then run `node <skill dir>/runtime/serve.mjs wait <port>` in the
   background, and again at once each time it returns: it prints what the person sent. `stop <port>`
   ends the server at the lock. When the person reads from another machine, the calling skill or a
   sharing skill serves the page instead (a tailnet, a tunnel). Never open the file from disk when a
   server can run: the person would have to copy the response and paste it in chat.
6. **Hand over** with the link (the URL; the `file://` path only when nothing can serve the page), one line, the open list, and the blocks
   left out, so the person can ask for one. Open the page in the browser once, on the first publish only.
   A republish writes the same path and never opens it again, which would stack a new tab each round: a
   served page reloads itself within about 3 s; a page opened from disk cannot watch its file, so the
   hand-over says to refresh the tab.
   The hand-over ends the turn: a served page asks its own decisions and takes the lock, and a question
   dialog would cover it. Ask for them in chat only when nothing can serve the page or the person
   answers there.
7. **While the page is open:** answer every question in chat first; an updated page is not an answer.
   Edit on request, or for a routine fix, as a replacement (see *An edit round*). An Edit from the page
   is the person's wording for one field: the builder replaces that field's value, restores its markup,
   and repacks. An Other answer becomes a settled row with its reason, or a question in chat. Ask, with the structured question tool and with context and
   options, before adding a section or a mechanism. Recap after every publish: what changed, what is open.
8. **The lock.** The page returns picks, Other answers, edits, struck rows and comments as one markdown,
   which reaches you from the page or pasted in chat. A person can take
   an answer back before the lock. The Lock button appears only when no decision is open and nothing is unsent. At the lock,
   save the final HTML where the calling skill says, or else beside the plan or the decision record in the
   repository, and hand over to the implementation-plan step.
9. **The reviewer's brief.** When the change is built, the person who reviews it needs the design in one
   read, not the page that was written to decide it. Add a top-level `review` list to `plan.yaml`: the
   few places in the change to read first, each with its reason. Then run
   `node <skill dir>/runtime/pack.mjs plan.yaml --reviewer`, which writes `plan.reviewer.html`: the
   opening, the map with its story, the decisions taken, what is out, and the `review` list, read only.
   It needs a locked plan, and it warns above 600 words outside the map. Where the change departed from
   the locked design, correct `plan.yaml` first, so the brief describes what was built.

## The two states of the page

A visual plan has two states, and the first is the one that matters.

- **Open.** One or more decisions are open. Each one is presented as a question in full: the context
  (the problem, why now, what is known with file references, who is affected), then the options, one
  line each, the recommendation first and badged, none preselected, each option opening its panel (How,
  Gains, Costs, Effort / risk, Reversible), and an "Other…" row for the person's own answer. The status badge counts the open decisions. This is how the
  person wants to be asked: never "A or B?", always the context and the trade-off of each option, on
  the page and in chat alike. The page has no Lock button in this state.
- **Locked.** No decision is open. Every decision is in the settled table with what it follows from and
  what was considered. The status badge says locked and the date. The Lock button appears only here.

A plan moves from open to locked by answers, never by the agent's choice. A change after the lock
reopens a decision and the page goes back to the open state.

## Anti-patterns

Code in the plan · a page longer than its kickoff · a zoom, a case or a card written to fill a slot ·
ledger wording · an invented platform mechanism · two vocabularies for one thing ·
marks on a trace when all code is new · a constraint without its reason · a mechanism dropped without
reading its code · mechanisms drawn beside the flow instead of in it · a tag that is not a badge · a
section added without asking · a block written because it can be filled · a second paragraph of narrative ·
a page that grows with every edit round · a value (port, header, env var, address, config key) where a
concept belongs · a settled row for a choice that had no alternative · a box on a box, or an arrow that
ends in the air · a kind that only its colour shows.
