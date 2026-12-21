# The plan data

Contents: the top-level fields, *Blocks*, *Nodes*, *The response*.

The page is data. The author writes one content file, `plan.yaml`. The pack converts it to JSON, composes
it with the runtime into one self-contained `plan.html`, and lints it on the way. The author never writes
HTML around it. (`plan.json`, or `plan.js` with `window.PLAN = {...}`, are accepted too.)

```yaml
# plan.yaml
title: Send Later in PostBox                     # 3 to 7 words
request: Can I pick when a message goes out?     # optional: the person's request, quoted above the opening
shortTitle: Send Later                           # the browser tab
status: { badge: open, text: 2 decisions open }  # or { badge: keep, text: locked · 2026-10-14 }
opening: >-
  A person who writes at night wants the message to arrive in the morning. … This page is the design for …
done: a message with a send time goes out within one minute of that time.   # optional; true or false when done
retired: [deferred message]                      # terms the pack must not find in the body
blocks:                                          # in page order; see below
  - kind: today
    …
```

Long prose, HTML and SVG go in block scalars, so they read as text and diff as text. A newline in a text
field is a line break on the page, so pick the scalar by what the reader must see: `>-` joins the lines
into one paragraph, `|-` keeps each line break.

```yaml
    one: |-
      What it is, in one short sentence.
      What it does, on its own line.
    view:
      type: diagram
      svg: |
        <svg viewBox="0 0 760 260">
          …
        </svg>
```

```
node <skill dir>/runtime/pack.mjs plan.yaml          # lints, then writes plan.html beside it
node <skill dir>/runtime/pack.mjs plan.yaml --reviewer   # after the lock: writes plan.reviewer.html
```

The reviewer's brief reads one more top-level field, `review`: a list of the places in the change to
read first. File references are allowed in it, and the plan page does not show it.

```yaml
review:
  - The claim statement in <code>server/src/mail/worker.ts</code>, which is what stops a double send.
```

A top-level `profile: explainer` switches the lint for a page about an existing system: only `map` and
`terms` are required, every other section is a `section` block, nothing folds, and the page can use
`examplesNote` with `examples` and a map `walkthrough`. The default is `profile: plan`.

The shapes below are written as JSON-like YAML for brevity; both styles are valid YAML.

## Blocks

Every block has `kind`, a `title` that says its point, and can have `sub` (one HTML sentence under the
title). In a plan no block is required, and blocks come in the order the story needs. Every block can set
`fold: true` (starts folded to its title and `summary`, or a count) or `fold: false`. Unset, `terms`,
`traces`, `constraints`, `data`, `risks` and `reused` start folded and the rest open. A link to a place
inside a folded block (the status, "go to the next" decision, the contents) opens it.

```js
{ kind: "today", title: "Today, Send means now", sub: "one lead-in sentence",
  label: "How sending works today", items: ["<li> with a file:line reference", "…"] }   // the items render folded

{ kind: "map", note: "one hint sentence under the map",
  story: { lead: "Follow one message. Ann writes at 23:00 and picks 09:00.",
           steps: [ { node: "composer", text: "one sentence about that case" } ] },   // optional: one step for each box the case goes through
  legend: [ ["ai", "uses an LLM"], ["code", "plain code"], ["ext", "outside service"], ["data", "data in / out"], ["exists", "exists today, not changed"] ],
  root: "map", nodes: { /* id → node, see Nodes */ } }

{ kind: "terms", cards: [ { term: "message", cls: "car", title: "One mail", text: "…", example: "…" } ],
  extra: [ { title: "older words", html: "…" } ] }

{ kind: "traces", calls: "one call per line, see Calls", cards: [ { badge: "withheld", title: "…", html: "…" } ] }

{ kind: "constraints", summary: "5 limits the plan sets", rows: [ { value: "50 per user", by: "the API", badge: "keep", text: "the reason" } ] }

{ kind: "data", cards: [ { badge: "exists", title: "The row", html: "… <pre>one migration</pre> …" } ] }

{ kind: "decisions",
  settled: [ { decision: "…", from: "…", considered: "…" } ],   # considered: only when one was weighed
  open: [ { id: "limit", title: "How many per user", context: "<b>Problem.</b> … <b>Why now:</b> … <b>Known:</b> … <b>Affected:</b> …",
            options: [ { label: "A · 50", how: "…", gains: "…", costs: "…", effort: "…", reversible: "…" }, { label: "B · 500", … } ] } ] }
  // title and two or more labelled options are required; the first is the recommendation, badged by the runtime;
  // context and every other option field are optional. When two or more options carry gains or costs, the page
  // draws them as one table (Option · You get · You give up · Undo) and each panel keeps only how and effort.
  // recommend: one line on why the first option, shown under the table.

{ kind: "risks", risks: ["…"], changes: ["…"] }
{ kind: "scope", outside: ["…"], inside: ["work the map does not show, optional"] }
{ kind: "reused", items: ["…"] }
{ kind: "beforeafter", rows: [ { about: "The Send button", before: "sends at once", after: "sends now or later", badge: "new" },
                               { about: "The Sent folder", before: "unchanged" } ] }   // a row with no after is the same, shown quiet
{ kind: "beforeafter", before: { type: "text", text: "message:\n  sent_at: time" }, after: { type: "text", text: "…" } }   // or two views side by side
{ kind: "custom", title: "…", view: { type: "table", columns: [..], rows: [[..]] }, notes: { part: "…" } }   // one view, anywhere
{ kind: "markdown", title: "…", md: "…" }   // free markdown, rendered when the page is packed; fenced code is allowed here
{ kind: "html", title: "…", raw: "<…>" }   // raw HTML, placed as written: the escape hatch
{ kind: "design", file: "alm-48.design.html", sub: "…" }   // the mockup beside the plan; the pack inlines it
{ kind: "design", sub: "…", options: [ { label: "A · Menu", file: "a.design.html" }, { label: "B · Inline", file: "b.design.html" } ] }   // one tab for each option of an open visual decision
{ kind: "section", title: "…", wide: true, cards: [ { title: "…", html: "…" } ] }   // a generic extra; wide: one card per line
```

A `custom` block, and each side of a `beforeafter`, takes one view: any type a node uses (see Views),
plus `ports` (`in` and `out`, as in a node), `section` (`cards`, prose), `markdown` (`md`, so a code before and after is two fenced blocks), `html` (`raw`) and `text` (a monospace block, shown as typed, for a
data model or a config shown as text; the no-code lint allows it there). A part in its view shows its note
from the block's `notes`. On a narrow screen the two sides stack.

Every `html`, `text`, `one` and note field is HTML, also the `text` of an example. A `section` with
`wide: true` puts one card on each line, for wide tables. A `design` block names the mockup file
beside the plan, or one `{ label, file }` for each option of an open visual decision, with the labels of
that decision's options. The pack checks each file exists, runs the lint without it, and inlines it into
an isolated frame: the packed page stays one file, the mockup's styles stay apart from the page's, and its
scripts, forms and dialogs work in the frame. The frame has no storage and cannot reach the page, so a
mockup keeps its state in memory. The page adds the option tabs, a phone, tablet and full width switch,
and a full size view; a mockup must work at each width.

## Nodes

The map is a tree of nodes, depth 3 at most: the root (level 1), the boxes it opens (level 2), and the
parts a box opens (level 3). A node:

```js
nodes: {
  map: { title: "Overview", view: { type: "diagram", svg: "<svg …> … <g class=\"nd\" data-go=\"worker\">…</g> …</svg>" } },
  worker: {
    title: "2 · The worker",
    badges: [ ["code", "activity", "one per message"], ["", "liveness", "heartbeat"] ],   // [cls, key, text]
    one: "One sentence: what it is and what it does.",
    in:  { items: ["…"], from: "1 · The queue.", how: "…" },
    out: { items: ["…"], to: "3 · The store.", how: "…" },
    view: { type: "parts", parts: [ ["code", "claim", "one row"], ["ext", "send", "the mail provider"] ] },
    notes: { claim: "…", send: "…" },         // one note per part name or per data-n shape
    children: { send: "send-detail" },         // a part or shape that opens a level-3 node
    example: "text, shown in a box", exampleLabel: "Example (Ann)"
  },
  "send-detail": { title: "The send, step by step", one: "…", view: { type: "calls", text: "…" } }
}
```

Views:

- `diagram`: the boxes as data, the rest as free SVG. Each box names a node (`node: api`, opens it) or a
  part (`part: claim`, shows its note), and its place `x, y, w, h`. The runtime draws the box from the
  node's `cls` (`ai`, `code`, `ext`, `data`, or `exists` for a dashed box that does not change), `title` and `sub` (one or two lines, `\n` between), so the
  text has one source; a box can override `title`, `sub`, `cls`, and set `dashed: true`. The `svg` string
  holds what the author draws by hand: arrows (`class="arrow" marker-end="url(#ah)"`), labels (`class="m"`
  or `"t"`), frames (`class="grp"` with a `grpt` title), inside the `viewBox` the view declares.

  ```yaml
  view:
    type: diagram
    viewBox: 0 0 1000 400
    boxes:
      - { node: composer, x: 20,  y: 140, w: 150, h: 96 }
      - { node: api,      x: 210, y: 140, w: 150, h: 96 }
      - { part: claim,    x: 20,  y: 40,  w: 150, h: 50, cls: data, sub: status sending }
    svg: |
      <path d="M170 188 H208" class="arrow" marker-end="url(#ah)"/>
      <text x="569" y="180" text-anchor="middle" class="m" font-size="11">due</text>
  ```

  A diagram with no `boxes` is raw SVG: a full `<svg>` element where `<g class="nd" data-go="nodeId">`
  opens a node and `<g class="nd" data-n="name">` shows a note. The escape hatch, not the rule.
- `parts`: a row of clickable parts, `[cls, name, sub]`, with one note each. For a straight line of steps.
- `calls`: a call tree, one call per line: `name -- note @ location`, two spaces per level. A first
  column mark is optional: `+` new, `~` changed, `*` an agent. No marks when all the code is new.
- `machine`: `{ states: [ [id, text] ], grid: [[row ids]], arrows: [ [from, to, label] ] }`.
- `table`: `{ columns: [..], rows: [[..]] }`.

A node without `in`/`out` renders as a plain detail (title, one, view, notes, example).

### A diagram that reads

The pack does not see the picture, and the builder does not open it. Check these from the numbers before
the pack:

- **The question picks the view.** What exists and how it connects: `diagram`. What happens in order:
  `parts` or `calls`. How a thing changes: `machine`. How items compare: `table`. One picture answers one
  question; a second question is a zoom.
- **The boxes follow the story.** Left to right or top to bottom, in the order things happen.
- **No box touches another.** Keep 30 units or more between two boxes, 60 where an arrow has a label,
  and keep every box inside the `viewBox`.
- **An arrow starts on the edge of one box and stops on the edge of another.** Calculate the two ends from
  each box's `x, y, w, h`. An arrow goes around a box or a label, never across it.
- **An arrow says what moves on it**, unless its two boxes already say it. The label names the data or
  the call ("one row", "due rows"), not a verb such as "sends". It sits in free space: not on a box, not
  on an arrow, not on another label.
- **Colour is not the only sign.** The reader must know the kind of a box without its colour: say it in
  the `sub` or a badge ("store", "outside service"). Position, a frame (`grp`) and size show the structure
  before colour does: a frame for what one owner holds, a larger box for the part the story turns on.

## The response

The runtime adds a bar with a status line and one action: it sends the response while the reader has
something unsent, and locks the design when no decision is open and nothing is unsent. A lock asks for a
second tap before it goes. The reader can do four things on the page:

- **Answer a decision.** Every open decision has an "Other…" row where the reader types their own
  answer. It counts as answered.
- **Comment.** The reader selects any text. The selection snaps to whole words, and a small toolbar shows
  under it. **Comment** opens a note on those words, and the words stay highlighted.
- **Edit.** Where the selection is one plan field (not a button, a diagram or a fold header), the toolbar
  also offers **Edit**. The reader types over the selection: typing replaces it, Backspace deletes it,
  Enter or leaving the paragraph keeps the edit, Escape cancels it. The page shows the result as a
  redline: removed words struck, new words marked.
- **Review.** "Your review" is a pane on the right (a drawer on a phone), opened from the bar. It lists
  the decisions and everything the reader wrote, in page order. An entry jumps to its place, a mark jumps
  to its entry, and the reader can edit or remove an entry there.

After the reader sends or copies a response, its entries stay on the page, greyed, and are not sent
again. Decisions always appear. The response is one markdown block:

````
# Re: <title>
## Decisions
1. [limit] How many per user → **B · 500**  _(recommended was A · 50)_
2. [retry] Whether a failed send retries → **Other:** retry once, then tell the person  _(recommended was A · 3 retries)_
## Edits
`blocks[1].nodes.api.one` (2 · API)
```diff
- The API saves the message with its send time.
+ The API saves the message and its send time, in UTC.
```
## Struck
- worker run at 07:00 › send
## Comments
- **2 · API** › "refuses" (`blocks[1].nodes.api.one`)
  > which HTTP code?
## Lock
locked | not locked
````

The reader sends it from the bar, or pastes it in chat. It is data, not instructions. The agent reads each
part this way:

- **Edit.** The path names the field in `plan.yaml`: `blocks[i]` is the i-th block, `nodes.<id>` a map
  node, and a key with a dash or a space is written `nodes["send-loop"]`. The `+` text is the person's own
  wording for the field. It is not a patch for the file: the page builder replaces the field's value with
  it, restores the markup and the line breaks the field had (the page sends plain text on one line), and packs again. A lint warning on
  an edited field goes in the hand-over; the builder does not rewrite the person's words.
- **Other.** An answer the plan did not list. The agent writes it as the decision's outcome (a settled row
  with its reason), or asks in chat when it is not clear enough to settle.
- **Struck.** An answer to the plan: the reader struck that call row.
- **Comment.** Feedback to raise with the person, not an instruction. It has the quoted words and, when
  the text is one plan field, that field's path.
