/* game.js: story runner, dialogue, choices, objective, trial bench hand-off, journal, rewind, save. */
var Game = (function () {
  'use strict';
  var el = TestLab.el;
  var $ = function (id) { return document.getElementById(id); };
  var SAVE_KEY = 'co10g19.journey.v1';
  var META_KEY = 'co10g19.journey.meta.v1';
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reducedMotion() { return !!(mq && mq.matches); }

  var S = {
    mode: 'boot', overlay: null, journey: null, ephemeral: false, areaId: null, at: null, pending: null,
    line: 0, type: null, presented: false, actions: [], unlockAt: 0, ticket: 0, busy: false, lab: null,
    portrait: null, portraitKey: null, returnFocus: null, travelTimer: 0, bannerTimer: 0, hashOwn: null
  };

  /* ---------- storage (may be blocked when opened from disk) ---------- */
  function load(key) {
    try { var s = window.localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function store(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* play on without saving */ }
  }
  var meta = load(META_KEY) || {};
  if (!meta.endings) meta.endings = {};

  function assign() {
    var out = {}, i, k, src;
    for (i = 0; i < arguments.length; i++) {
      src = arguments[i];
      if (src) for (k in src) if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k];
    }
    return out;
  }
  function has(obj, key) { return !!obj && Object.prototype.hasOwnProperty.call(obj, key); }
  function clip(text, n) { text = String(text || ''); return text.length > n ? text.slice(0, n - 1).replace(/\s+\S*$/, '') + '\u2026' : text; }

  /* ---------- journey tree ---------- */
  function mkItem(n, p, k, via, f) { return { n: n, p: p, k: k, via: via, f: f, kids: [] }; }
  function newJourney() { return { items: [mkItem(STORY.start, null, null, '', assign(STORY.flags))], cur: 0 }; }
  function study() {
    return S.journey.items[0].study ||= { started: Date.now(), log: [] };
  }
  function item() { return S.journey.items[S.journey.cur]; }
  function nodeOf(it) { return STORY.nodes[it.n]; }
  function stepTo(nodeId, key, via, flags) {
    var j = S.journey, from = item(), i, c;
    for (i = 0; i < from.kids.length; i++) {
      c = j.items[from.kids[i]];
      if (c.k === key && c.n === nodeId) { j.cur = from.kids[i]; c.arrived = false; c.f = flags; return; }
    }
    j.items.push(mkItem(nodeId, j.cur, key, via, flags));
    from.kids.push(j.items.length - 1);
    j.cur = j.items.length - 1;
  }
  function meets(cond, flags) {
    for (var k in cond) {
      var want = cond[k], got = flags[k];
      if (got === undefined) got = typeof want === 'boolean' ? false : typeof want === 'number' ? 0 : got;
      if (got !== want) return false;
    }
    return true;
  }
  function persist() {
    if (S.ephemeral || !S.journey) return;
    store(SAVE_KEY, { v: 1, sig: STORY.title, items: S.journey.items, cur: S.journey.cur });
  }
  function savedJourney() {
    var d = load(SAVE_KEY);
    if (!d || d.v !== 1 || d.sig !== STORY.title || !Array.isArray(d.items) || !d.items[d.cur]) return null;
    /* children are always stored after their parent, so a damaged save cannot form a loop */
    var ok = d.items.every(function (it, i) {
      return it && has(STORY.nodes, it.n) && it.f && (i ? it.p >= 0 && it.p < i : it.p === null) &&
        Array.isArray(it.kids) && it.kids.every(function (k) { return k > i && !!d.items[k]; });
    });
    return ok ? { items: d.items, cur: d.cur } : null;
  }

  /* ---------- screen reader line ---------- */
  function announce(text) {
    var live = $('live');
    live.appendChild(el('p', { text: text }));
    while (live.childNodes.length > 4) live.removeChild(live.firstChild);
  }

  /* ---------- modes ---------- */
  function syncPause() { World.setPaused(!(S.mode === 'travel' && !S.overlay)); }
  /* Optional World extra: keep the hero framed above the conversation box. */
  function updateInset() {
    if (typeof World.setInset === 'function') World.setInset(S.mode === 'talk' ? $('dialogue').offsetHeight + 14 : 0);
  }
  function setMode(mode) {
    S.mode = mode;
    document.body.setAttribute('data-mode', mode);
    $('title').hidden = mode !== 'title';
    $('dialogue').hidden = mode !== 'talk';
    $('lab').hidden = mode !== 'test';
    $('ending').hidden = mode !== 'ending';
    $('objective').hidden = mode !== 'travel';
    $('hud').hidden = mode === 'title' || mode === 'boot';
    if (mode !== 'travel') { clearTimeout(S.travelTimer); $('btn-skip').hidden = true; }
    syncPause();
    updateInset();
  }
  function focus(node) { if (node && node.focus) node.focus({ preventScroll: true }); }
  function transition(use, fn) {
    var fade = $('fade');
    if (!use || reducedMotion()) { S.busy = false; fade.classList.remove('on'); fn(); return; }
    S.busy = true;
    fade.classList.add('on');
    setTimeout(function () { S.busy = false; fn(); fade.classList.remove('on'); }, 420);
  }
  var MOOD = { day: '\u2600', dusk: '\u25d0', night: '\u263e' };
  function showPlace(area) {
    $('place-glyph').textContent = MOOD[area.mood] || '\u25c6';
    $('place-name').textContent = area.name;
  }
  function banner(area) {
    var b = $('banner');
    b.textContent = '';
    b.appendChild(el('span', { text: MOOD[area.mood] || '\u25c6' }));
    b.appendChild(el('strong', { text: area.name }));
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
    clearTimeout(S.bannerTimer);
    S.bannerTimer = setTimeout(function () { b.classList.remove('show'); }, 2800);
    announce('You are in ' + area.name + '.');
  }

  /* ---------- moving through the story ---------- */
  function closeLab() { if (S.lab) { S.lab.destroy(); S.lab = null; } }
  function teleportNear(area, markerId) {
    var m = area.markers[markerId];
    if (typeof World.placeBy === 'function' && World.placeBy(markerId)) return;
    World.teleport(m.x, Math.min((area.h || 44) - 2, m.y + 2));
  }
  function lastMarker(it) {
    var here = nodeOf(it).area, p = it.p, seen = 0;
    while (p !== null && p !== undefined && seen++ < S.journey.items.length) {
      var up = S.journey.items[p], nd = nodeOf(up), area = STORY.areas[nd.area];
      if (nd.area === here && nd.marker && area.markers && area.markers[nd.marker]) return nd.marker;
      p = up.p;
    }
    return null;
  }

  /* what the road has already done to the world: read back along the path taken */
  function syncWorld(it) {
    var nd = nodeOf(it), bridge = null, horse = false, p = it;
    while (p) {
      var pn = nodeOf(p);
      if (!bridge && pn.bridge) bridge = pn.bridge;
      if (p !== it && pn.gain === 'horse') horse = true;
      p = p.p === null || p.p === undefined ? null : S.journey.items[p.p];
    }
    World.setBridge(bridge || 'ok');
    var at = horse ? World.hideMarker('horse') : null;
    World.setCompanion(horse && !nd.mounted, at);
  }

  function enter(opts) {
    opts = opts || {};
    var it = item(), nd = nodeOf(it), area = STORY.areas[nd.area];
    var changes = !!opts.reload || S.areaId !== nd.area;
    var ticket = ++S.ticket;
    closeLab();
    transition(changes && S.mode !== 'boot', function () {
      if (ticket !== S.ticket) return;
      if (changes) { World.loadArea(area); S.areaId = nd.area; S.at = null; }
      World.setMounted(!!nd.mounted);
      syncWorld(it);
      showPlace(area);
      var marker = nd.marker && area.markers ? area.markers[nd.marker] : null;
      var here = nd.area + '/' + nd.marker;
      if (opts.restore) {
        if (marker && (opts.direct || it.arrived)) { teleportNear(area, nd.marker); S.at = here; }
        else { var prev = lastMarker(it); if (prev) teleportNear(area, prev); }
      }
      var walk = marker && !opts.direct && !(opts.restore && it.arrived) && S.at !== here;
      if (changes) banner(area);
      if (walk) travel(nd.marker, marker);
      else open();
    });
  }

  function travel(markerId, marker) {
    var it = item();
    it.arrived = false;
    S.pending = markerId;
    S.at = null;
    var verb = nodeOf(it).mounted ? 'Ride to' : 'Walk to';
    $('obj-verb').textContent = verb;
    $('obj-label').textContent = marker.label || markerId;
    $('btn-skip').hidden = true;
    setMode('travel');
    clearTimeout(S.travelTimer);
    S.travelTimer = setTimeout(function () { if (S.mode === 'travel') $('btn-skip').hidden = false; }, 40000);
    persist();
    focus($('world'));
    announce('Objective: ' + verb + ' ' + (marker.label || markerId) + '. Use the arrow keys or WASD, tap the ground, or press G to be taken there.');
    World.setTarget(markerId);
  }
  function onReach(id) {
    if (S.mode !== 'travel' || id !== S.pending) return;
    S.at = nodeOf(item()).area + '/' + id;
    S.pending = null;
    open();
  }
  function go() {
    if (S.mode !== 'travel' || S.overlay) return;
    announce('Heading there.');
    clearTimeout(S.travelTimer);
    S.travelTimer = setTimeout(function () { if (S.mode === 'travel') $('btn-skip').hidden = false; }, 15000);
    focus($('world'));
    World.goToTarget();
  }
  function skipTravel() {
    if (S.mode !== 'travel') return;
    var nd = nodeOf(item()), area = STORY.areas[nd.area], id = S.pending;
    S.at = nd.area + '/' + id;
    S.pending = null;
    teleportNear(area, id);
    open();
  }

  /* ---------- dialogue ---------- */
  function open() {
    var it = item(), nd = nodeOf(it);
    it.arrived = true;
    S.pending = null;
    S.line = 0;
    S.presented = false;
    S.actions = [];
    World.setTarget(null);
    setMode('talk');
    persist();
    showLine();
  }
  function showLine() {
    var nd = nodeOf(item());
    var who = nd.speaker && STORY.characters ? STORY.characters[nd.speaker] : null;
    var lines = nd.lines || [];
    var text = lines[S.line] || '';
    var name = $('speaker');
    name.textContent = who ? who.name : '';
    name.hidden = !who;
    S.portrait = who ? who.sprite : null;
    $('dialogue').classList.toggle('narration', !who);
    $('choices').textContent = '';
    $('field-note').hidden = true;
    $('line-count').textContent = lines.length > 1 ? (S.line + 1) + ' / ' + lines.length : '';
    $('line-shown').textContent = '';
    $('line-rest').textContent = text;
    S.type = { text: text, i: 0, next: performance.now() + 140, done: false };
    $('dialogue').classList.toggle('speaking', !!who);
    var next = $('btn-next');
    next.hidden = false;
    next.textContent = 'Skip \u25b8\u25b8';
    focus(next);
    if (text) announce((who ? who.name + ': ' : '') + text);
    if (reducedMotion() || meta.instant || !text) completeLine();
    updateInset();
  }
  function completeLine() {
    var t = S.type;
    if (!t) return;
    t.done = true;
    t.i = t.text.length;
    $('dialogue').classList.remove('speaking');
    $('line-shown').textContent = t.text;
    $('line-rest').textContent = '';
    var lines = nodeOf(item()).lines || [];
    var next = $('btn-next');
    if (S.line < lines.length - 1) { next.hidden = false; next.textContent = 'Continue \u25bc'; }
    else { next.hidden = true; presentActions(); }
  }
  function advance() {
    if (S.mode !== 'talk' || S.busy || S.overlay) return;
    if (S.type && !S.type.done) { completeLine(); return; }
    var lines = nodeOf(item()).lines || [];
    if (S.line < lines.length - 1) { S.line++; showLine(); }
  }

  function presentActions() {
    if (S.presented) return;
    S.presented = true;
    var it = item(), nd = nodeOf(it), actions = [];
    var test = nd.test && STORY.tests ? STORY.tests[nd.test] : null;
    it.seen = true;
    persist();
    if (test) actions.push({ label: 'Open the trial bench: ' + test.object, cls: 'bench', run: planLab });
    else if (nd.ending) actions.push({ label: 'See how this journey ends', cls: 'bench', run: showEnding });
    else {
      (nd.choices || []).forEach(function (c, i) {
        if (!meets(c['if'], it.f)) return;
        actions.push({ label: c.label, run: function () {
          stepTo(c.next, 'c' + i, c.label, assign(it.f, c.set));
          enter();
        } });
      });
    }
    if (!actions.length) actions.push({ label: 'The road ends here. Open the journal', run: function () { openOverlay('journal'); } });
    S.actions = actions;
    S.unlockAt = performance.now() + 280;
    var box = $('choices');
    box.textContent = '';
    actions.forEach(function (a, i) {
      box.appendChild(el('li', null, el('button', { type: 'button', cls: 'choice ' + (a.cls || ''), onclick: function () { pick(i); } },
        el('kbd', { 'aria-hidden': 'true', text: String(i + 1) }), el('span', { text: a.label }))));
    });
    if (typeof nd.lesson === 'string' && nd.lesson) { $('field-note').textContent = nd.lesson; $('field-note').hidden = false; }
    updateInset();
    focus(box.querySelector('button'));
    announce((actions.length > 1 ? 'Your choices. ' : '') + actions.map(function (a, i) { return (i + 1) + ': ' + a.label; }).join('. ') + '.');
  }
  function pick(i) {
    if (S.busy || S.overlay || S.mode !== 'talk' || performance.now() < S.unlockAt) return;
    var a = S.actions[i];
    if (a) a.run();
  }

  /* ---------- trial bench ---------- */
  function planLab() {
    var it=item(), id=nodeOf(it).test;
    Study.plan(STORY.tests[id],id,it,persist,openLab,study());
  }
  function openLab(restore) {
    var it = item(), nd = nodeOf(it), test = STORY.tests[nd.test];
    closeLab();
    setMode('test');
    S.lab = TestLab.mount($('lab'), test, {
      id: nd.test,
      announce: announce,
      instant: reducedMotion,
      retry: function(){ openLab(true); },
      replan: planLab,
      previous: restore && it.trials ? it.trials.rows : [],
      plan: it.plan,
      review: function(result,advance) {
        Study.review(nd.test,test,it,result,study(),persist,planLab,advance);
      },
      ran: function (result) { it.trials = { id: nd.test, rows: result.rows, caught: result.caught }; persist(); },
      done: function (result) {
        var next = result.caught ? test.onCaught : test.onMissed;
        closeLab();
        if (!has(STORY.nodes, next)) { open(); openOverlay('journal'); return; }
        stepTo(next, result.caught ? 't1' : 't0', result.caught ? 'Your trials caught the flaw' : 'The flaw slipped past your trials', assign(it.f));
        enter();
      }
    });
    S.lab.focus();
    announce('Trial bench: ' + test.object + '. The promise: ' + test.promise);
  }

  /* ---------- ending ---------- */
  function endingNodes() { return Object.keys(STORY.nodes).filter(function (id) { return !!STORY.nodes[id].ending; }); }
  function foundEndings() { return endingNodes().filter(function (id) { return meta.endings[id]; }).length; }
  function tally() {
    var seen = 0, ran = 0, caught = 0;
    S.journey.items.forEach(function (it) {
      seen++;
      if (it.trials) { ran++; if (it.trials.caught) caught++; }
    });
    return { moments: seen, ran: ran, caught: caught };
  }
  function stat(value, label) { return el('div', { cls: 'stat' }, el('b', { text: String(value) }), el('span', { text: label })); }
  function showEnding() {
    var it = item(), end = nodeOf(it).ending;
    meta.endings[it.n] = true;
    store(META_KEY, meta);
    persist();
    var t = tally(), root = $('ending');
    root.textContent = '';
    var again = el('button', { type: 'button', cls: 'btn primary', text: 'Walk a different path', onclick: function () { openOverlay('journal'); } });
    root.appendChild(el('div', { cls: 'panel end-card' },
      el('span', { cls: 'kicker', text: 'The journey ends' }),
      el('h2', { id: 'end-title', text: end.title }),
      el('p', { cls: 'identity', text: end.identity }),
      el('div', { cls: 'stats' },
        stat(t.moments, 'moments lived'),
        stat(t.caught + ' / ' + t.ran, 'flaws caught'),
        stat(foundEndings() + ' / ' + endingNodes().length, 'endings found')),
      el('div', { cls: 'row' },
        el('button', {type:'button', cls:'btn primary',text:'After the journey',onclick:function(){
          Study.check(study(),'post',persist,function(){ Study.report(study()); });
        }}), again,
        el('button', { type: 'button', cls: 'btn', text: 'Begin again', onclick: beginNew }),
        el('button', { type: 'button', cls: 'btn', text: 'Title screen', onclick: showTitle }))));
    setMode('ending');
    focus(root.querySelector('button'));
    announce('The journey ends. ' + end.title + '. ' + end.identity);
  }

  /* ---------- overlays: journal, menu, help ---------- */
  var BEHIND = ['world', 'hud', 'objective', 'title', 'dialogue', 'lab', 'ending'];
  function openOverlay(name) {
    var back = S.overlay ? S.returnFocus : document.activeElement;
    if (S.overlay) closeOverlay(true);
    if (S.mode === 'travel') World.stop();   /* nobody walks on behind a panel */
    S.overlay = name;
    S.returnFocus = back;
    var root = $('overlay');
    root.textContent = '';
    root.setAttribute('aria-label', { journal: 'Journey journal', menu: 'Menu', help: 'How to play' }[name]);
    root.hidden = false;
    BEHIND.forEach(function (id) { $(id).setAttribute('inert', ''); });
    var first = ({ journal: renderJournal, menu: renderMenu, help: renderHelp })[name](root);
    syncPause();
    focus(first);
  }
  function closeOverlay(swapping) {
    if (!S.overlay) return;
    S.overlay = null;
    var root = $('overlay');
    root.hidden = true;
    root.textContent = '';
    BEHIND.forEach(function (id) { $(id).removeAttribute('inert'); });
    syncPause();
    if (swapping === true) return;
    var back = S.returnFocus;
    if (back && back.isConnected && !back.closest('[hidden]')) focus(back);
    else if (S.mode === 'travel') focus($('world'));
  }
  function closeButton() {
    return el('button', { type: 'button', cls: 'btn small', text: 'Close \u2715', onclick: closeOverlay });
  }
  function renderMenu(root) {
    var resume = el('button', { type: 'button', cls: 'btn primary', text: 'Resume', onclick: closeOverlay });
    var speed = el('button', { type: 'button', cls: 'btn', onclick: function () {
      meta.instant = !meta.instant; store(META_KEY, meta); speed.textContent = label();
    } });
    function label() { return 'Story text: ' + (meta.instant ? 'appears at once' : 'typed out'); }
    speed.textContent = label();
    var again = el('button', { type: 'button', cls: 'btn', text: 'Begin again', onclick: function () {
      if (again.getAttribute('data-sure')) { beginNew(); return; }
      again.setAttribute('data-sure', '1');
      again.textContent = 'This clears your journal. Press again to begin';
    } });
    root.appendChild(el('div', { cls: 'panel menu-card' },
      el('h2', { text: 'Resting by the road' }),
      resume,
      el('button', { type: 'button', cls: 'btn', text: 'Journey journal', onclick: function () { openOverlay('journal'); } }),
      el('button', {type:'button',cls:'btn',text:'Learning record',onclick:function(){Study.report(study());}}),
      el('button',{type:'button',cls:'btn',text:'K1–K3 field guide',onclick:Study.library}),
      speed,
      el('button', { type: 'button', cls: 'btn', text: 'How to play', onclick: function () { openOverlay('help'); } }),
      again,
      el('button', { type: 'button', cls: 'btn', text: 'Title screen', onclick: function () { closeOverlay(); showTitle(); } })));
    return resume;
  }
  function renderHelp(root) {
    var close = closeButton();
    var rows = [
      ['Move', 'Arrow keys or WASD, or click / tap the ground'],
      ['Go there', 'Press G or the button to be led to your objective'],
      ['Talk', 'Enter, Space or tap to hurry and continue the words'],
      ['Choose', 'Number keys, or click a choice'],
      ['Study', 'Select a TMMi goal, choose inputs to compare, then cite a trial to justify your decision.'],
      ['Record', 'Use Menu to export your work. Complete the optional follow-up at an ending.'],
      ['Trial bench', 'Plan trials, say what you expect, then run them'],
      ['Journal', 'Press J to see your paths and return to any moment'],
      ['Menu', 'Press Esc']
    ];
    var dl = el('dl');
    rows.forEach(function (r) { dl.appendChild(el('dt', { text: r[0] })); dl.appendChild(el('dd', { text: r[1] })); });
    root.appendChild(el('div', { cls: 'panel help-card' }, el('header', null, el('h2', { text: 'How to play' }), close), dl));
    return close;
  }

  function momentName(it) {
    var nd = nodeOf(it), area = STORY.areas[nd.area];
    if (nd.ending) return nd.ending.title;
    if (nd.marker && area.markers && area.markers[nd.marker] && area.markers[nd.marker].label) return area.markers[nd.marker].label;
    if (nd.speaker && STORY.characters && STORY.characters[nd.speaker]) return STORY.characters[nd.speaker].name;
    return area.name;
  }
  function renderJournal(root) {
    var j = S.journey, items = j.items, path = {}, i = j.cur, guard = 0;
    while (i !== null && i !== undefined && guard++ <= items.length) { path[i] = true; i = items[i].p; }
    var close = closeButton();
    var confirm = el('div', { cls: 'confirm', hidden: true });
    var currentButton = null;

    function ask(idx, from) {
      confirm.textContent = '';
      var yes = el('button', { type: 'button', cls: 'btn primary', text: 'Return there', onclick: function () { rewind(idx); } });
      confirm.appendChild(el('p', { text: 'Return to \u201c' + momentName(items[idx]) + '\u201d? Every path you walked stays in this journal.' }));
      confirm.appendChild(el('div', { cls: 'row' }, yes, el('button', { type: 'button', cls: 'btn', text: 'Stay', onclick: function () { confirm.hidden = true; focus(from); } })));
      confirm.hidden = false;
      focus(yes);
    }
    function row(idx) {
      var it = items[idx], nd = nodeOf(it), area = STORY.areas[nd.area], here = idx === j.cur;
      var btn = el('button', { type: 'button', cls: 'moment' + (here ? ' current' : '') + (path[idx] ? ' on-path' : ''), 'aria-current': here ? 'step' : null },
        el('span', { cls: 'glyph', 'aria-hidden': 'true', text: nd.ending ? '\u2605' : nd.test ? '\u2692' : here ? '\u25c9' : '\u25cf' }),
        el('span', { cls: 'what' },
          el('strong', { text: momentName(it) }),
          el('small', { text: [momentName(it) === area.name ? '' : area.name, here ? 'you are here' : ''].filter(Boolean).join(' \u00b7 ') }),
          el('em', { text: clip(nd.lines && nd.lines[0], 90) })));
      btn.addEventListener('click', function () { ask(idx, btn); });
      if (here) currentButton = btn;
      var li = el('li', null, it.via ? el('div', { cls: 'via', text: '\u21b3 ' + it.via }) : null, btn);

      if (it.trials && STORY.tests[it.trials.id]) {
        var test = STORY.tests[it.trials.id], w = TestLab.words(test);
        var more = el('details', { cls: 'trial-log' }, el('summary', { text: it.trials.rows.length + (it.trials.rows.length === 1 ? ' trial' : ' trials') + ' on the ' + test.object.toLowerCase() + ': ' + (it.trials.caught ? 'flaw caught' : 'flaw missed') }));
        var ul = el('ul');
        it.trials.rows.forEach(function (r) {
          ul.appendChild(el('li', { text: TestLab.describe(test, r.v) + '. Expected ' + w[r.e ? 0 : 1] + ', happened: ' + w[r.o ? 0 : 1] + '.' }));
        });
        more.appendChild(ul);
        li.appendChild(more);
      }

      if (it.seen && !nd.ending) {
        var taken = {}, stubs = [];
        it.kids.forEach(function (k) { taken[items[k].k] = true; });
        if (nd.test && STORY.tests[nd.test]) {
          if (!taken.t1) stubs.push(['If your trials catch the flaw']);
          if (!taken.t0) stubs.push(['If the flaw slips past']);
        } else {
          var closed = 0;
          (nd.choices || []).forEach(function (c, ci) {
            if (taken['c' + ci]) return;
            if (meets(c['if'], it.f)) stubs.push([c.label]); else closed++;
          });
          if (closed) stubs.push([closed === 1 ? 'A path closed by what you did earlier' : closed + ' paths closed by what you did earlier', true]);
        }
        if (stubs.length) {
          li.appendChild(el('ul', { cls: 'stubs', 'aria-label': 'Paths not taken from here' }, stubs.map(function (s) {
            return el('li', { cls: s[1] ? 'locked' : '' }, el('b', { 'aria-hidden': 'true', text: s[1] ? '\u2715' : '?' }), s[0]);
          })));
        }
      }
      return li;
    }
    function branch(start) {
      var ol = el('ol', { cls: 'route' }), idx = start, li;
      while (idx !== null) {
        var it = items[idx];
        li = row(idx);
        ol.appendChild(li);
        if (it.kids.length === 1) idx = it.kids[0];
        else {
          if (it.kids.length > 1) li.appendChild(el('div', { cls: 'forks' }, it.kids.map(branch)));
          idx = null;
        }
      }
      return ol;
    }

    var t = tally(), ends = endingNodes();
    root.appendChild(el('div', { cls: 'panel journal-card' },
      el('header', null, el('h2', { text: 'Journey journal' }), close),
      el('div', { cls: 'stats' }, stat(t.moments, 'moments'), stat(t.caught + ' / ' + t.ran, 'flaws caught'), stat(foundEndings() + ' / ' + ends.length, 'endings')),
      el('div', { cls: 'journal-scroll' },
        el('p', { cls: 'lead', text: 'Choose any moment to go back to it. Each \u201c?\u201d is a road you have not walked.' }),
        branch(0),
        el('h3', { text: 'Endings' }),
        el('ul', { cls: 'endings' }, ends.map(function (id) {
          var e = STORY.nodes[id].ending, got = meta.endings[id];
          return el('li', { cls: got ? 'got' : '' }, el('strong', { text: got ? e.title : '? ? ?' }), el('span', { text: got ? e.identity : 'Not yet found' }));
        }))),
      confirm));
    setTimeout(function () { if (currentButton && currentButton.isConnected) currentButton.scrollIntoView({ block: 'center' }); }, 0);
    return currentButton || close;
  }
  function rewind(idx) {
    closeOverlay(true);
    S.journey.cur = idx;
    persist();
    enter({ restore: true, direct: true, reload: true });
  }

  /* ---------- title ---------- */
  function showTitle() {
    closeOverlay(true);
    closeLab();
    S.ticket++;
    S.busy = false;
    $('fade').classList.remove('on');
    $('banner').classList.remove('show');
    var start = STORY.nodes[STORY.start];
    World.loadArea(STORY.areas[start.area]);   /* a fresh land: horse at rest, bridge whole */
    S.areaId = start.area;
    World.setMounted(false);
    World.setTarget(null);
    S.pending = null;
    S.at = null;
    S.journey = null;
    var saved = savedJourney();
    var menu = $('title-menu');
    menu.textContent = '';
    function button(label, fn, primary) {
      var b = el('button', { type: 'button', cls: 'btn' + (primary ? ' primary' : ''), text: label, onclick: fn });
      menu.appendChild(b);
      return b;
    }
    var first;
    if (saved) {
      first = button('Continue the journey', function () {
        S.journey = saved; S.ephemeral = false;
        enter({ restore: true, reload: true });
      }, true);
      var fresh = button('New journey', function () {
        if (fresh.getAttribute('data-sure')) { beginNew(); return; }
        fresh.setAttribute('data-sure', '1');
        fresh.textContent = 'Replace your saved journey? Press again';
      });
      button('Journal', function () { S.journey = saved; S.ephemeral = false; openOverlay('journal'); });
    } else {
      first = button('Begin the journey', beginNew, true);
    }
    button('K1–K3 field guide',Study.library);
    button('How to play', function () { openOverlay('help'); });
    var found = foundEndings();
    $('title-foot').textContent = found ? 'Endings found: ' + found + ' of ' + endingNodes().length : 'A branching journey. Your choices and your trials decide who you were.';
    setMode('title');
    layoutTitle();
    focus(first);
  }
  function beginNew() {
    closeOverlay(true);
    S.journey = newJourney();
    S.ephemeral = false;
    S.at = null;
    Study.check(study(),'pre',persist,function(){persist();enter({reload:true});});
  }

  var titleArt = null;
  function layoutTitle() {
    var c = $('title-art');
    var cssW = c.clientWidth || 640, dpr = Math.min(2, window.devicePixelRatio || 1);
    var font = function (px) { return '700 ' + px + 'px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif'; };
    var probe = document.createElement('canvas').getContext('2d');
    var lines = [STORY.title], size = Math.min(76, Math.max(26, Math.min(cssW / 8, window.innerHeight * 0.12)));
    size = Math.round(size);
    function widest() { probe.font = font(size); return Math.max.apply(null, lines.map(function (l) { return probe.measureText(l).width; })); }
    if (widest() > cssW - 24) {
      var parts = STORY.title.split(' ');
      if (parts.length > 1) {
        var cut = 1, best = Infinity, i;
        for (i = 1; i < parts.length; i++) {
          var d = Math.abs(parts.slice(0, i).join(' ').length - parts.slice(i).join(' ').length);
          if (d < best) { best = d; cut = i; }
        }
        lines = [parts.slice(0, cut).join(' '), parts.slice(cut).join(' ')];
      }
      while (size > 22 && widest() > cssW - 24) size -= 2;
    }
    var textH = lines.length * size * 1.06 + size * 0.3;
    var cssH = Math.round(textH + size * 1.05);
    c.style.height = cssH + 'px';
    c.width = Math.round(cssW * dpr);
    c.height = Math.round(cssH * dpr);
    var off = document.createElement('canvas');
    off.width = c.width;
    off.height = Math.round(textH * dpr);
    var g = off.getContext('2d');
    g.scale(dpr, dpr);
    g.font = font(size);
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    lines.forEach(function (l, i) {
      var y = size * 0.98 + i * size * 1.06;
      var grad = g.createLinearGradient(0, y - size * 0.8, 0, y + size * 0.2);
      grad.addColorStop(0, '#fff6d6'); grad.addColorStop(0.55, '#e9c67a'); grad.addColorStop(1, '#a9773a');
      g.lineJoin = 'round';
      g.lineWidth = Math.max(4, size / 9);
      g.strokeStyle = 'rgba(4,14,16,.85)';
      g.strokeText(l, cssW / 2, y);
      g.fillStyle = grad;
      g.fillText(l, cssW / 2, y);
    });
    titleArt = { off: off, dpr: dpr, depth: size * 0.95, width: c.width };
    drawTitle(performance.now());
  }
  function drawTitle(now) {
    if (!titleArt) return;
    var c = $('title-art'), g = c.getContext('2d'), off = titleArt.off, dpr = titleArt.dpr;
    var t = reducedMotion() ? 0 : now;
    var base = off.height, depth = titleArt.depth * dpr, step = Math.max(2, Math.round(2 * dpr)), y;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(off, 0, 0);
    for (y = 0; y < depth; y += step) {
      var k = y / depth;
      g.globalAlpha = 0.5 * (1 - k);
      var dx = Math.sin(y / dpr * 0.28 + t / 430) * (1 + k * 7) * dpr;
      var sy = base - 14 * dpr - y * 1.15;
      if (sy < 0) break;
      g.drawImage(off, 0, sy, off.width, step, dx, base - 6 * dpr + y, off.width, step);
    }
    g.globalAlpha = 1;
    g.font = 'bold ' + Math.round(11 * dpr) + 'px ui-monospace, Menlo, Consolas, monospace';
    for (var i = 0; i < 26; i++) {
      var n = (Math.sin(i * 91.7) * 4373.13) % 1;
      var x = Math.abs(n) * c.width;
      var a = 0.25 + 0.25 * Math.sin(t / 600 + i);
      g.fillStyle = 'rgba(160,220,210,' + a + ')';
      g.fillText('~-=.'.charAt(i % 4), x + Math.sin(t / 700 + i * 2) * 5 * dpr, base - 4 * dpr + ((i * 13) % 34) * dpr);
    }
  }

  /* ---------- speaker portraits ---------- */
  /* Busts come from the art module. The narrator has no face: a moon over moving water. */
  function drawPortrait(sprite, now) {
    var c = $('portrait'), g = c.getContext('2d');
    if (sprite && typeof Art !== 'undefined' && Art.portrait) {
      var area = STORY.areas[nodeOf(item()).area], key = sprite + '|' + area.mood;
      if (key === S.portraitKey) return;
      S.portraitKey = key;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(Art.portrait(sprite, c.width, area.mood), 0, 0);
      return;
    }
    S.portraitKey = null;
    var t = reducedMotion() ? 500 : now;
    function p(x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); }
    g.setTransform(c.width / 32, 0, 0, c.height / 32, 0, 0);
    p(0, 0, 32, 32, '#12343c');
    p(0, 0, 32, 9, 'rgba(255,255,255,.07)');
    [[13, 6], [11, 10], [10, 12], [9, 14], [9, 14], [9, 14], [9, 14], [10, 12], [11, 10], [13, 6]].forEach(function (row, y) { p(row[0], 3 + y, row[1], 1, '#f2e6c0'); });
    p(13, 6, 2, 2, '#d8c99a'); p(18, 8, 3, 2, '#d8c99a'); p(14, 11, 1, 1, '#d8c99a');
    p(4, 5, 1, 1, '#9db5ad'); p(27, 9, 1, 1, '#9db5ad');
    if (Math.floor(t / 900) % 2) p(25, 4, 1, 1, '#fff6d6'); else p(5, 12, 1, 1, '#fff6d6');
    p(0, 18, 32, 14, '#10323b');
    for (var i = 0; i < 7; i++) {
      var w = 12 - i + Math.round(Math.sin(t / 350 + i * 1.7) * 2);
      p(16 - Math.floor(w / 2) + Math.round(Math.sin(t / 500 + i) * 2), 19 + i * 2, w, 1, i < 3 ? '#e9dcae' : '#6fb3ac');
    }
  }

  /* ---------- the interface's own frame loop ---------- */
  function frame(now) {
    if (S.mode === 'talk') {
      var t = S.type;
      if (t && !t.done && !S.overlay) {
        var moved = false;
        while (t.i < t.text.length && now >= t.next) {
          var ch = t.text.charAt(t.i++);
          t.next += /[.!?:]/.test(ch) ? 210 : /[,;]/.test(ch) ? 90 : 17;
          moved = true;
        }
        if (moved) {
          if (t.i >= t.text.length) completeLine();
          else { $('line-shown').textContent = t.text.slice(0, t.i); $('line-rest').textContent = t.text.slice(t.i); }
        }
      }
      drawPortrait(S.portrait, now);
    } else if (S.mode === 'title') {
      drawTitle(now);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- input ---------- */
  function moveFocus(container, step) {
    var list = Array.prototype.filter.call(container.querySelectorAll('button, summary, input'), function (b) { return !b.disabled && !b.closest('[hidden]'); });
    if (!list.length) return;
    var i = list.indexOf(document.activeElement);
    focus(list[i < 0 ? 0 : (i + step + list.length) % list.length]);
  }
  /* Runs first (window, capture). While a panel is open the world must not see the keys;
     stopping propagation leaves the browser's own behaviour of buttons and sliders intact. */
  function onKey(e) {
    if (Study.active()) { e.stopPropagation(); return; }
    var t = e.target, tag = t && t.tagName;
    var control = tag === 'INPUT' || tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'A';
    var typing = tag === 'INPUT' && t.type === 'number';
    var k = e.key;
    if (S.overlay || S.mode !== 'travel') e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.repeat && (k === 'Enter' || k === ' ')) { if (control) e.preventDefault(); return; }
    if (S.mode === 'boot') return;
    if (k === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (S.overlay) closeOverlay();
      else if (S.mode !== 'title') openOverlay('menu');
      return;
    }
    if (k === 'Tab') return;
    var down = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
    if (S.overlay) {
      if ((k === 'j' || k === 'J') && S.overlay === 'journal') closeOverlay();
      else if (down && S.overlay === 'menu') { e.preventDefault(); moveFocus($('overlay'), down); }
      return;
    }
    if (S.mode === 'title') {
      if (down) { e.preventDefault(); moveFocus($('title-menu'), down); }
      return;
    }
    if ((k === 'j' || k === 'J') && !typing) { e.preventDefault(); openOverlay('journal'); return; }
    if (S.mode === 'travel') {
      if (k === 'g' || k === 'G') { e.preventDefault(); e.stopPropagation(); go(); }
      return;
    }
    if (S.mode === 'talk') {
      if ((k === 'Enter' || k === ' ') && !control) { e.preventDefault(); advance(); }
      else if (/^[1-9]$/.test(k)) { e.preventDefault(); pick(Number(k) - 1); }
      else if (down) { e.preventDefault(); moveFocus($('choices'), down); }
      return;
    }
    if (S.mode === 'ending' && down) { e.preventDefault(); moveFocus($('ending'), down); }
  }

  /* ---------- demo / screenshot links: #node=ID[&travel][&instant] ---------- */
  function parseHash() {
    var out = {};
    String(window.location.hash || '').replace(/^#/, '').split('&').forEach(function (part) {
      var kv = part.split('=');
      if (!kv[0]) return;
      try { out[kv[0]] = kv.length > 1 ? decodeURIComponent(kv[1]) : true; } catch (e) { /* ignore a broken link */ }
    });
    return out;
  }
  function pathTo(target) {
    var first = { n: STORY.start, k: null, via: '', f: assign(STORY.flags), prev: null };
    var queue = [first], seen = {}, head = 0;
    function unwind(s) { var list = []; while (s) { list.unshift(s); s = s.prev; } return list; }
    while (head < queue.length && head < 4000) {
      var s = queue[head++];
      if (s.n === target) return unwind(s);
      var nd = STORY.nodes[s.n], edges = [];
      if (!nd || nd.ending) continue;
      if (nd.test && STORY.tests[nd.test]) {
        var test = STORY.tests[nd.test];
        edges.push({ n: test.onCaught, k: 't1', via: 'Your trials caught the flaw', f: s.f });
        edges.push({ n: test.onMissed, k: 't0', via: 'The flaw slipped past your trials', f: s.f });
      } else {
        (nd.choices || []).forEach(function (c, i) {
          if (meets(c['if'], s.f)) edges.push({ n: c.next, k: 'c' + i, via: c.label, f: assign(s.f, c.set) });
        });
      }
      edges.forEach(function (e) {
        var key = e.n + JSON.stringify(e.f);
        if (seen[key] || !has(STORY.nodes, e.n)) return;
        seen[key] = true;
        e.prev = s;
        queue.push(e);
      });
    }
    return [{ n: target, k: null, via: '', f: assign(STORY.flags) }];
  }
  function jump(params) {
    if (typeof params.node !== 'string' || !has(STORY.nodes, params.node)) return false;
    closeOverlay(true);
    if (params.instant) meta.instant = true;
    var items = pathTo(params.node).map(function (step, i, all) {
      var it = mkItem(step.n, i ? i - 1 : null, step.k, step.via, step.f);
      if (i < all.length - 1) { it.kids = [i + 1]; it.seen = true; it.arrived = true; }
      return it;
    });
    S.journey = { items: items, cur: items.length - 1 };
    S.ephemeral = true;
    enter({ restore: true, direct: !params.travel, reload: true });
    return true;
  }

  /* ---------- start ---------- */
  function fatal(message) {
    var n = $('fatal');
    n.textContent = message;
    n.hidden = false;
  }
  function boot() {
    if (typeof STORY === 'undefined' || !STORY.nodes || !STORY.nodes[STORY.start]) { fatal('The story file is missing or has no start node.'); return; }
    if (typeof World === 'undefined') { fatal('The world module is missing.'); return; }
    document.title = STORY.title;
    $('title-name').textContent = STORY.title;
    window.addEventListener('keydown', onKey, true);
    var canvas = $('world');
    World.init(canvas);
    World.onReach(onReach);
    World.setPaused(true);
    $('btn-journal').addEventListener('click', function () { openOverlay('journal'); });
    $('btn-menu').addEventListener('click', function () { openOverlay('menu'); });
    $('btn-go').addEventListener('click', go);
    $('btn-skip').addEventListener('click', skipTravel);
    $('btn-next').addEventListener('click', advance);
    $('dialogue').addEventListener('click', function (e) { if (!e.target.closest('button, a')) advance(); });
    canvas.addEventListener('click', function () { advance(); });
    /* taps on the interface must not also steer the hero */
    ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(function (type) {
      $('ui').addEventListener(type, function (e) { e.stopPropagation(); }, { passive: true });
    });
    window.addEventListener('resize', function () { if (S.mode === 'title') layoutTitle(); else updateInset(); });
    window.addEventListener('hashchange', function () { jump(parseHash()); });
    requestAnimationFrame(frame);
    var params = parseHash();
    if (!jump(params)) showTitle();
  }

  boot();
  return {
    /* small read-only surface for demos and tests */
    state: function () { return { mode: S.mode, overlay: S.overlay, node: S.journey ? item().n : null, pending: S.pending, journey: S.journey, busy: S.busy }; },
    reach: onReach
  };
})();
