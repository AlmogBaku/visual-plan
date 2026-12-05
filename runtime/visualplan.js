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
  var store = { picks: {}, comments: {}, struck: {}, quotes: [] };
  function save() { try { localStorage.setItem('visual-plan:' + P.title, JSON.stringify(store)); } catch (e) {} }

  /* ---------- blocks ---------- */
  var KIND_TITLES = { today: 'Today', design: 'Design reference', map: 'Map', terms: 'Terms', traces: 'Traces', constraints: 'Constraints', data: 'Data models', decisions: 'Decisions', risks: 'Risks, and what changes for a reader', scope: 'Not in this plan', reused: 'Reused', section: '' };
  var TOC_TITLES = { today: 'Today', design: 'Design', map: 'Map', terms: 'Terms', traces: 'Traces', constraints: 'Constraints', data: 'Data models', decisions: 'Decisions', risks: 'Risks', scope: 'Not in this plan', reused: 'Reused' };

  var FOLDED = { terms: 1, traces: 1, constraints: 1, data: 1, risks: 1, reused: 1 };
  function commentBtn(key, label) {
    var has = store.comments[key] ? ' has' : '';
    return '<button type="button" class="cbtn' + has + '" data-c="' + esc(key) + '" data-label="' + esc(label || key) + '" title="Comment on this part">' + (has ? 'comment ✓' : 'comment') + '</button>';
  }
  function card(key, inner, label) { return '<div class="card">' + commentBtn(key, label || strip(inner).slice(0, 60)) + inner + '</div>'; }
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
    var id = b.id || b.kind + (b.kind === 'section' ? i : '');
    var title = b.title || KIND_TITLES[b.kind] || '';
    var fold = b.fold != null ? b.fold : !!FOLDED[b.kind] && P.profile !== 'explainer';
    var count = (b.rows || b.cards || b.items || b.risks || []).length;
    var bp = 'blocks[' + i + ']', tp = b.title ? pa(bp + '.title') : '';
    var h = '<section class="block" id="' + esc(id) + '">' + (fold ? '<details class="fold"><summary><h2 class="sec"' + tp + '>' + title + '</h2><span class="sum"' + (b.summary ? pa(bp + '.summary') : '') + '>' + (b.summary || (count ? count + ' inside' : '')) + '</span></summary>' : (title ? '<h2 class="sec"' + tp + '>' + title + '</h2>' : '')) + (b.sub ? '<p class="sub"' + pa(bp + '.sub') + '>' + nl(b.sub) + '</p>' : '');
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
          return (j ? '<span class="sep" aria-hidden="true">→</span>' : '') + '<div class="tcard">' + commentBtn(id + '/term/' + j, c.term) + '<span class="term ' + esc(c.cls || 'car') + '"' + pa(bp + '.cards[' + j + '].term') + '>' + esc(c.term) + '</span><b class="tt"' + pa(bp + '.cards[' + j + '].title') + '>' + c.title + '</b><p' + pa(bp + '.cards[' + j + '].text') + '>' + nl(c.text) + '</p>' + (c.example ? '<p class="ex"' + pa(bp + '.cards[' + j + '].example') + '>' + nl(c.example) + '</p>' : '') + '</div>';
        }).join('') + '</div>';
        if (b.extra && b.extra.length) h += '<div class="grid2" style="margin-top:14px">' + b.extra.map(function (x, j) { return card(id + '/' + j, '<h3' + pa(bp + '.extra[' + j + '].title') + '>' + x.title + '</h3><p' + pa(bp + '.extra[' + j + '].html') + '>' + nl(x.html) + '</p>', strip(x.title)); }).join('') + '</div>';
        break;
      case 'traces':
        if (b.calls) h += renderCalls(b.calls, id + '/calls'); // a trace can be cards alone
        if (b.cards && b.cards.length) h += '<div class="grid2"' + (b.calls ? ' style="margin-top:14px"' : '') + '>' + b.cards.map(function (c, j) { return card(id + '/' + j, '<h3>' + (c.badge ? tag(c.badge) : '') + sp(bp + '.cards[' + j + '].title', c.title) + '</h3><p' + pa(bp + '.cards[' + j + '].html') + '>' + nl(c.html) + '</p>', strip(c.title)); }).join('') + '</div>';
        break;
      case 'constraints':
        h += '<div class="tblwrap"><table class="deftable"><tr><th style="width:34%">Constraint</th><th style="width:20%">Applied by</th><th>Keep, or flag</th><th class="ccol"></th></tr>' +
             b.rows.map(function (r, k) { return '<tr><td' + pa(bp + '.rows[' + k + '].value') + '>' + nl(r.value) + '</td><td' + pa(bp + '.rows[' + k + '].by') + '>' + nl(r.by) + '</td><td>' + (r.badge ? tag(r.badge) : '') + sp(bp + '.rows[' + k + '].text', nl(r.text)) + '</td><td class="ccol">' + commentBtn(id + '/row/' + k, strip(r.value)) + '</td></tr>'; }).join('') + '</table></div>';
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
      default:
        h += '<div class="grid2' + (b.wide ? ' wide' : '') + '">' + (b.cards || []).map(function (c, j) { return card(id + '/' + j, (c.title ? '<h3' + pa(bp + '.cards[' + j + '].title') + '>' + c.title + '</h3>' : '') + sp(bp + '.cards[' + j + '].html', nl(c.html)), strip(c.title || '')); }).join('') + '</div>';
    }
    return h + (fold ? '</details>' : '') + '</section>';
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
      var rk = key + '#' + i, struck = store.struck[rk] ? ' struck' : '';
      var guides = ''; for (var d = 0; d < depth; d++) guides += '│  ';
      h += '<div class="cl-row ' + cls + struck + '" data-row="' + esc(rk) + '" data-name="' + esc(rest) + '"><span class="cl-rail" title="Strike this row">' + (mark.trim() || '') + '</span><span class="cl-tg">' + guides + '</span><span class="cl-nm">' + esc(rest) + '</span>' + (note ? '<span class="cl-note">' + esc(note) + '</span>' : '') + (loc ? '<span class="cl-loc">' + esc(loc) + '</span>' : '') + '</div>';
    });
    return h + '</div></div>';
  }

  /* ---------- decisions ---------- */
  function renderDecisions(b, id, bp) {
    var h = '';
    if (b.settled && b.settled.length) {
      h += '<details class="fold"><summary><h3 class="openhead">' + tag('settled') + b.settled.length + ' decisions taken</h3><span class="sum">what each follows from, and what was considered</span></summary><div class="tblwrap"><table class="deftable"><tr><th style="width:38%">Decision</th><th style="width:26%">Follows from</th><th>Considered</th><th class="ccol"></th></tr>' +
           b.settled.map(function (r, k) { return '<tr><td' + pa(bp + '.settled[' + k + '].decision') + '>' + nl(r.decision) + '</td><td' + pa(bp + '.settled[' + k + '].from') + '>' + nl(r.from) + '</td><td' + (nl(r.considered) ? pa(bp + '.settled[' + k + '].considered') : '') + '>' + (nl(r.considered) || '—') + '</td><td class="ccol">' + commentBtn(id + '/settled/' + k, strip(r.decision).slice(0, 60)) + '</td></tr>'; }).join('') + '</table></div></details>';
    }
    if (b.open && b.open.length) {
      h += '<h3 class="openhead">Open decisions · ' + b.open.length + '</h3><p class="sub">Click an option to see its details. Press <b>Choose</b> to answer. The first option is the recommendation.</p>';
      b.open.forEach(function (d, n) {
        var pick = store.picks[d.id], op = bp + '.open[' + n + ']';
        h += '<div class="dec" id="d-' + esc(d.id) + '" data-dec="' + esc(d.id) + '">' + commentBtn('decision/' + d.id, 'Decision ' + (n + 1) + ' · ' + strip(d.title)) + '<h3>' + tag(pick != null ? 'answered' : 'open') + (n + 1) + ' · ' + sp(op + '.title', d.title) + '</h3><p class="ctx"' + pa(op + '.context') + '>' + nl(d.context).replace(/(?:\s|<br>)*<b>(Why now|Known|Affected)/g, '<br><b>$1') + '</p><div class="opts">';
        d.options.forEach(function (o, i) {
          var chosen = pick === i, oo = op + '.options[' + i + ']';
          h += '<button type="button" class="opt" data-i="' + i + '" aria-expanded="' + (i === 0 && pick == null) + '">' + (i === 0 ? tag('recommended') : '') + sp(oo + '.label', o.label) + (chosen ? '<span class="pick">✓ your answer</span>' : '') + '</button>' +
               '<div class="optd' + ((i === 0 && pick == null) || chosen ? ' show' : '') + '"><dl><dt>How</dt><dd' + pa(oo + '.how') + '>' + nl(o.how) + '</dd><dt>Gains</dt><dd' + pa(oo + '.gains') + '>' + nl(o.gains) + '</dd><dt>Costs</dt><dd' + pa(oo + '.costs') + '>' + nl(o.costs) + '</dd><dt>Effort / risk</dt><dd' + pa(oo + '.effort') + '>' + nl(o.effort) + '</dd><dt>Reversible?</dt><dd' + pa(oo + '.reversible') + '>' + nl(o.reversible) + '</dd></dl><button type="button" class="btn choose" data-i="' + i + '">' + (chosen ? 'Chosen · undo' : 'Choose this option') + '</button></div>';
        });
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
    if (!store.quotes) store.quotes = [];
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
    current = id;
    var c = N[id], nid = np(id), detail = document.getElementById('detail'), h = '';
    h += '<div class="dt-head"><div><div class="badges">' + (c.badges || []).map(function (b, j) { return '<span class="bdg ' + esc(b[0]) + '">' + (b[1] ? '<b' + pa(nid + '.badges[' + j + '][1]') + '>' + esc(b[1]) + '</b>' : '') + sp(nid + '.badges[' + j + '][2]', esc(b[2])) + '</span>'; }).join('') + '</div>';
    h += '<h2' + pa(nid + '.title') + '>' + esc(c.title) + '</h2></div><div class="dt-actions">' + commentBtn('node/' + id, strip(c.title)) + '<button class="btn" type="button" data-back>← Back</button></div></div>';
    if (c.one) h += '<p class="one"' + pa(nid + '.one') + '>' + nl(c.one) + '</p>';
    var hasPorts = c['in'] || c.out;
    h += '<div class="io' + (hasPorts ? '' : ' noports') + '">' + (c['in'] ? portHtml('Input', c['in'], 'From', nid + '.in') : '') +
         '<div class="inside"><div class="cap">Inside · click a part to read about it</div>' + viewHtml(c.view, 'node/' + id, nid + '.view') + '<div class="note" id="note" hidden></div></div>' +
         (c.out ? portHtml('Output', c.out, 'To', nid + '.out') : '') + '</div>';
    if (c.example) h += '<div class="cols"><div><div class="lbl"' + (c.exampleLabel ? pa(nid + '.exampleLabel') : '') + '>' + esc(c.exampleLabel || 'Example') + '</div><div class="box"><pre' + pa(nid + '.example') + '>' + esc(c.example) + '</pre></div></div></div>';
    var sib = siblings(id), i = sib.indexOf(id);
    if (sib.length > 1) { var prev = sib[(i - 1 + sib.length) % sib.length], next = sib[(i + 1) % sib.length]; h += '<div class="nav"><button type="button" class="btn" data-go="' + esc(prev) + '">← ' + sp(np(prev) + '.title', esc(N[prev].title)) + '</button><button type="button" class="btn" data-go="' + esc(next) + '">' + sp(np(next) + '.title', esc(N[next].title)) + ' →</button></div>'; }
    detail.innerHTML = h;
    var note = detail.querySelector('#note');
    function show(name) {
      detail.querySelectorAll('[data-n]').forEach(function (b) { var on = b.getAttribute('data-n') === name; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', on); });
      detail.querySelectorAll('.marrows li').forEach(function (li) { li.classList.toggle('on', li.getAttribute('data-from') === name); });
      var text = (c.notes || {})[name];
      if (text == null) { note.hidden = true; return; }
      var child = (c.children || {})[name];
      note.hidden = false;
      note.innerHTML = '<b>' + esc(name) + '.</b> ' + sp(pk(nid + '.notes', name), nl(text)) + (child && N[child] ? '<div><button type="button" class="btn go" data-go="' + esc(child) + '">Open: ' + sp(np(child) + '.title', esc(N[child].title)) + ' →</button></div>' : '');
      bindGo(note);
    }
    var first = detail.querySelector('[data-n]');
    if (first) show(first.getAttribute('data-n'));
    detail.querySelectorAll('[data-n]').forEach(function (b) { b.onclick = function () { show(b.getAttribute('data-n')); }; });
    detail.querySelector('[data-back]').onclick = function () { var p = parentOf[id]; if (p && p !== mapBlock.root) openDirect(p); else goHome(); };
    bindGo(detail); bindComments(detail); bindCalls(detail);
  }
  function bindGo(root) { root.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); openDirect(b.getAttribute('data-go')); }; }); }
  function crumbs(id) {
    var c = document.getElementById('crumbs'); if (!c) return;
    var chain = []; var cur = id; while (cur && cur !== mapBlock.root) { chain.unshift(cur); cur = parentOf[cur]; }
    var h = '<button type="button" data-home' + (N[mapBlock.root].title ? pa(np(mapBlock.root) + '.title') : '') + '>' + esc(N[mapBlock.root].title || 'Overview') + '</button>';
    chain.forEach(function (k, i) { h += '<span>›</span>' + (i === chain.length - 1 ? '<span' + pa(np(k) + '.title') + '>' + esc(N[k].title) + '</span>' : '<button type="button" data-go="' + esc(k) + '"' + pa(np(k) + '.title') + '>' + esc(N[k].title) + '</button>'); });
    c.innerHTML = h; c.querySelector('[data-home]').onclick = goHome; bindGo(c);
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
    var c = document.getElementById('crumbs'); if (c) c.scrollIntoView({ block: 'start' });
  }
  function goHome() {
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
  function bindComments(root) {
    root.querySelectorAll('.cbtn').forEach(function (b) {
      b.onclick = function () {
        var key = b.getAttribute('data-c'), host = b.closest('.dt-actions') ? b.closest('.detail') : b.parentElement, box = host.querySelector('.cbox');
        if (box) { box.remove(); return; }
        box = el('<div class="cbox"><label>Comment on ' + esc(b.getAttribute('data-label')) + '<textarea placeholder="What should change, or what is unclear">' + esc(store.comments[key] || '') + '</textarea></label></div>');
        if (b.closest('.dt-actions')) host.querySelector('.dt-head').insertAdjacentElement('afterend', box); else host.appendChild(box);
        var ta = box.querySelector('textarea'); ta.focus();
        ta.oninput = function () { store.comments[key] = ta.value.trim(); b.classList.toggle('has', !!store.comments[key]); b.textContent = store.comments[key] ? 'comment ✓' : 'comment'; save(); updateBar(); };
      };
    });
  }
  function bindCalls(root) {
    root.querySelectorAll('.cl-rail').forEach(function (r) {
      r.onclick = function () { var row = r.parentElement, k = row.getAttribute('data-row'); store.struck[k] = store.struck[k] ? '' : row.getAttribute('data-name'); row.classList.toggle('struck', !!store.struck[k]); save(); updateBar(); };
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
      dec.querySelectorAll('.choose').forEach(function (c) {
        c.onclick = function () {
          var i = +c.getAttribute('data-i');
          if (store.picks[id] === i) { delete store.picks[id]; i = -1; } else store.picks[id] = i;
          save();
          dec.querySelectorAll('.opt').forEach(function (o, k) { var p = o.querySelector('.pick'); if (p) p.remove(); if (k === i) o.insertAdjacentHTML('beforeend', '<span class="pick">✓ your answer</span>'); });
          dec.querySelectorAll('.choose').forEach(function (x, k) { x.textContent = k === i ? 'Chosen · undo' : 'Choose this option'; });
          var t = dec.querySelector('h3 .tag'), st = i < 0 ? 'open' : 'answered'; if (t) { t.className = 'tag ' + st; t.textContent = st; }
          updateBar();
        };
      });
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
  /* ---------- a comment on selected text ---------- */
  // The reader selects any text on the page; an icon shows under the selection and opens a box for the comment.
  // The comment keeps the selected words and the part of the page they are in (the label of the nearest comment control).
  function whereOf(node) {
    for (var e = node && node.nodeType === 1 ? node : node && node.parentElement; e && e !== document.body; e = e.parentElement) {
      var b = e.classList.contains('detail') ? e.querySelector('.dt-actions .cbtn') : e.tagName === 'TR' ? e.querySelector('.ccol .cbtn') : e.querySelector(':scope > .cbtn');
      if (b) return b.getAttribute('data-label');
      if (e.classList.contains('block')) { var h2 = e.querySelector('h2'); if (h2) return h2.textContent.replace(/\s+/g, ' ').trim(); }
    }
    return 'The opening';
  }
  function pickSelection() {
    var s = window.getSelection(); if (!s || s.isCollapsed || !s.rangeCount) return null;
    var r = s.getRangeAt(0), a = r.commonAncestorContainer, ae = a.nodeType === 1 ? a : a.parentElement;
    if (!ae || !ae.closest('.wrap') || ae.closest('textarea, .cbox, #qlist')) return null;
    var quote = s.toString().replace(/\s+/g, ' ').trim(); if (!quote) return null;
    if (quote.length > 240) quote = quote.slice(0, 240) + '…';
    var rects = r.getClientRects();
    return { quote: quote, where: whereOf(r.startContainer), rect: rects.length ? rects[rects.length - 1] : r.getBoundingClientRect() };
  }
  function renderQuotes() {
    var box = document.getElementById('qlist'); box.hidden = !store.quotes.length;
    box.innerHTML = '<h2 class="sec">Your comments on selected text</h2>' + store.quotes.map(function (q, i) {
      return '<div class="card qitem"><button type="button" class="cbtn" data-qdel="' + i + '">remove</button><p class="qw">' + esc(q.where) + '</p><blockquote>' + esc(q.quote) + '</blockquote><p>' + esc(q.text).replace(/\n/g, '<br>') + '</p></div>';
    }).join('');
    box.querySelectorAll('[data-qdel]').forEach(function (b) { b.onclick = function () { store.quotes.splice(+b.getAttribute('data-qdel'), 1); save(); renderQuotes(); updateBar(); }; });
  }
  function bindQuotes() {
    var btn = document.getElementById('qbtn'), pop = document.getElementById('qpop'), ta = pop.querySelector('textarea'), cur = null, down = false, timer;
    function place(elm, rect) {
      elm.hidden = false;
      var w = elm.offsetWidth, x = Math.min(Math.max(8, rect.right - w / 2), document.documentElement.clientWidth - w - 8);
      elm.style.left = (x + window.scrollX) + 'px'; elm.style.top = (rect.bottom + window.scrollY + 6) + 'px';
    }
    function check() { if (!pop.hidden) return; cur = pickSelection(); if (cur) place(btn, cur.rect); else btn.hidden = true; }
    function close() { pop.hidden = true; }
    function add() {
      var t = ta.value.trim(); if (!t) { ta.focus(); return; }
      store.quotes.push({ quote: cur.quote, where: cur.where, text: t }); save(); close(); renderQuotes(); updateBar();
    }
    // while the pointer is down the selection still changes; the icon waits for the end of the drag
    document.addEventListener('pointerdown', function () { down = true; });
    ['pointerup', 'pointercancel'].forEach(function (ev) { document.addEventListener(ev, function () { down = false; setTimeout(check, 0); }); });
    document.addEventListener('selectionchange', function () { clearTimeout(timer); timer = setTimeout(function () { if (!down) check(); }, 200); });
    btn.onmousedown = function (e) { e.preventDefault(); };   // a press on the icon must not clear the selection
    btn.onclick = function () { if (!cur) return; btn.hidden = true; pop.querySelector('.qq').textContent = cur.quote; ta.value = ''; place(pop, cur.rect); ta.focus(); };
    pop.querySelector('[data-q="add"]').onclick = add;
    pop.querySelector('[data-q="cancel"]').onclick = close;
    ta.onkeydown = function (e) { if (e.key === 'Escape') close(); else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add(); };
  }
  /* ---------- respond ---------- */
  function countComments() { return Object.keys(store.comments).filter(function (k) { return store.comments[k]; }).length + store.quotes.length; }
  // The bar answers one question: what does the person do next? It shows where they are, and the one
  // action that fits. `sends` is true when the page can send the response itself; else the action copies it.
  var barState = { sends: false, confirming: false };
  function plural(n, w) { return n + ' ' + w + (n > 1 ? 's' : ''); }
  function updateBar() {
    var bar = document.getElementById('bar'); if (!bar) return;
    var sent = document.getElementById('sent'); sent.textContent = ''; sent.className = 'sent';
    var n = openDecs.length, open = openDecs.filter(function (d) { return store.picks[d.id] == null; }), left = open.length;
    var c = countComments(), k = Object.keys(store.struck).filter(function (x) { return store.struck[x]; }).length;
    var notes = [c ? plural(c, 'comment') : '', k ? plural(k, 'struck row') : ''].filter(Boolean).join(' and ');
    var written = c + k + (n - left) > 0, verb = barState.sends ? 'Send' : 'Copy', st, acts;
    if (barState.confirming) {
      st = '<b>One more tap locks this design.</b> The agent then starts the work.';
      acts = [['cancel', 'Cancel', ''], ['confirm', 'Confirm lock', 'ok ask']];
    } else if (left) {
      st = left + ' of ' + plural(n, 'decision') + ' to answer' + (notes ? ' · ' + notes : '') + ' · <a href="#d-' + esc(open[0].id) + '">go to the next</a>';
      acts = [['send', verb + ' answers', written ? '' : 'off']];
    } else if (n) {
      st = (n > 1 ? 'All ' + n + ' decisions answered' : 'The decision is answered') + (notes ? ' · ' + notes : '');
      acts = [['send', verb + ' answers', 'send']];
    } else if (notes) {
      st = notes.charAt(0).toUpperCase() + notes.slice(1) + ' to send';
      acts = [['send', verb + ' comments', 'send']];
    } else if (decBlock) {
      st = 'Every decision is settled';
      acts = [['lock', 'Lock design', 'ok']];
    } else {
      st = 'Comment on any part';
      acts = [['send', verb + ' comments', 'off']];
    }
    bar.classList.toggle('confirm', barState.confirming);
    bar.querySelector('.state').innerHTML = st;
    bar.querySelector('.acts').innerHTML = acts.map(function (x) { return '<button type="button" class="btn ' + (x[2] === 'off' ? '' : x[2]) + '" data-act="' + x[0] + '"' + (x[2] === 'off' ? ' disabled' : '') + '>' + x[1] + '</button>'; }).join('');
  }

  function responseMarkdown(lock) {
    var out = ['# Re: ' + P.title, ''];
    if (openDecs.length) {
      out.push('## Decisions');
      openDecs.forEach(function (d, n) {
        var i = store.picks[d.id];
        if (i == null) { out.push((n + 1) + '. [' + d.id + '] ' + strip(d.title) + ' → _not answered_'); return; }
        var o = d.options[i];
        out.push((n + 1) + '. [' + d.id + '] ' + strip(d.title) + ' → **' + strip(o.label) + '**' + (i === 0 ? '  _(the recommendation)_' : '  _(recommended was ' + strip(d.options[0].label) + ')_'));
      });
      out.push('');
    }
    var struck = Object.keys(store.struck).filter(function (k) { return store.struck[k]; });
    if (struck.length) {
      out.push('## Struck');
      struck.forEach(function (k) { out.push('- ' + store.struck[k]); });
      out.push('');
    }
    var cs = Object.keys(store.comments).filter(function (k) { return store.comments[k]; });
    if (cs.length || store.quotes.length) {
      out.push('## Comments');
      cs.forEach(function (k) { var b = document.querySelector('[data-c="' + k.replace(/"/g, '\\"') + '"]'); out.push('- **' + (b ? b.getAttribute('data-label') : k) + '**'); store.comments[k].split('\n').forEach(function (l) { out.push('  > ' + l); }); });
      store.quotes.forEach(function (q) { out.push('- **' + q.where + '** › "' + q.quote + '"'); q.text.split('\n').forEach(function (l) { out.push('  > ' + l); }); });
      out.push('');
    }
    var left = openDecs.filter(function (d) { return store.picks[d.id] == null; }).length;
    if (!decBlock) return out.join('\n').replace(/\n+$/, '');
    out.push('## Lock'); out.push(lock ? 'locked' : (openDecs.length ? (left ? 'not yet: ' + left + ' decision(s) not answered' : 'ready: all decisions answered; move them to the settled table and offer the lock') : 'not locked'));
    return out.join('\n');
  }
  function openSheet(lock) {
    var sheet = document.getElementById('sheet'); sheet.classList.add('show');
    var ta = sheet.querySelector('textarea'); ta.value = responseMarkdown(lock); document.getElementById('copied').textContent = '';
  }

  /* ---------- page ---------- */
  function render() {
    // A host that wraps the page in its own document (the claude.ai Artifact tool) leaves the page's <style>,
    // <title> and <meta> in its <body>; move them to <head> before the body is replaced, or the page loses its CSS.
    document.body.querySelectorAll('style, title, meta').forEach(function (el) { document.head.appendChild(el); });
    P = window.PLAN;
    if (!P) { document.body.innerHTML = '<p style="padding:24px">No plan data: window.PLAN is missing.</p>'; return; }
    init();
    var h = '<div class="wrap"><h1>' + sp('title', esc(P.title)) + (P.status ? (openDecs.length ? '<a class="tag ' + esc(P.status.badge) + '" href="#decisions"' + pa('status.text') + '>' + esc(P.status.text) + '</a>' : tag(P.status.badge, P.status.text, 'status.text')) : '') + '</h1>';
    if (P.opening) h += '<p class="opening"' + pa('opening') + '>' + nl(P.opening) + '</p>';
    if (P.done) h += '<p class="done"><b>Done when</b> ' + sp('done', nl(P.done)) + '</p>';
    if (P.examples && P.examples.length) h += '<div class="exstrip" role="note"><b>Examples on this page.</b> ' + sp('examplesNote', nl(P.examplesNote)) + P.examples.map(function (e, j) { return '<span class="exb"><b' + pa('examples[' + j + '].name') + '>' + esc(e.name) + '</b>' + sp('examples[' + j + '].text', nl(e.text)) + '</span>'; }).join('') + '</div>';
    if (P.blocks.length > 4) h += '<nav class="toc" aria-label="Sections">' + P.blocks.map(function (b, i) { var id = b.id || b.kind + (b.kind === 'section' ? i : ''); var label = b.title && b.kind === 'section' ? b.title : (TOC_TITLES[b.kind] || b.title || b.kind); if (b.kind === 'decisions' && openDecs.length) label += ' · ' + openDecs.length + ' open'; return '<a href="#' + esc(id) + '"' + (b.kind === 'section' && b.title ? pa('blocks[' + i + '].title') : '') + '>' + esc(label) + '</a>'; }).join('') + '</nav>';
    h += P.blocks.map(renderBlock).join('');
    h += '<section class="block" id="qlist" hidden></section></div>';
    h += '<button type="button" class="qbtn" id="qbtn" hidden aria-label="Comment on the selected text" title="Comment on the selected text"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 4h14v9H9l-4 3v-3H3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>';
    h += '<div class="qpop" id="qpop" hidden><blockquote class="qq"></blockquote><textarea aria-label="Your comment on the selected text" placeholder="What should change, or what is unclear"></textarea><div class="row"><button type="button" class="btn pri" data-q="add">Add comment</button><button type="button" class="btn" data-q="cancel">Cancel</button></div></div>';
    h += '<div class="bar" id="bar"><span class="state"></span><span class="sent" id="sent" role="status"></span><span class="acts"></span></div>';
    h += '<div class="sheet" id="sheet"><div class="pane"><h2>Your response</h2><p class="sub">Copy this text and paste it in the chat. Your answers and struck rows are decisions; your comments are feedback.</p><textarea readonly aria-label="Your response, as text to paste in the chat"></textarea><div class="row"><button type="button" class="btn pri" id="copy">Copy response</button><button type="button" class="btn" id="close">Close</button><span class="sub" id="copied"></span></div></div></div>';
    document.body.innerHTML = h;
    renderMap(); bindStory();
    bindComments(document); bindCalls(document); bindDecisions(document); bindGo(document);
    renderQuotes(); bindQuotes();
    document.getElementById('copy').onclick = function () {
      var ta = document.querySelector('#sheet textarea'); ta.select();
      var done = function () { document.getElementById('copied').textContent = 'copied'; };
      if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(done, function () { document.execCommand('copy'); done(); }); else { document.execCommand('copy'); done(); }
    };
    document.getElementById('close').onclick = function () { document.getElementById('sheet').classList.remove('show'); if (stale) location.reload(); };
    // A page that is served can send the response itself, and reloads when a newer page takes its place.
    // A page opened as a file cannot: its action copies the response, for the person to paste in the chat.
    var stale = false, note = document.getElementById('sent'), bar = document.getElementById('bar');
    function send(lock) {
      note.textContent = 'Sending…';
      fetch('_respond', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: responseMarkdown(lock) }).then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (j) {
        // The response is kept until the agent reads it, so an agent that is at work is not a failure.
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
    document.querySelectorAll('.toc a').forEach(function (l) { l.addEventListener('click', function () { var d = document.querySelector(l.getAttribute('href') + ' details.fold'); if (d && !l.getAttribute('href').match(/decisions/)) d.open = true; }); });
    updateBar();
    var start = (location.hash || '').slice(1);
    if (N[start] && start !== (mapBlock && mapBlock.root)) openDirect(start);
    window.addEventListener('hashchange', function () { var id = (location.hash || '').slice(1); if (N[id] && id !== mapBlock.root) openDirect(id); else if (!id && current) goHome(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})();
