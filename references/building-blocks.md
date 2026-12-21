# Sections

The page tells one story, top to bottom, in the blocks it needs: what we do and why, the solution, what the
person must decide. What the reader needs to decide is open. Evidence and reference are folded to one line
each, and a block that does not pass its test is not written at all.

**The titles tell the design.** Every block has a `title` that says its point as a short sentence ("Today,
Send means now", "After: the message waits in a store until its time", "Two decisions are yours"), and can
have one `sub` sentence that connects it to the block before. A reader who reads only the titles must
learn the design. Titles, lead-ins and story steps are the only narrative text; a second paragraph is a
sign that a fact has no block to live in.

**One fact, one place.** Each rule lives in the one block or zoom that owns it, and no other block restates
it: a zoom note is not repeated as a settled decision, a scope line, or a risk.

**Only this plan.** A related thing appears only when the plan depends on it, and only the part it uses
(the ACP method it calls, the limit its new code must obey). A neighbour the plan does not change, a term
it does not add, and a behaviour that stays as it is all stay off the page.

**Concepts, not values.** The page names what a part does ("an internal port that only the proxy uses",
"the identity headers"), not the exact value or spelling: port numbers, environment variable names, header
names, addresses, config keys and version pins belong to the implementation plan. A value stays on the page
when the change is about that very value (a new header, a moved port), in the today block, and in the
*known* facts of an open decision. The pack warns on the common forms.

For each block: what it holds, and the mistake it exists to prevent.

## Size

A kickoff is read in a few minutes, or it is not read. The pack prints the page's size on every run (map
boxes and nodes, open and settled decisions, extras, words outside the open decisions) and, beside it, what
changed since the last good pack. It warns in two cases:

- **Over the guide.** 7 map boxes, 8 settled decisions and 2400 words are a ceiling for a change that
  spans several systems, never a target. The size follows the task: most pages are far under it, and a
  page made from a kickoff is as long as that kickoff.
- **Growth the design does not explain.** The words grew by more than a sixth while the map and the open
  decisions did not. This is the usual way a kickoff bloats: each round of discussion adds a little and
  nothing comes out.

The fix for either is never a longer page: merge two items, move the fact into the zoom that owns it, or
cut the weakest item. A settled decision that only restates a design fact is the first to go.

## The kickoff test

The page is a kickoff: it holds the core of the design so that the person, the agent and sometimes peers
agree on what matters. Each box, zoom, step, card and row must pass one test: it changes what is built, or
a peer at the kickoff is lost without it. What fails the test is not wrong, it is early: non-functional
aspects, minor features, edge cases and complete inventories go to the implementation plan after the lock.

## Blocks: picked by the story, none required

A plan is built from blocks, in the order its story needs. The usual story: what we do and why (the
opening); the solution; sometimes what was declined; the open decisions. Each block below has a test, and a
block is written only when its test is true and it passes the kickoff test. "It can be filled" is not a
test. Every block can set `fold: true` or `false`: open what the reader needs in order to decide, fold
evidence and reference. A folded block shows its title and its `summary` (or a count). The hand-over names
the blocks left out.

### opening, and done
Always: `opening` is the subtitle, what we do and why, in 1 or 2 short sentences; the title names the
change and the place in 3 to 7 words. When the code is new, say "from scratch". `done`, when the outcome
can be checked: one sentence that is true or false when the change is done, about what a person observes.
Prevents: a design with no stated reason, a rebuild taken for a port, a goal that cannot be checked.

### map
When: the solution has parts that connect. One overview diagram of the proposed design, as a node tree
(see `nodes.md`). A box is a part the plan adds or changes; an unchanged neighbour the story needs is a
dashed `exists` box, any other is a labelled arrow at the edge. A box zooms (its ports, its inside, one
example) only when it holds a core rule the map cannot show; a part opens a third level for the same
reason. When the kickoff has one real case from the product's users, a **story** under the map: a lead that
names it, then one sentence for each box it goes through, in order. The zoom examples use the same case.
Prevents: a design described only in prose, and nuance that has no layer to live in.

### decisions
When: a fork has a real alternative. (a) Open decisions: each needs its question as the title and two or
more options, one line each, the recommendation first and badged, none preselected. Context (the problem,
why now, what is known, who is affected) and an option's How · Gains · Costs · Effort / risk · Reversible
are there when they help the reader; leave out any you would have to invent. (b) The settled table,
folded: decision · follows from · considered. From a kickoff, it holds what the kickoff calls settled. Else
only decisions that had a real alternative; a design fact with none is a zoom note. `considered` only when
something was weighed: this is where a declined solution lives. The lock is offered when none is open; a
plan with no decisions block has nothing open.
Prevents: a decision taken on the person's behalf, a fork hidden in prose.

### Other blocks

| Block | Written only when | Holds | Prevents |
|---|---|---|---|
| today | the plan replaces something | a lead-in sentence, then folded: only the parts it replaces, 5 lines at most, each with a file reference | a map that cannot be read as "what changes" |
| beforeafter | the change is clearest as two states side by side | rows (what it is about, before, after, a badge; a row with no `after` is unchanged and quiet), or a `before` and an `after` view | a change the reader must find by comparing two lists |
| scope | a boundary could be guessed wrong | "not in this plan", complete, no "etc."; a deferred thing names what does it later; "in this plan" only for work the map does not show | a boundary the reader must guess |
| terms | the plan adds or renames a word the reader meets in the code | one card per word, in the vocabulary of the source of truth, with a real example; one "older words" card when a name changed | two vocabularies for one thing |
| traces | a failure, a refusal or a round trip behaves in a way the zooms do not show | one real run as a call tree, then one badged card per case that differs; no marks when all the code is new | rules never seen in action |
| constraints | the plan sets a number, or its new code must obey one | a row per limit: value, who applies it, keep or flag with the reason; a limit that drops data is a bug | an inherited number nobody can justify |
| data | a stored record or a return value changes | only that record, and one migration in the project's own language | a schema dump nobody reads |
| risks | production differs from what was tested, or a reader of the data, logs or tests sees a change | two lists: risks, behaviour changes | a surprise that was knowable |
| reused | the new code calls or borrows something a reader would expect it to write again | the parts called, and the material borrowed | a false claim of reuse, or of novelty |
| design | the plan carries a mockup of a screen it adds or reshapes | a working mockup file beside the plan, never screenshots; one per option while a visual decision is open | a design judged from words |
| custom | the story needs a view no other block gives: a second diagram, a table, a state machine, prose | one view of the types a map node uses | a fact forced into a block that does not fit it |
| markdown | the content is easiest to write as markdown: prose with a table, or code (two fenced blocks in a before and after show a struct or a schema changing) | markdown, rendered when the page is packed | a structured block that exists only to look structured |
| html | nothing else can show it: an embedded chart, a one-off widget | raw HTML, placed as written; the page's checks do not see inside it | the escape hatch used where a block above fits |

## What no block holds

- Code sketches, classes, function signatures, file:line for code that does not exist yet.
- Task lists, slices, who does what, test matrices. Those are the implementation plan, after the lock.
- History: "was", "dropped", "previously", dates, who asked for what.
- Explanations of generic platform concepts.
