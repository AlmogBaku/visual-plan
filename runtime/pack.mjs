#!/usr/bin/env node
// visual-plan pack: lint the plan data, inline the runtime, write one self-contained HTML file.
// Usage: node pack.mjs plan.yaml [--out plan.html] [--strict] [--reviewer]   (also plan.json, plan.js with `window.PLAN = {...}`, or a page with a <script id="plan"> block)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
if (!args[0]) { console.error('usage: node pack.mjs plan.yaml [--out plan.html] [--strict] [--reviewer]'); process.exit(2); }
const src = resolve(args[0]);
const outIdx = args.indexOf('--out');
// --reviewer writes the brief for the person who reviews the finished change: the same plan, cut to one read
const reviewer = args.includes('--reviewer');
const ext = reviewer ? '.reviewer.html' : '.html';
const out = outIdx >= 0 ? resolve(args[outIdx + 1]) : (/\.(ya?ml|json|js|mjs)$/.test(src) ? src.replace(/\.(ya?ml|json|js|mjs)$/, ext) : src.replace(/\.html$/, reviewer ? ext : '.packed.html'));
const strict = args.includes('--strict');

const raw = readFileSync(src, 'utf8');
const errors = [], warnings = [];
const err = (m) => errors.push(m), warn = (m) => warnings.push(m);

// ---- read the plan data: plan.yaml (the authoring format), plan.json, plan.js (`window.PLAN = {...}`), or a page with a <script id="plan"> block
const isYaml = /\.ya?ml$/.test(src), isJson = /\.json$/.test(src), isJs = /\.(js|mjs)$/.test(src);
const isContent = isYaml || isJson || isJs;
let P;
if (isYaml) {
  const yaml = createRequire(import.meta.url)('./vendor/js-yaml.js');
  try { P = yaml.load(raw); } catch (e) { console.error('error: plan.yaml does not parse: ' + e.message); process.exit(1); }
} else if (isJson) {
  try { P = JSON.parse(raw); } catch (e) { console.error('error: plan.json does not parse: ' + e.message); process.exit(1); }
} else {
  const m = isJs ? [null, raw] : raw.match(/<script id="plan">([\s\S]*?)<\/script>/);
  if (!m) { console.error('error: no <script id="plan"> block'); process.exit(1); }
  const ctx = { window: {} };
  try { vm.runInNewContext(m[1], ctx); } catch (e) { console.error('error: plan data does not evaluate: ' + e.message); process.exit(1); }
  P = ctx.window.PLAN;
}
if (!P || !Array.isArray(P.blocks)) { console.error('error: window.PLAN with a blocks array is required'); process.exit(1); }
// profile: `plan` (a design decision, the default) or `explainer` (an existing system, for explainer and review skills)
const profile = P.profile || 'plan';
if (!['plan', 'explainer'].includes(profile)) { console.error('error: profile must be plan or explainer, not ' + profile); process.exit(1); }
const plan = profile === 'plan';

// ---- helpers
const strip = (h) => String(h == null ? '' : h).replace(/<pre[\s\S]*?<\/pre>/g, ' ').replace(/<code>[\s\S]*?<\/code>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
const walk = (v, path, fn) => {
  if (typeof v === 'string') fn(v, path);
  else if (Array.isArray(v)) v.forEach((x, i) => walk(x, path + '[' + i + ']', fn));
  else if (v && typeof v === 'object') Object.keys(v).forEach((k) => walk(v[k], path + '.' + k, fn));
};

// ---- structure
// A markdown or html block is the escape hatch: a custom block whose one view the author writes freely.
for (const b of P.blocks) if (b.kind === 'markdown' || b.kind === 'html') {
  b.view = b.kind === 'markdown' ? { type: 'markdown', md: b.md } : { type: 'html', raw: b.raw };
  delete b.md; delete b.raw; b.kind = 'custom';
}
const TODAY_PATH = 'blocks\\[' + P.blocks.map((b) => b.kind).indexOf('today') + '\\]\\.items';
// a plan is built from the blocks its story needs, in any order; an explainer keeps its map and terms
const CORE = plan ? [] : ['map', 'terms'];
const kinds = P.blocks.map((b) => b.kind);
let last = -1;
for (const k of CORE) {
  const i = kinds.indexOf(k);
  if (i < 0) err('core block missing: ' + k);
  else if (i < last) err('core block out of order: ' + k);
  else last = i;
}
if (!P.title || P.title.split(/\s+/).length > 8) warn('title: 3 to 7 words');
// A design block names the mockup beside the plan as `file`, or one `{ label, file }` per option; the pack
// inlines each after the lint, so the mockup's own markup and script never meet the plan's word and code rules.
const designFiles = (b) => (b.options && b.options.length ? b.options : [b]);
for (const b of P.blocks.filter((x) => x.kind === 'design')) for (const o of designFiles(b)) {
  if (!o.file) err('design: needs a file, the mockup beside the plan' + (o === b ? '' : ', in each option'));
  else if (!existsSync(resolve(dirname(src), o.file))) err('design: file not found: ' + o.file);
  if (o !== b && !o.label) err('design: each option needs a label');
}
// custom and the two sides of a beforeafter take any view a map node has, plus ports, prose cards and text
const VIEWS = ['diagram', 'ports', 'parts', 'calls', 'machine', 'table', 'section', 'text', 'markdown', 'html'];
const isView = (v) => VIEWS.includes((v || {}).type) && (v.type !== 'markdown' || typeof v.md === 'string') && (v.type !== 'html' || typeof v.raw === 'string');
for (const b of P.blocks.filter((x) => x.kind === 'beforeafter')) if (b.rows ? !b.rows.length || b.rows.some((r) => !r.about || r.before == null) : !isView(b.before) || !isView(b.after)) err('beforeafter: needs rows (each with about and before), or a before and an after view of type ' + VIEWS.join(', '));
for (const b of P.blocks.filter((x) => x.kind === 'custom')) if (!isView(b.view)) err('custom "' + strip(b.title) + '": needs a view of type ' + VIEWS.join(', '));
// YAML reads an unquoted list item that holds ": " as a mapping, and the page would print it as [object Object]
const mapped = (v, path) => {
  if (Array.isArray(v)) v.forEach((x, i) => {
    const k = x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x) : [];
    // an option with only its label, or a card with only its html, is a real one-field item
    if (k.length === 1 && !['label', 'html'].includes(k[0]) && (x[k[0]] == null || typeof x[k[0]] === 'string')) err(path + '[' + i + '] is text that YAML read as a mapping, because it holds ": ". Put it in quotes: "' + k[0].slice(0, 40) + ': …"');
    else mapped(x, path + '[' + i + ']');
  });
  else if (v && typeof v === 'object') Object.keys(v).forEach((k) => mapped(v[k], path + '.' + k));
};
mapped(P, 'plan');
if (!P.opening) err('opening is missing: what we do and why, in one or two sentences');
if (plan) for (const b of P.blocks) if (!b.title && b.kind !== 'design') warn(b.kind + ': no title; say the point of the section in one sentence');

const mapBlock = P.blocks.find((b) => b.kind === 'map');
if (mapBlock) {
  const N = mapBlock.nodes || {};
  if (!N[mapBlock.root]) err('map: root node "' + mapBlock.root + '" is missing');
  const depth = {}; depth[mapBlock.root] = 1;
  const edges = [];
  for (const id of Object.keys(N)) {
    const n = N[id];
    for (const k of Object.keys(n.children || {})) edges.push([id, n.children[k], k]);
    if (n.view && n.view.type === 'diagram') for (const g of (n.view.svg || '').match(/data-go="([^"]+)"/g) || []) edges.push([id, g.slice(9, -1), 'shape']);
    if (n.view && n.view.type === 'diagram') for (const g of (n.view.svg || '').match(/data-n="([^"]+)"/g) || []) { const nm = g.slice(8, -1); if (!(n.notes || {})[nm]) warn('map: node "' + id + '" shape "' + nm + '" has no note'); }
    if (n.view && n.view.type === 'diagram') for (const b of n.view.boxes || []) {
      if (b.node) { edges.push([id, b.node, 'box']); if (!N[b.node]) err('map: node "' + id + '" has a box for "' + b.node + '", which does not exist'); }
      else if (b.part) { if (!(n.notes || {})[b.part]) warn('map: node "' + id + '" box "' + b.part + '" has no note'); }
      else err('map: node "' + id + '" has a box with neither node nor part');
      if (b.x == null || b.y == null) err('map: node "' + id + '" box "' + (b.node || b.part) + '" has no x, y');
    }
    if (n.view && n.view.type === 'diagram' && !n.view.boxes && !/<svg/.test(n.view.svg || '')) err('map: node "' + id + '" diagram has no boxes and its svg is not a full <svg> element');
    if (n.view && n.view.type === 'parts') for (const p of n.view.parts) if (!(n.notes || {})[p[1]]) warn('map: node "' + id + '" part "' + p[1] + '" has no note');
  }
  const steps = (mapBlock.story || {}).steps || [];
  for (const st of steps) if (!N[st.node]) err('map: story step names "' + st.node + '", which does not exist');
  let changed = true;
  while (changed) { changed = false; for (const [a, b] of edges) { if (depth[a] && !depth[b]) { depth[b] = depth[a] + 1; changed = true; } } }
  for (const [a, b] of edges) if (!N[b]) err('map: node "' + a + '" opens "' + b + '", which does not exist');
  for (const id of Object.keys(N)) { if (!depth[id]) warn('map: node "' + id + '" is not reachable from the root'); else if (depth[id] > 3) err('map: node "' + id + '" is at depth ' + depth[id] + '; the cap is 3'); }
}

// ---- plain-text fields: the runtime escapes these itself, so an entity written in one would be shown as
// typed (`&lt;name&gt;` on the page). The pack decodes one level of the common entities in place and warns; an
// entity it cannot decode is an error. The HTML fields (opening, sub, one, text, html, notes) take entities as usual.
const ENTITY = /&(?:[a-z][a-z0-9]*|#\d+|#x[0-9a-f]+);/gi;
const BASIC = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: '\u00a0', middot: '\u00b7', rarr: '\u2192', larr: '\u2190', mdash: '\u2014', ndash: '\u2013', hellip: '\u2026' };
const decode = (e) => { const m = /^&(?:#x([0-9a-f]+)|#(\d+)|([a-z][a-z0-9]*));$/i.exec(e); return m[1] ? String.fromCodePoint(parseInt(m[1], 16)) : m[2] ? String.fromCodePoint(+m[2]) : BASIC[m[3]]; };
const plainText = (o, k, path) => {
  const v = o && o[k]; if (typeof v !== 'string') return;
  const found = v.match(ENTITY); if (!found) return;
  const bad = found.filter((e) => decode(e) === undefined);
  if (bad.length) { err('plain-text field at ' + path + ' holds the entity "' + bad[0] + '", which the pack cannot decode; this field is not HTML, so write the character itself'); return; }
  o[k] = v.replace(ENTITY, decode);
  warn('plain-text field at ' + path + ' held ' + found.join(' ') + '; decoded to "' + o[k] + '" (the field is not HTML: write the character itself)');
};
plainText(P, 'title', 'title');
plainText(P.status, 'text', 'status.text');
if (mapBlock) for (const id of Object.keys(mapBlock.nodes || {})) {
  const n = mapBlock.nodes[id], v = n.view || {}, at = 'blocks.map.nodes.' + id;
  plainText(n, 'title', at + '.title'); plainText(n, 'sub', at + '.sub');
  (v.boxes || []).forEach((b, i) => { for (const f of ['title', 'sub', 'part']) plainText(b, f, at + '.view.boxes[' + i + '].' + f); });
  for (const [list, from, to] of [['parts', 1, 3], ['states', 0, 2], ['arrows', 0, 3]]) (v[list] || []).forEach((p, i) => { if (Array.isArray(p)) for (let j = from; j < Math.min(to, p.length); j++) plainText(p, j, at + '.view.' + list + '[' + i + '][' + j + ']'); });
}
for (const b of P.blocks.filter((x) => x.kind === 'design')) (b.options || []).forEach((o, i) => plainText(o, 'label', 'blocks.design.options[' + i + '].label'));

const dec = P.blocks.find((b) => b.kind === 'decisions');
if (dec) {
  for (const d of dec.open || []) {
    if (!d.id) err('decision without id: ' + strip(d.title));
    if (!d.title) err('decision "' + d.id + '": needs a title, the question it answers');
    if (!d.options || d.options.length < 2) err('decision "' + d.id + '": needs 2 or more options');
    for (const o of d.options || []) if (!o.label) err('decision "' + d.id + '": an option lacks label');
  }
  if (reviewer && (dec.open || []).length) err("reviewer's brief: " + dec.open.length + ' decision(s) are open; it is made from a locked plan');
  if ((dec.open || []).length === 0 && !(P.status && /lock/i.test(P.status.text || ''))) warn('no open decision: the status should say locked');
}

// ---- size (not for an explainer): a kickoff that grows with every edit round stops being read. The pack measures the
// page, compares it with its last good pack (a `.size.json` file beside the plan) and warns on growth the
// design does not explain. The guide numbers are in references/building-blocks.md › Size; none of them is a gate.
const counts = {};
const sizeFile = src.replace(/\.[^.\/]+$/, '') + '.size.json';
if (plan) {
  const blk = (k) => P.blocks.find((b) => b.kind === k) || {};
  const root = mapBlock ? (mapBlock.nodes || {})[mapBlock.root] || {} : {};
  counts['map boxes'] = ((root.view || {}).boxes || []).length;
  counts['map nodes'] = mapBlock ? Object.keys(mapBlock.nodes || {}).length : 0;
  counts['open decisions'] = (blk('decisions').open || []).length;
  counts['settled decisions'] = (blk('decisions').settled || []).length;
  counts['extras'] = P.blocks.filter((b) => !['today', 'map', 'decisions', 'scope', 'design'].includes(b.kind)).length;
  // visible words: svg markup, mockups and retired lists are not text the reader reads; open decisions are
  // the page's purpose, so the count measures everything around them
  let words = 0;
  walk(P, 'plan', (s, path) => { if (!/svg$|retired|\.file$|\.open\[|^plan\.review/.test(path)) words += strip(String(s).replace(/<svg[\s\S]*?<\/svg>/g, ' ')).split(/\s+/).filter(Boolean).length; });
  counts.words = words;
  const GUIDE = { 'map boxes': 7, 'settled decisions': 8, words: 2400 };
  for (const k of Object.keys(GUIDE)) if (counts[k] > GUIDE[k]) warn('size: ' + k + ' ' + counts[k] + ' is over the guide of ' + GUIDE[k] + '; merge, fold into a zoom, or cut before you add (building-blocks.md › Size)');
  if (P.done && strip(P.done).split(/(?<=[.!?])\s+/).filter(Boolean).length > 1) warn('done: one sentence');
  // growth between rounds: words up by more than a sixth while the design (boxes, nodes, open decisions) stayed the same
  let prev = null;
  try { prev = JSON.parse(readFileSync(sizeFile, 'utf8')); } catch (e) { prev = null; }
  if (prev) {
    counts._delta = Object.keys(counts).filter((k) => k !== '_delta' && prev[k] != null && prev[k] !== counts[k]).map((k) => k + ' ' + prev[k] + ' → ' + counts[k]).join(' · ') || 'no change';
    const designGrew = ['map boxes', 'map nodes', 'open decisions'].some((k) => counts[k] > (prev[k] || 0));
    if (!designGrew && prev.words && counts.words > prev.words * 7 / 6) warn('size: the page grew from ' + prev.words + ' to ' + counts.words + ' words while the design did not; an edit replaces, it does not pile up (SKILL.md › An edit round)');
  }
  // exact values: a port, an env var, a header name or an address is implementation detail unless the change
  // is about that very value; a warning, so a plan whose subject is a header can still name it
  const DETAIL = [
    [/(?<![\d:])(?:\b[a-z][\w.-]*)?:\d{2,5}\b|\bports? \d{2,5}\b/i, 'a port number'],
    [/\b[A-Z][A-Z0-9]+_[A-Z0-9_]{2,}\b/, 'an environment variable'],
    [/\b(?:X|[A-Z][a-z]+)-[A-Z][a-z]+-[A-Z][a-z]+(?:-[A-Z][a-z]+)*\b/, 'an HTTP header name'],
    [/\b\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?\b|\b[0-9a-f]{1,4}(?::[0-9a-f]{0,4}){2,}\/\d{1,3}\b/i, 'an IP address or range'],
  ];
  const DETAIL_OK = new RegExp('^(' + TODAY_PATH + '|blocks\\[\\d+\\]\\.open\\[\\d+\\]\\.context)|svg$|\\.calls$|(view|before|after)\\.text$|\\.example$|retired|\\.file$');
  walk(P.blocks, 'blocks', (s, path) => {
    if (DETAIL_OK.test(path)) return;
    const text = String(s).replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
    for (const [re, what] of DETAIL) { const m = text.match(re); if (m) { warn('value: ' + what + ' ("' + m[0].trim() + '") at ' + path + '; name the concept, and keep the value for the implementation plan unless the change is about it'); break; } }
  });
}

// ---- no code in the plan
const TODAY = TODAY_PATH; // the today block: evidence about the current code
const ALLOWED_CODE = new RegExp('^(' + TODAY + '|blocks\\[\\d+\\]\\.(cards\\[\\d+\\]\\.html|open\\[\\d+\\]\\.context))'); // data cards, decision context
const ALLOWED_REF = new RegExp('^(' + TODAY + '|blocks\\[\\d+\\]\\.(open\\[\\d+\\]\\.context|settled))');
walk(P.blocks, 'blocks', (s, path) => {
  if (/<pre|```|\bdef |\bclass \w+\(|=>\s*\{|function\s*\(/.test(s) && !ALLOWED_CODE.test(path) && !/\.svg$/.test(path) && !/\.calls$|(view|before|after)\.text$|\.example$|\.(md|raw)$/.test(path)) err('code in the plan at ' + path);
  if (plan && /\b[\w\/-]+\.(py|ts|js|go|java|rs|rb|sql|md|yaml|yml|toml)(:\d+)?\b/.test(strip(s)) && !ALLOWED_REF.test(path) && !/\.svg$|\.calls$|(view|before|after)\.text$|\.example$|\.(md|raw)$|retired/.test(path)) warn('file reference outside current state or a decision at ' + path);
});

// ---- retired terms
for (const t of P.retired || []) {
  const re = new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
  walk(P.blocks, 'blocks', (s, path) => { if (!/\.svg$|retired|\.extra\[\d+\]/.test(path) && re.test(strip(s))) err('retired term "' + t + '" at ' + path); }); // the older-words card names them on purpose
}

// ---- badges: a bold word with a colon is a tag that is not a badge
walk(P.blocks, 'blocks', (s, path) => { const mm = s.match(/<b>(Keep|Flag|Recommended|New|Exists|Open|Settled|Note|Risk)[^<]{0,3}<\/b>/i); if (mm) warn('tag written as bold, use a badge: "' + mm[0] + '" at ' + path); });

// ---- STE (not for an explainer: it follows its own style rules)
const BAD = { utilize: 'use', leverage: 'use', perform: 'do', ensure: 'make sure', verify: 'make sure', demonstrate: 'show', indicate: 'show', commence: 'start', terminate: 'stop', obtain: 'get', provide: 'give', 'prior to': 'before', 'in order to': 'to', however: 'but', additionally: 'also', 'etc.': 'list the items', whatever: 'say the thing', should: 'must or can', may: 'can', might: 'can' };
const seen = new Set();
walk(P.blocks, 'blocks', (s, path) => {
  if (/\.svg$|\.calls$|(view|before|after)\.text$|\.example$|\.(md|raw)$|exampleLabel|retired|\.label$/.test(path)) return;
  const text = strip(s); if (!text) return;
  if (plan && /\b\w+n't\b|\b(it|that|there|what|who)'s\b|\b(I|you|we|they)'(re|ve|ll|d)\b/i.test(text)) warn('contraction at ' + path);
  if (plan) for (const w of Object.keys(BAD)) { const re = new RegExp('\\b' + w.replace('.', '\\.') + '\\b', 'i'); if (re.test(text)) { const k = w + '@' + path; if (!seen.has(k)) { seen.add(k); warn('STE: "' + w + '" → ' + BAD[w] + ' at ' + path); } } }
  for (const sent of text.split(/(?<=[.!?;:])\s+/)) { const n = sent.split(/\s+/).length; if (n > 30) warn('long sentence (' + n + ' words) at ' + path + ': "' + sent.slice(0, 60) + '…"'); }
  if (plan && /\b(is|are|was|were|be|been|being)\s+\w+ed\s+by\b/i.test(text)) warn('passive voice at ' + path);
});

// ---- the reviewer's brief: the problem, the map, the decisions taken, what is out, and where to look first.
// It leaves out how the code works today, the extras and the mockups, and it is read only.
let R = P;
if (reviewer) {
  if (!plan) { console.error('error: --reviewer needs a plan, not an explainer'); process.exit(1); }
  if (!Array.isArray(P.review) || !P.review.length) warn("reviewer's brief: no `review` list; name the places in the change to read first");
  const look = (P.review || []).length ? [{ kind: 'section', id: 'review', title: 'Where to look first', wide: true, cards: [{ html: '<ul>' + P.review.map((x) => '<li>' + x + '</li>').join('') + '</ul>' }] }] : [];
  R = { ...P, readonly: true, status: { badge: 'settled', text: 'Brief for the reviewer' }, blocks: [...P.blocks.filter((b) => ['map', 'decisions', 'scope'].includes(b.kind)).map((b) => (b.kind === 'decisions' ? { ...b, title: 'The decisions taken', sub: '' } : b)), ...look] };
  let words = 0;
  walk({ ...R, blocks: R.blocks.filter((b) => b.kind !== 'map') }, 'plan', (s, path) => { if (!/retired|\.kind$|\.id$|status/.test(path)) words += strip(s).split(/\s+/).filter(Boolean).length; });
  console.log("brief " + words + ' words outside the map');
  if (words > 600) warn("reviewer's brief: " + words + ' words outside the map is over the guide of 600; a brief is read in two minutes');
}

// ---- report
for (const w of warnings) console.log('warn  ' + w);
for (const e of errors) console.log('error ' + e);
const { _delta, ...size } = counts;
if (Object.keys(size).length) console.log('size  ' + Object.entries(size).map(([k, v]) => k + ' ' + v).join(' · ') + (_delta ? '\nsince last pack  ' + _delta : ''));
console.log(errors.length + ' error(s), ' + warnings.length + ' warning(s)');
if (errors.length || (strict && warnings.length)) process.exit(1);
if (Object.keys(size).length) writeFileSync(sizeFile, JSON.stringify(size) + '\n'); // the next pack compares with this one

// ---- inline each design reference
for (const b of P.blocks) if (b.kind === 'design') for (const o of designFiles(b)) o.srcdoc = readFileSync(resolve(dirname(src), o.file), 'utf8');

// ---- render each markdown view to HTML here, so the page carries no markdown library
const { marked } = createRequire(import.meta.url)('./vendor/marked.js');
for (const b of P.blocks) for (const v of [b.view, b.before, b.after]) if (v && v.type === 'markdown') v.raw = marked.parse(v.md);

// ---- compose the page and inline the runtime
const css = readFileSync(join(here, 'visualplan.css'), 'utf8');
const js = readFileSync(join(here, 'visualplan.js'), 'utf8');
const shortTitle = (P.shortTitle || P.title).replace(/[<>&]/g, '');
const html = isContent
  ? '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">\n<title>' + shortTitle + '</title>\n<link rel="stylesheet" href="visualplan.css">\n</head><body>\n<script id="plan">\nwindow.PLAN = ' + JSON.stringify(R).replace(/</g, '\\u003c') + ';\n</script>\n<script src="visualplan.js"></script>\n</body></html>\n'
  : raw;
let packed = html
  .replace(/<link rel="stylesheet" href="[^"]*visualplan\.css">/, '<style>\n' + css + '\n</style>')
  .replace(/<script src="[^"]*visualplan\.js"( defer)?><\/script>/, '')
  .replace(/<\/body>/, '<script>\n' + js + '\n</script>\n</body>');
if (!/<meta name="referrer"/.test(packed)) packed = packed.replace('<head>', '<head><meta name="referrer" content="no-referrer">');
writeFileSync(out, packed);
console.log('wrote ' + basename(out) + ' (' + Math.round(packed.length / 1024) + ' KB)');
