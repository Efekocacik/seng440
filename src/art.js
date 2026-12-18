/* Art: every sprite and plant in the journey, painted in code. No image files. */
var Art = (function () {
  'use strict';

  /* ------------------------------------------------------------ colour */
  function cl(v) { return v < 0 ? 0 : v > 255 ? 255 : v | 0; }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(r, g, b) { return '#' + ((1 << 24) | (cl(r) << 16) | (cl(g) << 8) | cl(b)).toString(16).slice(1); }
  function mix(a, b, t) {
    var x = rgb(a), y = rgb(b);
    return hex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
  }
  function light(c, a) { return mix(c, '#fff7dc', a); }
  function dark(c, a) { return mix(c, '#04090b', a); }
  var GRADES = {
    day: [1, 1, 1, 0, 0, 0],
    dusk: [1.06, 0.90, 0.82, 10, 3, 14],
    night: [0.46, 0.62, 0.88, 2, 7, 22]
  };
  function grade(c, mood, k) {
    var g = GRADES[mood] || GRADES.day, v = rgb(c);
    if (k === undefined) k = 1;
    return hex(v[0] * (1 + (g[0] - 1) * k) + g[3] * k,
      v[1] * (1 + (g[1] - 1) * k) + g[4] * k,
      v[2] * (1 + (g[2] - 1) * k) + g[5] * k);
  }

  function canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------ pixel painter */
  function Pix(w, h) { this.w = w; this.h = h; this.d = new Array(w * h); }
  Pix.prototype.set = function (x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = c;
  };
  Pix.prototype.rect = function (x, y, w, h, c) {
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.set(x + i, y + j, c);
  };
  Pix.prototype.ell = function (cx, cy, rx, ry, c) {
    for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        var a = (x - cx) / rx, b = (y - cy) / ry;
        if (a * a + b * b <= 1.02) this.set(x, y, c);
      }
    }
  };
  Pix.prototype.line = function (x0, y0, x1, y1, c, th) {
    th = th || 1;
    var n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2) + 1;
    for (var i = 0; i <= n; i++) {
      var x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      var bx = Math.round(x - (th - 1) / 2), by = Math.round(y - (th - 1) / 2);
      this.rect(bx, by, th, th, c);
    }
  };
  Pix.prototype.poly = function (pts, c) {
    var minY = 1e9, maxY = -1e9, i;
    for (i = 0; i < pts.length; i++) { minY = Math.min(minY, pts[i][1]); maxY = Math.max(maxY, pts[i][1]); }
    for (var y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      var xs = [];
      for (i = 0; i < pts.length; i++) {
        var a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      }
      xs.sort(function (p, q) { return p - q; });
      for (i = 0; i + 1 < xs.length; i += 2) for (var x = Math.ceil(xs[i] - 0.3); x <= Math.floor(xs[i + 1] + 0.3); x++) this.set(x, y, c);
    }
  };
  /* rim light, under shadow and a dark outline make every sprite read on busy glyphs */
  Pix.prototype.finish = function (o) {
    o = o || {};
    var w = this.w, h = this.h, d = this.d, out = new Array(w * h), x, y, i;
    var mood = o.mood || 'day', k = o.gradeK === undefined ? 0.6 : o.gradeK;
    var rim = o.rim === undefined ? 0.2 : o.rim, sh = o.shade === undefined ? 0.26 : o.shade;
    var outline = o.outline === undefined ? '#0a100e' : o.outline;
    var memo = {};
    function g(c) { return memo[c] || (memo[c] = grade(c, mood, k)); }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      var c = d[i];
      if (!c) continue;
      var up = y > 0 && d[i - w], dn = y < h - 1 && d[i + w], lf = x > 0 && d[i - 1], rt = x < w - 1 && d[i + 1];
      if (!up && rim) c = light(c, rim);
      else if (!dn && sh) c = dark(c, sh);
      else if (!lf && rim) c = light(c, rim * 0.45);
      else if (!rt && sh) c = dark(c, sh * 0.65);
      out[i] = g(c);
    }
    if (outline) {
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        i = y * w + x;
        if (d[i]) continue;
        if ((y > 0 && d[i - w]) || (y < h - 1 && d[i + w]) || (x > 0 && d[i - 1]) || (x < w - 1 && d[i + 1])) out[i] = outline;
      }
    }
    var cv = canvas(w, h), cx = cv.getContext('2d'), im = cx.createImageData(w, h);
    var rm = {};
    for (i = 0; i < w * h; i++) {
      if (!out[i]) continue;
      var v = rm[out[i]] || (rm[out[i]] = rgb(out[i]));
      im.data[i * 4] = v[0]; im.data[i * 4 + 1] = v[1]; im.data[i * 4 + 2] = v[2]; im.data[i * 4 + 3] = 255;
    }
    cx.putImageData(im, 0, 0);
    return cv;
  };
  function spr(pix, ax, ay, o) { var c = pix.finish(o); return { c: c, ax: ax, ay: ay, w: c.width, h: c.height }; }
  function flip(s) {
    var c = canvas(s.w, s.h), x = c.getContext('2d');
    x.translate(s.w, 0); x.scale(-1, 1); x.drawImage(s.c, 0, 0);
    return { c: c, ax: s.w - s.ax, ay: s.ay, w: s.w, h: s.h };
  }

  /* ------------------------------------------------------------ people */
  var PEOPLE = {
    hero: { skin: '#f4c99d', hair: '#8a4f28', top: '#eadbb0', topS: '#c3ae80', cloak: '#3d77a4', scarf: '#df5138', legs: '#6b553f', boots: '#4c2f1d', belt: '#d8ad4a', acc: 'satchel' },
    elder: { skin: '#e8bd94', hair: '#ece9df', top: '#b07c38', topS: '#85592a', legs: '#5b4a35', boots: '#4a3320', belt: '#e3cf90', beard: '#f1eee4', robe: true, hat: 'bald', acc: 'staff' },
    woman: { skin: '#eec29a', hair: '#43281a', top: '#4f8a66', topS: '#38674a', legs: '#38674a', boots: '#4a2f1f', belt: '#e8d49a', robe: true, hat: 'kerchief', hatColor: '#c4473d', longHair: true },
    child: { skin: '#f3c59c', hair: '#d18a36', top: '#e3a03c', topS: '#b4762a', legs: '#4e6b86', boots: '#5a3a24', belt: '#7a4a2a', child: true },
    smith: { skin: '#d79c70', hair: '#3b2a20', top: '#9a4632', topS: '#713020', legs: '#4a3a30', boots: '#2e2018', belt: '#2e2018', beard: '#4a3426', hat: 'bald', apron: '#6a4c38', acc: 'hammer' },
    stranger: { skin: '#8a7d80', hair: '#171020', top: '#3a2c4c', topS: '#291e38', cloak: '#2e2340', legs: '#211a2c', boots: '#17121f', belt: '#6b5a8a', robe: true, hat: 'hood', hatColor: '#3b2d52', eyes: '#9dfbd9', shadow: true },
    knight: { skin: '#f0c39a', hair: '#888', top: '#c4d0d8', topS: '#8d9ca9', legs: '#93a2ae', boots: '#6c7a86', belt: '#d8ad4a', hat: 'helm', hatColor: '#cdd8df', plume: '#d9453a', cloak: '#8c2f36', acc: 'sword' },
    merchant: { skin: '#d9a679', hair: '#2b1c14', top: '#8a335f', topS: '#652246', legs: '#4d3550', boots: '#4a2f1f', belt: '#e2b84e', beard: '#35231a', hat: 'turban', hatColor: '#ecdfb4', robe: true, acc: 'pack' }
  };

  /* head and torso shared by standing people and riders. dir: down | up | side */
  function upper(p, o, dir, f, ox, oy) {
    var skin = o.skin, hair = o.hair, top = o.top, topS = o.topS;
    var x = function (v) { return v + ox; }, y = function (v) { return v + oy; };
    function E(cx, cy, rx, ry, c) { p.ell(x(cx), y(cy), rx, ry, c); }
    function R(a, b, w, h, c) { p.rect(x(a), y(b), w, h, c); }
    function L(a, b, c2, d, col, th) { p.line(x(a), y(b), x(c2), y(d), col, th); }
    function P(pts, c) { p.poly(pts.map(function (q) { return [q[0] + ox, q[1] + oy]; }), c); }
    var step = f === 1 ? 1 : f === 3 ? -1 : 0;
    var kid = o.child ? 1 : 0, ty = 14 + kid * 3, hy = kid * 3;
    var th = kid ? 5 : 7;

    if (dir === 'down') {
      if (o.longHair) R(5, 8 + hy, 12, 9, hair);
      if (o.cloak) P([[7, ty], [14, ty], [17, ty + 9], [4, ty + 9]], o.cloak);
      if (o.acc === 'pack') { E(11, 13, 8, 6, '#8a6a3c'); E(11, 9, 5, 2.5, '#c9a86a'); }
      R(7, ty, 8, th, top); R(13, ty + 1, 2, th - 1, topS);
      /* arms */
      R(5, ty + Math.max(0, step), 2, th - 2, o.cloak || topS);
      R(15, ty + Math.max(0, -step), 2, th - 2, o.cloak || topS);
      R(5, ty + th - 2 + Math.max(0, step), 2, 2, skin);
      R(15, ty + th - 2 + Math.max(0, -step), 2, 2, skin);
      if (o.apron) { R(8, ty + 2, 6, th + 1, o.apron); R(8, ty, 1, 3, o.apron); R(13, ty, 1, 3, o.apron); }
      R(7, ty + th - 2, 8, 1, o.belt); R(10, ty + th - 2, 2, 1, light(o.belt, 0.4));
      if (o.acc === 'satchel') { L(14, ty, 7, ty + 5, '#6e4526', 1); R(4, ty + 5, 4, 3, '#8b5a2f'); R(4, ty + 5, 4, 1, '#a8743f'); }
      /* head */
      if (o.hat === 'hood') { E(10.5, 8 + hy, 6.4, 6.4, o.hatColor); P([[10, 0 + hy], [13, 2 + hy], [8, 3 + hy]], o.hatColor); E(10.5, 9.6 + hy, 4, 3.8, '#150f1d'); }
      else {
        E(10.5, 7.8 + hy, 5.7, 5.6, o.hat === 'bald' ? skin : hair);
        E(10.5, 9.4 + hy, 4.3, 3.9, skin);
        if (o.hat !== 'bald') { R(6, 5 + hy, 9, 2, hair); R(7, 7 + hy, 2, 1, hair); R(12, 7 + hy, 3, 1, hair); R(5, 7 + hy, 1, 4, hair); R(15, 7 + hy, 1, 4, hair); }
        else if (o.hair !== o.skin) { R(5, 8 + hy, 2, 4, hair); R(15, 8 + hy, 2, 4, hair); }
      }
      if (o.shadow) { p.set(x(9), y(10 + hy), o.eyes); p.set(x(12), y(10 + hy), o.eyes); }
      else {
        R(8, 9 + hy, 2, 2, '#1c1410'); R(12, 9 + hy, 2, 2, '#1c1410');
        p.set(x(8), y(9 + hy), '#fff6e0'); p.set(x(12), y(9 + hy), '#fff6e0');
        p.set(x(7), y(11 + hy), '#e39a7e'); p.set(x(14), y(11 + hy), '#e39a7e');
      }
      if (o.beard) { P([[7, 11 + hy], [15, 11 + hy], [13, 16 + hy], [11, 18 + hy], [8, 16 + hy]], o.beard); R(9, 11 + hy, 4, 1, dark(o.beard, 0.15)); }
      if (o.scarf) { R(7, ty - 1, 8, 2, o.scarf); R(12, ty + 1, 2, 3 + (f === 1 ? 1 : 0), o.scarf); }
    } else if (dir === 'up') {
      R(7, ty, 8, th, top); R(5, ty + Math.max(0, -step), 2, th - 2, topS); R(15, ty + Math.max(0, step), 2, th - 2, topS);
      R(5, ty + th - 2 + Math.max(0, -step), 2, 2, skin); R(15, ty + th - 2 + Math.max(0, step), 2, 2, skin);
      R(7, ty + th - 2, 8, 1, o.belt);
      if (o.cloak) { P([[7, ty], [14, ty], [17 + step, ty + 9], [4 + step, ty + 9]], o.cloak); L(10, ty + 2, 10 + step, ty + 8, dark(o.cloak, 0.3), 1); }
      if (o.acc === 'satchel') { L(7, ty, 15, ty + 6, '#6e4526', 1); R(14, ty + 5, 4, 3, '#8b5a2f'); }
      if (o.acc === 'pack') { E(11, 17, 7, 7, '#8a6a3c'); E(11, 11, 6, 2.6, '#c9a86a'); R(5, 16, 12, 1, '#5a4024'); }
      if (o.hat === 'hood') { E(10.5, 8 + hy, 6.4, 6.4, o.hatColor); P([[10, 0 + hy], [13, 2 + hy], [8, 3 + hy]], o.hatColor); }
      else E(10.5, 8.2 + hy, 5.7, 6, o.hat === 'bald' ? skin : hair);
      if (o.hat === 'bald' && o.hair !== o.skin) { R(5, 9 + hy, 12, 4, hair); R(7, 13 + hy, 8, 1, hair); }
      if (o.longHair) R(6, 9 + hy, 10, 8, hair);
      if (o.scarf) { R(7, ty - 1, 8, 2, o.scarf); R(8, ty + 1, 2, 4 + (f === 1 ? 1 : 0), o.scarf); }
    } else { /* side, facing right */
      var sw = f === 1 ? 3 : f === 3 ? -3 : 0;
      if (o.cloak) P([[9, ty], [13, ty], [11, ty + 9], [4 - Math.abs(sw) * 0.5, ty + 8 - (sw ? 1 : 0)]], o.cloak);
      if (o.acc === 'pack') { E(6, 16, 5, 6, '#8a6a3c'); E(6, 11, 3.5, 2, '#c9a86a'); }
      if (o.longHair) R(5, 8 + hy, 6, 10, hair);
      R(8, ty, 7, th, top); R(8, ty + 1, 2, th - 1, topS);
      R(8, ty + th - 2, 7, 1, o.belt);
      if (o.apron) R(12, ty + 2, 3, th + 1, o.apron);
      if (o.acc === 'satchel') { L(9, ty, 13, ty + 4, '#6e4526', 1); R(7, ty + 5, 4, 3, '#8b5a2f'); R(7, ty + 5, 4, 1, '#a8743f'); }
      L(11, ty + 1, 11 + sw * 0.8, ty + th - 2, o.cloak || topS, 2);
      R(10 + Math.round(sw * 0.8), ty + th - 1, 2, 2, skin);
      if (o.hat === 'hood') { E(11, 8 + hy, 6.2, 6.4, o.hatColor); P([[8, 1 + hy], [13, 2 + hy], [6, 5 + hy]], o.hatColor); E(13.5, 9.8 + hy, 2.9, 3.6, '#150f1d'); }
      else {
        E(10.6, 7.8 + hy, 5.5, 5.6, o.hat === 'bald' ? skin : hair);
        E(12.4, 9.6 + hy, 3.5, 3.7, skin); p.set(x(16), y(10 + hy), skin);
        if (o.hat !== 'bald') { R(10, 5 + hy, 6, 2, hair); R(10, 7 + hy, 2, 3, hair); }
      }
      if (o.shadow) p.set(x(14), y(10 + hy), o.eyes);
      else { R(13, 9 + hy, 2, 2, '#1c1410'); p.set(x(13), y(9 + hy), '#fff6e0'); }
      if (o.beard) { P([[11, 11 + hy], [16, 11 + hy], [15, 15 + hy], [12, 17 + hy]], o.beard); }
      if (o.scarf) { R(9, ty - 1, 6, 2, o.scarf); L(9, ty, 5 - Math.abs(sw) * 0.4, ty + 2 - (sw ? 1 : 0), o.scarf, 2); }
    }
    /* headgear */
    var hx = dir === 'side' ? 11 : 10.5;
    if (o.hat === 'helm') {
      E(hx, 7.8, 6, 6.2, o.hatColor); R(Math.round(hx - 5), 12, 11, 2, dark(o.hatColor, 0.2));
      if (dir === 'down') { R(6, 9, 10, 2, '#17222c'); R(10, 10, 2, 4, '#17222c'); p.set(x(8), y(9), '#9fd8ff'); p.set(x(13), y(9), '#9fd8ff'); R(7, 4, 2, 3, light(o.hatColor, 0.6)); }
      if (dir === 'side') { R(11, 9, 6, 2, '#17222c'); p.set(x(14), y(9), '#9fd8ff'); }
      R(Math.round(hx - 1), 2, 3, 3, o.plume); L(hx, 2, hx - 4, 0, o.plume, 2);
    }
    if (o.hat === 'turban') { E(hx, 4.6, 6.2, 3.8, o.hatColor); L(hx - 5, 5, hx + 4, 2, dark(o.hatColor, 0.22), 1); L(hx - 5, 7, hx + 5, 5, dark(o.hatColor, 0.18), 1); R(Math.round(hx), 3, 2, 2, '#4ad0b0'); }
    if (o.hat === 'kerchief') { E(hx, 5.4 + hy, 6, 3.8, o.hatColor); if (dir === 'down') { R(4, 6, 2, 5, o.hatColor); R(16, 6, 2, 5, o.hatColor); } if (dir === 'side') { R(5, 6, 3, 7, o.hatColor); } if (dir === 'up') { E(10.5, 8, 6, 6, o.hatColor); P([[7, 12], [14, 12], [10, 18]], o.hatColor); } }
  }

  function humanoid(o, dir, f, mood) {
    var p = new Pix(24, 30), ox = 1, oy = 1;
    var bob = (f === 1 || f === 3) ? -1 : 0;
    var ky = oy;
    function R(a, b, w, h, c) { p.rect(a + ox, b + ky, w, h, c); }
    var legTop = o.child ? 22 : 21;
    var lc = o.legs, bt = o.boots;
    if (o.robe) {
      var sway = f === 1 ? 1 : f === 3 ? -1 : 0;
      p.poly([[8 + ox, 17 + ky], [14 + ox, 17 + ky], [16 + ox + sway, 25 + ky], [5 + ox + sway, 25 + ky]], o.top);
      p.poly([[13 + ox, 19 + ky], [14 + ox, 17 + ky], [16 + ox + sway, 25 + ky], [13 + ox + sway, 25 + ky]], o.topS);
      R(7 + (f === 1 ? 1 : 0), 26, 3, 1, bt); R(12 - (f === 3 ? 1 : 0), 26, 3, 1, bt);
    } else if (dir === 'side') {
      var st = f === 1 ? 3.4 : f === 3 ? -3.4 : 0.8;
      p.line(10 + ox, legTop - 1 + ky, 10.5 + ox - st, 24 + ky, dark(lc, 0.3), 2);
      R(Math.round(10 - st), 25, 3, 2, dark(bt, 0.25));
      p.line(11 + ox, legTop - 1 + ky, 10.5 + ox + st, 24 + ky, lc, 2);
      R(Math.round(10 + st), 25, 4, 2, bt);
    } else {
      var l = f === 1 ? -1 : 0, r = f === 3 ? -1 : 0;
      R(8, legTop, 3, 25 - legTop + l, lc); R(12, legTop, 3, 25 - legTop + r, dark(lc, 0.12));
      R(7, 25 + l, 4, 2, bt); R(12, 25 + r, 4, 2, bt);
    }
    upper(p, o, dir, f, ox, oy + bob);
    var u = oy + bob;
    if (o.acc === 'staff') { p.line(18 + ox, 6 + u, 18 + ox, 25 + oy, '#7a5530', 2); p.ell(18.5 + ox, 4.5 + u, 2.2, 2.2, '#c79a52'); p.set(18 + ox, 4 + u, '#8ff0ff'); }
    if (o.acc === 'sword') {
      p.line(18 + ox, 4 + u, 18 + ox, 17 + u, '#e8f1f6', 2); p.set(18 + ox, 3 + u, '#ffffff');
      p.rect(16 + ox, 18 + u, 6, 1, '#d8ad4a'); p.rect(18 + ox, 19 + u, 2, 3, '#6a4020');
      if (dir === 'down') { p.ell(3.5 + ox, 18 + u, 3, 4.2, '#35598a'); p.rect(3 + ox, 15 + u, 1, 7, '#d8ad4a'); p.rect(1 + ox, 18 + u, 6, 1, '#d8ad4a'); }
    }
    if (o.acc === 'hammer') { p.line(17 + ox, 18 + u, 20 + ox, 23 + u, '#7a5530', 1); p.rect(18 + ox, 23 + u, 4, 3, '#8d959c'); }
    return spr(p, 12, 28, { mood: mood, gradeK: 0.5 });
  }

  /* ------------------------------------------------------------- horses */
  var COAT = '#9a6236', COATD = '#6f4324', MANE = '#2f1c13', HOOF = '#211711';
  function leg(p, hx, hy, fx, fy, bend, c) {
    var kx = (hx + fx) / 2 + bend, ky = (hy + fy) / 2;
    p.line(hx, hy, kx, ky, c, 3); p.line(kx, ky, fx, fy - 1, c, 2);
    p.rect(Math.round(fx - 1), Math.round(fy - 1), 3, 2, HOOF);
  }
  function horseSide(p, f, gy, graze) {
    var b = gy - 31, sw = f === 1 ? 1 : f === 3 ? -1 : 0;
    var F = [[0, 0, 0, 0], [-4, 3, 4, -2], [-1, 1, 1, 0], [3, -3, -2, 4], [1, -1, 0, 1]][f < 0 ? 0 : f + 1];
    var lift = [[0, 0, 0, 0], [0, 2, 2, 0], [0, 0, 3, 0], [2, 0, 0, 2], [3, 0, 0, 0]][f < 0 ? 0 : f + 1];
    leg(p, 12, 22 + b, 12 + F[1], gy - lift[1], -2, COATD);
    leg(p, 23, 22 + b, 23 + F[3], gy - lift[3], 1, COATD);
    p.line(7, 16 + b, 4 - sw, 19 + b, MANE, 3); p.line(4 - sw, 19 + b, 3 + sw, 26 + b, MANE, 3);
    p.ell(17, 19 + b, 10, 5.8, COAT); p.ell(11, 18 + b, 5.6, 5.8, COAT); p.ell(23.5, 19 + b, 5.4, 6, COAT);
    if (graze) {
      p.poly([[22, 14 + b], [27, 15 + b], [35, 24 + b], [31, 27 + b], [25, 22 + b]], COAT);
      p.poly([[31, 22 + b], [35, 23 + b], [38, 29 + b], [35, 31 + b], [31, 26 + b]], COAT);
      p.poly([[30, 23 + b], [29, 19 + b], [33, 22 + b]], COAT);
      p.line(23, 14 + b, 32, 23 + b, MANE, 2); p.set(34, 25 + b, '#100a06'); p.set(37, 29 + b, '#40261a');
    } else {
      p.poly([[21, 15 + b], [28, 6 + b], [32, 8 + b], [30, 18 + b], [27, 22 + b]], COAT);
      p.poly([[28, 5 + b], [32, 5 + b], [38, 11 + b], [37, 14 + b], [33, 14 + b], [29, 11 + b]], COAT);
      p.poly([[28, 6 + b], [28, 1 + b], [31, 5 + b]], COAT);
      p.line(29, 4 + b, 22, 14 + b, MANE, 2); p.line(27, 6 + b, 22, 12 + b - sw, MANE, 2); p.line(30, 4 + b, 32, 7 + b, MANE, 1);
      p.rect(31, 8 + b, 2, 2, '#120b06'); p.set(36, 12 + b, '#40261a'); p.line(32, 6 + b, 36, 10 + b, '#e8d9c0', 1);
    }
    leg(p, 9, 22 + b, 9 + F[0], gy - lift[0], -2, COAT);
    leg(p, 25, 22 + b, 26 + F[2], gy - lift[2], 1, COAT);
  }
  function saddle(p, x, y) {
    p.rect(x, y + 1, 11, 4, '#b4432f'); p.rect(x, y + 5, 11, 1, '#e0b450'); p.rect(x + 2, y, 7, 2, '#53311c');
  }
  function riderless(f, mood) {
    var p = new Pix(42, 34);
    horseSide(p, -1, 31, f === 1);
    saddle(p, 12, 12);
    return spr(p, 18, 32, { mood: mood, gradeK: 0.55 });
  }
  /* the saddled horse walking on its own */
  function walking(f, mood) {
    var p = new Pix(44, 34), gy = 31;
    horseSide(p, f, gy, false);
    saddle(p, 12, 12);
    return spr(p, 18, 32, { mood: mood, gradeK: 0.55 });
  }
  function mounted(dir, f, mood) {
    var o = PEOPLE.hero, p, bob = (f === 1 || f === 3) ? -1 : 0;
    var rider = { skin: o.skin, hair: o.hair, top: o.top, topS: o.topS, belt: o.belt, scarf: o.scarf, boots: o.boots, legs: o.legs };
    if (dir === 'side') {
      p = new Pix(44, 44);
      var gy = 41, b = gy - 31;
      horseSide(p, f, gy, false);
      saddle(p, 13, 12 + b);
      var fl = f === 1 ? 2 : f === 3 ? 0 : f === 2 ? 1 : 0;
      p.poly([[15, 14 + bob], [21, 14 + bob], [17, 23 + bob], [7 - fl, 22 + bob - fl], [11 - fl, 17 + bob]], o.cloak);
      upper(p, rider, 'side', -1, 8, 2 + bob);
      p.line(19, 23 + bob, 23, 27 + bob, o.legs, 3); p.line(23, 27 + bob, 21, 31 + bob, o.legs, 3);
      p.rect(20, 31 + bob, 5, 2, o.boots);
      p.line(23, 19 + bob, 34, 13 + b, '#4a2c18', 1);
      return spr(p, 19, 42, { mood: mood, gradeK: 0.5 });
    }
    p = new Pix(24, 44);
    var up = dir === 'up';
    var l1 = f === 1 ? 2 : 0, l2 = f === 3 ? 2 : 0;
    if (up) {
      p.rect(9, 12 + bob, 6, 8, COATD); p.poly([[8, 14 + bob], [7, 9 + bob], [11, 13 + bob]], COAT); p.poly([[16, 14 + bob], [17, 9 + bob], [13, 13 + bob]], COAT);
      p.rect(6, 31, 3, 9 - l1, COATD); p.rect(15, 31, 3, 9 - l2, COATD);
      p.rect(6, 40 - l1, 3, 2, HOOF); p.rect(15, 40 - l2, 3, 2, HOOF);
      p.ell(11.5, 29 + bob, 7.6, 7, COAT);
      saddle(p, 6, 19 + bob);
      upper(p, o, 'up', -1, 1, 1 + bob);
      p.rect(3, 23 + bob, 3, 7, o.legs); p.rect(18, 23 + bob, 3, 7, o.legs); p.rect(3, 30 + bob, 3, 2, o.boots); p.rect(18, 30 + bob, 3, 2, o.boots);
      var sw = f === 1 ? 2 : f === 3 ? -2 : 0;
      p.line(11.5, 25 + bob, 11.5 + sw * 0.5, 31 + bob, MANE, 4); p.line(11.5 + sw * 0.5, 31 + bob, 11.5 + sw, 38, MANE, 3);
    } else {
      upper(p, o, 'down', -1, 1, 1 + bob);
      p.rect(3, 22 + bob, 3, 8, o.legs); p.rect(18, 22 + bob, 3, 8, o.legs); p.rect(3, 30 + bob, 3, 2, o.boots); p.rect(18, 30 + bob, 3, 2, o.boots);
      p.rect(7, 32, 3, 9 - l1, COAT); p.rect(14, 32, 3, 9 - l2, COAT);
      p.rect(7, 40 - l1, 3, 2, HOOF); p.rect(14, 40 - l2, 3, 2, HOOF);
      p.ell(11.5, 29 + bob, 7, 6, COATD);
      p.poly([[8, 19 + bob], [15, 19 + bob], [15, 26 + bob], [13, 33 + bob], [10, 33 + bob], [8, 26 + bob]], COAT);
      p.poly([[8, 21 + bob], [6, 16 + bob], [10, 19 + bob]], COAT); p.poly([[15, 21 + bob], [17, 16 + bob], [13, 19 + bob]], COAT);
      p.rect(11, 20 + bob, 2, 9, '#eadbc2'); p.rect(10, 19 + bob, 4, 2, MANE);
      p.rect(8, 23 + bob, 2, 2, '#120b06'); p.rect(14, 23 + bob, 2, 2, '#120b06');
      p.rect(10, 31 + bob, 4, 2, COATD); p.set(10, 31 + bob, '#24150c'); p.set(13, 31 + bob, '#24150c');
      p.line(8, 29 + bob, 6, 25 + bob, '#4a2c18', 1); p.line(15, 29 + bob, 17, 25 + bob, '#4a2c18', 1);
    }
    return spr(p, 12, 42, { mood: mood, gradeK: 0.5 });
  }

  /* ----------------------------------------------------------- objects */
  var WOOD = '#8a5b30', WOODL = '#b27d45', WOODD = '#5a381d', STONE = '#8c968f', STONEL = '#b4bdb3', STONED = '#5c665f';
  function stones(p, x, y, w, h, r) {
    p.rect(x, y, w, h, STONE);
    for (var j = 0; j < h; j += 3) {
      p.rect(x, y + j + 2, w, 1, STONED);
      for (var i = (j / 3 % 2) * 2; i < w; i += 5) p.rect(x + i, y + j, 1, 2, STONED);
      for (var k = 0; k < w / 5; k++) p.set(x + r() * w, y + j + r() * 2, STONEL);
    }
  }
  var OBJ = {
    boat: function (f, mood) {
      var p = new Pix(46, 24);
      p.poly([[2, 9], [44, 9], [38, 19], [30, 21], [12, 21], [6, 17]], WOOD);
      p.poly([[6, 9], [40, 9], [36, 14], [11, 14]], WOODD);
      p.rect(2, 8, 43, 2, WOODL); p.rect(5, 16, 36, 1, WOODD); p.rect(9, 19, 28, 1, WOODD);
      p.rect(15, 10, 3, 4, WOODL); p.rect(28, 10, 3, 4, WOODL);
      p.line(20, 11, 34, 2, '#c99a5a', 1); p.ell(35, 2, 2.4, 1.6, '#c99a5a');
      return spr(p, 23, 17, { mood: mood });
    },
    well: function (f, mood) {
      var p = new Pix(30, 36), r = rng(5);
      p.rect(6, 6, 2, 20, WOODD); p.rect(22, 6, 2, 20, WOODD);
      p.poly([[1, 10], [15, 0], [28, 10]], '#9c4a33'); p.line(3, 9, 26, 9, '#6e2f20', 1); p.line(8, 6, 21, 6, '#c2664a', 1);
      p.rect(7, 13, 16, 2, WOODL); p.line(15, 14, 15, 20, '#d8caa0', 1); p.rect(13, 20, 5, 4, WOOD);
      p.ell(15, 25, 10.5, 3.4, STONEL); p.ell(15, 25, 8, 2.2, '#10303c');
      stones(p, 5, 26, 21, 8, r); p.ell(15, 33, 10, 2, STONED);
      return spr(p, 15, 34, { mood: mood });
    },
    gate: function (f, mood) {
      var p = new Pix(60, 56), r = rng(11);
      p.rect(14, 16, 32, 37, '#241a14');
      p.ell(30, 24, 16, 12, STONE); p.ell(30, 26, 12, 9, '#241a14');
      for (var i = 0; i < 6; i++) { p.rect(18 + i * 4, 22, 3, 31, i % 2 ? WOOD : WOODD); p.rect(18 + i * 4, 22, 1, 31, WOODL); }
      p.ell(30, 23, 12, 5, WOODD); p.rect(17, 30, 26, 2, '#3c4448'); p.rect(17, 44, 26, 2, '#3c4448'); p.rect(29, 22, 2, 31, '#1a120c');
      p.set(27, 38, '#f0cc60'); p.set(33, 38, '#f0cc60');
      stones(p, 3, 9, 13, 45, r); stones(p, 44, 9, 13, 45, r);
      for (var k = 0; k < 3; k++) { p.rect(3 + k * 5, 4, 3, 6, STONE); p.rect(44 + k * 5, 4, 3, 6, STONE); }
      p.rect(8, 20, 3, 6, '#1a1c18'); p.rect(49, 20, 3, 6, '#1a1c18');
      p.rect(20, 8, 8, 9, '#a8362e'); p.rect(22, 17, 4, 2, '#a8362e'); p.rect(23, 11, 2, 3, '#f0cc60');
      for (var m = 0; m < 26; m++) p.set(3 + r() * 13 + (r() < 0.5 ? 41 : 0), 38 + r() * 15, '#4f7a3a');
      return spr(p, 30, 54, { mood: mood });
    },
    shrine: function (f, mood) {
      var p = new Pix(34, 40), r = rng(9);
      p.rect(3, 34, 28, 4, STONED); p.rect(6, 31, 22, 3, STONE); p.rect(9, 28, 16, 3, STONEL);
      p.poly([[12, 28], [11, 7], [15, 2], [20, 3], [23, 9], [22, 28]], STONE);
      p.poly([[19, 28], [19, 8], [23, 9], [22, 28]], STONED);
      var glow = f % 2 ? '#c9fff0' : '#5fe6c4';
      p.line(16, 8, 16, 20, glow, 1); p.line(13, 12, 19, 16, glow, 1); p.line(13, 16, 19, 12, glow, 1); p.ell(16, 22, 1.5, 1.5, glow);
      p.rect(5, 27, 2, 4, '#e8e0c8'); p.rect(28, 27, 2, 4, '#e8e0c8');
      p.set(5 + (f % 2), 25, '#ffd45a'); p.set(5, 26, '#ff9a30'); p.set(28 + ((f + 1) % 2), 25, '#ffd45a'); p.set(28, 26, '#ff9a30');
      for (var i = 0; i < 18; i++) p.set(10 + r() * 14, 22 + r() * 9, '#4f7a3a');
      return spr(p, 17, 37, { mood: mood });
    },
    cart: function (f, mood) {
      var p = new Pix(44, 30);
      p.ell(14, 8, 7, 5, '#d5c095'); p.ell(24, 7, 7, 6, '#b99d68'); p.ell(20, 10, 9, 4, '#c8af7c'); p.rect(23, 1, 3, 2, '#7a5c34');
      p.poly([[4, 10], [33, 10], [31, 21], [6, 21]], WOOD);
      p.rect(3, 10, 31, 2, WOODL); p.rect(6, 16, 26, 1, WOODD);
      for (var i = 0; i < 4; i++) p.rect(8 + i * 7, 11, 1, 10, WOODD);
      p.line(32, 17, 42, 23, WOODD, 2);
      [11, 27].forEach(function (x) {
        p.ell(x, 21.5, 7, 7, '#3f2815'); p.ell(x, 21.5, 5, 5, '#8d6436'); p.ell(x, 21.5, 3.6, 3.6, '#4a2e18');
        p.line(x - 5, 21.5, x + 5, 21.5, WOODL, 1); p.line(x, 16.5, x, 26.5, WOODL, 1); p.ell(x, 21.5, 1.4, 1.4, '#c0c6c8');
      });
      return spr(p, 20, 29, { mood: mood });
    },
    campfire: function (f, mood) {
      var p = new Pix(26, 30), r = rng(100 + f);
      p.line(5, 25, 19, 20, WOODD, 3); p.line(6, 20, 20, 25, WOOD, 3);
      [[4, 24], [7, 27], [12, 28], [17, 27], [21, 24], [19, 20], [6, 20]].forEach(function (q) { p.ell(q[0], q[1], 2.4, 1.8, STONE); });
      var s = spr(p, 13, 27, { mood: mood, gradeK: 0.3 });
      var q = new Pix(26, 30), h = [0, 2, -1, 1][f % 4], k = [0, -1, 1, 1][f % 4];
      q.poly([[7, 22], [8, 14], [10, 16], [12 + k, 4 + h], [15, 13], [17, 10 - h], [18, 22], [13, 25]], '#e8531f');
      q.poly([[9, 22], [10, 16], [12, 17], [13 - k, 9 + h], [16, 17], [16, 22], [13, 24]], '#ffa126');
      q.poly([[11, 22], [13 + k, 14 + h], [15, 22], [13, 23]], '#ffe680');
      for (var i = 0; i < 3; i++) q.set(8 + r() * 10, 2 + r() * 8, '#ffb040');
      var fc = q.finish({ outline: null, rim: 0, shade: 0, mood: 'day' });
      s.c.getContext('2d').drawImage(fc, 0, 0);
      return s;
    },
    chest: function (f, mood) {
      var p = new Pix(22, 18);
      p.ell(11, 6, 9, 5, WOODL); p.rect(2, 6, 19, 10, WOOD); p.rect(2, 8, 19, 1, WOODD);
      p.rect(5, 2, 2, 14, '#d8ad4a'); p.rect(16, 2, 2, 14, '#d8ad4a'); p.rect(2, 15, 19, 1, '#d8ad4a');
      p.rect(10, 8, 3, 4, '#f4d470'); p.set(11, 10, '#3a2410');
      return spr(p, 11, 17, { mood: mood });
    },
    signpost: function (f, mood) {
      var p = new Pix(28, 32);
      p.rect(12, 6, 3, 24, WOODD); p.rect(12, 6, 1, 24, WOOD);
      p.poly([[3, 5], [20, 5], [25, 8], [20, 12], [3, 12]], WOODL);
      p.poly([[7, 14], [24, 14], [24, 20], [7, 20], [2, 17]], WOOD);
      p.rect(6, 7, 10, 1, WOODD); p.rect(6, 9, 13, 1, WOODD); p.rect(9, 16, 11, 1, WOODD); p.rect(9, 18, 8, 1, WOODD);
      p.ell(13, 30, 5, 1.6, STONED);
      return spr(p, 13, 31, { mood: mood });
    },
    /* plank deck, spans east-west. Drawn flat, under the walker */
    bridge: function (f, mood) {
      var p = new Pix(74, 30), r = rng(21);
      p.rect(1, 6, 72, 20, WOOD);
      for (var x = 1; x < 73; x += 5) {
        p.rect(x, 6, 4, 20, r() < 0.5 ? WOOD : WOODL);
        p.rect(x + 4, 6, 1, 20, '#3a2312');
        p.set(x + 1, 8, '#3a2312'); p.set(x + 1, 23, '#3a2312');
        p.line(x + 1, 10 + r() * 8, x + 2, 14 + r() * 8, WOODD, 1);
      }
      p.rect(1, 6, 72, 2, WOODD); p.rect(1, 24, 72, 2, WOODD);
      return spr(p, 37, 16, { mood: mood, rim: 0.1 });
    },
    /* one rope rail with posts */
    rail: function (f, mood) {
      var p = new Pix(74, 16);
      for (var s = 0; s < 4; s++) {
        var x0 = 2 + s * 23;
        for (var x = 0; x <= 23 && s < 3; x++) p.set(x0 + x, 5 + Math.round(Math.sin(x / 23 * Math.PI) * 4), '#d9c38c');
        p.rect(x0 - 1, 2, 3, 13, WOODD); p.rect(x0 - 1, 2, 1, 13, WOODL); p.rect(x0 - 1, 1, 3, 2, '#c9a066');
      }
      return spr(p, 37, 14, { mood: mood });
    }
  };

  var cache = {};
  function get(id, dir, f, mood) {
    mood = mood || 'day'; dir = dir || 'down';
    if (f === undefined || f === null) f = -1;
    var key = id + '|' + dir + '|' + f + '|' + mood;
    if (cache[key]) return cache[key];
    var s;
    if (dir === 'left') s = flip(get(id, 'side', f, mood));
    else if (id === 'hero_mounted') s = mounted(dir === 'right' ? 'side' : dir, f, mood);
    else if (id === 'horse_walk') s = walking(Math.max(0, f), mood);
    else if (PEOPLE[id]) s = humanoid(PEOPLE[id], dir === 'right' ? 'side' : dir, f, mood);
    else if (id === 'horse') s = riderless(f === 1 ? 1 : 0, mood);
    else if (OBJ[id]) s = OBJ[id](Math.max(0, f), mood);
    else s = OBJ.signpost(0, mood);
    cache[key] = s;
    return s;
  }
  var scaled = typeof WeakMap === 'function' ? new WeakMap() : null;
  /* nearest-neighbour upscale, cached, so per-frame draws are 1:1 */
  function scale(s, k) {
    var m = scaled.get(s);
    if (!m) scaled.set(s, m = {});
    if (!m[k]) {
      var c = canvas(s.w * k, s.h * k), x = c.getContext('2d');
      x.imageSmoothingEnabled = false;
      x.drawImage(s.c, 0, 0, c.width, c.height);
      m[k] = { c: c, ax: s.ax * k, ay: s.ay * k, w: c.width, h: c.height };
    }
    return m[k];
  }

  /* ------------------------------------------------------------- glyphs */
  var FONT = '"SF Mono", Menlo, Consolas, "DejaVu Sans Mono", "Roboto Mono", monospace';
  /* one atlas: a row per colour, a column per character */
  function atlas(chars, colors, cw, ch) {
    var c = canvas(chars.length * cw, colors.length * ch), x = c.getContext('2d');
    var size = ch * 1.04;
    x.font = 'bold ' + size + 'px ' + FONT;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    var sx = Math.min(1.45, cw / (x.measureText('0').width || cw) * 0.98);
    for (var r = 0; r < colors.length; r++) {
      x.fillStyle = colors[r];
      for (var i = 0; i < chars.length; i++) {
        x.save();
        x.beginPath(); x.rect(i * cw, r * ch, cw, ch); x.clip();
        x.translate(i * cw + cw / 2, r * ch + ch * 0.54); x.scale(sx, 1);
        x.fillText(chars[i], 0, 0);
        x.restore();
      }
    }
    var index = {};
    for (var j = 0; j < chars.length; j++) index[chars[j]] = j;
    return { c: c, cw: cw, ch: ch, index: index, chars: chars };
  }

  /* -------------------------------------------------------- vegetation */
  function blocks(w, h, u) {
    var c = canvas(w * u, h * u), x = c.getContext('2d');
    return {
      c: c, x: x,
      px: function (i, j, col, wd, ht) { x.fillStyle = col; x.fillRect(Math.round(i) * u, Math.round(j) * u, (wd || 1) * u, (ht || 1) * u); }
    };
  }
  /* a clump of thin blades; sway is -2..2 */
  function tuft(variant, sway, mood, u, pal) {
    var r = rng(700 + variant * 31), W = 26, H = 26, b = blocks(W, H, u);
    var tall = [11, 14, 17, 12, 20, 15, 9, 22][variant % 8];
    var n = 6 + (variant % 3) * 2;
    var cols = pal.map(function (c) { return grade(c, mood); });
    var shadow = grade('#0a170d', mood);
    for (var i = 0; i < n; i++) {
      var bx = W / 2 + (r() - 0.5) * 10, h = tall * (0.55 + r() * 0.45), lean = (bx - W / 2) * 0.55 + (r() - 0.5) * 6;
      var tip = r() < 0.4 ? 1 : 0;
      for (var t = 0; t < h; t++) {
        var q = t / h, xx = bx + lean * q * q + sway * 1.5 * q * q, yy = H - 1 - t;
        b.px(xx + 1, yy, shadow);
        b.px(xx, yy, cols[Math.min(cols.length - 1, Math.floor(q * (cols.length - 1) + tip * q + 0.35))]);
      }
    }
    return { c: b.c, ax: W * u / 2, ay: (H - 1) * u };
  }
  function reeds(variant, sway, mood, u) {
    var r = rng(900 + variant * 17), W = 28, H = 34, b = blocks(W, H, u);
    var g = ['#1f4424', '#3d7a3a', '#72a84c', '#b6d67a'].map(function (c) { return grade(c, mood); });
    for (var i = 0; i < 9; i++) {
      var bx = W / 2 + (r() - 0.5) * 13, h = 13 + r() * 17, lean = (r() - 0.5) * 7;
      var head = r() < 0.35 && h > 20;
      for (var t = 0; t < h; t++) {
        var q = t / h, xx = bx + lean * q * q + sway * 1.3 * q * q;
        b.px(xx, H - 1 - t, g[Math.min(3, Math.floor(q * 3.6))]);
        if (head && t > h - 8 && t < h - 2) b.px(xx - 0.5, H - 1 - t, grade(t > h - 5 ? '#a8692f' : '#7a4520', mood), 2, 1);
      }
    }
    return { c: b.c, ax: W * u / 2, ay: (H - 1) * u };
  }
  function flowers(variant, mood, u) {
    var r = rng(1200 + variant * 13), W = 18, H = 14, b = blocks(W, H, u);
    var col = ['#f4f1e0', '#f2cf4e', '#b79cf0', '#ef6a57', '#8fd0f0', '#f49ac0'][variant % 6];
    for (var i = 0; i < 5; i++) {
      var x = 2 + r() * 13, y = 3 + r() * 7;
      b.px(x, y + 1, grade('#3f7a34', mood), 1, H - 2 - y);
      var c = grade(col, mood, 0.55);
      b.px(x - 1, y, c, 3, 1); b.px(x, y - 1, c, 1, 3); b.px(x, y, grade('#ffd23a', mood, 0.4));
    }
    return { c: b.c, ax: W * u / 2, ay: H * u - u * 2 };
  }
  function rock(size, variant, mood, u) {
    var r = rng(1500 + variant * 7 + size * 101);
    var w = [13, 21, 31][size], h = [10, 15, 23][size];
    var p = new Pix(w + 4, h + 4), cx = (w + 4) / 2, cy = (h + 4) / 2 + 1, pts = [], top = [];
    var n = 9;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, k = 0.78 + r() * 0.3;
      pts.push([cx + Math.cos(a) * w / 2 * k, cy + Math.sin(a) * h / 2 * k]);
    }
    p.poly(pts, '#7d877f');
    for (i = 0; i < n; i++) top.push([cx + (pts[i][0] - cx) * 0.66 - 1, cy + (pts[i][1] - cy) * 0.55 - h * 0.15]);
    p.poly(top, '#a7b0a5');
    p.ell(cx - w * 0.17, cy - h * 0.24, w * 0.14, h * 0.11, '#c9d0c2');
    var d = p.d, W = p.w;
    for (var y = 0; y < p.h; y++) for (var x = 0; x < W; x++) {
      if (!d[y * W + x]) continue;
      if (y > cy + h * 0.17) d[y * W + x] = '#525c57';
      if (r() < 0.07) d[y * W + x] = dark(d[y * W + x], 0.22);
      if (y < cy - h * 0.1 && r() < (variant % 2 ? 0.26 : 0.05)) d[y * W + x] = r() < 0.5 ? '#5f8a40' : '#7fa852';
    }
    p.line(cx + w * 0.08, cy - h * 0.2, cx + w * 0.22, cy + h * 0.2, '#48524e', 1);
    var c = p.finish({ mood: mood, gradeK: 1 });
    var s = { c: c, ax: cx, ay: cy + h * 0.38, w: c.width, h: c.height };
    return scale(s, u);
  }
  function bush(variant, mood, u) {
    var r = rng(1800 + variant * 23), p = new Pix(30, 24), i;
    var berry = variant % 3 === 0 ? '#e0574a' : variant % 3 === 1 ? '#e8e2b0' : null;
    [[10, 15, 8], [20, 15, 8], [15, 10, 8], [15, 17, 9]].forEach(function (q) { p.ell(q[0], q[1], q[2], q[2] * 0.72, '#2f6332'); });
    for (i = 0; i < 90; i++) {
      var x = 4 + r() * 22, y = 4 + r() * 16;
      if (!p.d[Math.round(y) * p.w + Math.round(x)]) continue;
      var c = y < 11 ? (r() < 0.5 ? '#79b04c' : '#a5cf68') : y < 16 ? '#4c8a3c' : '#22492a';
      p.set(x, y, c); p.set(x + 1, y, c);
    }
    if (berry) for (i = 0; i < 8; i++) p.set(6 + r() * 18, 7 + r() * 12, berry);
    var c2 = p.finish({ mood: mood, gradeK: 1, rim: 0.12 });
    return scale({ c: c2, ax: 15, ay: 22, w: c2.width, h: c2.height }, u);
  }
  function mushrooms(variant, mood, u) {
    var p = new Pix(18, 16);
    var cap = variant % 2 ? '#c9493a' : '#c29a6c';
    [[5, 9, 4], [13, 11, 3]].forEach(function (q) {
      var x = q[0], y = q[1], w = q[2];
      p.rect(x - 1, y, 2, 14 - y, '#e6dabd');
      for (var j = 0; j <= w; j++) {
        var half = Math.round(Math.sqrt(1 - Math.pow((w - j) / (w + 0.6), 2)) * w);
        p.rect(x - half - 1, y - w + j, half * 2 + 2, 1, cap);
      }
      p.rect(x - w, y + 1, w * 2, 1, dark(cap, 0.45));
      p.set(x - 2, y - w + 2, '#fff0d8'); p.set(x + 1, y - 1, '#fff0d8');
    });
    var c = p.finish({ mood: mood, gradeK: 0.7 });
    return scale({ c: c, ax: 9, ay: 15, w: c.width, h: c.height }, u);
  }
  function lilypad(variant, mood, u) {
    var p = new Pix(22, 14), w = [9, 7, 5, 8, 6][variant % 5], h = w * 0.5;
    p.ell(11, 7, w, h, '#4f8f3f'); p.ell(10, 6, w * 0.65, h * 0.6, '#6fb04c');
    var dir = variant % 2 ? 1 : -1;
    for (var i = 0; i <= w; i++) for (var j = -Math.floor(i / 4); j <= Math.floor(i / 4); j++) p.d[(7 + j) * p.w + 11 + i * dir] = undefined;
    p.line(11, 7, 11 - w * 0.6 * dir, 7 - h * 0.4, '#8cc860', 1);
    if (variant % 5 === 0 || variant % 5 === 3) {
      var f = variant % 5 === 0 ? '#f6b4cc' : '#f4f1e0';
      p.ell(8, 4, 2.4, 1.4, f); p.set(8, 2, f); p.set(6, 3, f); p.set(10, 3, f); p.set(8, 4, '#ffd23a');
    }
    var c = p.finish({ mood: mood, gradeK: 0.85, outline: '#12302a', rim: 0.14 });
    return scale({ c: c, ax: 11, ay: 7, w: c.width, h: c.height }, u);
  }

  var LEAF = '"\'*^%&#@$vVyYwWx+=;:<>cCoOsSeEaA0369';
  var BARK = '|||!Il1[]{}()|/\\';
  var LEAFRAMP = ['#0d2416', '#14351d', '#1d4a24', '#29612b', '#3b7a34', '#549442', '#73ae51', '#9bc966', '#c4e287'];
  /* a tree built from leaf clumps, each cell a lit glyph. kind: oak | pine | willow | dead | blossom */
  function tree(kind, seed, T, cw, ch, mood) {
    var r = rng(seed), W = Math.round(T * 5.6), H = Math.round(T * 6.4);
    var c = canvas(W, H), x = c.getContext('2d');
    var u = Math.max(1, Math.round(T / 14));
    var cx = W / 2, baseY = H - T * 0.35;
    var ramp = LEAFRAMP;
    if (kind === 'pine') ramp = ['#0c2220', '#14362e', '#1e4a39', '#2a6045', '#38774f', '#4d8d59', '#69a467', '#8fbd79', '#bcd896'];
    if (kind === 'willow') ramp = ['#14281a', '#1f3f24', '#30582c', '#457336', '#5e8d40', '#7ba74e', '#9abf60', '#bdd57a', '#dbe89a'];
    if (kind === 'blossom') ramp = ['#22171f', '#36222f', '#4d2e41', '#663e52', '#815063', '#9b6675', '#b47f88', '#c9999d', '#dcb6b4'];
    ramp = ramp.map(function (q) { return grade(q, mood); });
    var barkC = ['#19120d', '#2d2118', '#43321f', '#5e482e', '#7d6440'].map(function (q) { return grade(q, mood, 0.7); });
    var leafA = atlas(LEAF, ramp, cw, ch), barkA = atlas(BARK, barkC, cw, ch);

    function trunk(x0, y0, x1, y1, w0, w1) {
      var steps = Math.ceil(Math.abs(y1 - y0) / ch) + 1;
      for (var i = 0; i <= steps; i++) {
        var t = i / steps, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t, w = w0 + (w1 - w0) * t;
        for (var k = -w / 2; k < w / 2; k += cw * 0.9) {
          var q = (k + w / 2) / w;
          var shade = q < 0.3 ? 3 : q < 0.65 ? 2 : 1;
          x.fillStyle = barkC[shade - 1];
          x.fillRect(Math.round(px + k), Math.round(py - ch / 2), cw, ch);
          barkA && x.drawImage(barkA.c, (r() * BARK.length | 0) * cw, Math.min(4, shade + (r() < 0.3 ? 1 : 0)) * ch, cw, ch,
            Math.round(px + k), Math.round(py - ch / 2), cw, ch);
        }
      }
    }
    var clumps = [], top, i;
    if (kind === 'pine') {
      trunk(cx, baseY, cx, baseY - T * 1.4, T * 0.62, T * 0.45);
      for (i = 0; i < 6; i++) {
        var yy = baseY - T * (1.15 + i * 0.75), rad = T * (1.9 - i * 0.28);
        clumps.push({ x: cx, y: yy, rx: rad, ry: T * 0.82, tri: true });
      }
      top = baseY - T * 5.8;
    } else if (kind === 'dead') {
      /* a bare, forked snag with a few threads of moss */
      var limb = function (x0, y0, ang, len, w) {
        var x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
        var n2 = Math.ceil(len / (ch * 0.5)) + 1;
        for (var q = 0; q <= n2; q++) {
          var t = q / n2, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t, ww = Math.max(u * 1.5, w * (1 - t * 0.45));
          x.fillStyle = barkC[2]; x.fillRect(Math.round(px - ww / 2), Math.round(py - u), Math.round(ww), u * 3);
          x.fillStyle = barkC[4]; x.fillRect(Math.round(px - ww / 2), Math.round(py - u), Math.max(u, Math.round(ww * 0.28)), u * 3);
          x.fillStyle = barkC[1]; x.fillRect(Math.round(px + ww * 0.18), Math.round(py - u), Math.round(ww * 0.32), u * 3);
        }
        if (w > T * 0.2) {
          limb(x1, y1, ang - 0.45 - r() * 0.4, len * (0.62 + r() * 0.2), w * 0.55);
          limb(x1, y1, ang + 0.35 + r() * 0.45, len * (0.55 + r() * 0.2), w * 0.5);
        } else {
          x.fillStyle = grade('#5d7a44', mood);
          for (var m2 = 0; m2 < 3; m2++) x.fillRect(Math.round(x1 + (r() - 0.5) * T * 0.3), Math.round(y1), u, Math.round(T * (0.15 + r() * 0.45)));
        }
      };
      trunk(cx + T * 0.05, baseY, cx - T * 0.1, baseY - T * 1.9, T * 0.8, T * 0.5);
      limb(cx - T * 0.1, baseY - T * 1.8, -Math.PI / 2 - 0.55, T * 1.1, T * 0.36);
      limb(cx - T * 0.05, baseY - T * 1.9, -Math.PI / 2 + 0.4, T * 1.25, T * 0.38);
      trunk(cx - T * 0.25, baseY - ch, cx - T * 0.75, baseY + ch * 0.4, T * 0.28, cw);
      trunk(cx + T * 0.3, baseY - ch, cx + T * 0.8, baseY + ch * 0.4, T * 0.28, cw);
      top = baseY - T * 4.3;
    } else {
      trunk(cx + T * 0.1, baseY, cx, baseY - T * 2.5, T * 0.95, T * 0.55);
      trunk(cx, baseY - T * 1.7, cx - T * 1.1, baseY - T * 3.1, T * 0.35, T * 0.2);
      trunk(cx, baseY - T * 1.9, cx + T * 1.1, baseY - T * 3.0, T * 0.35, T * 0.2);
      /* roots */
      trunk(cx - T * 0.25, baseY - ch, cx - T * 0.8, baseY + ch * 0.4, T * 0.3, cw);
      trunk(cx + T * 0.35, baseY - ch, cx + T * 0.9, baseY + ch * 0.4, T * 0.3, cw);
      var cy = baseY - T * 3.55;
      clumps.push({ x: cx, y: cy, rx: T * 1.7, ry: T * 1.5 });
      var n = 9;
      for (i = 0; i < n; i++) {
        var a = i / n * Math.PI * 2 + r() * 0.5;
        clumps.push({ x: cx + Math.cos(a) * T * (1.35 + r() * 0.35), y: cy + Math.sin(a) * T * (0.95 + r() * 0.3), rx: T * (0.8 + r() * 0.35), ry: T * (0.65 + r() * 0.3) });
      }
      clumps.sort(function (p, q) { return p.y - q.y; });
      top = cy - T * 1.8;
    }
    if (kind === 'pine') clumps.sort(function (p, q) { return q.y - p.y; });
    /* paint clumps back to front so each casts onto the last */
    for (var k = 0; k < clumps.length; k++) {
      var m = clumps[k];
      for (var gy = Math.floor((m.y - m.ry) / ch) * ch; gy < m.y + m.ry; gy += ch) {
        for (var gx = Math.floor((m.x - m.rx) / cw) * cw; gx < m.x + m.rx; gx += cw) {
          var dx = (gx + cw / 2 - m.x) / m.rx, dy = (gy + ch / 2 - m.y) / m.ry, d;
          if (m.tri) { var hw = Math.max(0, (dy + 1) / 2); d = Math.max(Math.abs(dx) / (hw + 0.08), Math.abs(dy)); }
          else d = Math.sqrt(dx * dx + dy * dy);
          d += (r() - 0.5) * 0.28;
          if (d > 1) continue;
          var lit = 4.1 - dy * 3.3 - dx * 1.9 + (r() - 0.5) * 1.5 - (gy - top) / (T * 4.5) * 1.2;
          if (d > 0.82 && dy > 0.3) lit -= 1.6;
          var li = Math.max(0, Math.min(8, Math.round(lit)));
          if (d < 0.86) { x.fillStyle = ramp[Math.max(0, li - 3)]; x.fillRect(gx, gy, cw, ch); }
          if (d > 0.8 && dy > 0.1) { x.fillStyle = 'rgba(3,12,8,0.55)'; x.fillRect(gx, gy + ch * 0.5, cw, ch * 0.7); }
          x.drawImage(leafA.c, (r() * LEAF.length | 0) * cw, Math.min(8, li + 1) * ch, cw, ch, gx, gy, cw, ch);
        }
      }
      var leaves = Math.round(m.rx * m.ry / (T * T) * 44);
      for (var j = 0; j < leaves; j++) {
        var ax = m.x + (r() - 0.62) * m.rx * 1.35, ay = m.y + (r() - 0.7) * m.ry * 1.2;
        if (m.tri && Math.abs(ax - m.x) > m.rx * Math.max(0, (ay - m.y) / m.ry + 1) / 2) continue;
        var hi = ay - m.y < 0 && ax - m.x < m.rx * 0.3;
        x.fillStyle = ramp[hi ? 6 + (r() * 3 | 0) : 4 + (r() * 2 | 0)];
        x.fillRect(Math.round(ax), Math.round(ay), u * 2, u); x.fillRect(Math.round(ax) + u, Math.round(ay) - u, u, u);
        x.fillStyle = ramp[1]; x.fillRect(Math.round(ax), Math.round(ay) + u, u * 2, u);
      }
    }
    if (kind === 'willow') {
      for (i = 0; i < 46; i++) {
        var sx = cx + (r() - 0.5) * T * 4.4, sy = baseY - T * (3.6 - r() * 1.1), len = T * (0.7 + r() * 1.5);
        for (var s = 0; s < len; s += u * 2) {
          x.fillStyle = ramp[Math.max(2, 7 - (s / len * 5 | 0))];
          x.fillRect(Math.round(sx + Math.sin(s / T * 2 + i) * u), Math.round(sy + s), u, u * 2);
        }
      }
    }
    /* a dark edge all round, so one crown stands out from the next */
    var sil = canvas(W, H), sx2 = sil.getContext('2d');
    sx2.drawImage(c, 0, 0);
    sx2.globalCompositeOperation = 'source-in';
    sx2.fillStyle = 'rgba(2,12,9,0.82)'; sx2.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'destination-over';
    [[-u * 2, 0], [u * 2, 0], [0, -u * 2], [0, u * 3], [u * 2, u * 2]].forEach(function (o) { x.drawImage(sil, o[0], o[1]); });
    x.globalCompositeOperation = 'source-over';
    return { c: c, ax: cx, ay: baseY, w: W, h: H, top: Math.max(0, top), half: T * 2.3 };
  }

  /* thatched house, door facing south */
  function house(variant, mood, u) {
    var p = new Pix(60, 56), r = rng(2600 + variant);
    var wall = ['#d8c49a', '#c9a878', '#b7b0a0'][variant % 3];
    var roof = ['#b08a42', '#8c4f38', '#6f7b52'][variant % 3];
    p.rect(8, 28, 44, 24, wall);
    p.rect(8, 28, 2, 24, WOODD); p.rect(50, 28, 2, 24, WOODD); p.rect(8, 37, 44, 2, WOODD); p.rect(20, 28, 2, 24, WOODD); p.rect(38, 28, 2, 24, WOODD);
    p.line(9, 50, 19, 39, WOODD, 1); p.line(50, 50, 40, 39, WOODD, 1);
    p.rect(8, 50, 44, 3, STONED);
    p.rect(25, 38, 10, 14, WOODD); p.rect(26, 39, 8, 13, WOOD); p.rect(29, 39, 1, 13, WOODD); p.set(32, 46, '#f0cc60');
    var win = mood === 'day' ? '#4a6f7a' : '#ffcf66';
    [[12, 41], [42, 41]].forEach(function (q) { p.rect(q[0] - 1, q[1] - 1, 8, 8, WOODD); p.rect(q[0], q[1], 6, 6, win); p.rect(q[0] + 3, q[1], 1, 6, WOODD); p.rect(q[0], q[1] + 3, 6, 1, WOODD); });
    p.rect(40, 4, 7, 16, STONE); p.rect(39, 3, 9, 3, STONED);
    p.poly([[2, 30], [18, 7], [42, 7], [58, 30]], roof);
    for (var i = 0; i < 260; i++) {
      var x = 3 + r() * 54, y = 8 + r() * 21;
      if (p.d[Math.round(y) * p.w + Math.round(x)] !== roof && r() < 0.5) continue;
      var half = 12 + (y - 7) / 23 * 16;
      if (Math.abs(x - 30) > half) continue;
      p.line(x, y, x - 1, y + 2, r() < 0.5 ? dark(roof, 0.28) : light(roof, 0.25), 1);
    }
    p.rect(3, 29, 55, 2, dark(roof, 0.35)); p.rect(18, 6, 25, 2, light(roof, 0.3));
    var c = p.finish({ mood: mood, gradeK: mood === 'day' ? 1 : 0.75 });
    if (mood !== 'day') { var x2 = c.getContext('2d'); x2.fillStyle = '#ffd470'; [[12, 41], [42, 41]].forEach(function (q) { x2.fillRect(q[0], q[1], 3, 3); x2.fillRect(q[0] + 4, q[1], 2, 3); x2.fillRect(q[0], q[1] + 4, 3, 2); x2.fillRect(q[0] + 4, q[1] + 4, 2, 2); }); }
    return scale({ c: c, ax: 30, ay: 52, w: c.width, h: c.height }, u);
  }
  /* broken column or wall block for ruins */
  function pillar(variant, mood, u) {
    var p = new Pix(24, 44), r = rng(3000 + variant);
    var h = [30, 17, 23, 9][variant % 4];
    var top = 38 - h;
    p.rect(4, 37, 16, 4, '#8e9890'); p.rect(6, 35, 12, 2, '#a9b2a6');
    p.rect(7, top, 10, h - 3, '#a2ab9f'); p.rect(14, top, 3, h - 3, '#6e7a72'); p.rect(9, top, 1, h - 3, '#c4cbbd');
    p.poly([[7, top], [9, top - 4], [11, top - 1], [14, top - 3], [17, top]], '#a2ab9f');
    for (var j = top + 4; j < 34; j += 7) p.rect(7, j, 10, 1, '#59655e');
    p.line(11, top + 2, 9 + r() * 5, top + h * 0.6, '#4c5852', 1);
    for (var i = 0; i < 34; i++) p.set(5 + r() * 14, 37 - Math.pow(r(), 2) * h, r() < 0.5 ? '#4f7a3a' : '#6f9a48');
    if (h > 20) p.line(8, top + 3, 16, 34, '#3f6a32', 1);
    var c = p.finish({ mood: mood, gradeK: 1 });
    return scale({ c: c, ax: 12, ay: 40, w: c.width, h: c.height }, u);
  }

  /* speaker portrait for the dialogue box: a crisp bust on a glyph backdrop */
  function portrait(id, size, mood) {
    size = Math.round(size || 96);
    var c = canvas(size, size), x = c.getContext('2d');
    var g = x.createRadialGradient(size / 2, size * 0.4, size * 0.1, size / 2, size / 2, size * 0.75);
    g.addColorStop(0, '#24483c'); g.addColorStop(1, '#08150f');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    var r = rng(77 + String(id).length * 13), cell = Math.max(6, size / 12);
    x.font = 'bold ' + cell + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (var j = cell / 2; j < size; j += cell) for (var i = cell / 2; i < size; i += cell * 0.8) {
      x.fillStyle = 'rgba(140,200,150,' + (0.05 + r() * 0.2).toFixed(2) + ')';
      x.fillText(LEAF[r() * LEAF.length | 0], i, j);
    }
    var s = get(id === 'hero_mounted' ? 'hero' : id, 'down', -1, mood || 'day');
    var person = !!PEOPLE[id] || id === 'hero_mounted';
    var sx = 0, sy = 0, sw = s.w, sh = s.h;
    if (person) { sx = 2; sy = 0; sw = 20; sh = 20; }
    var k = Math.min(size * 0.92 / sw, size * 0.92 / sh);
    x.imageSmoothingEnabled = false;
    x.drawImage(s.c, sx, sy, sw, sh, (size - sw * k) / 2, size - sh * k - (person ? 0 : size * 0.04), sw * k, sh * k);
    return c;
  }

  return {
    get: get, scale: scale, flip: flip, atlas: atlas, portrait: portrait, grade: grade, mix: mix, canvas: canvas, rng: rng,
    tuft: tuft, reeds: reeds, flowers: flowers, rock: rock, bush: bush, mushrooms: mushrooms, lilypad: lilypad,
    tree: tree, house: house, pillar: pillar,
    sprites: ['hero', 'hero_mounted', 'horse', 'elder', 'woman', 'child', 'smith', 'stranger', 'knight', 'merchant', 'bridge', 'boat', 'well', 'gate', 'shrine', 'cart', 'campfire', 'chest', 'signpost'],
    isPerson: function (id) { return !!PEOPLE[id]; },
    FONT: FONT
  };
})();
if (typeof module !== 'undefined') module.exports = Art;
