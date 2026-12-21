/* visual-plan runtime. Renders window.PLAN: opening, blocks (core, and folded extras), the map as a node
   tree of depth 3 with zoom and its story, decisions with option panels, comments, and the Respond sheet. No dependencies. */
(function () {
  'use strict';
  var P = null;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function tag(cls, text, p) { return '<span class="tag ' + esc(cls) + '"' + pa(p) + '>' + esc(text || cls) + '</span>'; }
  // Every text on the page that comes from one plan field carries the path of that field: data-p="blocks[1].nodes.api.one".
  function pa(p) { return p ? ' data-p="' + esc(p) + '"' : ''; }
  function pk(base, k) { return /^[A-Za-z_$][\w$]*$/.test(k) ? (base ? base + '.' + k : k) : base + '["' + String(k).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]'; }
  function sp(p, html) { return p && html ? '<span' + pa(p) + '>' + html + '</span>' : html; }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  var store = { picks: {}, other: {}, comments: {}, struck: {}, quotes: [], edits: {}, sent: {} };
  function save() { try { localStorage.setItem('visual-plan:' + P.title, JSON.stringify(store)); } catch (e) {} }

  /* ---------- blocks ---------- */
  var KIND_TITLES = { today: 'Today', design: 'Design reference', map: 'Map', terms: 'Terms', traces: 'Traces', constraints: 'Constraints', data: 'Data models', decisions: 'Decisions', risks: 'Risks, and what changes for a reader', scope: 'Not in this plan', reused: 'Reused', beforeafter: 'Before and after', section: '' };
  var TOC_TITLES = { today: 'Today', design: 'Design', map: 'Map', terms: 'Terms', traces: 'Traces', constraints: 'Constraints', data: 'Data models', decisions: 'Decisions', risks: 'Risks', scope: 'Not in this plan', reused: 'Reused' };

  var FOLDED = { terms: 1, traces: 1, constraints: 1, data: 1, risks: 1, reused: 1 };
  // the anchor of a block; a kind that a plan can hold more than once takes its index
  function bid(b, i) { return b.id || b.kind + (/^(section|custom|beforeafter)$/.test(b.kind) ? i : ''); }
  // A part of the page carries its key (data-c) and the label the response names it by (data-label).
  function ca(key, label) { return ' data-c="' + esc(key) + '" data-label="' + esc(label || key) + '"'; }
  function card(key, inner, label) { return '<div class="card"' + ca(key, label || strip(inner).slice(0, 60)) + '>' + inner + '</div>'; }
  function strip(h) { var t = document.createElement('div'); t.innerHTML = h; return (t.textContent || '').replace(/\s+/g, ' ').trim(); }
  function list(items, p) { return '<ul>' + items.map(function (i, n) { return '<li' + (p ? pa(p + '[' + n + ']') : '') + '>' + nl(i) + '</li>'; }).join('') + '</ul>'; }
  // A newline the author writes in a text field is a line break on the page. Not inside <pre> or <svg>, and not
  // next to a block tag, so HTML written over several lines renders as before.
  var BLOCKTAG = '(?:p|div|ul|ol|li|table|tr|td|th|dl|dt|dd|h[1-6]|section|pre|br|tbody|thead|tfoot|caption|blockquote|details|summary|figure|hr)\\b';
  var AFTER_BLOCK = new RegExp('(<\\/?' + BLOCKTAG + '[^>]*>)(?:<br>)+', 'gi'), BEFORE_BLOCK = new RegExp('(?:<br>)+(?=<\\/?' + BLOCKTAG + ')', 'gi');
  function nl(s) {
    if (s == null) return '';
    return String(s).split(/(<pre[\s\S]*?<\/pre>|<svg[\s\S]*?<\/svg>)/i).map(function (part, i) {
      return i % 2 ? part : part.replace(/[ \t]*\n[ \t]*/g, '<br>').replace(AFTER_BLOCK, '$1').replace(BEFORE_BLOCK, '');
    }).join('').replace(/^(?:<br>)+|(?:<br>)+$/g, '');
  }

  function renderBlock(b, i) {
    var id = bid(b, i), v = b.view || {};  // a custom block's view
    var title = b.title || KIND_TITLES[b.kind] || '';
    var fold = b.fold != null ? b.fold : !!FOLDED[b.kind] && P.profile !== 'explainer';
    var count = (b.rows || b.cards || b.items || b.risks || b.outside || v.rows || v.cards || v.parts || v.states || []).length;
    // a folded block keeps its point in sight: its summary, the decisions still open, or how much is inside
    var sum = b.summary || (b.kind === 'decisions' ? [openDecs.length ? openDecs.length + ' open' : '', (b.settled || []).length ? b.settled.length + ' settled' : ''].filter(Boolean).join(' · ') : count ? count + ' inside' : '');
    var bp = 'blocks[' + i + ']', tp = b.title ? pa(bp + '.title') : '';
    var h = '<section class="block" id="' + esc(id) + '">' + (fold ? '<details class="fold bfold"><summary><h2 class="sec"' + tp + '>' + title + '</h2><span class="sum"' + (b.summary ? pa(bp + '.summary') : '') + '>' + sum + '</span></summary>' : (title ? '<h2 class="sec"' + tp + '>' + title + '</h2>' : '')) + (b.sub ? '<p class="sub"' + pa(bp + '.sub') + '>' + nl(b.sub) + '</p>' : '');
    switch (b.kind) {
      case 'today':
        h += '<details class="fold"><summary><h3' + (b.label ? pa(bp + '.label') : '') + '>' + esc(b.label || 'How it works today') + '</h3><span class="sum">' + b.items.length + ' places in the code</span></summary>' + card(id, list(b.items, bp + '.items'), 'How it works today') + '</details>';
        break;
      case 'map':
        h += '<div class="crumbs" id="crumbs"></div><div class="stage"><div id="overview"><button type="button" class="fitbtn" aria-pressed="false">Enlarge</button><div class="ov" data-scroll="scroll sideways →"></div><div class="hint">' +
             (b.legend || []).map(function (k, j) { return '<span class="key"><i class="' + esc(k[0]) + '"></i>' + sp(bp + '.legend[' + j + '][1]', esc(k[1])) + '</span>'; }).join('') +
             '<span class="how">Click a box to zoom in.</span>' + (b.note ? '<span' + pa(bp + '.note') + '>' + nl(b.note) + '</span>' : '') + '</div></div><div class="detail" id="detail" hidden></div></div>' +
             (b.story ? '<div class="story">' + (b.story.lead ? '<p class="lead"' + pa(bp + '.story.lead') + '>' + nl(b.story.lead) + '</p>' : '') + '<ol>' + b.story.steps.map(function (st, j) { return '<li><button type="button" class="step" data-go="' + esc(st.node) + '"><b' + pa(np(st.node) + '.title') + '>' + esc(N[st.node].title) + '</b><span' + pa(bp + '.story.steps[' + j + '].text') + '>' + nl(st.text) + '</span><i>zoom in →</i></button></li>'; }).join('') + '</ol></div>' :
             b.walkthrough ? '<p class="sub" style="margin-top:10px"><b>In two lines:</b> ' + sp(bp + '.walkthrough', nl(b.walkthrough)) + '</p>' : '');
        break;
      case 'terms':
        h += '<div class="termflow">' + (b.cards || []).map(function (c, j) {
          return (j ? '<span class="sep" aria-hidden="true">→</span>' : '') + '<div class="tcard"' + ca(id + '/term/' + j, c.term) + '><span class="term ' + esc(c.cls || 'car') + '"' + pa(bp + '.cards[' + j + '].term') + '>' + esc(c.term) + '</span><b class="tt"' + pa(bp + '.cards[' + j + '].title') + '>' + c.title + '</b><p' + pa(bp + '.cards[' + j + '].text') + '>' + nl(c.text) + '</p>' + (c.example ? '<p class="ex"' + pa(bp + '.cards[' + j + '].example') + '>' + nl(c.example) + '</p>' : '') + '</div>';
        }).join('') + '</div>';
        if (b.extra && b.extra.length) h += '<div class="grid2" style="margin-top:14px">' + b.extra.map(function (x, j) { return card(id + '/' + j, '<h3' + pa(bp + '.extra[' + j + '].title') + '>' + x.title + '</h3><p' + pa(bp + '.extra[' + j + '].html') + '>' + nl(x.html) + '</p>', strip(x.title)); }).join('') + '</div>';
        break;
      case 'traces':
        if (b.calls) h += renderCalls(b.calls, id + '/calls'); // a trace can be cards alone
        if (b.cards && b.cards.length) h += '<div class="grid2"' + (b.calls ? ' style="margin-top:14px"' : '') + '>' + b.cards.map(function (c, j) { return card(id + '/' + j, '<h3>' + (c.badge ? tag(c.badge) : '') + sp(bp + '.cards[' + j + '].title', c.title) + '</h3><p' + pa(bp + '.cards[' + j + '].html') + '>' + nl(c.html) + '</p>', strip(c.title)); }).join('') + '</div>';
        break;
      case 'constraints':
        h += '<div class="tblwrap"><table class="deftable"><tr><th style="width:34%">Constraint</th><th style="width:20%">Applied by</th><th>Keep, or flag</th></tr>' +
             b.rows.map(function (r, k) { return '<tr' + ca(id + '/row/' + k, strip(r.value)) + '><td' + pa(bp + '.rows[' + k + '].value') + '>' + nl(r.value) + '</td><td' + pa(bp + '.rows[' + k + '].by') + '>' + nl(r.by) + '</td><td>' + (r.badge ? tag(r.badge) : '') + sp(bp + '.rows[' + k + '].text', nl(r.text)) + '</td></tr>'; }).join('') + '</table></div>';
        break;
      case 'data':
        h += '<div class="grid2">' + b.cards.map(function (c, j) { return card(id + '/' + j, '<h3>' + (c.badge ? tag(c.badge) : '') + sp(bp + '.cards[' + j + '].title', c.title) + '</h3>' + sp(bp + '.cards[' + j + '].html', nl(c.html)), strip(c.title)); }).join('') + '</div>';
        break;
      case 'decisions':
        h += renderDecisions(b, id, bp);
        break;
      case 'risks':
        // either list can be absent: a plan with risks and no reader-visible change writes only risks
        h += '<div class="grid2">' + (b.risks && b.risks.length ? card(id + '/risks', '<h3>Risks</h3>' + list(b.risks, bp + '.risks'), 'Risks') : '') + (b.changes && b.changes.length ? card(id + '/changes', '<h3>Behaviour changes</h3>' + list(b.changes, bp + '.changes'), 'Behaviour changes') : '') + '</div>';
        break;
      case 'scope':
        h += (b.inside && b.inside.length ? '<div class="grid2">' + card(id + '/in', '<h3>Also in this plan</h3>' + list(b.inside, bp + '.inside'), 'Also in this plan') + card(id + '/out', '<h3>Not in this plan</h3>' + list(b.outside, bp + '.outside'), 'Not in this plan') + '</div>' : card(id + '/out', '<h3>Not in this plan</h3>' + list(b.outside, bp + '.outside'), 'Not in this plan'));
        break;
      case 'design':
        var dopts = b.options && b.options.length ? b.options : [{ label: b.file, srcdoc: b.srcdoc }];
        h += card(id, '<div class="dbar">' + (dopts.length > 1 ? '<div class="seg" data-seg="opt">' + dopts.map(function (o, k) { return '<button type="button" aria-pressed="' + (k === 0) + '" data-k="' + k + '"' + (b.options && b.options.length ? pa(bp + '.options[' + k + '].label') : '') + '>' + esc(o.label) + '</button>'; }).join('') + '</div>' : '<h3>' + esc(dopts[0].label || '') + '</h3>') +
             '<div class="seg" data-seg="w">' + [['390px', 'Phone'], ['820px', 'Tablet'], ['', 'Full']].map(function (w) { return '<button type="button" aria-pressed="' + (w[0] === '') + '" data-w="' + w[0] + '">' + w[1] + '</button>'; }).join('') + '</div><button type="button" class="dfull">Full size</button></div>' +
             '<div class="dwrap" data-b="' + i + '"><iframe class="design" sandbox="allow-scripts allow-forms allow-modals" title="' + esc(b.title || 'Design reference') + '" srcdoc="' + esc(dopts[0].srcdoc || '') + '"></iframe></div>', 'Design reference'); break;
      case 'reused':
        h += card(id, list(b.items, bp + '.items'), 'Reused'); break;
      case 'beforeafter':
        // two sides, each any view (a table, prose, a data model as text); or, the simple case, row by row
        if (!b.rows) { h += '<div class="ba2">' + [['before', 'Before'], ['after', 'After']].map(function (s) { return '<div class="ba-col ' + s[0] + '"><div class="ba-l">' + s[1] + '</div>' + anyView(b[s[0]] || {}, id + '/' + s[0], bp + '.' + s[0]) + '</div>'; }).join('') + '</div>'; break; }
        // a row that changes shows both sides, a row that stays the same is one quiet line
        h += '<div class="ba"><div class="ba-head" aria-hidden="true"><span></span><span>Before</span><span>After</span></div>' + b.rows.map(function (r, k) {
          var rp = bp + '.rows[' + k + ']', same = r.after == null || r.after === r.before;
          return '<div class="ba-row' + (same ? ' same' : '') + '"' + ca(id + '/row/' + k, strip(r.about)) + '><div class="ba-about"><b' + pa(rp + '.about') + '>' + nl(r.about) + '</b>' + (r.badge ? tag(r.badge) : '') + '</div>' +
                 '<div class="ba-side before"><span class="ba-l">' + (same ? 'No change' : 'Before') + '</span>' + sp(rp + '.before', nl(r.before)) + '</div>' + (same ? '' : '<div class="ba-side after"><span class="ba-l">After</span>' + sp(rp + '.after', nl(r.after)) + '</div>') + '</div>';
        }).join('') + '</div>';
        break;
      case 'custom':
        h += anyView(b.view, id, bp + '.view'); break;
      default:
        h += cards(b.cards || [], id, bp, b.wide);
    }
    return h + (fold ? '</details>' : '') + '</section>';
  }

  function cards(cs, id, cp, wide) { return '<div class="grid2' + (wide ? ' wide' : '') + '">' + cs.map(function (c, j) { return card(id + '/' + j, (c.title ? '<h3' + pa(cp + '.cards[' + j + '].title') + '>' + c.title + '</h3>' : '') + sp(cp + '.cards[' + j + '].html', nl(c.html)), strip(c.title || '')); }).join('') + '</div>'; }
  // a view outside the map (a custom block, a side of a before and after): the node views, plus ports, prose cards and text
  function anyView(v, id, vp) {
    if (v.type === 'section') return cards(v.cards || [], id, vp, v.wide);
    if (v.type === 'ports') return '<div class="grid2">' + (v['in'] ? portHtml('Input', v['in'], 'From', vp + '.in') : '') + (v.out ? portHtml('Output', v.out, 'To', vp + '.out') : '') + '</div>';
    if (v.type === 'text') return '<div class="card"><pre class="vtext"' + pa(vp + '.text') + '>' + esc(v.text) + '</pre></div>';
    // the escape hatch: markdown (rendered by the pack) and raw HTML, placed as written
    if (v.type === 'markdown' || v.type === 'html') return '<div class="card vraw' + (v.type === 'markdown' ? ' vmd' : '') + '">' + (v.raw || '') + '</div>';
    return '<div class="card">' + viewHtml(v, id, vp) + '<div class="note" hidden></div></div>';
  }

  /* ---------- calls ---------- */
  function renderCalls(text, key) {
    var lines = String(text || '').split('\n').filter(function (l) { return l.trim(); });
    var marked = lines.some(function (l) { return /^[+~*] /.test(l); });
    var h = '<div class="calls" data-key="' + esc(key) + '">';
    if (marked) h += '<div class="cl-head"><span class="k"><i style="background:var(--code-soft);color:var(--code)">+</i>new</span><span class="k"><i style="background:var(--warn-soft);color:var(--warn)">~</i>changed</span><span class="k"><i style="background:var(--ai-soft);color:var(--ai)">*</i>an agent</span><span>click the rail to strike a row</span></div>';
    else h += '<div class="cl-head"><span>one call per line · click the rail to strike a row</span></div>';
    h += '<div class="cl-rows' + (marked ? '' : ' norail') + '">';
    lines.forEach(function (line, i) {
      var mark = marked ? line.charAt(0) : ' ', rest = marked ? line.slice(2) : line;
      var depth = (rest.match(/^ */) || [''])[0].length / 2; rest = rest.trim();
      var loc = '', note = '', at = rest.indexOf(' @ '); if (at >= 0) { loc = rest.slice(at + 3); rest = rest.slice(0, at); }
      var dd = rest.indexOf(' -- '); if (dd >= 0) { note = rest.slice(dd + 4); rest = rest.slice(0, dd); }
      var cls = mark === '+' ? 'm-add' : mark === '~' ? 'm-mod' : mark === '*' ? 'm-ai' : 'm-ctx';
      var rk = key + '#' + i, struck = store.struck[rk] ? ' struck' + (sentId('s:' + rk) ? ' sent' : '') : '';
      var guides = ''; for (var d = 0; d < depth; d++) guides += '│  ';
      h += '<div class="cl-row ' + cls + struck + '" data-row="' + esc(rk) + '" data-name="' + esc(rest) + '"><span class="cl-rail" title="Strike this row">' + (mark.trim() || '') + '</span><span class="cl-tg">' + guides + '</span><span class="cl-nm">' + esc(rest) + '</span>' + (note ? '<span class="cl-note">' + esc(note) + '</span>' : '') + (loc ? '<span class="cl-loc">' + esc(loc) + '</span>' : '') + '</div>';
    });
    return h + '</div></div>';
  }

  /* ---------- decisions ---------- */
  function renderDecisions(b, id, bp) {
    var h = '';
    if (b.settled && b.settled.length) {
      h += '<details class="fold"' + (P.readonly ? ' open' : '') + '><summary><h3 class="openhead">' + tag('settled') + b.settled.length + ' decisions taken</h3><span class="sum">what each follows from, and what was considered</span></summary><div class="tblwrap"><table class="deftable"><tr><th style="width:38%">Decision</th><th style="width:26%">Follows from</th><th>Considered</th></tr>' +
           b.settled.map(function (r, k) { return '<tr' + ca(id + '/settled/' + k, strip(r.decision).slice(0, 60)) + '><td' + pa(bp + '.settled[' + k + '].decision') + '>' + nl(r.decision) + '</td><td' + pa(bp + '.settled[' + k + '].from') + '>' + nl(r.from) + '</td><td' + (nl(r.considered) ? pa(bp + '.settled[' + k + '].considered') : '') + '>' + (nl(r.considered) || '—') + '</td></tr>'; }).join('') + '</table></div></details>';
    }
    if (b.open && b.open.length) {
      h += (b.title ? '' : '<h3 class="openhead">Open decisions · ' + b.open.length + '</h3>') + '<p class="sub">Click an option to see its details. Press <b>Choose</b> to answer. The first option is the recommendation.</p>';
      b.open.forEach(function (d, n) {
        var pick = store.picks[d.id], op = bp + '.open[' + n + ']', ctx = nl(d.context || '').replace(/<b>[^<]*<\/b>(?=(?:\s|<br>)*(?:<b>|$))/g, '').trim();
        h += '<div class="dec" id="d-' + esc(d.id) + '" data-dec="' + esc(d.id) + '"' + ca('decision/' + d.id, 'Decision ' + (n + 1) + ' · ' + strip(d.title)) + '><h3>' + tag(pick != null ? 'answered' : 'open') + (n + 1) + ' · ' + sp(op + '.title', d.title) + '</h3>' + (ctx ? '<p class="ctx"' + pa(op + '.context') + '>' + ctx.replace(/(?:\s|<br>)*<b>(Why now|Known|Affected)/g, '<br><b>$1') + '</p>' : '');
        var cmp = d.options.filter(function (o) { return o.gains || o.costs; }).length > 1, undo = cmp && d.options.some(function (o) { return o.reversible; });
        if (cmp) h += '<div class="tblwrap cmp"><table class="deftable"><tr><th style="width:26%">Option</th><th>You get</th><th>You give up</th>' + (undo ? '<th style="width:14%">Undo</th>' : '') + '</tr>' + d.options.map(function (o, i) { var oo = op + '.options[' + i + ']'; return '<tr><td><b>' + nl(o.label) + '</b></td><td' + pa(oo + '.gains') + '>' + nl(o.gains || '') + '</td><td' + pa(oo + '.costs') + '>' + nl(o.costs || '') + '</td>' + (undo ? '<td' + pa(oo + '.reversible') + '>' + nl(o.reversible || '') + '</td>' : '') + '</tr>'; }).join('') + '</table></div>';
        if (d.recommend) h += '<p class="ctx rec"><b>Recommendation.</b> ' + sp(op + '.recommend', nl(d.recommend)) + '</p>';
        h += '<div class="opts">';
        d.options.forEach(function (o, i) {
          var chosen = pick === i, oo = op + '.options[' + i + ']', first = i === 0 && pick == null && !(cmp && !o.how && !o.effort);
          h += '<button type="button" class="opt" data-i="' + i + '" aria-expanded="' + first + '">' + (i === 0 ? tag('recommended') : '') + sp(oo + '.label', o.label) + (chosen ? '<span class="pick">✓ your answer</span>' : '') + '</button>' +
               '<div class="optd' + (first || chosen ? ' show' : '') + '"><dl>' + [['how', 'How'], ['gains', 'Gains'], ['costs', 'Costs'], ['effort', 'Effort / risk'], ['reversible', 'Reversible?']].filter(function (f) { return !cmp || f[0] === 'how' || f[0] === 'effort'; }).map(function (f) { return /[^\s—-]/.test(o[f[0]] || '') ? '<dt>' + f[1] + '</dt><dd' + pa(oo + '.' + f[0]) + '>' + nl(o[f[0]]) + '</dd>' : ''; }).join('') + '</dl><button type="button" class="btn choose" data-i="' + i + '">' + (chosen ? 'Chosen · undo' : 'Choose this option') + '</button></div>';
        });
        h += '<button type="button" class="opt other" data-i="other" aria-expanded="' + (pick === 'other') + '">Other…' + (pick === 'other' ? '<span class="pick">✓ your answer</span>' : '') + '</button>' +
             '<div class="optd' + (pick === 'other' ? ' show' : '') + '"><label class="oth">Your own answer<textarea rows="3" aria-label="Your own answer to decision ' + (n + 1) + '">' + esc(pick === 'other' ? store.other[d.id] : '') + '</textarea></label><button type="button" class="btn use">' + (pick === 'other' ? 'Chosen · undo' : 'Use this answer') + '</button></div>';
        h += '</div></div>';
      });
    } else if (!b.settled || !b.settled.length) {
      h += '<p class="sub">No decisions.</p>';
    }
    return h;
  }

  /* ---------- map and nodes ---------- */
  var mapBlock = null, mapPath = '', N = {}, parentOf = {}, current = null, decBlock = null, openDecs = [];
  function init() {
    try { var saved = localStorage.getItem('visual-plan:' + P.title); if (saved) store = JSON.parse(saved); } catch (e) {}
    ['picks', 'other', 'comments', 'struck', 'edits', 'sent'].forEach(function (k) { if (!store[k] || typeof store[k] !== 'object') store[k] = {}; });
    Object.keys(store.picks).forEach(function (k) { if (store.picks[k] === 'other' && !store.other[k]) delete store.picks[k]; });   // an Other answer is its text
    store.quotes = (store.quotes || []).filter(function (q) { return q && q.quote && q.id; });
    P.blocks.forEach(function (b, i) { blockIds[bid(b, i)] = i; });
    mapBlock = P.blocks.filter(function (b) { return b.kind === 'map'; })[0];
    N = mapBlock ? mapBlock.nodes : {};
    mapPath = mapBlock ? 'blocks[' + P.blocks.indexOf(mapBlock) + '].nodes' : '';
    if (mapBlock) Object.keys(N).forEach(function (id) {
      var n = N[id];
      Object.keys(n.children || {}).forEach(function (k) { parentOf[n.children[k]] = id; });
      if (n.view && n.view.type === 'diagram') {
        ((n.view.svg || '').match(/data-go="([^"]+)"/g) || []).forEach(function (m) { parentOf[m.slice(9, -1)] = id; });
        (n.view.boxes || []).forEach(function (b) { if (b.node) parentOf[b.node] = id; });
      }
    });
    decBlock = P.blocks.filter(function (b) { return b.kind === 'decisions'; })[0];
    openDecs = decBlock && decBlock.open ? decBlock.open : [];
    orderPlan();
    loadBase();
  }

  function np(id) { return pk(mapPath, id); }
  function partsHtml(view, vp) {
    var h = '<div class="flow">';
    view.parts.forEach(function (p, i) {
      if (i) h += '<span class="sep" aria-hidden="true">→</span>';
      h += '<button type="button" class="node ' + esc(p[0]) + '" data-n="' + esc(p[1]) + '" aria-pressed="false"><b' + pa(vp + '.parts[' + i + '][1]') + '>' + esc(p[1]) + '</b><small' + (p[2] ? pa(vp + '.parts[' + i + '][2]') : '') + '>' + esc(p[2] || '') + '</small></button>';
    });
    return h + '</div>';
  }
  function machineHtml(view, vp) {
    var h = '<div class="machine">';
    (view.grid || [view.states.map(function (s) { return s[0]; })]).forEach(function (row) {
      h += '<div class="mgrid" style="grid-template-columns:repeat(' + row.length + ',minmax(0,1fr))">';
      row.forEach(function (sid) { var st = view.states.filter(function (s) { return s[0] === sid; })[0], si = view.states.indexOf(st); h += st ? '<button type="button" class="mstate" data-n="' + esc(sid) + '"><b' + pa(vp + '.states[' + si + '][0]') + '>' + esc(sid) + '</b>' + sp(vp + '.states[' + si + '][1]', esc(st[1])) + '</button>' : '<span></span>'; });
      h += '</div>';
    });
    h += '<ul class="marrows">' + (view.arrows || []).map(function (a, ai) { return '<li data-from="' + esc(a[0]) + '">' + sp(vp + '.arrows[' + ai + '][0]', esc(a[0])) + ' → ' + sp(vp + '.arrows[' + ai + '][1]', esc(a[1])) + (a[2] ? ' : ' + sp(vp + '.arrows[' + ai + '][2]', esc(a[2])) : '') + '</li>'; }).join('') + '</ul></div>';
    return h;
  }
  function tableHtml(view, vp) {
    return '<div class="tblwrap"><table class="deftable"><tr>' + view.columns.map(function (c, ci) { return '<th' + pa(vp + '.columns[' + ci + ']') + '>' + c + '</th>'; }).join('') + '</tr>' + view.rows.map(function (r, ri) { return '<tr>' + r.map(function (c, ci) { return '<td' + pa(vp + '.rows[' + ri + '][' + ci + ']') + '>' + nl(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
  }
  function fitTitle(title, w, h) {
    var words = String(title).replace(/ ([·:—-])(?= |$)/g, '\u00a0$1').split(/ +/), best = { lines: [title], size: Math.min(w * 0.88 / (title.length * 0.6), h * 0.46) };
    for (var k = 1; k < words.length; k++) {
      var a = words.slice(0, k).join(' '), c = words.slice(k).join(' '), size = Math.min(w * 0.88 / (Math.max(a.length, c.length) * 0.6), h * 0.34);
      if (size > best.size) best = { lines: [a, c], size: size };
    }
    best.size = Math.min(best.size, 36); return best;
  }
  function boxSvg(b, node, vp, k) {
    var cls = b.cls || (node && node.cls) || 'code', title = b.title || (node ? node.title : b.part) || '', sub = b.sub != null ? b.sub : (node && node.sub) || '';
    var subs = String(sub).split('\n').filter(Boolean), w = b.w || 150, h = b.h || (subs.length > 1 ? 96 : 72);
    var titleY = subs.length ? b.y + Math.max(24, (h - 15 * subs.length - 4) / 2 + 8) : b.y + h / 2 + 5;
    var bq = vp + '.boxes[' + k + ']', tq = pa(title ? (b.title ? bq + '.title' : node ? np(b.node) + '.title' : bq + '.part') : ''), sq = pa(b.sub != null ? bq + '.sub' : node && node.sub ? np(b.node) + '.sub' : '');
    var attr = b.node ? ' data-go="' + esc(b.node) + '"' : ' data-n="' + esc(b.part) + '"';
    var g = '<g class="nd"' + attr + ' tabindex="0" role="button" aria-label="' + esc(b.node ? 'Open: ' + title : title) + '">';
    g += '<rect class="' + esc(cls) + '" x="' + b.x + '" y="' + b.y + '" width="' + w + '" height="' + h + '" rx="12"' + (b.dashed ? ' stroke-dasharray="6 4"' : '') + '/>';
    g += '<text x="' + (b.x + w / 2) + '" y="' + titleY + '" text-anchor="middle" class="t"' + tq + ' font-weight="700" font-size="15">' + esc(title) + '</text>';
    subs.forEach(function (line, i) { g += '<text x="' + (b.x + w / 2) + '" y="' + (titleY + 19 + i * 15) + '" text-anchor="middle" class="m"' + (subs.length === 1 ? sq : '') + ' font-size="12">' + esc(line) + '</text>'; });
    var ft = fitTitle(title, w, h), fy = b.y + h / 2 + ft.size * 0.35 - (ft.lines.length - 1) * ft.size * 0.55;
    g += '<text class="tf"' + (ft.lines.length === 1 ? tq : '') + ' text-anchor="middle" font-weight="700" font-size="' + ft.size.toFixed(1) + '">' + ft.lines.map(function (l, k) { return '<tspan x="' + (b.x + w / 2) + '" y="' + (fy + k * ft.size * 1.1).toFixed(1) + '">' + esc(l) + '</tspan>'; }).join('') + '</text>';
    if (b.node) g += '<text x="' + (b.x + w - 8) + '" y="' + (b.y + 14) + '" text-anchor="end" class="zoom">+</text>';
    return g + '</g>';
  }
  var markerSeq = 0;
  function diagramSvg(view, vp) {
    var mid = 'ah-' + (++markerSeq);
    if (!view.boxes) return String(view.svg).replace(/id="ah"/g, 'id="' + mid + '"').replace(/url\(#ah\)/g, 'url(#' + mid + ')');
    var inner = String(view.svg || '').replace(/url\(#ah\)/g, 'url(#' + mid + ')') + view.boxes.map(function (b, k) { return boxSvg(b, b.node ? N[b.node] : null, vp, k); }).join('');
    return '<svg viewBox="' + esc(view.viewBox || '0 0 1000 400') + '" role="img" aria-label="' + esc(view.label || 'diagram') + '"><defs><marker id="' + mid + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="arrowhead"/></marker></defs>' + inner + '</svg>';
  }
  function viewHtml(view, key, vp) {
    if (!view) return '';
    if (view.type === 'diagram') return '<button type="button" class="fitbtn" aria-pressed="false">Enlarge</button><div class="diag" data-scroll="scroll sideways →">' + diagramSvg(view, vp) + '</div>';
    if (view.type === 'parts') return partsHtml(view, vp);
    if (view.type === 'calls') return renderCalls(view.text, key);
    if (view.type === 'machine') return machineHtml(view, vp);
    if (view.type === 'table') return tableHtml(view, vp);
    return '';
  }
  function portHtml(label, p, dirWord, pp) {
    return '<div class="port"><h4>' + label + '</h4><ul>' + p.items.map(function (i, n) { return '<li' + pa(pp + '.items[' + n + ']') + '>' + nl(i) + '</li>'; }).join('') + '</ul><div class="meta"><b>' + dirWord + '</b> ' + sp(p.from ? pp + '.from' : p.to ? pp + '.to' : '', nl(p.from || p.to)) + '</div>' + (p.how ? '<div class="meta"><b>How</b> ' + sp(pp + '.how', nl(p.how)) + '</div>' : '') + '</div>';
  }
  function siblings(id) { var p = parentOf[id]; return Object.keys(N).filter(function (k) { return parentOf[k] === p && k !== mapBlock.root; }); }

  function renderDetail(id) {
    if (editing) finishEdit(true);
    current = id;
    var c = N[id], nid = np(id), detail = document.getElementById('detail'), h = '';
    h += '<div class="dt-head"><div><div class="badges">' + (c.badges || []).map(function (b, j) { return '<span class="bdg ' + esc(b[0]) + '">' + (b[1] ? '<b' + pa(nid + '.badges[' + j + '][1]') + '>' + esc(b[1]) + '</b>' : '') + sp(nid + '.badges[' + j + '][2]', esc(b[2])) + '</span>'; }).join('') + '</div>';
    h += '<h2' + pa(nid + '.title') + '>' + esc(c.title) + '</h2></div><div class="dt-actions"><button class="btn" type="button" data-back>← Back</button></div></div>';
    if (c.one) h += '<p class="one"' + pa(nid + '.one') + '>' + nl(c.one) + '</p>';
    var hasPorts = c['in'] || c.out;
    h += '<div class="io' + (hasPorts ? '' : ' noports') + '">' + (c['in'] ? portHtml('Input', c['in'], 'From', nid + '.in') : '') +
         '<div class="inside"><div class="cap">Inside · click a part to read about it</div>' + viewHtml(c.view, 'node/' + id, nid + '.view') + '<div class="note" id="note" hidden></div></div>' +
         (c.out ? portHtml('Output', c.out, 'To', nid + '.out') : '') + '</div>';
    if (c.example) h += '<div class="cols"><div><div class="lbl"' + (c.exampleLabel ? pa(nid + '.exampleLabel') : '') + '>' + esc(c.exampleLabel || 'Example') + '</div><div class="box"><pre' + pa(nid + '.example') + '>' + esc(c.example) + '</pre></div></div></div>';
    var sib = siblings(id), i = sib.indexOf(id);
    if (sib.length > 1) { var prev = sib[(i - 1 + sib.length) % sib.length], next = sib[(i + 1) % sib.length]; h += '<div class="nav"><button type="button" class="btn" data-go="' + esc(prev) + '">← ' + sp(np(prev) + '.title', esc(N[prev].title)) + '</button><button type="button" class="btn" data-go="' + esc(next) + '">' + sp(np(next) + '.title', esc(N[next].title)) + ' →</button></div>'; }
    detail.innerHTML = h; detail.setAttribute('data-c', 'node/' + id); detail.setAttribute('data-label', strip(c.title) || 'node/' + id);
    var note = detail.querySelector('#note');
    function show(name) {
      detail.querySelectorAll('[data-n]').forEach(function (b) { var on = b.getAttribute('data-n') === name; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', on); });
      detail.querySelectorAll('.marrows li').forEach(function (li) { li.classList.toggle('on', li.getAttribute('data-from') === name); });
      var text = (c.notes || {})[name];
      if (text == null) { note.hidden = true; return; }
      var child = (c.children || {})[name];
      if (editing && note.contains(editing.el)) finishEdit(true);
      note.hidden = false;
      note.innerHTML = '<b>' + esc(name) + '.</b> ' + sp(pk(nid + '.notes', name), nl(text)) + (child && N[child] ? '<div><button type="button" class="btn go" data-go="' + esc(child) + '">Open: ' + sp(np(child) + '.title', esc(N[child].title)) + ' →</button></div>' : '');
      bindGo(note); decorate(note);
    }
    var first = detail.querySelector('[data-n]');
    if (first) show(first.getAttribute('data-n'));
    detail.querySelectorAll('[data-n]').forEach(function (b) { b.onclick = function () { show(b.getAttribute('data-n')); }; });
    detail.querySelector('[data-back]').onclick = function () { var p = parentOf[id]; if (p && p !== mapBlock.root) openDirect(p); else goHome(); };
    bindGo(detail); bindCalls(detail); decorate(detail);
  }
  function bindGo(root) { root.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); openDirect(b.getAttribute('data-go')); }; }); }
  function crumbs(id) {
    var c = document.getElementById('crumbs'); if (!c) return;
    var chain = []; var cur = id; while (cur && cur !== mapBlock.root) { chain.unshift(cur); cur = parentOf[cur]; }
    var h = '<button type="button" data-home' + (N[mapBlock.root].title ? pa(np(mapBlock.root) + '.title') : '') + '>' + esc(N[mapBlock.root].title || 'Overview') + '</button>';
    chain.forEach(function (k, i) { h += '<span>›</span>' + (i === chain.length - 1 ? '<span' + pa(np(k) + '.title') + '>' + esc(N[k].title) + '</span>' : '<button type="button" data-go="' + esc(k) + '"' + pa(np(k) + '.title') + '>' + esc(N[k].title) + '</button>'); });
    if (editing && c.contains(editing.el)) finishEdit(true);
    c.innerHTML = h; c.querySelector('[data-home]').onclick = goHome; bindGo(c); decorate(c);
  }
  function markStep(id) {
    var top = id; while (top && parentOf[top] && parentOf[top] !== mapBlock.root) top = parentOf[top];
    document.querySelectorAll('.step').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-go') === top); });
  }
  function bindStory() {
    document.querySelectorAll('.step').forEach(function (b) {
      var box = function () { return document.querySelector('#overview [data-go="' + b.getAttribute('data-go') + '"]'); };
      b.onmouseenter = b.onfocus = function () { var g = box(); if (g) g.classList.add('on'); };
      b.onmouseleave = b.onblur = function () { var g = box(); if (g) g.classList.remove('on'); };
    });
    document.querySelectorAll('#overview [data-go]').forEach(function (g) {
      g.onmouseenter = function () { markStep(g.getAttribute('data-go')); };
      g.onmouseleave = function () { markStep(current); };
    });
  }
  function openDirect(id) {
    if (!N[id]) return;
    markStep(id);
    var ov = document.getElementById('overview'), dt = document.getElementById('detail');
    ov.hidden = true; dt.hidden = false; renderDetail(id); dt.classList.remove('fade'); void dt.offsetWidth; dt.classList.add('fade');
    crumbs(id); if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    var c = document.getElementById('crumbs'); if (c) { if (c.closest('details')) c.closest('details').open = true; c.scrollIntoView({ block: 'start' }); }
  }
  function goHome() {
    if (editing) finishEdit(true);
    var ov = document.getElementById('overview'), dt = document.getElementById('detail');
    dt.hidden = true; ov.hidden = false; current = null; markStep(null); crumbs(null); history.replaceState(null, '', location.pathname + location.search);
  }
  function renderMap() {
    if (!mapBlock) return;
    var root = N[mapBlock.root];
    var ov = document.querySelector('#overview .ov'); ov.innerHTML = root.view && root.view.type === 'diagram' ? diagramSvg(root.view, np(mapBlock.root) + '.view') : '';
    ov.querySelectorAll('[data-go]').forEach(function (g) { g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.onclick = function () { openDirect(g.getAttribute('data-go')); }; g.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDirect(g.getAttribute('data-go')); } }; });
    crumbs(null);
  }

  /* ---------- comments, strikes, picks ---------- */
  function bindCalls(root) {
    root.querySelectorAll('.cl-rail').forEach(function (r) {
      r.onclick = function () { var row = r.parentElement, k = row.getAttribute('data-row'); store.struck[k] = store.struck[k] ? '' : row.getAttribute('data-name'); if (!store.struck[k]) delete store.sent['s:' + k]; row.classList.toggle('struck', !!store.struck[k]); save(); if (store.struck[k]) autoOpen(); refresh(); };
      // a struck row is a mark: its name opens the entry in the review pane
      r.parentElement.querySelector('.cl-nm').onclick = function () { var row = r.parentElement; if (row.classList.contains('struck')) showEntry('s:' + row.getAttribute('data-row')); };
    });
  }
  function bindDecisions(root) {
    root.querySelectorAll('.dec').forEach(function (dec) {
      var id = dec.getAttribute('data-dec');
      dec.querySelectorAll('.opt').forEach(function (b) {
        b.onclick = function () {
          var open = b.getAttribute('aria-expanded') === 'true';
          dec.querySelectorAll('.opt').forEach(function (o) { o.setAttribute('aria-expanded', 'false'); o.nextElementSibling.classList.remove('show'); });
          if (!open) { b.setAttribute('aria-expanded', 'true'); b.nextElementSibling.classList.add('show'); }
        };
      });
      // v is an option index, 'other' or null; one place paints every sign of it
      function paintPick() {
        var v = store.picks[id], t = dec.querySelector('h3 .tag'), st = v == null ? 'open' : 'answered';
        dec.querySelectorAll('.opt').forEach(function (o) { var p = o.querySelector('.pick'); if (p) p.remove(); if (String(v) === o.getAttribute('data-i')) o.insertAdjacentHTML('beforeend', '<span class="pick">✓ your answer</span>'); });
        dec.querySelectorAll('.choose').forEach(function (x) { x.textContent = String(v) === x.getAttribute('data-i') ? 'Chosen · undo' : 'Choose this option'; });
        use.textContent = v === 'other' ? 'Chosen · undo' : 'Use this answer';
        if (t) { t.className = 'tag ' + st; t.textContent = st; }
        refresh();
      }
      dec.querySelectorAll('.choose').forEach(function (c) {
        c.onclick = function () {
          var i = +c.getAttribute('data-i');
          if (store.picks[id] === i) delete store.picks[id]; else store.picks[id] = i;
          delete store.other[id]; ta.value = '';   // a listed option replaces an Other answer
          save(); paintPick();
        };
      });
      // the reader's own answer: leaving the field, or the button, picks it; no text is no answer
      var ta = dec.querySelector('.oth textarea'), use = dec.querySelector('.use'), was = null;
      function takeOther() {
        var v = ta.value.trim();
        if (v) { store.picks[id] = 'other'; store.other[id] = v; } else { delete store.other[id]; if (store.picks[id] === 'other') delete store.picks[id]; }
        save(); paintPick();
      }
      ta.onblur = takeOther;
      use.onpointerdown = function () { was = store.picks[id] === 'other'; };   // the press leaves the field first: it must not undo what it just picked
      use.onclick = function () {
        var undo = was != null ? was : store.picks[id] === 'other'; was = null;
        if (undo) { delete store.picks[id]; delete store.other[id]; ta.value = ''; save(); paintPick(); } else { takeOther(); if (!ta.value.trim()) ta.focus(); }
      };
    });
  }

  // Each cell takes its column name from the header row of its table, so a phone can stack the cells.
  function labelTables() {
    document.querySelectorAll('.deftable:not([data-lb])').forEach(function (t) {
      t.setAttribute('data-lb', '');
      var rows = t.querySelectorAll('tr'), heads = rows.length ? rows[0].querySelectorAll('th') : [];
      if (!heads.length) return;
      t.classList.add('stack');
      for (var r = 1; r < rows.length; r++) rows[r].querySelectorAll('td').forEach(function (td, k) { var l = heads[k] ? heads[k].textContent.trim() : ''; if (l) td.setAttribute('data-l', l); });
    });
  }
  /* ---------- the review: each thing the reader says stays at its place ---------- */
  // A reader says four kinds of thing: a pick (a decision), a comment (on a part, or on selected words), an edit
  // (select words, then type) and a struck call row. Each has one mark at its place, one entry in the review pane
  // and one line in the response. A field is an element with data-p; its marks are painted from its pristine HTML.
  var SVGNS = 'http://www.w3.org/2000/svg', editing = null, sheetSnap = [], ORDER = {}, VALS = {}, blockIds = {};
  var pristine = new WeakMap(), firstHtml = new Map(), firstText = new Map();
  var WORD = (function () { try { return new RegExp('[\\p{L}\\p{N}\\p{M}_]', 'u'); } catch (e) { return /[A-Za-z0-9_À-ɏͰ-ԯ֐-ۿ]/; } })();
  var BLOCKEL = /^(P|DIV|UL|OL|LI|TABLE|TBODY|TR|TD|TH|DL|DT|DD|PRE|H[1-6]|BLOCKQUOTE|SECTION|DETAILS|SUMMARY|FIGURE|HR|BR)$/;
  // a part name or a state id is the key of a note, not text: it is never editable
  var KEYPATH = /\.view\.(?:parts\[\d+\]\[1\]|states\[\d+\]\[0\]|arrows\[\d+\]\[[01]\]|boxes\[\d+\]\.part)$/;
  function newId() { return 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function elOf(n) { return n && (n.nodeType === 1 ? n : n.parentElement); }
  function wide() { return window.matchMedia('(min-width: 1100px)').matches; }
  function calm() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function coarse() { return window.matchMedia('(max-width: 640px), (pointer: coarse)').matches; }   // a finger: as the CSS
  // the part of the window the reader sees: the visual viewport (above an on-screen keyboard), and above the bar
  function seen() {
    var vv = window.visualViewport, top = vv ? vv.offsetTop : 0, bot = vv ? vv.offsetTop + vv.height : window.innerHeight, b = document.getElementById('bar'), r = b ? b.getBoundingClientRect() : null;
    if (r && r.height && r.top > top && r.top < bot) bot = r.top;
    return { top: top, bot: bot };
  }
  // A field the reader types in stays in sight: the caret of a field taller than the room, else the whole field (or the
  // box around it). The page scrolls, or the pane when the field is in it.
  function keepInView(e) {
    if (!e || !e.isConnected) return;
    var v = seen(), pad = 12, r = e.getBoundingClientRect(), s = window.getSelection(), rs, dy = 0, sc;
    if (r.height > v.bot - v.top - 2 * pad && s && s.rangeCount && e.contains(s.focusNode)) { rs = s.getRangeAt(0).getClientRects(); if (rs.length) r = rs[rs.length - 1]; }
    if (r.bottom > v.bot - pad) dy = r.bottom - v.bot + pad;
    if (r.top - dy < v.top + pad) dy = r.top - v.top - pad;
    if (Math.abs(dy) < 1) return;
    sc = e.closest('.rv-body');
    if (sc) sc.scrollTop += dy; else window.scrollBy(0, dy);
  }
  function byAttr(sel, attr, v) { return [].filter.call(document.querySelectorAll(sel), function (e) { return e.getAttribute(attr) === v; }); }
  function byPath(p) { return byAttr('.wrap [data-p]', 'data-p', p); }
  function quoteById(id) { return store.quotes.filter(function (q) { return q.id === id; })[0]; }

  // Page order: each plan field gets its place in the data; the top level, a block and a node list their keys in the order the page shows them.
  var TOP = ['title', 'status', 'request', 'opening', 'done', 'examplesNote', 'examples', 'blocks'], BLOCKFIRST = ['title', 'summary', 'sub', 'label'], NODEFIRST = ['badges', 'title', 'one', 'in', 'view', 'notes', 'out', 'exampleLabel', 'example'];
  function orderPlan() {
    var seq = 0;
    (function walk(v, path) {
      ORDER[path] = seq++;
      if (typeof v === 'string') { VALS[path] = v; return; }
      if (Array.isArray(v)) { v.forEach(function (x, i) { walk(x, path + '[' + i + ']'); }); return; }
      if (!v || typeof v !== 'object') return;
      var nid = nodeOfPath(path), first = !path ? TOP : /^blocks\[\d+\]$/.test(path) ? BLOCKFIRST : nid != null && path === np(nid) ? NODEFIRST : [];
      first.filter(function (k) { return k in v; }).concat(Object.keys(v).filter(function (k) { return first.indexOf(k) < 0; })).forEach(function (k) { walk(v[k], pk(path, k)); });
    })(P, '');
  }
  // the node a path is in: blocks[1].nodes.api.one → api, blocks[1].nodes["send-loop"].title → send-loop
  function nodeOfPath(p) {
    if (!mapPath || !p || p.indexOf(mapPath) !== 0) return null;
    var m = /^\.([A-Za-z_$][\w$]*)/.exec(p.slice(mapPath.length)) || /^\["((?:[^"\\]|\\.)*)"\]/.exec(p.slice(mapPath.length));
    return m ? m[1].replace(/\\(.)/g, '$1') : null;
  }
  function notePart(p) {
    var id = nodeOfPath(p); if (id == null) return null;
    var m = /^\.notes(?:\.([A-Za-z_$][\w$]*)|\["((?:[^"\\]|\\.)*)"\])/.exec(p.slice(np(id).length));
    return m ? (m[1] || m[2].replace(/\\(.)/g, '$1')) : null;
  }
  // the plan path of a comment key or a struck row key, for the page order
  function keyPath(k) {
    var m = /^node\/(.+)$/.exec(k); if (m) return N[m[1]] ? np(m[1]) : '';
    m = /^decision\/(.+)$/.exec(k);
    if (m) { for (var n = 0; n < openDecs.length; n++) if (openDecs[n].id === m[1]) return 'blocks[' + P.blocks.indexOf(decBlock) + '].open[' + n + ']'; return ''; }
    var parts = k.split('/'), bi = blockIds[parts[0]]; if (bi == null) return '';
    var bp = 'blocks[' + bi + ']', ix = { term: 'cards', row: 'rows', settled: 'settled' }, named = { calls: 'calls', risks: 'risks', changes: 'changes', 'in': 'inside', out: 'outside' };
    if (parts.length < 2) return bp;
    if (ix[parts[1]]) return bp + '.' + ix[parts[1]] + '[' + parts[2] + ']';
    if (named[parts[1]]) return bp + '.' + named[parts[1]];
    if (/^\d+$/.test(parts[1])) return ['.cards[', '.view.cards[', '.extra['].map(function (f) { return bp + f + parts[1] + ']'; }).filter(function (q) { return ORDER[q] != null; })[0] || bp;
    return bp;
  }
  function labelOf(k) {
    var b = byAttr('[data-c]', 'data-c', k)[0]; if (b) return b.getAttribute('data-label');
    var m = /^node\/(.+)$/.exec(k); if (m && N[m[1]]) return strip(N[m[1]].title);
    var bi = blockIds[k.split('/')[0]], bl = bi != null ? P.blocks[bi] : null;
    return bl ? strip(bl.title || KIND_TITLES[bl.kind] || k) : k;
  }

  // The text of an element as the reader sees it: whitespace collapsed, a line break or a block edge is one space, and
  // the struck words of an edit left out. Each character keeps its place in the DOM, so a range maps both ways.
  function skipText(e) { return e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.tagName === 'TEXTAREA' || e.classList.contains('rl-del') || (e.tagName === 'DEL' && e.classList.contains('rl')); }
  function textModel(root) {
    var t = '', map = [];
    function push(c, n, o) { if (c === ' ' && (!t || t.charAt(t.length - 1) === ' ')) return; t += c; map.push([n, o]); }
    (function walk(node) {
      for (var c = node.firstChild, k = 0; c; c = c.nextSibling, k++) {
        if (c.nodeType === 3) { for (var i = 0; i < c.data.length; i++) push(/\s/.test(c.data.charAt(i)) ? ' ' : c.data.charAt(i), c, i); }
        else if (c.nodeType === 1 && !skipText(c)) { var blk = BLOCKEL.test(c.tagName); if (blk) push(' ', node, k); walk(c); if (blk) push(' ', node, k + 1); }
      }
    })(root);
    if (t.charAt(t.length - 1) === ' ') { t = t.slice(0, -1); map.pop(); }
    return { text: t, map: map };
  }
  // the first character of the model at or after a DOM point
  function idxAt(m, node, off) {
    var r = document.createRange(), lo = 0, hi = m.map.length; r.setStart(node, off);
    while (lo < hi) { var mid = (lo + hi) >> 1; if (r.comparePoint(m.map[mid][0], m.map[mid][1]) < 0) lo = mid + 1; else hi = mid; }
    return lo;
  }
  function rangeOf(m, i, j) { var r = document.createRange(), a = m.map[i], b = m.map[j - 1]; r.setStart(a[0], a[1]); r.setEnd(b[0], b[0].nodeType === 3 ? b[1] + 1 : b[1]); return r; }
  function occAt(t, q, occ) { var k = -1; for (var n = 0; n <= occ; n++) { k = t.indexOf(q, k + 1); if (k < 0) return -1; } return k; }
  function occOf(t, q, at) { var n = 0, k = -1; while ((k = t.indexOf(q, k + 1)) >= 0 && k < at) n++; return n; }
  // a word is letters, digits and _, with an apostrophe or a hyphen inside it
  function inWord(t, k) { var c = t.charAt(k); return !!c && (WORD.test(c) || (/['’\-‐‑]/.test(c) && WORD.test(t.charAt(k - 1)) && WORD.test(t.charAt(k + 1)))); }
  function snap(t, i, j) {
    while (i < j && t.charAt(i) === ' ') i++;
    while (j > i && t.charAt(j - 1) === ' ') j--;
    while (i > 0 && inWord(t, i - 1) && inWord(t, i)) i--;
    while (j < t.length && inWord(t, j - 1) && inWord(t, j)) j++;
    return [i, j];
  }
  function editable(f) { return !!f && !f.closest('button, a, summary, svg, nav, .bar, .sheet, .review') && !KEYPATH.test(f.getAttribute('data-p')); }

  // The comment keeps the selected words and the part of the page they are in (the label of the nearest part that has one).
  function whereOf(node) {
    for (var e = node && node.nodeType === 1 ? node : node && node.parentElement; e && e !== document.body; e = e.parentElement) {
      if (e.hasAttribute('data-label')) return e.getAttribute('data-label');
      if (e.classList.contains('block')) { var h2 = e.querySelector('h2'); if (h2) return h2.textContent.replace(/\s+/g, ' ').trim(); }
    }
    return 'The opening';
  }
  // The selection snaps out to whole words and stays in the field it starts in; the page shows the snapped selection.
  function pickSelection() {
    var s = window.getSelection(); if (!s || s.isCollapsed || !s.rangeCount) return null;
    var r = s.getRangeAt(0), ae = elOf(r.commonAncestorContainer);
    if (!ae || !ae.closest('.wrap') || ae.closest('textarea, [contenteditable]')) return null;
    var sn = elOf(r.startContainer.nodeType === 1 && r.startContainer.childNodes[r.startOffset] || r.startContainer), field = sn && sn.closest('[data-p]');
    var m = textModel(field || ae), i = idxAt(m, r.startContainer, r.startOffset), j = field && !field.contains(r.endContainer) ? m.text.length : idxAt(m, r.endContainer, r.endOffset);
    var ij = snap(m.text, i, j); i = ij[0]; j = ij[1];
    if (j <= i) return null;
    var nr = rangeOf(m, i, j);
    if (nr.compareBoundaryPoints(Range.START_TO_START, r) || nr.compareBoundaryPoints(Range.END_TO_END, r)) s.setBaseAndExtent(nr.startContainer, nr.startOffset, nr.endContainer, nr.endOffset);
    var quote = m.text.slice(i, j), path = field ? field.getAttribute('data-p') : '';
    if (!path && quote.length > 240) quote = (quote.slice(0, 240).replace(/\s*\S*$/, '') || quote.slice(0, 240)) + '…';   // cut between words
    var rects = nr.getClientRects();
    return { quote: quote, where: whereOf(nr.startContainer), path: path, occ: path ? occOf(m.text, quote, i) : 0, field: field, editable: editable(field), model: m, i: i, j: j, rect: rects.length ? rects[rects.length - 1] : nr.getBoundingClientRect(), sx: window.scrollX, sy: window.scrollY };
  }

  /* marks: the pristine HTML of each field, an edit's redline, a comment's highlight */
  function capture(e) { var p = e.getAttribute('data-p'), h = e.innerHTML; pristine.set(e, h); if (!firstHtml.has(p)) firstHtml.set(p, h); }
  // the field as the plan has it now, also when the page does not show it
  function fieldText(p) { var t = pristineText(p), d; if (t == null && VALS[p] != null) { d = document.createElement('div'); d.innerHTML = nl(VALS[p]); t = textModel(d).text; } return t; }
  // an edit is stale when the agent changed its field: the redline no longer says what the page says
  function stale(p) { var ed = store.edits[p], t = ed ? fieldText(p) : null; return t != null && t !== ed.was; }
  function pristineText(p) {
    if (!firstText.has(p)) { if (!firstHtml.has(p)) return null; var d = document.createElement('div'); d.innerHTML = firstHtml.get(p); firstText.set(p, textModel(d).text); }
    return firstText.get(p);
  }
  function diffWords(a, b) {
    var n = a.length, m = b.length, ops = [], L = [], i, j;
    if (n * m > 250000) return a.map(function (w) { return ['-', w]; }).concat(b.map(function (w) { return ['+', w]; }));
    for (i = 0; i <= n; i++) { L.push([]); for (j = 0; j <= m; j++) L[i].push(0); }
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    for (i = 0, j = 0; i < n && j < m;) { if (a[i] === b[j]) { ops.push(['=', a[i]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) ops.push(['-', a[i++]]); else ops.push(['+', b[j++]]); }
    while (i < n) ops.push(['-', a[i++]]);
    while (j < m) ops.push(['+', b[j++]]);
    return ops;
  }
  // was → now, word by word: removed words in <del class="rl">, added words in <ins class="rl"> (tspans inside an SVG).
  // With ctx (the pane), a long run of unchanged words keeps ctx words on each side of a change.
  function redline(was, now, svg, ctx) {
    var tg = svg ? ['<tspan class="rl rl-del">', '</tspan>', '<tspan class="rl rl-ins">', '</tspan>'] : ['<del class="rl">', '</del>', '<ins class="rl">', '</ins>'];
    var segs = [], dels = [], ins = [];
    function flush() { if (dels.length || ins.length) segs.push(['~', dels, ins]); dels = []; ins = []; }
    diffWords(was ? was.split(' ') : [], now ? now.split(' ') : []).forEach(function (o) {
      if (o[0] === '-') dels.push(o[1]); else if (o[0] === '+') ins.push(o[1]); else { flush(); var s = segs[segs.length - 1]; if (s && s[0] === '=') s[1].push(o[1]); else segs.push(['=', [o[1]]]); }
    });
    flush();
    return segs.map(function (s, n) {
      if (s[0] === '~') return [s[1].length ? tg[0] + esc(s[1].join(' ')) + tg[1] : '', s[2].length ? tg[2] + esc(s[2].join(' ')) + tg[3] : ''].filter(Boolean).join(' ');
      var w = s[1];
      if (ctx && w.length > 2 * ctx + 1) w = n === 0 ? ['…'].concat(w.slice(-ctx)) : n === segs.length - 1 ? w.slice(0, ctx).concat('…') : w.slice(0, ctx).concat('…', w.slice(-ctx));
      return esc(w.join(' '));
    }).join(' ');
  }
  function highlight(e, q) {
    var m = textModel(e), k = occAt(m.text, q.quote, q.occ || 0), runs = [], last = null;
    if (k < 0) return false;
    for (var n = k; n < k + q.quote.length; n++) { var c = m.map[n]; if (c[0].nodeType !== 3) continue; if (last && last[0] === c[0]) last[2] = c[1] + 1; else runs.push(last = [c[0], c[1], c[1] + 1]); }
    runs.forEach(function (x) {
      var r = document.createRange(), mk = x[0].parentNode.namespaceURI === SVGNS ? document.createElementNS(SVGNS, 'tspan') : document.createElement('mark');
      r.setStart(x[0], x[1]); r.setEnd(x[0], x[2]);
      mk.setAttribute('class', 'qm' + (sentId('q:' + q.id) ? ' sent' : '')); mk.setAttribute('data-q', q.id);
      r.surroundContents(mk);
    });
    return true;
  }
  // paint one field from its pristine HTML and the store: the redline of its edit, then the highlights of its comments
  function paint(e) {
    if (!pristine.has(e)) capture(e);
    var p = e.getAttribute('data-p'), ed = stale(p) ? null : store.edits[p], svg = e.namespaceURI === SVGNS, t = e;
    e.innerHTML = pristine.get(e);
    if (ed) {
      // an SVG text keeps its positioned tspan: the redline goes inside it
      while (svg && t.children.length === 1 && ![].some.call(t.childNodes, function (c) { return c.nodeType === 3 && /\S/.test(c.data); })) t = t.children[0];
      t.innerHTML = redline(ed.was, ed.now, svg);
    }
    e.classList.toggle('edited', !!ed); e.classList.toggle('sent', !!ed && sentId('e:' + p));
    if (e.getAttribute('class') === '') e.removeAttribute('class');
    store.quotes.forEach(function (q) { if (q.path === p) highlight(e, q); });
  }
  function paintPath(p) { byPath(p).forEach(paint); }
  // after each render: keep the pristine HTML of each new field, and paint the fields that have an edit or a comment
  function decorate(root) {
    var marked = {}, all = [].slice.call(root.querySelectorAll('[data-p]'));
    if (root.nodeType === 1 && root.hasAttribute('data-p')) all.unshift(root);
    store.quotes.forEach(function (q) { if (q.path) marked[q.path] = 1; });
    all.forEach(function (e) { if (!pristine.has(e)) capture(e); var p = e.getAttribute('data-p'); if (store.edits[p] || marked[p]) paint(e); });
    markChanges(root);
  }
  function quoteFound(q) { var ed = stale(q.path) ? null : store.edits[q.path], t = ed ? ed.now : pristineText(q.path); return t == null || occAt(t, q.quote, q.occ || 0) >= 0; }

  /* edits: select, then type */
  // An edit starts from a selection inside one editable field: the Edit button, or a key typed over the selection.
  // The field shows its plain current text while the reader types; Enter or a click elsewhere commits, Escape cancels.
  function startEdit(c, key) {
    if (editing) finishEdit(true);
    var e = c.field, tn;
    if (!pristine.has(e)) capture(e);
    document.getElementById('qbar').hidden = true;
    editing = { el: e, path: e.getAttribute('data-p'), fs: e.style.fontSize };
    if (coarse() && parseFloat(getComputedStyle(e).fontSize) < 16) e.style.fontSize = '16px';   // a phone zooms into a field under 16px
    e.textContent = c.model.text; e.classList.add('editing');
    e.setAttribute('contenteditable', 'plaintext-only'); if (e.contentEditable !== 'plaintext-only') e.setAttribute('contenteditable', 'true');
    e.setAttribute('spellcheck', 'false');
    e.addEventListener('blur', onEditBlur);
    e.focus({ preventScroll: true });
    tn = e.firstChild; if (tn) window.getSelection().setBaseAndExtent(tn, c.i, tn, c.j);
    if (key) document.execCommand(key === 'Backspace' ? 'delete' : key === 'Delete' ? 'forwardDelete' : 'insertText', false, key.length === 1 ? key : null);
  }
  function onEditBlur() { finishEdit(true); }
  function finishEdit(commit) {
    var ed = editing; if (!ed) return;
    editing = null;
    var e = ed.el, p = ed.path, fresh = !store.edits[p], sel = window.getSelection();
    e.removeEventListener('blur', onEditBlur);
    if (commit) {
      var now = textModel(e).text, was = pristineText(p);
      if (now === was) { delete store.edits[p]; delete store.sent['e:' + p]; }
      else store.edits[p] = { was: was, now: now, where: store.edits[p] && store.edits[p].where || whereOf(e) };
      save();
    }
    e.removeAttribute('contenteditable'); e.removeAttribute('spellcheck'); e.classList.remove('editing');
    e.style.fontSize = ed.fs; if (e.getAttribute('style') === '') e.removeAttribute('style');
    if (sel && sel.anchorNode && e.contains(sel.anchorNode)) sel.removeAllRanges();
    paintPath(p); if (byPath(p).indexOf(e) < 0) paint(e);
    if (commit && fresh && store.edits[p]) autoOpen();
    refresh();
  }

  /* entries: one list of what the reader wrote, in page order */
  function valueOf(id) {
    var t = id.charAt(0), k = id.slice(2), q;
    if (t === 'c') return store.comments[k] || null;
    if (t === 's') return store.struck[k] || null;
    if (t === 'e') return store.edits[k] ? store.edits[k].now : null;
    q = quoteById(k); return q ? q.text : null;
  }
  // an entry is sent while its value is the value that went out
  function sentId(id) { var v = valueOf(id); return v != null && store.sent[id] === v; }
  function entries() {
    var out = [];
    // a comment on a whole part, from an older page: it can no longer be made, but it is kept, shown, edited, removed and sent
    Object.keys(store.comments).forEach(function (k) { if (store.comments[k]) out.push({ id: 'c:' + k, kind: 'comment', where: labelOf(k), text: store.comments[k], at: keyPath(k), sub: -2 }); });
    store.quotes.forEach(function (q) { out.push({ id: 'q:' + q.id, kind: 'comment', where: q.where, quote: q.quote, text: q.text, at: q.path, sub: q.path ? Math.max(0, occAt(strip(VALS[q.path] || ''), q.quote, q.occ || 0)) : 0, gone: !!q.path && !quoteFound(q) }); });
    Object.keys(store.edits).forEach(function (p) { out.push({ id: 'e:' + p, kind: 'edit', path: p, where: store.edits[p].where || p, ed: store.edits[p], at: p, sub: -1, gone: stale(p) }); });
    Object.keys(store.struck).forEach(function (k) {
      if (!store.struck[k]) return;
      var h = k.split('#'), at = keyPath(h[0]); at = ORDER[at + '.view.text'] != null ? at + '.view.text' : at;
      out.push({ id: 's:' + k, kind: 'struck', where: labelOf(h[0]), name: store.struck[k], at: at, sub: +h[1] || 0 });
    });
    out.forEach(function (x, n) { x.n = n; x.sent = sentId(x.id); x.o = x.at && ORDER[x.at] != null ? ORDER[x.at] : Infinity; });
    return out.sort(function (a, b) { return (a.o - b.o) || (a.sub - b.sub) || (a.n - b.n); });
  }
  function unsent() { return entries().filter(function (x) { return !x.sent; }); }
  function snapshot() { return unsent().map(function (x) { return [x.id, valueOf(x.id)]; }); }
  function markSent(snap) { snap.forEach(function (s) { if (valueOf(s[0]) != null) store.sent[s[0]] = s[1]; }); save(); advanceBase(); markStates(); renderPane(); }
  // the marks follow the store: a sent entry is muted at its place too
  function markStates() {
    document.querySelectorAll('.wrap .qm[data-q]').forEach(function (m) { m.classList.toggle('sent', sentId('q:' + m.getAttribute('data-q'))); });
    document.querySelectorAll('.wrap .edited[data-p]').forEach(function (e) { e.classList.toggle('sent', sentId('e:' + e.getAttribute('data-p'))); });
    document.querySelectorAll('.cl-row[data-row]').forEach(function (r) { r.classList.toggle('sent', sentId('s:' + r.getAttribute('data-row'))); });
  }
  function refresh() { markStates(); renderPane(); updateBar(); }
  function removeEntry(id) {
    var t = id.charAt(0), k = id.slice(2), q;
    delete store.sent[id];
    if (t === 'c') delete store.comments[k];
    else if (t === 's') { delete store.struck[k]; byAttr('.cl-row', 'data-row', k).forEach(function (r) { r.classList.remove('struck', 'sent'); }); }
    else if (t === 'e') { delete store.edits[k]; paintPath(k); }   // revert: the pristine text everywhere
    else if ((q = quoteById(k))) { store.quotes.splice(store.quotes.indexOf(q), 1); if (q.path) paintPath(q.path); }
    save();
  }
  function setText(id, v) {
    var k = id.slice(2), q; v = v.trim();
    if (id.charAt(0) === 'c') store.comments[k] = v; else if ((q = quoteById(k))) q.text = v;
    save();
  }

  /* the review pane */
  function openPane(on, keep) {
    var pane = document.getElementById('review'), btn = document.getElementById('rvbtn'); if (!pane) return;
    pane.hidden = !on; document.documentElement.classList.toggle('rv-open', on); btn.setAttribute('aria-expanded', String(on));
    document.getElementById('qbar').hidden = true;
    if (!keep) { store.pane = on; save(); }
    if (on) renderPane();
  }
  function autoOpen() { if (store.pane == null) openPane(true); }   // once: the first entry opens the pane, later ones do not
  function tx(s) { return esc(s).replace(/\n/g, '<br>'); }
  function renderPane() {
    var pane = document.getElementById('review'); if (!pane || pane.hidden) return;
    var a = document.activeElement; if (a && a.tagName === 'TEXTAREA' && pane.contains(a)) return;   // the reader is typing in it
    var list = entries(), h = '';
    if (openDecs.length) h += '<h3 class="rv-sec">Decisions</h3><ol class="rv-decs">' + openDecs.map(function (d, n) {
      var i = store.picks[d.id], o = i != null ? d.options[i] : null, a = i === 'other' ? 'Other: ' + String(store.other[d.id] || '').replace(/\s+/g, ' ').trim() : o ? strip(o.label) : '';
      return '<li><button type="button" class="rv-dec" data-dgo="' + esc(d.id) + '"><b>' + (n + 1) + ' · ' + esc(strip(d.title)) + '</b><span' + (a ? '' : ' class="na"') + '>' + (a ? '→ ' + esc(a) : 'not answered') + '</span></button></li>';
    }).join('') + '</ol>';
    // what the agent changed: read only, not part of the response
    var cp = changed() ? changeParts() : null;
    // a section is its title and its count; the agent's changes are a list, the reader's entries are cards
    if (cp && (cp.list.length || cp.gone.length)) {
      h += '<div class="rv-sh"><h3 class="rv-sec">What the agent changed' + (cp.list.length ? ' · ' + cp.list.length : '') + '</h3></div><div class="rv-chgs">' + cp.list.map(function (x) {
        return '<div class="rv-e rv-chg" data-e="' + esc(x.id) + '"><div class="rv-h"><span class="tag rv-k ' + (x.k === 'new' ? 'chg-new">added' : 'chg">changed') + '</span><button type="button" class="rv-go" title="Show it on the page">' + esc(x.where) + '</button></div>' + changeBody(x) + '</div>';
      }).join('') + cp.gone.map(function (g) {
        return '<div class="rv-e rv-gone"><div class="rv-h"><span class="tag rv-k rmd">removed</span><span class="rv-go">' + esc(g.where) + '</span></div><p class="rv-diff"><del class="rl">' + esc(g.text) + '</del></p></div>';
      }).join('') + '</div>';
    }
    h += '<div class="rv-sh"><h3 class="rv-sec">What you wrote' + (list.length ? ' · ' + list.length : '') + '</h3></div>';
    if (!list.length) h += '<p class="rv-empty">Nothing yet. Select words on the page, then choose Comment or Edit.</p>';
    h += list.map(function (x) {
      var what = x.kind === 'struck' ? 'struck row' : x.kind;
      return '<div class="rv-e' + (x.sent ? ' sent' : '') + '" data-e="' + esc(x.id) + '"><div class="rv-h"><span class="tag rv-k ' + x.kind + '">' + x.kind + '</span><span class="tag rv-k rv-sent">sent</span>' + (x.gone ? '<span class="tag rv-k gone">text changed</span>' : '') +
        '<span class="rv-acts">' + (x.text != null ? '<button type="button" class="rv-rm rv-ed" data-ed aria-label="Edit this ' + what + '">Edit</button>' : '') + '<button type="button" class="rv-rm" data-rm aria-label="' + (x.kind === 'edit' ? 'Revert this edit' : 'Remove this ' + what) + '">' + (x.kind === 'edit' ? 'Revert' : 'Remove') + '</button></span></div><button type="button" class="rv-go" title="Show it on the page">' + esc(x.where) + '</button>' +
        (x.quote ? '<blockquote><span class="rv-q">' + esc(x.quote) + '</span></blockquote>' : '') + (x.ed ? '<p class="rv-diff">' + (redline(x.ed.was, x.ed.now, false, 5) || '—') + '</p>' : '') + (x.kind === 'struck' ? '<p class="rv-diff"><del class="rl">' + esc(x.name) + '</del></p>' : '') +
        (x.text != null ? '<div class="rv-t">' + tx(x.text) + '</div>' : '') + '</div>';
    }).join('');
    pane.querySelector('.rv-body').innerHTML = h;
  }
  // the comment text of an entry edits in place
  function editText(row, id) {
    var b = row.querySelector('.rv-t'); if (!b) return; var ta = el('<textarea class="rv-ta" aria-label="Your comment"></textarea>');
    ta.value = valueOf(id) || ''; b.parentNode.replaceChild(ta, b); ta.focus();
    ta.oninput = function () { setText(id, ta.value); row.classList.toggle('sent', sentId(id)); markStates(); updateBar(); };
    ta.onkeydown = function (e) { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); ta.blur(); } };
    ta.onblur = function () {
      var v = valueOf(id); if (!v || !String(v).trim()) { removeEntry(id); refresh(); return; }
      ta.parentNode.replaceChild(el('<div class="rv-t">' + tx(v) + '</div>'), ta);
    };
  }
  function pulse(e) { e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); setTimeout(function () { e.classList.remove('pulse'); }, 1600); }
  // mark → entry
  function showEntry(id) {
    openPane(true);
    var e = byAttr('#review [data-e]', 'data-e', id)[0]; if (!e) return;
    e.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); pulse(e);
    var g = e.querySelector('.rv-go'); if (g) g.focus({ preventScroll: true });
  }
  // entry → place: open its node, its fold or its option, then scroll it to the centre and pulse it
  // (an h: id is a change the agent made, by its field path)
  function jumpTo(id) {
    var t = id.charAt(0), k = id.slice(2), q = t === 'q' ? quoteById(k) : null, path = q ? q.path || '' : t === 'e' || t === 'h' ? k : '', m = /^node\/(.+)$/.exec(k.split('#')[0]);
    var node = path ? placeOf(path) : t !== 'q' && m ? m[1] : null, part = path ? notePart(path) : null, best = null, bs = 99, cands;
    if (t === 'q' && !path) return;
    if (node != null && mapBlock && N[node]) { if (node === mapBlock.root) { if (current) goHome(); } else if (current !== node) openDirect(node); }
    if (part != null) { var nb = byAttr('#detail [data-n]', 'data-n', part)[0]; if (nb && nb.getAttribute('aria-pressed') !== 'true') nb.click(); }
    cands = t === 'q' ? byAttr('.wrap .qm', 'data-q', k).concat(byPath(path)) : path ? byPath(path) : t === 's' ? byAttr('.cl-row', 'data-row', k) : m ? [document.querySelector('#detail .dt-head')] :
      /^decision\//.test(k) ? [document.getElementById('d-' + k.slice(9))] : byAttr('[data-c]', 'data-c', k);
    if (t === 'h') { cands = cands.concat(hostOf(path)); chgAt = changeParts().list.map(function (x) { return x.id; }).indexOf(id); updateBar(); }
    cands.filter(Boolean).forEach(function (c) { var s = (c.getClientRects().length ? 0 : c.closest('details:not([open])') ? 2 : 4) + (c.closest('.crumbs, .nav, .step, .toc, svg') ? 1 : 0); if (s < bs) { bs = s; best = c; } });
    if (!best) return;
    for (var d = best.parentElement && best.parentElement.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
    var od = best.closest('.optd'); if (od && !od.classList.contains('show') && od.previousElementSibling) od.previousElementSibling.click();
    if (!wide()) openPane(false);   // a drawer covers the page: it closes to show the place
    best.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    pulse(best.closest('svg') ? best.closest('.nd') || best : best);
  }
  function jumpDec(id) { var d = document.getElementById('d-' + id); if (!d) return; if (!wide()) openPane(false); d.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); pulse(d); }

  /* ---------- what the agent changed since the reader's last response ---------- */
  // The baseline is the text of each plan field as it was when the reader last sent or copied a response, kept in this
  // browser like the answers. A text the baseline does not have is changed (its field was there) or new; a text that only
  // the baseline has is removed. A text that is still there at a place of the same kind (an item above it came or went) only moved.
  var BASE = null, BTEXT = {}, CHG = {}, GONE = [], PARTS = null, chgAt = -1, layT = 0;
  // not text a reader reads: ids, links between nodes, kinds, classes, files and the mockups; a note is always text
  var NOTEXT = /(\.srcdoc|\.file|\.kind|\.cls|\.type|\.id|\.node|\.root|\.viewBox|\.view\.label|\.(?:badges|legend|parts)\[\d+\]\[0\])$|\.children\b|^(?:retired|profile$|shortTitle$|status\.badge$)/;
  var NOTEKEY = /\.notes(?:\.[A-Za-z_$][\w$]*|\["(?:[^"\\]|\\.)*"\])$/;
  function baseKey() { return 'visual-plan-base:' + P.title; }
  function textSnap() { var s = {}; Object.keys(VALS).forEach(function (p) { if (!NOTEXT.test(p) || NOTEKEY.test(p)) s[p] = VALS[p]; }); return s; }
  function seenText(p, v) { return /\.svg$/.test(p) ? String(v).replace(/\s+/g, ' ').trim() : strip(v); }   // a drawing counts as it is drawn
  function wild(p) { return p.replace(/\[\d+\]/g, '[*]'); }
  function ups(p) { var out = [], m; while ((m = /(?:\.[A-Za-z_$][\w$]*|\[\d+\]|\["(?:[^"\\]|\\.)*"\])$/.exec(p)) && m.index > 0) out.push(p = p.slice(0, m.index)); return out; }   // the paths that hold p, nearest first
  function within(b, q) { return b === q || (b.indexOf(q) === 0 && /[.[]/.test(b.charAt(q.length))); }
  function words(t, n) { var w = String(t).split(' '); return w.length > n ? w.slice(0, n).join(' ') + ' …' : String(t); }
  function blockTitle(p) { var m = /^blocks\[(\d+)\]/.exec(p), b = m ? P.blocks[+m[1]] : null; return b ? strip(b.title || KIND_TITLES[b.kind] || p) : p; }
  function changed() { return !!BASE && (GONE.length > 0 || Object.keys(CHG).length > 0); }
  // the node whose view shows a field: the sub of a box shows only on the diagram of its parent
  function placeOf(p) { var id = nodeOfPath(p); return id != null && p === np(id) + '.sub' && parentOf[id] ? parentOf[id] : id; }
  function loadBase() {
    var cur = textSnap(), T = Object.create(null), B = Object.create(null), inT = {}, inB = {};
    try { BASE = JSON.parse(localStorage.getItem(baseKey()) || 'null'); if (!BASE || typeof BASE !== 'object') { localStorage.setItem(baseKey(), JSON.stringify(cur)); BASE = cur; } } catch (e) { BASE = null; return; }   // no storage: no baseline
    Object.keys(cur).forEach(function (p) { T[p] = seenText(p, cur[p]); inT[wild(p) + '\n' + T[p]] = 1; });
    Object.keys(BASE).forEach(function (p) { if (typeof BASE[p] === 'string') { B[p] = seenText(p, BASE[p]); inB[wild(p) + '\n' + B[p]] = 1; } });
    Object.keys(T).forEach(function (p) {
      if (!T[p] || T[p] === B[p] || inB[wild(p) + '\n' + T[p]]) return;
      CHG[p] = B[p] && !inT[wild(p) + '\n' + B[p]] ? { k: 'chg', was: B[p], now: T[p] } : { k: 'new', now: T[p] };
    });
    Object.keys(B).forEach(function (p) { if (B[p] && B[p] !== T[p] && !inT[wild(p) + '\n' + B[p]] && !(CHG[p] && CHG[p].k === 'chg')) GONE.push(p); });
    BTEXT = B;
  }
  // the reader sent or copied: the page as it is now is the new baseline, and its marks go
  function advanceBase() {
    if (!BASE) return;
    BASE = textSnap(); try { localStorage.setItem(baseKey(), JSON.stringify(BASE)); } catch (e) {}
    CHG = {}; GONE = []; BTEXT = {}; PARTS = null; chgAt = -1;
    document.querySelectorAll('.wrap .chg').forEach(function (e) { e.classList.remove('chg', 'chg-new'); e.removeAttribute('data-hp'); if (e.getAttribute('class') === '') e.removeAttribute('class'); });
    document.querySelectorAll('.wrap .chg-in').forEach(function (e) { e.classList.remove('chg-in', 'chg-new'); });
    document.querySelectorAll('.wrap .chg-dot, .wrap .chg-tag').forEach(function (e) { e.remove(); });
    var rail = document.getElementById('chgrail'); if (rail) rail.innerHTML = '';
  }
  // The changes as parts of the page, in page order: the fields of one card, row, decision or node count once, else
  // those of one block. A removed part is the widest part of the old page whose every field is gone.
  function changeParts() {
    if (PARTS) return PARTS;
    var boxes = {}, by = {}, list = [], of = {}, inNode = {}, gone = [], gb = {}, gs = {}, full = {}, bk = Object.keys(BTEXT);
    document.querySelectorAll('.wrap [data-c], .wrap .calls[data-key]').forEach(function (e) { if (e.closest('#detail')) return; var k = e.getAttribute('data-c') || e.getAttribute('data-key'), q = keyPath(k); if (q && !boxes[q]) boxes[q] = { key: k, el: e, label: e.getAttribute('data-label') || labelOf(k) }; });
    function boxOf(p) { return [p].concat(ups(p)).map(function (q) { return boxes[q]; }).filter(Boolean)[0] || null; }
    Object.keys(CHG).sort(function (a, b) { return ORDER[a] - ORDER[b]; }).forEach(function (p) {
      var id = nodeOfPath(p), e = id == null ? byPath(p).filter(function (x) { return !x.closest('.toc'); })[0] : null, c = e && e.closest('[data-c]'), b = id == null && !e ? boxOf(p) : null, bm = /^blocks\[\d+\]/.exec(p);
      var key = id != null ? 'node/' + id : c ? c.getAttribute('data-c') : b ? b.key : bm ? bm[0] : p, x = by[key];
      if (!x) list.push(x = by[key] = { id: 'h:' + p, k: 'new', fields: [], where: id != null ? strip(N[id].title) : e ? whereOf(e) : b ? b.label : blockTitle(p) });
      x.fields.push(p); of[p] = x; if (CHG[p].k === 'chg') x.k = 'chg';
      for (var n = id, s = {}; n != null && N[n] && !s[n]; n = parentOf[n]) { s[n] = 1; if (inNode[n] !== 'chg') inNode[n] = CHG[p].k; }   // a box shows what changed under it
    });
    GONE.forEach(function (p) { gs[p] = 1; });
    function allGone(q) { if (!(q in full)) full[q] = bk.every(function (b) { return !within(b, q) || gs[b] || !BTEXT[b]; }); return full[q]; }
    function goneWhere(r) {
      var id = nodeOfPath(r), m = /^blocks\[(\d+)\]/.exec(r), old = m ? BTEXT[m[0] + '.title'] : null, nb = m ? P.blocks[+m[1]] : null, b;
      if (id != null && N[id]) return strip(N[id].title);
      // the part that held it, while the block at that place is the same block
      if (!m || old == null || (nb && strip(nb.title || '') === old)) { b = ups(r).map(function (q) { return boxes[q]; }).filter(Boolean)[0]; if (b) return b.label; }
      return old || (nb ? blockTitle(r) : r);
    }
    GONE.forEach(function (p) {
      var root = ups(p).reverse().concat(p).filter(function (q) { return q !== 'blocks' && allGone(q); })[0] || p, g = gb[root], a;
      if (!g) { a = ups(root).filter(function (q) { return ORDER[q] != null; })[0]; gone.push(g = gb[root] = { root: root, paths: [], where: goneWhere(root), at: a != null ? ORDER[a] : Infinity, n: bk.indexOf(p) }); }
      g.paths.push(p);
    });
    gone.sort(function (a, b) { return (a.at - b.at) || (a.n - b.n); }).forEach(function (g) { g.text = words(g.paths.filter(function (p) { return !/\.svg$/.test(p); }).map(function (p) { return BTEXT[p]; }).join(' · '), 20); });
    PARTS = { list: list, gone: gone, of: of, inNode: inNode, box: boxOf };
    return PARTS;
  }
  // where a field with no element of its own shows: a diagram's drawing, a call tree, the sub of a box, or the part that holds it
  function hostOf(p) {
    var id = nodeOfPath(p), rest = id != null ? p.slice(np(id).length) : '', b;
    if (rest === '.view.svg') return [id === mapBlock.root ? document.querySelector('#overview .ov') : current === id ? document.querySelector('#detail .diag') : null].filter(Boolean);
    if (rest === '.view.text') return current === id ? [].slice.call(document.querySelectorAll('#detail .calls')) : [];
    if (rest === '.sub') return byAttr('.wrap svg .nd', 'data-go', id);
    if (id != null) return [];
    b = changeParts().box(p); return b ? [b.el] : [];
  }
  function dot(e, k) {
    if (e.namespaceURI !== SVGNS) { e.classList.add('chg-in'); e.classList.toggle('chg-new', k === 'new'); return; }
    if (e.querySelector('.chg-dot')) return;
    var r = e.querySelector('rect'), bb, c = document.createElementNS(SVGNS, 'circle'), tt = document.createElementNS(SVGNS, 'title');
    try { bb = r ? { x: +r.getAttribute('x'), y: +r.getAttribute('y') } : e.getBBox(); } catch (er) { return; }
    c.setAttribute('class', 'chg-dot' + (k === 'new' ? ' chg-new' : '')); c.setAttribute('cx', bb.x + 4); c.setAttribute('cy', bb.y + 4); c.setAttribute('r', 7);
    tt.textContent = (k === 'new' ? 'Added' : 'Changed') + ' since your last response'; c.appendChild(tt); e.appendChild(c);
  }
  // after each render, like the other marks: each changed field gets its class, a box or a part that holds a change gets
  // a dot, a fold that holds one gets a tag; the bars in the margin follow
  function markChanges(root) {
    if (!changed()) return;
    var cp = changeParts(), all = [].slice.call(root.querySelectorAll('[data-p]'));
    if (root.nodeType === 1 && root.hasAttribute('data-p')) all.unshift(root);
    all.forEach(function (e) { var c = CHG[e.getAttribute('data-p')]; if (c) { e.classList.add('chg'); if (c.k === 'new') e.classList.add('chg-new'); } });
    Object.keys(CHG).forEach(function (p) { if (!byPath(p).length) hostOf(p).forEach(function (h) { if (!root.contains(h) || h.hasAttribute('data-hp')) return; h.classList.add('chg'); h.classList.toggle('chg-new', CHG[p].k === 'new'); h.setAttribute('data-hp', p); }); });
    root.querySelectorAll('.wrap svg .nd[data-go], #detail [data-n]').forEach(function (e) {
      var go = e.getAttribute('data-go'), n = e.getAttribute('data-n'), ks;
      if (go != null) ks = [cp.inNode[go]];
      else if (current != null) ks = [(CHG[pk(np(current) + '.notes', n)] || {}).k, cp.inNode[(N[current].children || {})[n]], e.querySelector('.chg:not(.chg-new)') ? 'chg' : e.querySelector('.chg') ? 'new' : null];
      else return;
      if (ks.indexOf('chg') >= 0) dot(e, 'chg'); else if (ks.indexOf('new') >= 0) dot(e, 'new');
    });
    root.querySelectorAll('details.fold').forEach(function (d) {
      var s = d.querySelector(':scope > summary'), h = s && s.querySelector(':scope > h2, :scope > h3');
      if (h && !s.querySelector('.chg-tag') && [].some.call(d.querySelectorAll('.chg'), function (c) { return !s.contains(c); })) h.insertAdjacentHTML('afterend', '<span class="tag chg-tag">changed</span>');
    });
    layLater();
  }
  // the content of a shut fold still has boxes in some browsers; only its summary shows
  function shut(e) { for (var d = e.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) if (!d.open && !d.querySelector(':scope > summary').contains(e)) return true; return false; }
  function layLater() { if (!layT) layT = setTimeout(function () { layT = 0; layChanges(); }, 0); }
  // A change bar sits in the margin left of the text it marks, like the change bar of a word processor: outside the text,
  // inside the table or the frame it is in. It is a button: it opens the change in the review pane.
  function layChanges() {
    var rail = document.getElementById('chgrail'); if (!rail) return;
    if (!changed()) { rail.innerHTML = ''; return; }
    var cp = changeParts(), bars = [], out = [], sx = window.scrollX, sy = window.scrollY, tall = coarse() ? 44 : 24;
    document.querySelectorAll('.wrap .chg').forEach(function (e) {
      if (e.closest('svg, .crumbs, .nav, .toc, .go, .node, .mstate, .seg')) return;   // a box or a part shows a dot; a crumb or a link repeats a title
      var p = e.getAttribute('data-p') || e.getAttribute('data-hp'), part = cp.of[p], t = e, od, rs, row, rr, cs, text, bx, sc, sr;
      if (!part) return;
      if (!t.getClientRects().length && (od = t.closest('.optd'))) t = od.previousElementSibling;   // a shut option panel: its option shows it
      rs = shut(t) ? [] : [].filter.call(t.getClientRects(), function (r) { return r.height > 0; }); if (!rs.length) return;   // in a shut fold or a hidden view
      row = t.matches('.ov, .diag') ? t.closest('.inside, .stage') || t : t.closest('li, td, th, dd, dt, summary, .step, .opt, .badges, .hint, .meta') || t;   // a redrawn diagram: outside its frame
      if (row.tagName === 'LI') row = row.parentElement;   // left of the bullet
      while (row.parentElement && row !== document.body && getComputedStyle(row).display.indexOf('inline') === 0) row = row.parentElement;
      rr = row.getBoundingClientRect(); cs = getComputedStyle(row);
      text = rr.left + (/^(UL|OL|SUMMARY)$/.test(row.tagName) || row.matches('.step, .opt, .stage, .inside') ? 0 : parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft));
      bx = /^T[DH]$/.test(row.tagName) && parseFloat(cs.paddingLeft) >= 8 ? rr.left + 3 : text - 10;
      sc = row.parentElement && row.parentElement.closest('.tblwrap, .stage, .calls');
      // inside its table or frame, never on its edge: a bar there would read as a border, so it goes out into the margin
      if (sc) { sr = sc.getBoundingClientRect(); if (rr.right < sr.left + 8 || bx > sr.right - 6) return; if (bx < sr.left + 8) bx = sr.left - 10 >= 2 ? sr.left - 10 : sr.left + 3; }
      bx = Math.max(bx, 2);
      bars.push({ part: part, k: CHG[p].k, x: Math.round(bx + sx), top: Math.min.apply(null, rs.map(function (r) { return r.top; })) + sy, bot: Math.max.apply(null, rs.map(function (r) { return r.bottom; })) + sy });
    });
    // the bars of one part that touch are one bar; a new part, all of it new, has one bar for each band, at its left
    bars.sort(function (a, b) { return (a.x - b.x) || (a.top - b.top); }).forEach(function (b) {
      var l = out.filter(function (o) { return o.part === b.part && o.k === b.k && (o.x === b.x || b.k === 'new') && b.top - o.bot < 8 && o.top - b.bot < 8; })[0];
      if (l) { l.top = Math.min(l.top, b.top); l.bot = Math.max(l.bot, b.bot); } else out.push(b);
    });
    // the button is 24px wide at least, also at the edge of the screen, where it reaches a few pixels over the text
    rail.innerHTML = out.map(function (b) {
      var h = b.bot - b.top, bh = Math.max(h, tall), top = (b.top + b.bot) / 2 - bh / 2, left = Math.max(0, b.x - 17), what = b.k === 'new' ? 'Added' : 'Changed';
      return '<button type="button" class="chg-bar' + (b.k === 'new' ? ' chg-new' : '') + '" data-h="' + esc(b.part.id) + '" title="' + what + ' since your last response" aria-label="' + esc(what + ': ' + b.part.where + '. Show it in the review') + '" style="left:' + left + 'px;top:' + top.toFixed(1) + 'px;width:' + Math.max(b.x + 7 - left, 24) + 'px;height:' + bh.toFixed(1) + 'px;--bx:' + (b.x - left) + 'px;--by:' + (b.top - top).toFixed(1) + 'px;--bh:' + h.toFixed(1) + 'px"></button>';
    }).join('');
  }
  // the bar's "N changes": each press goes to the next changed part, in page order, and wraps
  function nextChange() {
    var cp = changeParts(), g;
    if (cp.list.length) { jumpTo(cp.list[(chgAt + 1) % cp.list.length].id); return; }
    openPane(true); g = document.querySelector('#review .rv-gone'); if (g) { g.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); pulse(g); }
  }
  function openChange(id) { chgAt = changeParts().list.map(function (x) { return x.id; }).indexOf(id); updateBar(); showEntry(id); }
  // a changed part in the pane: its redlines, was → now; a new part: its first words
  function changeBody(x) {
    if (x.k === 'new') return '<p class="rv-diff">' + esc(words(x.fields.filter(function (p) { return !/\.svg$/.test(p); }).map(function (p) { return CHG[p].now; }).join(' · '), 14) || 'A new diagram.') + '</p>';
    return x.fields.slice(0, 3).map(function (p) { var c = CHG[p]; return '<p class="rv-diff">' + (/\.svg$/.test(p) ? 'The diagram is redrawn.' : c.k === 'new' ? redline('', words(c.now, 12)) : redline(c.was, c.now, false, 5) || '—') + '</p>'; }).join('') +
      (x.fields.length > 3 ? '<p class="rv-diff rv-more">and ' + plural(x.fields.length - 3, 'more field') + '</p>' : '');
  }

  function bindReview() {
    var tb = document.getElementById('qbar'), tbEdit = tb.querySelector('[data-t="edit"]'), pop = document.getElementById('qpop'), ta = pop.querySelector('textarea'), pane = document.getElementById('review'), cur = null, down = false, timer, back = null;
    // Under the selection, in the part of the window the reader sees and left of an open pane. A touch screen shows its own
    // menu above a selection: there the page scrolls to make room below it. With a mouse it goes above when the bar is in the way.
    function place(elm, c) {
      elm.hidden = false;
      var w = elm.offsetWidth, h = elm.offsetHeight, v = seen(), vv = window.visualViewport, dx = c.sx - window.scrollX, dy = c.sy - window.scrollY, s;
      var top = c.rect.top + dy, y = c.rect.bottom + dy + 8, left = vv ? vv.offsetLeft : 0, right = Math.min(!pane.hidden && wide() ? pane.getBoundingClientRect().left : document.documentElement.clientWidth, vv ? vv.offsetLeft + vv.width : Infinity);
      var x = Math.max(left + 8, Math.min((c.rect.left + c.rect.right) / 2 + dx - w / 2, right - w - 8)), need = y + h - (v.bot - 8);
      if (need > 0 && coarse()) { s = window.scrollY; window.scrollBy(0, Math.ceil(Math.max(0, Math.min(need, top - v.top - 8)))); s = window.scrollY - s; top -= s; y -= s; need -= s; }
      if (need > 1 && top - 8 - h > v.top + 8) y = top - 8 - h;
      elm.style.left = (x + window.scrollX) + 'px'; elm.style.top = (y + window.scrollY) + 'px';
    }
    function check() { if (!pop.hidden || editing) return; cur = pickSelection(); if (cur) { tbEdit.hidden = !cur.editable; place(tb, cur); } else tb.hidden = true; }
    // the toolbar is the next stop of Tab once it shows; Shift+Tab or Escape goes back, and the selection stays
    function tbButtons() { return [].filter.call(tb.querySelectorAll('button'), function (b) { return !b.hidden; }); }
    function leaveTb(hide) { var b = back; back = null; if (b && b !== document.body && b.focus && document.contains(b)) b.focus({ preventScroll: true }); else if (tb.contains(document.activeElement)) document.activeElement.blur(); if (hide) tb.hidden = true; }
    tb.addEventListener('keydown', function (e) {
      var bs = tbButtons(), i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length].focus(); }
      else if (e.key === 'Escape' || (e.key === 'Tab' && e.shiftKey && i === 0)) { e.preventDefault(); e.stopPropagation(); leaveTb(e.key === 'Escape'); }
    });
    function close() { pop.hidden = true; }
    function add() {
      var t = ta.value.trim(); if (!t) { ta.focus(); return; }
      var q = { id: newId(), quote: cur.quote, where: cur.where, text: t };
      if (cur.path) { q.path = cur.path; q.occ = cur.occ; }
      store.quotes.push(q); save(); close(); window.getSelection().removeAllRanges();
      if (q.path) paintPath(q.path);
      autoOpen(); refresh();
    }
    // while the pointer is down the selection still changes; the toolbar waits for the end of the drag
    document.addEventListener('pointerdown', function () { down = true; });
    ['pointerup', 'pointercancel'].forEach(function (ev) { document.addEventListener(ev, function () { down = false; setTimeout(check, 0); }); });
    document.addEventListener('selectionchange', function () { clearTimeout(timer); timer = setTimeout(function () { if (!down) check(); }, 200); });
    tb.onmousedown = function (e) { e.preventDefault(); };   // a press on the toolbar must not clear the selection
    tb.querySelector('[data-t="comment"]').onclick = function () { if (!cur) return; back = null; tb.hidden = true; pop.querySelector('.qq span').textContent = cur.quote; ta.value = ''; place(pop, cur); ta.focus(); };
    tbEdit.onclick = function () { var c = pickSelection() || cur; if (c && c.editable) startEdit(c); };
    pop.querySelector('[data-q="add"]').onclick = add;
    pop.querySelector('[data-q="cancel"]').onclick = close;
    ta.onkeydown = function (e) { if (e.key === 'Escape') close(); else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add(); };
    // select, then type: a printable key replaces the selection, Backspace or Delete removes it
    document.addEventListener('keydown', function (e) {
      if (editing) { if (e.key === 'Enter') { e.preventDefault(); finishEdit(true); } else if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); } return; }
      if (e.key === 'Escape' && !pop.hidden) { close(); return; }
      var k = e.key, a = document.activeElement, bs;
      if (k === 'Tab' && !e.shiftKey && !tb.hidden && !tb.contains(a) && !(a && a.closest && a.closest('textarea, input, select, [contenteditable]')) && (bs = tbButtons()).length) { e.preventDefault(); back = a; bs[0].focus({ preventScroll: true }); return; }
      if (k === 'Escape' && !tb.hidden) { tb.hidden = true; return; }
      if (k === 'Escape' && !pane.hidden && pane.contains(a) && !e.defaultPrevented) { openPane(false); document.getElementById('rvbtn').focus(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !pop.hidden || !k || !(k.length === 1 || k === 'Backspace' || k === 'Delete')) return;
      if (a && a.closest && (a.closest('textarea, input, select, [contenteditable]') || (k === ' ' && a.closest('button, a, summary')))) return;
      var c = pickSelection(); if (!c || !c.editable) return;
      e.preventDefault(); startEdit(c, k);
    });
    // a highlight or a redline opens its entry in the pane
    document.addEventListener('click', function (e) {
      var m = e.target.closest && e.target.closest('.qm, .rl'), s = window.getSelection(); if (!m || editing || !m.closest('.wrap') || (s && !s.isCollapsed)) return;
      var f = m.closest('[data-p]'); showEntry(m.classList.contains('qm') ? 'q:' + m.getAttribute('data-q') : 'e:' + (f ? f.getAttribute('data-p') : ''));
    }, true);
    pane.addEventListener('click', function (e) {
      var t = e.target.closest('button, .rv-e'), row = t && t.closest('.rv-e'); if (!t) return;
      if (t.classList.contains('rv-close')) openPane(false);
      else if (t.hasAttribute('data-dgo')) jumpDec(t.getAttribute('data-dgo'));
      else if (!row || !row.hasAttribute('data-e') || e.target.closest('textarea')) return;
      else if (t.hasAttribute('data-rm')) { removeEntry(row.getAttribute('data-e')); refresh(); }
      else if (t.hasAttribute('data-ed')) editText(row, row.getAttribute('data-e'));
      else jumpTo(row.getAttribute('data-e'));
    });
    document.getElementById('rvbtn').onclick = function () { openPane(pane.hidden); };
    // the field the reader types in stays in sight when it gets the focus, while it grows, and when an on-screen keyboard opens
    function typed() {
      var a = document.activeElement; if (!a || !a.closest) return null;
      return a.classList.contains('editing') ? a : a.tagName !== 'TEXTAREA' ? null : a.closest('#qpop') || (a.closest('.oth') ? a.closest('.optd') : a.classList.contains('rv-ta') ? a : null);
    }
    // while the reader types, the pane ends above the on-screen keyboard (--kb) and starts where the visible part starts (--vvt)
    var fitted = '';
    function fitKeyboard() {
      var vv = window.visualViewport, a = document.activeElement, kb = 0, top = 0, ds = document.documentElement.style, now;
      if (vv && a && a.closest && a.closest('textarea, input, [contenteditable]') && Math.abs((vv.scale || 1) - 1) < 0.01) { kb = Math.max(0, window.innerHeight - vv.offsetTop - vv.height); top = vv.offsetTop; }
      now = Math.round(kb) + 'px ' + Math.round(top) + 'px'; if (now === fitted) return; fitted = now;
      ds.setProperty('--kb', Math.round(kb) + 'px'); ds.setProperty('--vvt', Math.round(top) + 'px');
    }
    var kt = 0; function keep() { fitKeyboard(); clearTimeout(kt); kt = setTimeout(function () { keepInView(typed()); }, 60); }
    document.addEventListener('focusin', keep); document.addEventListener('focusout', function () { setTimeout(fitKeyboard, 0); }); document.addEventListener('input', keep);
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', keep); window.visualViewport.addEventListener('scroll', fitKeyboard); }
  }
  /* ---------- respond ---------- */
  // The bar answers one question: what does the person do next? It shows where they are, and the one
  // action that fits. `sends` is true when the page can send the response itself; else the action copies it.
  var barState = { sends: false, confirming: false };
  // a plan with no decisions block has nothing open, so it can lock; an explainer never locks
  function lockable() { return !!decBlock || (P.profile || 'plan') === 'plan'; }
  function plural(n, w) { return n + ' ' + w + (n > 1 ? 's' : ''); }
  function updateBar() {
    var bar = document.getElementById('bar'); if (!bar) return;
    var sent = document.getElementById('sent'); sent.textContent = ''; sent.className = 'sent';
    var n = openDecs.length, open = openDecs.filter(function (d) { return store.picks[d.id] == null; }), left = open.length;
    // only what was not sent yet counts: a sent entry stays in the pane, muted, and leaves the next response
    var un = unsent(), cnt = function (kind) { return un.filter(function (x) { return x.kind === kind; }).length; }, c = cnt('comment'), ed = cnt('edit'), k = cnt('struck');
    var notes = [c ? plural(c, 'comment') : '', ed ? plural(ed, 'edit') : '', k ? plural(k, 'struck row') : ''].filter(Boolean);
    notes = notes.length > 1 ? notes.slice(0, -1).join(', ') + ' and ' + notes[notes.length - 1] : notes.join('');
    document.getElementById('rvbtn').textContent = 'Review' + (un.length ? ' · ' + un.length : '');
    var written = c + ed + k + (n - left) > 0, verb = barState.sends ? 'Send' : 'Copy', st, acts;
    if (barState.confirming) {
      st = '<b>One more tap locks this design.</b> The agent then starts the work.';
      acts = [['cancel', 'Cancel', ''], ['confirm', 'Confirm lock', 'ok ask']];
    } else if (left) {
      st = left + ' of ' + plural(n, 'decision') + ' to answer' + (notes ? '<span class="bn"> · ' + notes + '</span>' : '') + ' · <a href="#d-' + esc(open[0].id) + '">go to the next</a>';
      acts = [['send', verb + ' answers', written ? '' : 'off']];
    } else if (n) {
      st = (n > 1 ? 'All ' + n + ' decisions answered' : 'The decision is answered') + (notes ? '<span class="bn"> · ' + notes + '</span>' : '');
      acts = [['send', verb + ' answers', 'send']];
    } else if (notes) {
      st = notes.charAt(0).toUpperCase() + notes.slice(1) + ' to send';
      acts = [['send', verb + ' comments', 'send']];
    } else if (lockable()) {
      st = 'Every decision is settled';
      acts = [['lock', 'Lock design', 'ok']];
    } else {
      st = 'Select any words to comment or edit';
      acts = [['send', verb + ' comments', 'off']];
    }
    // what the agent changed comes first: on a phone it is the way to find the changes
    // (its own span: a phone puts it on the row of the buttons)
    var cp = changed() && !barState.confirming ? changeParts() : null, cn = cp ? cp.list.length : 0, refocus = document.activeElement && document.activeElement.getAttribute('data-act') === 'chg', chg = '';
    if (cp && (cn || cp.gone.length)) chg = '<span class="chgs"><button type="button" class="chgbtn" data-act="chg" title="' + (cn ? 'Go to the next change' : 'Show what the agent removed') + '">' + (cn ? (chgAt >= 0 && chgAt < cn ? (chgAt + 1) + ' of ' : '') + plural(cn, 'change') : cp.gone.length + ' removed') + '</button><span class="cdot"> · </span></span>';
    bar.classList.toggle('confirm', barState.confirming);
    bar.querySelector('.state').innerHTML = chg + '<span class="st">' + st + '</span>';
    if (refocus && bar.querySelector('[data-act="chg"]')) bar.querySelector('[data-act="chg"]').focus({ preventScroll: true });
    bar.querySelector('.acts').innerHTML = acts.map(function (x) { return '<button type="button" class="btn ' + (x[2] === 'off' ? '' : x[2]) + '" data-act="' + x[0] + '"' + (x[2] === 'off' ? ' disabled' : '') + '>' + x[1] + '</button>'; }).join('');
  }

  function responseMarkdown(lock) {
    var out = ['# Re: ' + P.title, ''];
    if (openDecs.length) {
      out.push('## Decisions');
      openDecs.forEach(function (d, n) {
        var i = store.picks[d.id];
        if (i == null) { out.push((n + 1) + '. [' + d.id + '] ' + strip(d.title) + ' → _not answered_'); return; }
        if (i === 'other') { out.push((n + 1) + '. [' + d.id + '] ' + strip(d.title) + ' → **Other:** ' + String(store.other[d.id] || '').replace(/\s+/g, ' ').trim() + '  _(recommended was ' + strip(d.options[0].label) + ')_'); return; }
        var o = d.options[i];
        out.push((n + 1) + '. [' + d.id + '] ' + strip(d.title) + ' → **' + strip(o.label) + '**' + (i === 0 ? '  _(the recommendation)_' : '  _(recommended was ' + strip(d.options[0].label) + ')_'));
      });
      out.push('');
    }
    // an edit is the field's path, its place, and the old and the new text as a diff
    var eds = unsent().filter(function (x) { return x.kind === 'edit'; });
    if (eds.length) {
      out.push('## Edits');
      eds.forEach(function (x, n) { if (n) out.push(''); out.push('`' + x.path + '` (' + x.where + ')', '```diff', '- ' + x.ed.was, '+ ' + x.ed.now, '```'); });
      out.push('');
    }
    var struck = Object.keys(store.struck).filter(function (k) { return store.struck[k] && !sentId('s:' + k); });
    if (struck.length) {
      out.push('## Struck');
      struck.forEach(function (k) { out.push('- ' + store.struck[k]); });
      out.push('');
    }
    var cs = Object.keys(store.comments).filter(function (k) { return store.comments[k] && !sentId('c:' + k); }), qs = store.quotes.filter(function (q) { return !sentId('q:' + q.id); });
    if (cs.length || qs.length) {
      out.push('## Comments');
      cs.forEach(function (k) { out.push('- **' + labelOf(k) + '**'); store.comments[k].split('\n').forEach(function (l) { out.push('  > ' + l); }); });
      qs.forEach(function (q) { out.push('- **' + q.where + '** › "' + q.quote + '"' + (q.path ? ' (`' + q.path + '`)' : '')); String(q.text || '').split('\n').forEach(function (l) { out.push('  > ' + l); }); });
      out.push('');
    }
    var left = openDecs.filter(function (d) { return store.picks[d.id] == null; }).length;
    if (!lockable()) return out.join('\n').replace(/\n+$/, '');
    out.push('## Lock'); out.push(lock ? 'locked' : (openDecs.length ? (left ? 'not yet: ' + left + ' decision(s) not answered' : 'ready: all decisions answered; move them to the settled table and offer the lock') : 'not locked'));
    return out.join('\n');
  }
  function openSheet(lock) {
    var sheet = document.getElementById('sheet'); sheet.classList.add('show');
    sheetSnap = snapshot();   // what this response holds: Copy marks it sent
    var ta = sheet.querySelector('textarea'); ta.value = responseMarkdown(lock); document.getElementById('copied').textContent = '';
  }

  /* ---------- page ---------- */
  function render() {
    // A host that wraps the page in its own document (the claude.ai Artifact tool) leaves the page's <style>,
    // <title> and <meta> in its <body>; move them to <head> before the body is replaced, or the page loses its CSS.
    document.body.querySelectorAll('style, title, meta').forEach(function (el) { document.head.appendChild(el); });
    // the page covers the whole screen of a phone, so the bar can keep clear of the home indicator (env(safe-area-inset-*) in the CSS)
    var vm = document.querySelector('meta[name="viewport"]'); if (vm && !/viewport-fit/.test(vm.content)) vm.content += ', viewport-fit=cover';
    P = window.PLAN;
    if (!P) { document.body.innerHTML = '<p style="padding:24px">No plan data: window.PLAN is missing.</p>'; return; }
    init();
    if (P.readonly) document.body.classList.add('readonly');  // a brief for a reviewer: nothing to answer, comment on or lock
    var h = '<div class="wrap"><h1>' + sp('title', esc(P.title)) + (P.status ? (openDecs.length ? '<a class="tag ' + esc(P.status.badge) + '" href="#decisions"' + pa('status.text') + '>' + esc(P.status.text) + '</a>' : tag(P.status.badge, P.status.text, 'status.text')) : '') + '</h1>';
    if (P.request) h += '<blockquote class="request"' + pa('request') + '>' + nl(esc(P.request)) + '</blockquote>';
    if (P.opening) h += '<p class="opening"' + pa('opening') + '>' + nl(P.opening) + '</p>';
    if (P.done) h += '<p class="done"><b>Done when</b> ' + sp('done', nl(P.done)) + '</p>';
    if (P.examples && P.examples.length) h += '<div class="exstrip" role="note"><b>Examples on this page.</b> ' + sp('examplesNote', nl(P.examplesNote)) + P.examples.map(function (e, j) { return '<span class="exb"><b' + pa('examples[' + j + '].name') + '>' + esc(e.name) + '</b>' + sp('examples[' + j + '].text', nl(e.text)) + '</span>'; }).join('') + '</div>';
    if (P.blocks.length > 4) h += '<nav class="toc" aria-label="Sections">' + P.blocks.map(function (b, i) { var id = bid(b, i); var label = b.title && b.kind === 'section' ? b.title : (TOC_TITLES[b.kind] || b.title || b.kind); if (b.kind === 'decisions' && openDecs.length) label += ' · ' + openDecs.length + ' open'; return '<a href="#' + esc(id) + '"' + (b.kind === 'section' && b.title ? pa('blocks[' + i + '].title') : '') + '>' + esc(label) + '</a>'; }).join('') + '</nav>';
    h += P.blocks.map(renderBlock).join('');
    h += '</div><div class="chgrail" id="chgrail"></div>';
    h += '<div class="qbar" id="qbar" role="toolbar" aria-label="The selected text" hidden><button type="button" data-t="comment" title="Comment on the selected words"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3 4h14v9H9l-4 3v-3H3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>Comment</button>' +
         '<button type="button" data-t="edit" title="Change the selected words (or just type over them)"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M4 16l1-4 8.5-8.5 3 3L8 15zM12 5l3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>Edit</button></div>';
    h += '<div class="qpop" id="qpop" hidden><blockquote class="qq"><span></span></blockquote><textarea aria-label="Your comment on the selected text" placeholder="What should change, or what is unclear"></textarea><div class="row"><button type="button" class="btn pri" data-q="add">Add comment</button><button type="button" class="btn" data-q="cancel">Cancel</button></div></div>';
    h += '<div class="bar" id="bar"><span class="state"></span><span class="sent" id="sent" role="status"></span><button type="button" class="btn rvbtn" id="rvbtn" aria-controls="review" aria-expanded="false">Review</button><span class="acts"></span></div>';
    h += '<aside class="review" id="review" aria-label="Your review" hidden><div class="rv-head"><h2>Your review</h2><button type="button" class="rv-close" aria-label="Close your review"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div><div class="rv-body"></div></aside>';
    h += '<div class="sheet" id="sheet"><div class="pane"><h2>Your response</h2><p class="sub">Copy this text and paste it in the chat. Your answers, edits and struck rows are decisions; your comments are feedback.</p><textarea readonly aria-label="Your response, as text to paste in the chat"></textarea><div class="row"><button type="button" class="btn pri" id="copy">Copy response</button><button type="button" class="btn" id="close">Close</button><span class="sub" id="copied"></span></div></div></div>';
    document.body.innerHTML = h;
    renderMap(); bindStory();
    bindCalls(document); bindDecisions(document); bindGo(document);
    decorate(document);
    // an edit that the agent applied is done: the field now reads as the reader wrote it
    Object.keys(store.edits).forEach(function (p) {
      if (fieldText(p) === store.edits[p].now) { delete store.edits[p]; delete store.sent['e:' + p]; paintPath(p); save(); }
    });
    bindReview(); if (store.pane) openPane(true, true);
    document.getElementById('chgrail').onclick = function (e) { var b = e.target.closest('[data-h]'); if (b) openChange(b.getAttribute('data-h')); };
    if (changed()) {   // the bars follow the text they mark
      if (window.ResizeObserver) { var ro = new ResizeObserver(layLater); ro.observe(document.body); ro.observe(document.querySelector('.wrap')); }
      window.addEventListener('resize', layLater); document.addEventListener('toggle', layLater, true);   // a fold opens or shuts
      document.addEventListener('scroll', function (e) { if (e.target.closest && e.target.closest('.wrap')) layLater(); }, true);   // a table or a diagram that scrolls sideways
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(layLater);
    }
    document.getElementById('copy').onclick = function () {
      var ta = document.querySelector('#sheet textarea'); ta.select();
      markSent(sheetSnap); refresh();   // what the reader copies counts as sent
      var done = function () { document.getElementById('copied').textContent = 'copied'; };
      if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(done, function () { document.execCommand('copy'); done(); }); else { document.execCommand('copy'); done(); }
    };
    document.getElementById('close').onclick = function () { document.getElementById('sheet').classList.remove('show'); if (stale) location.reload(); };
    // A page that is served can send the response itself, and reloads when a newer page takes its place.
    // A page opened as a file cannot: its action copies the response, for the person to paste in the chat.
    var stale = false, note = document.getElementById('sent'), bar = document.getElementById('bar');
    // the review pane ends where the bar starts, so it never covers the bar
    var barH = function () { document.documentElement.style.setProperty('--barh', bar.offsetHeight + 'px'); };
    if (window.ResizeObserver) new ResizeObserver(barH).observe(bar); barH();
    function send(lock) {
      var snap = snapshot();
      note.textContent = 'Sending…';
      fetch('_respond', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: responseMarkdown(lock) }).then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (j) {
        // The response is kept until the agent reads it, so an agent that is at work is not a failure.
        markSent(snap); updateBar();
        note.classList.toggle('locked', !!lock); note.textContent = (lock ? 'Locked. ' : 'Sent. ') + (j.listening ? 'The agent has it.' : 'The agent reads it when it is free.');
      }).catch(function () { note.textContent = ''; openSheet(lock); document.getElementById('copied').textContent = 'Could not send. Copy this and paste it in the chat.'; });
    }
    function confirmLock(on) { barState.confirming = on; updateBar(); bar.querySelector(on ? '[data-act="confirm"]' : '[data-act="lock"]').focus(); }
    bar.addEventListener('click', function (e) {
      var act = e.target.getAttribute && e.target.getAttribute('data-act'); if (!act) return;
      if (act === 'send') { if (barState.sends) send(false); else openSheet(false); }
      // a lock starts the work, so the bar asks once before it sends
      else if (act === 'lock') { if (barState.sends) confirmLock(true); else openSheet(true); }
      else if (act === 'cancel') confirmLock(false);
      else if (act === 'chg') nextChange();
      else if (act === 'confirm') { barState.confirming = false; updateBar(); send(true); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && barState.confirming) confirmLock(false); });
    if (/^https?:$/.test(location.protocol) && window.fetch) {
      fetch('_respond', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (j && j.listening != null) { barState.sends = true; updateBar(); }
      }).catch(function () {});
      var loaded = Date.parse(document.lastModified);
      setInterval(function () {
        fetch(location.pathname + location.search, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
          var m = r.ok && Date.parse(r.headers.get('Last-Modified') || '');
          if (!m || !(m > loaded)) return;
          if (document.getElementById('sheet').classList.contains('show')) stale = true; else location.reload();
        }).catch(function () {});
      }, 3000);  // a newer page shows within about 3 s; one HEAD request each time is cheap
    }
    labelTables(); new MutationObserver(labelTables).observe(document.body, { childList: true, subtree: true });
    // on a phone a diagram fits the width; this button changes it to the full size, which scrolls sideways
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('.fitbtn') : null; if (!t) return;
      var big = t.nextElementSibling.classList.toggle('big'); t.setAttribute('aria-pressed', String(big)); t.textContent = big ? 'Fit to screen' : 'Enlarge';
    });
    document.querySelectorAll('.dwrap').forEach(function (wrap) {
      var cardEl = wrap.parentNode, frame = wrap.firstChild, blk = P.blocks[+wrap.getAttribute('data-b')], full = cardEl.querySelector('.dfull');
      function press(btn) { btn.parentNode.querySelectorAll('button').forEach(function (o) { o.setAttribute('aria-pressed', String(o === btn)); }); }
      cardEl.querySelectorAll('[data-k]').forEach(function (t) { t.addEventListener('click', function () { press(t); frame.srcdoc = blk.options[+t.getAttribute('data-k')].srcdoc; }); });
      cardEl.querySelectorAll('[data-w]').forEach(function (t) { t.addEventListener('click', function () { press(t); frame.style.maxWidth = t.getAttribute('data-w'); }); });
      function setFull(on) { cardEl.classList.toggle('full', on); document.documentElement.classList.toggle('dlock', on); full.textContent = on ? 'Close' : 'Full size'; }
      full.addEventListener('click', function () { setFull(!cardEl.classList.contains('full')); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setFull(false); });
    });
    // a link to a place in a folded block opens the block first: the status, the next decision, the contents
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]'), t = a && document.getElementById(a.getAttribute('href').slice(1)), f = t && t.querySelector(':scope > details.bfold');
      if (f) f.open = true;
      for (var d = t && t.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    });
    // a part in a custom block shows its note under the view
    document.addEventListener('click', function (e) {
      var n = e.target.closest && e.target.closest('section.block .card [data-n]'), s = n && n.closest('section.block'), bi = s ? blockIds[s.id] : null, k = n && n.getAttribute('data-n'), t = bi != null ? (P.blocks[bi].notes || {})[k] : null, box = t != null && n.closest('.card').querySelector('.note');
      if (!box) return;
      n.closest('.card').querySelectorAll('[data-n]').forEach(function (x) { x.classList.toggle('on', x === n); x.setAttribute('aria-pressed', String(x === n)); });
      box.hidden = false; box.innerHTML = '<b>' + esc(k) + '.</b> ' + sp(pk('blocks[' + bi + '].notes', k), nl(t)); decorate(box);
    });
    document.querySelectorAll('.toc a').forEach(function (l) { l.addEventListener('click', function () { var d = document.querySelector(l.getAttribute('href') + ' details.fold'); if (d && !l.getAttribute('href').match(/decisions/)) d.open = true; }); });
    updateBar();
    var start = (location.hash || '').slice(1);
    if (N[start] && start !== (mapBlock && mapBlock.root)) openDirect(start);
    window.addEventListener('hashchange', function () { var id = (location.hash || '').slice(1); if (N[id] && id !== mapBlock.root) openDirect(id); else if (!id && current) goHome(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})();
