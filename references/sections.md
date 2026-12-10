# Sections

The page tells one story, top to bottom: what breaks, how it works today, how it works after, what the
person must decide, what is out. The story is always open. Evidence and reference are folded to one line
each, and a section that does not pass its test is not written at all.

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

A brief is read in a few minutes, or it is not read. The pack prints the page's size on every run (map
boxes and nodes, open and settled decisions, extras, words outside the open decisions) and, beside it, what
changed since the last good pack. It warns in two cases:

- **Over the guide.** 7 map boxes, 8 settled decisions and 2400 words are a ceiling for a change that
  spans several systems, never a target. The size follows the task: most pages are far under it, and a
  page made from a brief is as long as that brief.
- **Growth the design does not explain.** The words grew by more than a sixth while the map and the open
  decisions did not. This is the usual way a brief bloats: each round of discussion adds a little and
  nothing comes out.

The fix for either is never a longer page: merge two items, move the fact into the zoom that owns it, or
cut the weakest item. A settled decision that only restates a design fact is the first to go.

## The kickoff test

The page is a kickoff: it holds the core of the design so that the person, the agent and sometimes peers
agree on what matters. Each box, zoom, step, card and row must pass one test: it changes what is built, or
a peer at the kickoff is lost without it. What fails the test is not wrong, it is early: non-functional
aspects, minor features, edge cases and complete inventories go to the implementation plan after the lock.

## The story: always written, in this order

### opening and done
What: the name of the change and the place, 3 to 7 words, as the title. Then 2 to 4 sentences: what
breaks and for whom, then what this page is. When the code is new, say "from scratch" and what it is not a
refactor of. Put a line break between what breaks and what this page is. Then `done`: one sentence that is true or false when the change is done, about an outcome a
person can observe, not a part of the map.
Prevents: a design with no stated reason, a rebuild taken for a port, and a goal that cannot be checked.

### today
What: the title and one lead-in sentence say how it works today. Under them, folded: only the parts this
plan replaces, 5 lines at most, each with a file reference. Left out when the plan replaces nothing.
Prevents: a map that cannot be read as "what changes", and a tour of the current system.

### map
What: one overview diagram of the proposed design, as a node tree (see `nodes.md`): the top node is the
map. A box has its one line. It zooms into a node (its ports, its inside, one example) only when it holds
a core rule that the map cannot show, and a part of the inside opens a third-level node only for the same
reason. A box is a part the plan adds or changes. An unchanged neighbour
that the story needs is a dashed `exists` box; any other is a labelled arrow at the edge.
Under the map, when a case makes the design clear and the brief has one, the **story**: a lead that names
one real case from the product's own users (PRODUCT.md or its equivalent), then one step for each box that
the case goes through, in the order things happen, one sentence each. The zoom examples use the same case.
A map that reads without a case has no story.
The map is the spine of the page: it shows the target state, and every other block bears on it.
Prevents: a diagram with no thread to follow, a design described only in prose, nuance that has no layer
to live in, and a page organized around its decisions instead of the design.

### decisions
What: (a) the open decisions, each one with context (the problem, why now, what is known with file
references, who is affected), then its options one line each, recommended first and badged, none
preselected, each option opening a panel with How · Gains · Costs · Effort / risk · Reversible. Open
questions and open decisions are one list. (b) the settled table, folded: decision · follows from ·
considered (the library, SDK or pattern adopted or rejected). From a brief, it holds the decisions the
brief calls settled, as the brief gives them. With no brief, it holds only the decisions that had a real
alternative, and a design fact with no alternative is a zoom note. `considered` is left out when nothing
was weighed: an alternative written to fill the cell is an invented fact. A closed decision moves into the settled table with its
reason. The lock is offered only when the open list is empty.
Prevents: a decision taken on the person's behalf, a fork hidden in prose, a question outside the list.

### scope
What: the list "not in this plan", complete, no "etc.". A thing that is deferred names what will do it
later. The map shows what is in; an "in this plan" list is added only for work the map does not show
(copy, docs, fixtures), in one line each.
Prevents: a boundary that the reader must guess.

## Extras: written only when the test is true, then folded

Each extra is off until its test is true for this plan and it passes the kickoff test. "It can be
filled" is not a test. An extra has a
`summary` of a few words for its folded line. The hand-over names the extras that were left out.

| Block | Written only when | Holds | Prevents |
|---|---|---|---|
| terms | the plan adds or renames a word the reader meets in the code | one card per word, in the vocabulary of the source of truth, with a real example; one "older words" card when a name changed during the work | two vocabularies for one thing |
| traces | a failure, a refusal or a round trip behaves in a way the zooms do not show | one real run as a call tree (`calls` view), then one badged card per case that differs; no marks when all the code is new | rules that are stated but never seen in action |
| constraints | the plan sets a number, or its new code must obey one | a row per limit: the value, who applies it, a keep or flag badge with the reason; a limit that silently drops data is flagged as a bug | an inherited number nobody can justify |
| data | a stored record or a return value changes | only that record, and one migration as SQL in the project's own language; no column-by-column lists | a schema dump that nobody reads |
| risks | production differs from what was tested, or a reader of the data, the logs or the tests sees a change | two lists: risks, behaviour changes | a surprise that was knowable |
| reused | the new code calls or borrows something a reader would expect it to write again | the parts called, and the reference material borrowed without importing | a false claim of reuse, or of novelty |
| design | the plan carries a mockup of a screen it adds or reshapes | a working mockup as its own file beside the plan, never screenshots, showing only what the source of truth sends; one file for each option while a visual decision is open, only the chosen one after the lock; the pack inlines it, open | a design judged from words, and two copies of the design that disagree |

## What no block holds

- Code sketches, classes, function signatures, file:line for code that does not exist yet.
- Task lists, slices, who does what, test matrices. Those are the implementation plan, after the lock.
- History: "was", "dropped", "previously", dates, who asked for what.
- Explanations of generic platform concepts.
