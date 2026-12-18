/* testlab.js: the trial bench, where the player builds and runs their own tests.
   Loaded before game.js. Also usable from Node (build.js validates tests with it). */
var TestLab = (function () {
  'use strict';

  /* ---------- tiny DOM helper (shared with game.js) ---------- */
  function append(node, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(node, x); }); return; }
    node.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  function el(tag, attrs) {
    var node = document.createElement(tag), k, i, v;
    if (attrs) {
      for (k in attrs) {
        v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'text') node.textContent = v;
        else if (k === 'cls') node.className = v;
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
      }
    }
    for (i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }

  /* ---------- rules ---------- */
  function evalCond(c, v) {
    if (!c) return false;
    if (c.all) return c.all.every(function (x) { return evalCond(x, v); });
    if (c.any) return c.any.some(function (x) { return evalCond(x, v); });
    if (c.not) return !evalCond(c.not, v);
    var a = v[c.p], b = c.v;
    if (c.op === '<') return a < b;
    if (c.op === '<=') return a <= b;
    if (c.op === '>') return a > b;
    if (c.op === '>=') return a >= b;
    if (c.op === '==') return Math.abs(a - b) < 1e-9;
    return false;
  }
  function decimals(n) {
    var s = String(n), i = s.indexOf('.');
    return i < 0 ? 0 : s.length - i - 1;
  }
  function snap(param, value) {
    var step = param.step > 0 ? param.step : 1;
    var v = Number(value);
    if (!isFinite(v)) v = param.min;
    v = Math.min(param.max, Math.max(param.min, v));
    v = param.min + Math.round((v - param.min) / step) * step;
    if (v > param.max + 1e-9) v -= step;
    return Number(v.toFixed(Math.max(decimals(step), decimals(param.min))));
  }
  function words(test) {
    var w = test.outcomeWords;
    return w && w.length === 2 ? w : ['holds', 'fails'];
  }
  /* A fault is caught when one case behaves against the rule AND the player expected the rule. */
  function judge(test, cases) {
    var rows = cases.map(function (c) {
      return { v: c.v, e: !!c.e, p: evalCond(test.rule, c.v), o: evalCond(test.actual, c.v) };
    });
    return { rows: rows, caught: rows.some(function (r) { return r.p !== r.o && r.e === r.p; }) };
  }
  /* A 0/1 value is a switch, not a slider. "Ropes soaked (0 = dry, 1 = wet)" names both sides. */
  function isSwitch(p) { return p.min === 0 && p.max === 1 && (p.step || 1) === 1; }
  var NAMES = /\s*\(\s*0\s*=\s*([^,;)]+?)\s*[,;]\s*1\s*=\s*([^)]+?)\s*\)\s*/;
  function paramName(p) { return isSwitch(p) ? String(p.label).replace(NAMES, '') : p.label; }
  function amount(param, value) {
    if (isSwitch(param)) {
      var m = NAMES.exec(String(param.label));
      return m ? m[value ? 2 : 1] : value ? 'yes' : 'no';
    }
    return value + (param.unit ? ' ' + param.unit : '');
  }
  function describe(test, v) {
    return test.params.map(function (p) { return paramName(p) + ': ' + amount(p, v[p.id]); }).join(', ');
  }

  /* ---------- little animated scenes, drawn from characters and pixels ---------- */
  var W = 360, H = 168;
  function hash(x, y) {
    var n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }
  function box(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function glyphs(g, x0, y0, x1, y1, chars, colors, density, drift) {
    var x, y, n, m;
    for (y = y0; y < y1 - 3; y += 8) {
      for (x = x0; x < x1 - 3; x += 7) {
        n = hash(x, y);
        if (n > density) continue;
        m = hash(y, x);
        g.fillStyle = colors[Math.floor(m * colors.length)];
        g.fillText(chars.charAt(Math.floor(hash(x + 3, y + 7) * chars.length)), x + (drift ? drift(y) : 0), y);
      }
    }
  }
  function water(g, x0, y0, x1, y1, t) {
    box(g, x0, y0, x1 - x0, y1 - y0, '#10323b');
    var x, y, n, chars = '~-=:.07o1l+^';
    for (y = y0 + 1; y < y1 - 5; y += 7) {
      for (x = x0 + 1; x < x1 - 5; x += 7) {
        n = hash(x, y);
        var i = Math.floor(n * 31 + t / (380 + n * 500)) % chars.length;
        var shade = (y - y0) / Math.max(1, y1 - y0);
        g.fillStyle = n > 0.86 ? '#a9d8d0' : n > 0.5 ? (shade > 0.5 ? '#2d6b72' : '#4f9a9b') : (shade > 0.5 ? '#245660' : '#3a7f86');
        g.fillText(chars.charAt(i), x + Math.sin(t / 520 + y * 0.35) * 2, y);
      }
    }
  }
  function ground(g, x0, y0, x1, y1) {
    box(g, x0, y0, x1 - x0, y1 - y0, '#1f3a24');
    glyphs(g, x0, y0 - 3, x1, y1, '"\',;*vY', ['#4f8a45', '#6fae55', '#3c6e3c', '#8cc46a'], 0.8);
    box(g, x0, y0, x1 - x0, 2, '#7fb862');
  }
  function rock(g, x0, y0, x1, y1) {
    box(g, x0, y0, x1 - x0, y1 - y0, '#343a36');
    glyphs(g, x0, y0, x1, y1, '#%&@8B', ['#59625b', '#6f776c', '#454c47'], 0.7);
    ground(g, x0, y0, x1, y0 + 9);
  }
  function sprite(g, id, x, y, f) {
    if (typeof Art === 'undefined' || !Art.get) return false;
    var s = Art.get(id, 'right', f, 'day');
    g.drawImage(s.c, Math.round(x - s.ax), Math.round(y - s.ay));
    return true;
  }
  function person(g, x, y, t, moving) {
    if (sprite(g, 'hero', x, y, moving ? Math.floor(t / 130) % 4 : -1)) return;
    var s = moving ? Math.sin(t / 80) * 2 : 0;
    box(g, x - 4, y - 6 + Math.max(0, s), 3, 6 - Math.max(0, s), '#4a3526');
    box(g, x + 1, y - 6 + Math.max(0, -s), 3, 6 - Math.max(0, -s), '#4a3526');
    box(g, x - 5, y - 15, 10, 10, '#c8553d');
    box(g, x - 5, y - 9, 10, 2, '#e3bd6a');
    box(g, x - 4, y - 22, 8, 8, '#e9b98a');
    box(g, x - 5, y - 24, 10, 4, '#5a3820');
    box(g, x + 1, y - 19, 2, 2, '#22160f');
  }
  function horse(g, x, y, t, moving) {
    if (sprite(g, 'horse', x, y, moving ? Math.floor(t / 150) % 2 : 0)) return;
    var a = moving ? Math.sin(t / 70) * 3 : 0;
    var coat = '#8a5a34', dark = '#4d2f1c';
    box(g, x - 13 + a, y - 9, 3, 9, dark); box(g, x - 8 - a, y - 9, 3, 9, coat);
    box(g, x + 6 + a, y - 9, 3, 9, dark); box(g, x + 11 - a, y - 9, 3, 9, coat);
    box(g, x - 15, y - 19, 30, 11, coat);
    box(g, x + 10, y - 28, 7, 13, coat);
    box(g, x + 14, y - 29, 10, 7, coat);
    box(g, x + 10, y - 30, 4, 12, dark);
    box(g, x + 13, y - 32, 2, 3, dark);
    box(g, x + 20, y - 27, 2, 2, '#120c08');
    box(g, x - 19, y - 18, 5, 12, dark);
  }
  function rings(g, x, y, k) {
    if (k <= 0) return;
    g.lineWidth = 1.5;
    for (var i = 0; i < 3; i++) {
      var r = (k * 2.2 - i * 0.35);
      if (r <= 0 || r >= 1.4) continue;
      g.strokeStyle = 'rgba(190,232,222,' + (0.9 * (1 - r / 1.4)) + ')';
      g.beginPath();
      g.ellipse(x, y, 6 + r * 34, 2 + r * 9, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  function spray(g, x, y, k) {
    if (k <= 0 || k >= 1) return;
    for (var i = 0; i < 14; i++) {
      var a = (i / 14) * Math.PI, sp = 18 + hash(i, 3) * 26;
      box(g, x + Math.cos(a) * sp * k, y - Math.sin(a) * sp * 2 * k + 60 * k * k, 2, 2, '#d8f3ec');
    }
  }
  function crate(g, x, y) {
    box(g, x, y - 9, 9, 9, '#a8773f'); box(g, x, y - 9, 9, 2, '#d0a062'); box(g, x + 4, y - 9, 1, 9, '#6b4a26');
  }
  function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }
  function seg(p, a, b) { return Math.max(0, Math.min(1, (p - a) / (b - a))); }

  /* each scene: g, time, progress (null when idle), outcome, load (1..5 from the first value), opening */
  var SCENES = {
    bridge: function (g, t, p, ok, load, opening, info) {
      water(g, 0, 122, W, H, t);
      rock(g, 0, 78, 82, H); rock(g, 278, 78, W, H);
      var broken = p !== null && !ok ? seg(p, 0.46, 0.8) : 0;
      function yAt(u) { return 80 + Math.sin(Math.PI * u) * (13 + load); }
      var i, u, x;
      g.strokeStyle = '#b08a55'; g.lineWidth = 2;
      [-16, 1].forEach(function (off) {
        g.beginPath();
        for (i = 0; i <= 20; i++) {
          u = i / 20; x = 82 + u * 196;
          if (broken && u > 0.4 && u < 0.6) continue;
          if (i === 0 || (broken && u >= 0.6 && u - 0.05 < 0.6)) g.moveTo(x, yAt(u) + off);
          else g.lineTo(x, yAt(u) + off);
        }
        g.stroke();
      });
      for (i = 0; i < 24; i++) {
        u = (i + 0.5) / 24; x = 82 + u * 196;
        var gone = broken && u > 0.38 && u < 0.62;
        var drop = gone ? broken * broken * (44 + hash(i, 1) * 20) : 0;
        box(g, x - 3, yAt(u) + drop, 6, 4, gone ? '#7b5a34' : i % 2 ? '#a57a45' : '#8e673a');
        if (i % 3 === 0 && !gone) box(g, x, yAt(u) - 16, 1, 17, '#8a6c44');
      }
      box(g, 78, 58, 5, 24, '#6b4a26'); box(g, 277, 58, 5, 24, '#6b4a26');
      var k = p === null ? 0 : ok ? ease(seg(p, 0.05, 0.92)) : ease(seg(p, 0.05, 0.46)) * 0.5;
      var px = p === null ? 50 : 50 + k * 262;
      var onU = Math.max(0, Math.min(1, (px - 82) / 196));
      var py = px > 82 && px < 278 ? yAt(onU) : 79;
      py += broken * broken * 66;
      for (i = 0; i < load; i++) {
        var cx = px - 17 - i * 10;
        var cy = cx > 82 && cx < 278 ? yAt((cx - 82) / 196) : 79;
        crate(g, cx - 4, cy + broken * broken * (55 + i * 5));
      }
      person(g, px, py, t, p !== null && p < (ok ? 0.92 : 0.46));
      if (broken > 0.7) { spray(g, 180, 138, seg(p, 0.72, 1)); rings(g, 180, 142, seg(p, 0.72, 1.2)); }
      if (info.wet) {
        for (i = 0; i < 60; i++) {
          var fall = (t / 4 + hash(i, 6) * H) % H;
          box(g, (hash(i, 7) * W + fall * 0.2) % W, fall, 1, 6, 'rgba(180,214,230,.5)');
        }
      }
    },
    portcullis: function (g, t, p, ok, load) {
      ground(g, 0, 138, W, H);
      rock(g, 100, 22, 152, 140); rock(g, 218, 22, 270, 140);
      box(g, 100, 14, 170, 14, '#6f776c');
      var i, k = p === null ? 0 : ease(seg(p, 0.05, 0.45));
      var drop = p !== null && !ok ? Math.pow(seg(p, 0.55, 0.72), 2) : 0;
      var jolt = p !== null && !ok && p > 0.72 && p < 0.86 ? Math.sin(t / 20) * 2 : 0;
      var top = 30 + drop * 56 + jolt;
      box(g, 152, 28, 66, 112, '#0b1210');
      for (i = 0; i < 6; i++) box(g, 155 + i * 12, top - 2, 3, 54, '#7b8790');
      for (i = 0; i < 4; i++) box(g, 152, top + i * 15, 66, 3, '#5b666e');
      for (i = 0; i < 6; i++) box(g, 155 + i * 12, top + 52, 3, 5, '#c9d2d8');
      var basketY = 44 + k * 56 - drop * 30;
      box(g, 270, 26, 34, 3, '#8e673a'); box(g, 301, 26, 3, 8, '#8e673a');
      for (i = 30; i < basketY; i += 6) box(g, 301, i, 3, 4, i > 62 && i < 70 ? '#e3bd6a' : '#8c9499');
      box(g, 290, basketY, 26, 14, '#7a5330'); box(g, 290, basketY, 26, 3, '#a57a45');
      for (i = 0; i < load + 1; i++) box(g, 292 + (i % 3) * 8, basketY - 6 - Math.floor(i / 3) * 6, 7, 6, i % 2 ? '#93998f' : '#6f776c');
      person(g, 316, 138, t, false);
      horse(g, 62, 138, t, false);
      box(g, 16, 118, 28, 13, '#8e673a'); box(g, 20, 112, 20, 7, '#e7e2d0');
      if (drop > 0.9) spray(g, 185, 138, seg(p, 0.72, 1));
    },
    potion: function (g, t, p, ok, load, opening, info) {
      box(g, 0, 0, W, H, 'rgba(10,8,14,.5)');
      box(g, 20, 122, 320, 8, '#8e673a'); box(g, 20, 130, 320, 5, '#4d3420'); box(g, 40, 135, 8, 33, '#4d3420'); box(g, 312, 135, 8, 33, '#4d3420');
      var drops = Math.max(0, Math.round(info.dose));
      var pour = p === null ? 0 : seg(p, 0.08, 0.6);
      var turn = p === null ? 0 : ease(seg(p, 0.55, 0.9));
      var i;
      /* vial */
      box(g, 168, 18, 24, 34, '#3f6f78'); box(g, 171, 30, 18, 19, '#8fd0c8'); box(g, 175, 52, 10, 9, '#a9d8d0'); box(g, 172, 12, 16, 7, '#8e673a');
      for (i = 0; i < drops; i++) {
        var k = pour * (drops + 1.5) - i;
        if (k > 0 && k < 1) { box(g, 178, 62 + k * k * 52, 4, 6, '#bff0e6'); }
      }
      /* reed paper */
      box(g, 148, 110, 64, 12, '#e9ddb0');
      for (i = 0; i < 15; i++) box(g, 152 + i * 4, 111, 1, 10, 'rgba(120,100,50,.35)');
      if (p !== null && ok) { if (turn) box(g, 148, 110, 64, 12, 'rgba(147,210,124,' + 0.55 * turn + ')'); }
      else if (turn) {
        box(g, 180 - 32 * turn, 110, 64 * turn, 12, '#141014');
        for (i = 0; i < 14; i++) { g.fillStyle = 'rgba(60,40,70,' + (0.9 * turn) + ')'; g.fillText('.:*'.charAt(i % 3), 158 + hash(i, 2) * 44, 104 - ((t / 22 + i * 11) % 44)); }
      }
      for (i = 0; i < drops; i++) box(g, 146 + (i % 8) * 9, 140, 5, 7, pour * (drops + 1.5) > i + 1 ? '#8fd0c8' : '#2d4a50');
      /* the body weighed against it */
      var bw = 14 + load * 5;
      box(g, 66 - bw / 2, 92, bw, 30, '#5f6f8a'); box(g, 58, 76, 16, 17, '#d9a97e'); box(g, 57, 73, 18, 6, '#3a2314'); box(g, 61, 84, 3, 2, '#22160f'); box(g, 69, 84, 3, 2, '#22160f');
      /* lamp */
      box(g, 284, 102, 14, 20, '#59625b'); box(g, 287, 92 + Math.sin(t / 120), 8, 11, '#ffac3a'); box(g, 289, 96, 4, 6, '#fff0b0');
    },
    boat: function (g, t, p, ok, load) {
      water(g, 0, 88, W, H, t);
      rock(g, 0, 74, 40, H); rock(g, 326, 74, W, H);
      var k = p === null ? 0 : ok ? ease(seg(p, 0.05, 0.95)) : ease(seg(p, 0, 0.45)) * 0.45;
      var sink = p !== null && !ok ? seg(p, 0.45, 0.95) : 0;
      var x = 88 + k * 188, y = 108 + Math.sin(t / 420) * 1.5 + sink * sink * 46 + load;
      g.save();
      g.translate(x, y);
      g.rotate(sink * 0.5);
      box(g, -34, -6, 68, 8, '#8e673a'); box(g, -28, 2, 56, 6, '#6b4a26'); box(g, -36, -9, 72, 3, '#c39a62');
      box(g, -2, -54, 3, 48, '#5a3f22');
      box(g, 1, -52, 24, 26, '#e7dcbd'); box(g, 1, -52, 24, 4, '#c8553d');
      for (var i = 0; i < load; i++) crate(g, -34 + i * 8, -9 - (i % 2) * 5);
      person(g, 20, -8, t, false);
      g.restore();
      g.globalAlpha = 0.6; water(g, x - 46, 116, x + 46, 136, t + 900); g.globalAlpha = 1;
      if (sink > 0) { rings(g, x, 112, sink); spray(g, x, 110, seg(p, 0.5, 0.85)); }
    },
    gate: function (g, t, p, ok, load, opening) {
      ground(g, 0, 138, W, H);
      rock(g, 96, 46, 150, 140); rock(g, 222, 46, 276, 140);
      box(g, 146, 46, 80, 12, '#6f776c');
      var i, hit = p === null ? 0 : seg(p, 0.05, 0.5);
      if (opening) {
        var open = p !== null && ok ? ease(seg(p, 0.4, 0.7)) : 0;
        var shake = p !== null && !ok && p > 0.5 && p < 0.8 ? Math.sin(t / 25) * 2 : 0;
        box(g, 150, 58, 72, 80, '#0b1210');
        var half = 36 * (1 - open * 0.85);
        box(g, 150 + shake, 58, half, 80, '#7a5330'); box(g, 222 - half + shake, 58, half, 80, '#7a5330');
        for (i = 0; i < 4; i++) { box(g, 150 + shake, 66 + i * 20, half, 3, '#4d3420'); box(g, 222 - half + shake, 66 + i * 20, half, 3, '#4d3420'); }
        var walk = p === null ? 30 : ok ? 30 + ease(seg(p, 0.05, 1)) * 250 : 30 + ease(hit) * 108 - ease(seg(p, 0.55, 0.8)) * 18;
        person(g, walk, 138, t, p !== null && p < 0.95);
      } else {
        var burst = p !== null && !ok ? seg(p, 0.5, 0.95) : 0;
        var jolt = p !== null && ok && p > 0.5 && p < 0.72 ? Math.sin(t / 22) * 2 : 0;
        box(g, 150, 58, 72, 80, '#0b1210');
        for (i = 0; i < 6; i++) {
          var fly = burst * (30 + hash(i, 9) * 80);
          box(g, 150 + i * 12 + jolt + fly, 58 + burst * burst * hash(i, 4) * 70, 11, 80 - burst * 55, i % 2 ? '#7a5330' : '#8e673a');
        }
        if (!burst) { box(g, 150 + jolt, 76, 72, 4, '#3b3f45'); box(g, 150 + jolt, 112, 72, 4, '#3b3f45'); }
        var rx = p === null ? 24 : 24 + ease(hit) * 100 - (p > 0.5 && ok ? ease(seg(p, 0.5, 0.75)) * 30 : 0) + burst * 40;
        box(g, rx - 14, 104, 40, 9, '#8e673a'); box(g, rx + 26, 102, 6, 13, '#4a4f55');
        for (i = 0; i < load; i++) person(g, rx - 14 + i * 9, 138, t + i * 60, p !== null && p < 0.5);
      }
    },
    well: function (g, t, p, ok, load) {
      ground(g, 0, 122, W, H);
      water(g, 150, 126, 210, 164, t);
      box(g, 140, 112, 10, 52, '#6f776c'); box(g, 210, 112, 10, 52, '#6f776c');
      box(g, 148, 34, 4, 80, '#6b4a26'); box(g, 208, 34, 4, 80, '#6b4a26');
      box(g, 138, 30, 84, 8, '#8e673a'); box(g, 150, 22, 60, 8, '#a57a45');
      var down = p === null ? 0 : ease(seg(p, 0.05, 0.42));
      var up = p === null ? 0 : ease(seg(p, 0.46, ok ? 0.95 : 0.68));
      var snapd = p !== null && !ok ? seg(p, 0.68, 0.95) : 0;
      var by = 58 + down * 74 - up * 74;
      var fall = by + snapd * snapd * 80;
      box(g, 179, 38, 2, snapd ? 16 : by - 38, '#d8c79a');
      box(g, 170, fall, 20, 16, '#8e673a'); box(g, 170, fall + 4, 20, 2, '#3b3f45'); box(g, 170, fall + 11, 20, 2, '#3b3f45');
      if (up > 0 && !snapd) box(g, 172, fall - 3, 16, 3 + load, '#7fd0d0');
      person(g, 116, 122, t, false);
      if (p !== null && ((p > 0.36 && p < 0.55) || snapd > 0.5)) rings(g, 180, 140, snapd ? seg(p, 0.8, 1.2) : seg(p, 0.36, 0.7));
    },
    cart: function (g, t, p, ok, load) {
      function yAt(x) { return 142 - ease((x - 70) / 220) * 62; }
      var x;
      for (x = 0; x < W; x += 6) ground(g, x, yAt(x + 3), x + 6, H);
      var k = p === null ? 0 : ok ? ease(seg(p, 0.03, 0.95)) : ease(seg(p, 0.03, 0.55)) * 0.55;
      var broke = p !== null && !ok ? seg(p, 0.55, 0.9) : 0;
      var cx = 62 + k * 244, cy = yAt(cx);
      g.save();
      g.translate(cx, cy - 8);
      g.rotate(Math.atan((yAt(cx + 10) - yAt(cx - 10)) / 20) + broke * 0.45);
      box(g, -24, -12, 48, 11, '#8e673a'); box(g, -24, -12, 48, 3, '#c39a62');
      for (var i = 0; i < load; i++) crate(g, -22 + i * 9, -12);
      box(g, 24, -5, 18, 2, '#6b4a26');
      g.restore();
      wheel(cx - 15 - broke * 60, yAt(cx - 15 - broke * 60) - 7 - Math.sin(Math.PI * broke) * 10, cx / 7 - broke * 9);
      wheel(cx + 15, yAt(cx + 15) - 7, cx / 7);
      horse(g, cx + 52, yAt(cx + 52), t, p !== null && !broke && p < 0.95);
      function wheel(x0, y0, a) {
        g.strokeStyle = '#4d3420'; g.lineWidth = 3;
        g.beginPath(); g.arc(x0, y0, 7, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 1.5; g.beginPath();
        g.moveTo(x0 - Math.cos(a) * 6, y0 - Math.sin(a) * 6); g.lineTo(x0 + Math.cos(a) * 6, y0 + Math.sin(a) * 6);
        g.moveTo(x0 + Math.sin(a) * 6, y0 - Math.cos(a) * 6); g.lineTo(x0 - Math.sin(a) * 6, y0 + Math.cos(a) * 6);
        g.stroke();
      }
    },
    fire: function (g, t, p, ok, load) {
      ground(g, 0, 134, W, H);
      var life = p === null ? 0.45 : ok ? 0.45 + ease(seg(p, 0.1, 0.7)) * 0.55 : 0.45 * (1 - ease(seg(p, 0.25, 0.75)));
      if (life > 0.02) {
        var glow = g.createRadialGradient(180, 120, 4, 180, 120, 110 * life + 10);
        glow.addColorStop(0, 'rgba(255,170,60,' + 0.5 * life + ')'); glow.addColorStop(1, 'rgba(255,170,60,0)');
        box(g, 0, 0, W, H, glow);
      }
      box(g, 156, 130, 48, 6, '#6b4a26'); box(g, 166, 126, 28, 6, '#8e673a');
      var i, j;
      for (i = 0; i < 46; i++) {
        var n = hash(i, 2), rise = ((t / (700 + n * 600)) + n) % 1;
        var spread = (1 - rise) * 22 * (0.4 + life);
        j = hash(i, 5) - 0.5;
        if (life > 0.02) {
          g.fillStyle = rise < 0.3 ? '#fff0b0' : rise < 0.65 ? '#ffac3a' : '#d9532f';
          g.fillText('^*\'"'.charAt(i % 4), 178 + j * spread * 2, 124 - rise * 90 * life);
        }
        if (p !== null && !ok && p > 0.4) {
          g.fillStyle = 'rgba(170,180,185,' + (0.6 * (1 - rise)) + ')';
          g.fillText('o~.'.charAt(i % 3), 178 + j * 30 + Math.sin(t / 500 + i) * 6, 122 - rise * 100);
        }
      }
      person(g, 122, 134, t, false);
      for (i = 1; i < load; i++) person(g, 222 + i * 14, 134, t + i, false);
    },
    chest: function (g, t, p, ok, load, opening) {
      ground(g, 0, 134, W, H);
      var lift = p !== null && ok && opening ? ease(seg(p, 0.35, 0.75)) : 0;
      var shake = p !== null && p > 0.15 && p < 0.55 ? Math.sin(t / 26) * 2 : 0;
      var crack = p !== null && !ok && !opening ? seg(p, 0.5, 0.9) : 0;
      var x = 142 + shake;
      if (lift) { box(g, x + 6, 96 - lift * 20, 64, 8 + lift * 20, 'rgba(255,214,110,' + (0.35 + 0.25 * lift) + ')'); }
      box(g, x - crack * 14, 102, 38, 32, '#7a5330'); box(g, x + 38 + crack * 14, 102, 38, 32, '#7a5330');
      box(g, x - crack * 14, 90 - lift * 30 + crack * 10, 38, 14, '#a57a45'); box(g, x + 38 + crack * 14, 90 - lift * 30 + crack * 10, 38, 14, '#a57a45');
      box(g, x - crack * 14, 102, 76 * (1 - crack), 4, '#e3bd6a');
      if (!crack) box(g, x + 33, 100, 10, 12, '#e3bd6a');
      person(g, 104, 134, t, false);
      if (p !== null && ok && p > 0.6) {
        for (var i = 0; i < 12; i++) { g.fillStyle = '#ffe9a8'; g.fillText('*+.'.charAt(i % 3), 150 + hash(i, 1) * 62, 90 - ((t / 14 + i * 17) % 50)); }
      }
    },
    horse: function (g, t, p, ok, load) {
      water(g, 146, 134, 216, H, t);
      ground(g, 0, 134, 146, H); ground(g, 216, 134, W, H);
      var k = p === null ? 0 : ease(seg(p, 0.02, 0.95));
      var x = 56, y = 134, splash = 0;
      if (p !== null) {
        x = 56 + k * (ok ? 250 : 126);
        if (x > 122 && x < 244) y = 134 - Math.sin((x - 122) / 122 * Math.PI) * (ok ? 46 : 20);
        if (!ok) { splash = seg(p, 0.6, 1); y += ease(splash) * 22; }
      }
      var trot = p !== null && p < (ok ? 0.95 : 0.6);
      if (!sprite(g, 'hero_mounted', x, y, trot ? Math.floor(t / 130) % 4 : -1)) {
        horse(g, x, y, t, trot);
        person(g, x - 2, y - 14, t, false);
      }
      for (var i = 0; i < load; i++) crate(g, x - 20 + i * 4, y - 17 - i * 5);
      if (splash) { water(g, 146, 140, 216, H, t); spray(g, 182, 140, splash); rings(g, 182, 144, splash); }
    },
    stone: function (g, t, p, ok) {
      ground(g, 0, 134, W, H);
      var lit = p !== null && ok ? ease(seg(p, 0.3, 0.7)) : 0;
      var split = p !== null && !ok ? ease(seg(p, 0.45, 0.85)) : 0;
      if (lit) {
        var glow = g.createRadialGradient(180, 88, 6, 180, 88, 90);
        glow.addColorStop(0, 'rgba(255,214,110,' + 0.6 * lit + ')'); glow.addColorStop(1, 'rgba(255,214,110,0)');
        box(g, 0, 0, W, H, glow);
      }
      [[-1, 156], [1, 180]].forEach(function (half) {
        var x = half[1] + half[0] * split * 16;
        box(g, x, 46 + split * 8, 24, 90, '#59625b'); box(g, x + 3, 40 + split * 8, 18, 6, '#6f776c');
        g.fillStyle = lit > 0.3 ? '#ffe9a8' : '#8f998f';
        ['\u2736', '\u25c7', '\u2261'].forEach(function (r, i) { g.fillText(r, x + 8, 62 + i * 22 + split * 8); });
      });
      person(g, 116, 134, t, false);
      if (split > 0.2) spray(g, 180, 110, seg(p, 0.55, 1));
    }
  };

  function sceneKind(test, id) {
    var s = (String(test.object || '') + ' ' + String(id || '')).toLowerCase();
    var table = [
      ['potion', /draught|potion|remedy|medicine|tonic|brew|dose|elixir|antidote|herb/],
      ['bridge', /bridge|span|plank/], ['boat', /boat|ferry|raft|barge|ship|canoe/], ['well', /\bwell\b|bucket|cistern/],
      ['gate', /gate|door|\bwall\b|sluice|\bdam\b|palisade|lock/], ['cart', /cart|wagon|wain|wheel|sledge/],
      ['fire', /fire|beacon|lamp|lantern|signal|torch|forge|kiln/], ['chest', /chest|coffer|casket|strongbox|seal/],
      ['horse', /horse|mare|saddle|bridle|stallion|mount/]
    ];
    for (var i = 0; i < table.length; i++) if (table[i][1].test(s)) return table[i][0];
    return 'stone';
  }

  /* ---------- the bench ---------- */
  function mount(root, test, hooks) {
    var w = words(test);
    var max = test.maxCases > 0 ? test.maxCases : 4;
    var cases = (hooks.previous || []).map(r=>({v:r.v,e:r.e})), expected = null, result = null, run = null, alive = true, frame = 0;
    var kind = sceneKind(test, hooks.id);
    var opening = /open|pass|admit|unlock|enter/i.test(w[0]);
    if (kind === 'gate' && /drop|fall|shut|crash/i.test(w[1])) kind = 'portcullis';
    var say = hooks.announce || function () {};
    var values = {};
    var fields = [];

    var scene = el('canvas', { cls: 'lab-scene', width: W * 2, height: H * 2, role: 'img', 'aria-label': 'Drawing of the ' + test.object + ' under trial' });
    var g = scene.getContext('2d');
    var caption = el('div', { cls: 'lab-caption', 'aria-hidden': 'true', text: 'Waiting for your first trial' });
    var stamp = el('div', { cls: 'lab-stamp', 'aria-hidden': 'true' });

    var form = el('fieldset', { cls: 'builder' }, el('legend', { text: 'Design a trial' }));
    test.params.forEach(function (param, i) {
      if (isSwitch(param)) {
        values[param.id] = 0;
        var group = el('div', { cls: 'switch', role: 'radiogroup', 'aria-label': paramName(param) });
        [0, 1].forEach(function (val) {
          var input = el('input', { type: 'radio', name: 'lab-s' + i, id: 'lab-s' + i + '-' + val, checked: val === 0 });
          input.addEventListener('change', function () { values[param.id] = val; });
          fields.push(input);
          group.appendChild(el('label', { cls: 'opt', 'for': 'lab-s' + i + '-' + val }, input, el('span', { text: amount(param, val) })));
        });
        form.appendChild(el('div', { cls: 'param' }, el('span', { cls: 'param-name', text: paramName(param) }), group));
        return;
      }
      values[param.id] = snap(param, (param.min + param.max) / 2);
      var idr = 'lab-r' + i, idn = 'lab-n' + i;
      var range = el('input', { type: 'range', id: idr, min: param.min, max: param.max, step: param.step || 1, value: values[param.id] });
      var num = el('input', { type: 'number', id: idn, min: param.min, max: param.max, step: param.step || 1, value: values[param.id], inputmode: 'decimal', 'aria-label': param.label + ' (exact value)' });
      function set(v, from) {
        values[param.id] = snap(param, v);
        if (from !== range) range.value = values[param.id];
        if (from !== num) num.value = values[param.id];
        range.setAttribute('aria-valuetext', amount(param, values[param.id]));
      }
      range.addEventListener('input', function () { set(range.value, range); });
      num.addEventListener('input', function () { if (num.value !== '') set(num.value, num); });
      num.addEventListener('change', function () { set(num.value === '' ? values[param.id] : num.value); });
      function nudge(d) { return function () { set(values[param.id] + d * (param.step || 1)); }; }
      fields.push(range, num);
      var minus = el('button', { type: 'button', cls: 'nudge', 'aria-label': 'Lower ' + param.label, onclick: nudge(-1), text: '\u2212' });
      var plus = el('button', { type: 'button', cls: 'nudge', 'aria-label': 'Raise ' + param.label, onclick: nudge(1), text: '+' });
      fields.push(minus, plus);
      form.appendChild(el('div', { cls: 'param' },
        el('label', { 'for': idr, cls: 'param-name' }, param.label, el('small', { text: param.min + ' to ' + amount(param, param.max) })),
        el('div', { cls: 'param-ctl' }, minus, range, plus, num, el('span', { cls: 'unit', text: param.unit || '' }))));
    });

    var expectBox = el('div', { cls: 'expect', role: 'radiogroup', 'aria-label': 'If the promise is kept, I expect' }, el('span', { text: 'If the promise is kept, I expect' }));
    var radios = [true, false].map(function (val, i) {
      var input = el('input', { type: 'radio', name: 'lab-expect', id: 'lab-e' + i });
      input.addEventListener('change', function () { expected = val; refresh(); });
      fields.push(input);
      expectBox.appendChild(el('label', { cls: 'opt ' + (val ? 'yes' : 'no'), 'for': 'lab-e' + i }, input, el('span', { text: w[i] })));
      return input;
    });
    form.appendChild(expectBox);
    var addBtn = el('button', { type: 'button', cls: 'btn add', onclick: addCase });
    var note = el('p', { cls: 'lab-note', role: 'status' });
    form.appendChild(addBtn);
    form.appendChild(note);

    var list = el('ol', { cls: 'cases', 'aria-label': 'Your trials' });
    var pips = el('span', { cls: 'pips', 'aria-hidden': 'true' });
    var runBtn = el('button', { type: 'button', cls: 'btn primary run', onclick: start });
    var verdict = el('div', { cls: 'verdict', hidden: true, tabindex: '-1' });

    var card = el('div', { cls: 'panel lab-card' },
      el('header', { cls: 'lab-head' },
        el('span', { cls: 'kicker', text: 'Trial bench' }),
        el('h2', { id: 'lab-title', text: test.object })),
      el('div', { cls: 'lab-grid' },
        el('div', { cls: 'lab-stage' },
          el('div', { cls: 'scene-wrap' }, scene, stamp, caption),
          el('div', { cls: 'promise' }, el('span', { cls: 'kicker', text: 'The promise' }), el('p', { text: test.promise })),
          el('p', { cls: 'lab-help', text: 'Your aim: find a case where the ' + test.object.toLowerCase() + ' does not do what the promise says. Pick values, write down what should happen according to the promise, then run your trials and watch. You can plan up to ' + max + '.' })),
        el('div', { cls: 'lab-work' },
          form,
          el('div', { cls: 'tray' }, el('h3', null, 'Your trials', pips), list),
          runBtn,
          verdict)));
    root.textContent = '';
    root.appendChild(card);
    var contract=el('p',{cls:'plan-note',role:'status'});
    card.querySelector('.lab-stage').appendChild(contract);
    const basis=TEAM.reviews[hooks.id+'Plan'];
    if(basis.goal && basis.why)card.querySelector('.lab-stage').appendChild(el('p',{cls:'lesson',text:basis.why+' · '+basis.practice+' (p. '+basis.page+')'}));
    card.querySelector('.lab-stage').appendChild(el('button',{type:'button',cls:'btn',text:'Change plan',onclick:hooks.replan}));
    root.setAttribute('aria-labelledby', 'lab-title');

    function caseText(c) { return describe(test, c.v) + '. You expect: ' + w[c.e ? 0 : 1] + '.'; }
    function key(v) { return test.params.map(function (p) { return v[p.id]; }).join('|'); }
    function copy(v) { var o = {}; for (var k in v) o[k] = v[k]; return o; }

    function addCase() {
      if (run || result || cases.length >= max || expected === null) return;
      if (cases.some(function (c) { return key(c.v) === key(values); })) {
        note.textContent = 'You already planned that exact trial. Change a value first.';
        return;
      }
      cases.push({ v: copy(values), e: expected });
      note.textContent = '';
      say('Trial ' + cases.length + ' added: ' + caseText(cases[cases.length - 1]));
      expected = null;
      radios.forEach(function (r) { r.checked = false; });
      refresh();
      if (cases.length >= max) runBtn.focus();
    }

    function refresh() {
      var busy = !!run || !!result;
      addBtn.disabled = busy || expected === null || cases.length >= max;
      addBtn.textContent = cases.length >= max ? 'Tray is full' : expected === null ? 'Choose what you expect' : 'Add this trial';
      var missing=Study.requirement(hooks.plan,test,cases);
      contract.textContent=hooks.plan.goal+' · '+GOALS[hooks.plan.goal]+' — '+(missing||'Planned comparison ready.');
      runBtn.disabled = !run && (!!result || !cases.length || !!missing);
      runBtn.hidden = !run && !!result;
      runBtn.textContent = run ? 'Skip the animation' : cases.length ? 'Run ' + cases.length + (cases.length === 1 ? ' trial' : ' trials') : 'Add a trial first';
      pips.textContent = '';
      for (var i = 0; i < max; i++) pips.appendChild(el('i', { cls: i < cases.length ? 'on' : '' }));
      list.textContent = '';
      cases.forEach(function (c, i) {
        var row = result && result.rows[i];
        var shown = row && (!run || i < run.i);
        var chips = el('div', { cls: 'chips' });
        test.params.forEach(function (p) { chips.appendChild(el('span', { cls: 'chip' }, el('small', { text: paramName(p) }), amount(p, c.v[p.id]))); });
        var li = el('li', { cls: 'case' + (run && run.i === i ? ' active' : '') + (shown ? (row.o !== row.e ? ' odd' : row.e !== row.p ? ' misread' : ' fine') : '') },
          el('b', { cls: 'num', text: String(i + 1) }), chips,
          el('div', { cls: 'exp', text: 'expect: ' + w[c.e ? 0 : 1] }));
        if (shown) {
          var line = 'happened: ' + w[row.o ? 0 : 1];
          if (row.o !== row.e) line = '\u2717 ' + line + (row.e === row.p ? ', against the promise' : ', and that matches the promise, not your guess');
          else if (row.o !== row.p) line = '! ' + line + '. The promise says ' + w[row.p ? 0 : 1] + ', but you wrote ' + w[row.e ? 0 : 1];
          else line = '\u2713 ' + line + (row.e !== row.p ? ', but the promise says ' + w[row.p ? 0 : 1] : ', as expected');
          li.appendChild(el('div', { cls: 'res', text: line }));
        }
        if (!busy) {
          li.appendChild(el('button', { type: 'button', cls: 'x', 'aria-label': 'Remove trial ' + (i + 1), text: '\u00d7', onclick: function () {
            cases.splice(i, 1); note.textContent = ''; refresh(); addBtn.focus();
          } }));
        }
        list.appendChild(li);
      });
      if (!cases.length) list.appendChild(el('li', { cls: 'case empty', text: 'No trials yet. Empty slots: ' + max + '.' }));
    }

    function start() {
      if (result && run) { finish(); return; }
      if (result || !cases.length) return;
      result = judge(test, cases);
      if (hooks.ran) hooks.ran(result);
      fields.forEach(function (f) { f.disabled = true; });
      form.classList.add('locked');
      note.textContent = '';
      run = { i: 0, t0: performance.now() };
      refresh();
      say('Running your trials.');
      if (scene.scrollIntoView) scene.scrollIntoView({ block: 'nearest' });
      if (hooks.instant && hooks.instant()) finish();
    }

    function announceRow(i) {
      var r = result.rows[i];
      say('Trial ' + (i + 1) + ': you expected ' + w[r.e ? 0 : 1] + ', it ' + w[r.o ? 0 : 1] + '.');
    }

    function finish() {
      run = null;
      stamp.textContent = '';
      refresh();
      var caught = result.caught;
      var proof = -1;
      result.rows.forEach(function (r, i) { if (proof < 0 && r.p !== r.o && r.e === r.p) proof = i; });
      var misread = result.rows.some(function (r) { return r.e !== r.p; });
      /* the object went wrong in front of the player, but the sheet expected it to: nothing is proven.
         The story must not go on claiming that every trial was fine, so the trials are planned again. */
      var seen = -1;
      result.rows.forEach(function (r, i) { if (seen < 0 && r.p !== r.o) seen = i; });
      var again = !caught && seen >= 0 && !!hooks.retry;
      verdict.textContent = '';
      verdict.hidden = false;
      if (again) {
        var row = result.rows[seen], said = w[row.p ? 0 : 1];
        verdict.className = 'verdict again';
        verdict.appendChild(el('h3', { text: 'You saw it, but your sheet does not show it' }));
        verdict.appendChild(el('p', { text: 'In trial ' + (seen + 1) + ' the promise says \u201c' + said + '\u201d and the ' + test.object.toLowerCase() + ' did otherwise. You had written \u201c' + w[row.e ? 0 : 1] + '\u201d as the expected result, so on paper that trial passed and nobody is warned.' }));
        verdict.appendChild(el('p', { cls: 'sub', text: 'The expected result comes from the promise, not from your guess. Write it that way and run it again.' }));
        var retry = el('button', { type: 'button', cls: 'btn primary', text: 'Plan the trials again', onclick: function () { if (alive) hooks.retry(); } });
        verdict.appendChild(retry);
        caption.textContent = 'It went wrong, but the sheet says it passed';
        say('You saw it go against the promise, but your expected result did not say so. Plan the trials again.');
        retry.focus({ preventScroll: true });
        if (verdict.scrollIntoView) verdict.scrollIntoView({ block: 'nearest' });
        return;
      }
      verdict.className = 'verdict ' + (caught ? 'caught' : 'missed');
      verdict.appendChild(el('h3', { text: caught ? 'Flaw caught' : 'The flaw stays hidden' }));
      verdict.appendChild(el('p', { text: caught
        ? 'Trial ' + (proof + 1) + ' did it. The promise said \u201c' + w[result.rows[proof].p ? 0 : 1] + '\u201d, you expected exactly that, and the ' + test.object.toLowerCase() + ' did otherwise.'
        : 'No trial of yours caught the ' + test.object.toLowerCase() + ' breaking its promise. If there is a flaw, it is still out there.' }));
      if (misread) verdict.appendChild(el('p', { cls: 'sub', text: 'At least one of your expectations differs from what the promise says. Read the promise once more.' }));
      if (test.hintAfter) verdict.appendChild(el('p', { cls: 'hint', text: test.hintAfter }));
      if (typeof test.lesson === 'string' && test.lesson) verdict.appendChild(el('p', { cls: 'lesson', text: test.lesson }));
      var go = el('button', { type: 'button', cls: 'btn primary', text: 'Review the evidence \u25b8', onclick: function () {
        if (!alive) return;
        hooks.review(result,function(){hooks.done(result);});
      } });
      verdict.appendChild(go);
      caption.textContent = caught ? 'Your trials found it' : 'Something is still wrong out there';
      say((caught ? 'Flaw caught. ' : 'The flaw stays hidden. ') + (test.hintAfter || ''));
      go.focus({ preventScroll: true });
      if (verdict.scrollIntoView) verdict.scrollIntoView({ block: 'nearest' });
    }

    var DUR = 2100, HOLD = 650;
    function tick(now) {
      if (!alive) return;
      var p = null, ok = true, v = values;
      if (run) {
        var r = result.rows[run.i];
        p = Math.max(0, (now - run.t0) / DUR);
        ok = r.o;
        v = r.v;
        caption.textContent = 'Trial ' + (run.i + 1) + ': ' + describe(test, r.v);
        stamp.textContent = p > 0.82 ? w[r.o ? 0 : 1] : '';
        stamp.className = 'lab-stamp ' + (r.o ? 'yes' : 'no');
        if (now - run.t0 > DUR + HOLD) {
          announceRow(run.i);
          run.i++;
          run.t0 = now;
          if (run.i >= result.rows.length) { finish(); p = 1; }
          else { refresh(); p = 0; ok = result.rows[run.i].o; v = result.rows[run.i].v; }
        }
        p = Math.min(1, p);
      } else if (result) {
        var last = result.rows[result.rows.length - 1];
        p = 1; ok = last.o; v = last.v;
      }
      var first = test.params[0];
      var load = 1 + Math.round(4 * (v[first.id] - first.min) / Math.max(1e-9, first.max - first.min));
      var info = { wet: false, dose: 0 };
      test.params.forEach(function (param, i) {
        var tag = param.id + ' ' + param.label;
        if (/wet|soak|rain|flood/i.test(tag) && isSwitch(param)) info.wet = !!v[param.id];
        if (/drop|dose/i.test(tag) || (i === 1 && !info.dose)) info.dose = v[param.id];
      });
      var t = hooks.instant && hooks.instant() ? 0 : now;
      g.setTransform(2, 0, 0, 2, 0, 0);
      g.imageSmoothingEnabled = false;
      var sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0c1b22'); sky.addColorStop(1, '#16333a');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.font = 'bold 9px ui-monospace, Menlo, Consolas, monospace';
      g.textBaseline = 'top';
      for (var s = 0; s < 34; s++) { g.fillStyle = 'rgba(214,232,220,' + (0.15 + 0.4 * hash(s, 8)) + ')'; g.fillText('.', hash(s, 1) * W, hash(s, 2) * 60); }
      SCENES[kind](g, t, p, ok, load, opening, info);
      frame = requestAnimationFrame(tick);
    }

    refresh();
    frame = requestAnimationFrame(tick);

    return {
      focus: function () { var f = form.querySelector('input'); if (f) f.focus({ preventScroll: true }); },
      destroy: function () { alive = false; cancelAnimationFrame(frame); root.textContent = ''; }
    };
  }

  return { el: el, evalCond: evalCond, snap: snap, judge: judge, words: words, describe: describe, sceneKind: sceneKind, mount: mount };
})();
if (typeof module !== 'undefined') module.exports = TestLab;
