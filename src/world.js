/* World: a living glyph landscape. Terrain is generated from terrain + seed + markers,
   water is drawn first (with reflections and ripples), land is laid over it with holes
   where the water is, then plants, people and weather. Needs Art. */
var World = (function () {
  'use strict';
  var SUB = 4;

  /* ---------------------------------------------------------- state */
  var cv = null, ctx = null, G = null, R = null;
  var vw = 0, vh = 0, cssW = 0, cssH = 0, dpr = 1, dprCap = 2;
  var T = 32, cw = 8, ch = 10, U = 3, V = 2;
  var hero = { x: 10, y: 10, dir: 'down', moving: false, phase: 0, mounted: false };
  var cam = { x: 0, y: 0, snap: true };
  var keys = {}, path = null, pathUser = false, stuck = { t: 0, x: 0, y: 0, n: 0 };
  var faceAfter = null;
  var target = null, reachFn = null, paused = false, inset = 0;
  var ripples = [], parts = [], birds = [], clickFx = null, pointer = null;
  var now = 0, animT = 0, last = 0, raf = 0, fade = 1, frameAvg = 16, slowFor = 0;
  var reduced = false, clock = { ripple: 0, idle: 0, splash: 0, bird: 6 };
  var options = { arrow: true, labels: true };
  var pendingArea = null;
  /* the riderless horse that walks behind the hero */
  var comp = { on: false, x: 0, y: 0, dir: 'right', phase: 0, moving: false, trail: [] };

  /* ---------------------------------------------------------- utils */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function hash2(a, b) { var h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  function makeNoise(seed) {
    var r = Art.rng(seed), lat = new Float32Array(65536);
    for (var i = 0; i < 65536; i++) lat[i] = r();
    function n(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
      var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      var a = lat[y0 | x0], b = lat[y0 | x1], c = lat[y1 | x0], d = lat[y1 | x1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    n.fbm = function (x, y) { return n(x, y) * 0.66 + n(x * 2.17 + 19.3, y * 2.17 + 7.1) * 0.34; };
    return n;
  }

  /* -------------------------------------------------------- palettes */
  var LAND = {
    meadow: { bg: ['#0f220f', '#152e14', '#1c3b19', '#24491f', '#2e5825', '#39682c'], fg: ['#2d5828', '#3d7031', '#4f893a', '#66a044', '#81b753', '#a1cc6a', '#c9e48a'], tree: ['oak', 'oak', 'oak', 'blossom'] },
    forest: { bg: ['#07150e', '#0b1e14', '#102819', '#16331e', '#1d3f24', '#254b2a'], fg: ['#1f4228', '#2b5631', '#3a6c3b', '#4b8244', '#62984f', '#7fad60', '#a5c779'], tree: ['oak', 'pine', 'oak', 'pine'] },
    river: { bg: ['#0e2317', '#14301e', '#1b3e26', '#234d2e', '#2d5d36', '#386d3f'], fg: ['#2b5536', '#386b41', '#48834b', '#5c9a55', '#76b163', '#97c877', '#bfdf98'], tree: ['willow', 'willow', 'oak', 'oak'] },
    village: { bg: ['#18260f', '#213314', '#2c421a', '#385221', '#456229', '#527331'], fg: ['#3f5d27', '#51742e', '#668b36', '#7fa140', '#9ab74e', '#bacd66', '#dee288'], tree: ['oak', 'blossom', 'oak', 'oak'] },
    hills: { bg: ['#182314', '#212f1a', '#2c3c21', '#384a29', '#455931', '#53693a'], fg: ['#475d32', '#59713b', '#6e8745', '#869c52', '#a0b163', '#bdc678', '#dcdc94'], tree: ['pine', 'pine', 'pine', 'oak'] },
    ruins: { bg: ['#101b17', '#17251e', '#1f3026', '#283c2f', '#324838', '#3d5542'], fg: ['#34513d', '#446448', '#577755', '#6d8b62', '#86a072', '#a3b589', '#c5cea8'], tree: ['dead', 'oak', 'dead', 'willow'] }
  };
  var MAT = {
    path: { bg: ['#342c1d', '#423823', '#4f432b', '#5c4f34'], fg: ['#6a5a3b', '#857248', '#a18d5b', '#c2b078'], ch: '..,,::;\'-_=o.·' },
    shore: { bg: ['#27352f', '#38463c', '#4b594b'], fg: ['#6c7c6a', '#93a38c', '#bbc8b0', '#e2ead4'], ch: '==--__::..oO0eSc28' },
    stone: { bg: ['#242e2a', '#303a35', '#3c4741'], fg: ['#4e5b54', '#6a786e', '#8a978b', '#b0bbad'], ch: '[]#=_-|+H.:' },
    crop: { bg: ['#362a12', '#453718', '#54431e'], fg: ['#96762a', '#bb9937', '#dfbd4c', '#f8df78'], ch: '¥YyI|ivY||' },
    thicket: { bg: ['#030d09', '#06150d', '#091c11'], fg: ['#0f2a18', '#183a21', '#234d2a', '#326234'], ch: '||||||!Il1i:|' }
  };
  var GRASS_CH = '""\'\'``,,..;;::|||||//\\\\vvVwWyYiIlL^*"\'|,' + '035689aeScCEZGB';
  var WATER = {
    day: { fg: ['#1d3844', '#264654', '#335964', '#437079', '#598a90', '#73a3a4', '#94bdb8', '#b6d5cb', '#d8ece3', '#f5fdf6'], bg: ['#3b6260', '#2b4e54', '#1f3f4b', '#183342', '#122839', '#0d2030'], refl: ['#12301f', '#1b4228', '#285831', '#3d723c', '#5c9150', '#86b56b'] },
    dusk: { fg: ['#2b2140', '#3c2c54', '#543a62', '#70486a', '#915a6c', '#b4706b', '#d3906d', '#eab277', '#f9d490', '#fff2c6'], bg: ['#5a425c', '#453454', '#35294a', '#28213f', '#1d1a34', '#15142a'], refl: ['#1c2224', '#29332a', '#3c4730', '#575c36', '#7d7640', '#ab9650'] },
    night: { fg: ['#0f2038', '#152c4a', '#1e3a5e', '#294c73', '#39628a', '#507ea1', '#709db9', '#98bfd2', '#c6deea', '#f2fbff'], bg: ['#1b3752', '#142c47', '#0f233d', '#0b1c33', '#09162a', '#071122'], refl: ['#0a1d24', '#0f2a2e', '#163a38', '#215045', '#316955', '#4a8a6c'] }
  };
  var WATER_CH = '0123456789==--__||!OSBEWNZCabdeo&#?%$+:.~';
  var FOAM_CH = '==~~--=';

  /* ----------------------------------------------------- generation */
  function sample(f, x, y) {
    var fx = clamp(x * SUB, 0, G.fw - 1.001), fy = clamp(y * SUB, 0, G.fh - 1.001);
    var xi = fx | 0, yi = fy | 0, a = fx - xi, b = fy - yi, i = yi * G.fw + xi;
    return lerp(lerp(f[i], f[i + 1], a), lerp(f[i + G.fw], f[i + G.fw + 1], a), b);
  }
  function waterAt(x, y) { return sample(G.water, x, y); }
  function pathAt(x, y) { return sample(G.path, x, y); }

  function segDist(px, py, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
    var t = l ? clamp(((px - a.x) * dx + (py - a.y) * dy) / l, 0, 1) : 0;
    return dist(px, py, a.x + dx * t, a.y + dy * t);
  }

  function generate(def) {
    var w = Math.max(24, def.w || 64), h = Math.max(20, def.h || 44);
    var terrain = LAND[def.terrain] ? def.terrain : 'meadow';
    var seed = ((def.seed || 1) * 7919 + terrain.length * 131 + terrain.charCodeAt(0)) >>> 0;
    var r = Art.rng(seed), noise = makeNoise(seed + 5);
    var spawn = def.spawn || { x: w / 2, y: h / 2 };
    spawn = { x: clamp(spawn.x, 2, w - 2), y: clamp(spawn.y, 2, h - 2) };
    var markers = [], mk = def.markers || {}, id;
    for (id in mk) {
      var m = mk[id];
      markers.push({ id: id, x: clamp(m.x, 2, w - 2), y: clamp(m.y, 3, h - 1.5), sprite: m.sprite || 'signpost', label: m.label || '' });
    }
    var g = {
      def: def, w: w, h: h, terrain: terrain, mood: WATER[def.mood] ? def.mood : 'day', seed: seed, noise: noise,
      spawn: spawn, markers: markers, fw: w * SUB + 1, fh: h * SUB + 1, bridges: [], stones: [], props: [], solids: [],
      tufts: [], decals: [], lilies: [], crops: [], floors: [], flow: 0
    };
    g.water = new Float32Array(g.fw * g.fh);
    g.path = new Float32Array(g.fw * g.fh);
    G = g;
    shapeWater(r, noise);
    layPaths(r, noise);
    placeSpecials(r);
    placeProps(r, noise);
    buildWalk();
    ensureReachable();
    G.walkBase = G.walk;
    G.bridgeState = 'ok';
    applyWalk();
    placePlants(r, noise);
    g.props.sort(function (a, b) { return a.y - b.y; });
    return g;
  }

  function shapeWater(r, noise) {
    var w = G.w, h = G.h, s = G.spawn, t = G.terrain, ponds = [], rivers = [], pools = [];
    var bridge = null, boat = null;
    G.markers.forEach(function (m) { if (m.sprite === 'bridge') bridge = m; if (m.sprite === 'boat') boat = m; });

    /* every land has water just south of the start: the hero's first mirror */
    function homePond(rx, ry, dx) {
      var cx = clamp(s.x + dx, 4, w - 4), cy = s.y + ry + 0.75;
      if (s.y > h - 8) { cx = s.x < w / 2 ? s.x + rx + 1.5 : s.x - rx - 1.5; cy = Math.min(h - 4, s.y + 1); }
      else cy = Math.min(cy, h - 2.5);
      ponds.push({ x: cx, y: cy, rx: rx, ry: ry });
    }
    function farPond(rx, ry) {
      for (var i = 0; i < 40; i++) {
        var x = 6 + r() * (w - 12), y = 6 + r() * (h - 12);
        if (dist(x, y, s.x, s.y) < 16) continue;
        if (G.markers.some(function (m) { return dist(x, y, m.x, m.y) < rx + 3; })) continue;
        ponds.push({ x: x, y: y, rx: rx, ry: ry });
        return;
      }
    }
    function brook(width, vertical, at) {
      var pts = [], n = 7;
      for (var i = 0; i <= n; i++) {
        var q = i / n, wob = (r() - 0.5) * 6;
        pts.push(vertical ? { x: at + wob, y: -3 + q * (h + 6) } : { x: -3 + q * (w + 6), y: at + wob });
      }
      rivers.push({ pts: pts, w: width });
    }

    if (t === 'meadow') { homePond(12, 5.4, -2); farPond(6.5, 3.6); farPond(4.5, 2.8); }
    else if (t === 'forest') { homePond(8.5, 4.2, 2); brook(2.4, true, s.x > w / 2 ? w * 0.26 : w * 0.74); }
    else if (t === 'village') { homePond(8, 4, -3); farPond(4.5, 2.6); }
    else if (t === 'hills') { homePond(11.5, 5, 1); farPond(5, 3); }
    else if (t === 'ruins') {
      var px = clamp(s.x, 9, w - 9), py = Math.min(h - 5, s.y + 5.4);
      if (s.y <= h - 8) pools.push({ x: px, y: py, hx: 7.5, hy: 3 }); else homePond(7, 3.5, 0);
      farPond(5.5, 3);
    } else if (t === 'river') {
      G.flow = 1;
      if (bridge) {
        rivers.push({ pts: [{ x: bridge.x + (r() - 0.5) * 8, y: -3 }, { x: bridge.x + (r() - 0.5) * 3, y: bridge.y - 9 }, { x: bridge.x, y: bridge.y - 2 }, { x: bridge.x, y: bridge.y + 2 }, { x: bridge.x + (r() - 0.5) * 3, y: bridge.y + 9 }, { x: bridge.x + (r() - 0.5) * 8, y: h + 3 }], w: 5 });
        homePond(9, 4.4, -2);
        G.flow = 0;
      } else {
        var y0 = clamp(s.y + 5, 6, h - 4);
        rivers.push({ pts: [{ x: -3, y: y0 + 3 * r() }, { x: s.x - 14, y: y0 - 1.5 }, { x: s.x - 4, y: y0 + 0.6 }, { x: s.x + 5, y: y0 - 0.4 }, { x: s.x + 15, y: y0 + 2 }, { x: w + 3, y: y0 - 3 + 4 * r() }], w: 7.4 });
      }
    }
    if (bridge && t !== 'river') {
      rivers.push({ pts: [{ x: bridge.x + (r() - 0.5) * 6, y: -3 }, { x: bridge.x, y: bridge.y - 5 }, { x: bridge.x, y: bridge.y + 3 }, { x: bridge.x + (r() - 0.5) * 6, y: h + 3 }], w: 4 });
    }
    if (bridge) G.bridges.push({ x: bridge.x, y: bridge.y - 0.2, hw: 3.6, hh: 1.15, m: bridge });

    var fw = G.fw, fh = G.fh, i, j, k;
    for (j = 0; j < fh; j++) for (i = 0; i < fw; i++) {
      var x = i / SUB, y = j / SUB, d = -9, q;
      var wob = (noise.fbm(x * 0.34, y * 0.34) - 0.5), wob2 = (noise(x * 1.3 + 40, y * 1.3) - 0.5) * 0.45;
      for (k = 0; k < ponds.length; k++) {
        var p = ponds[k], ex = (x - p.x) / p.rx, ey = (y - p.y) / p.ry;
        q = (1 - Math.sqrt(ex * ex + ey * ey)) * Math.min(p.rx, p.ry) + wob * 2.8 + wob2;
        if (q > d) d = q;
      }
      for (k = 0; k < rivers.length; k++) {
        var rv = rivers[k], best = 1e9;
        for (var n = 0; n + 1 < rv.pts.length; n++) best = Math.min(best, segDist(x, y, rv.pts[n], rv.pts[n + 1]));
        q = rv.w / 2 - best + wob * 1.9 + wob2;
        if (q > d) d = q;
      }
      for (k = 0; k < pools.length; k++) {
        var o = pools[k];
        q = Math.min(o.hx - Math.abs(x - o.x), o.hy - Math.abs(y - o.y)) + wob2 * 0.3;
        if (q > d) d = q;
      }
      /* dry ground under the start and every marker */
      d = Math.min(d, dist(x, (y - s.y) * 1.6 + s.y, s.x, s.y) - 1.15 + wob2 * 0.5);
      for (k = 0; k < G.markers.length; k++) {
        var mm = G.markers[k];
        if (mm.sprite === 'boat' || mm.sprite === 'bridge') continue;
        d = Math.min(d, dist(x, (y - mm.y) * 1.15 + mm.y, mm.x, mm.y) - 2.1 + wob2);
      }
      if (boat) {
        var bx = (x - boat.x) / 4.6, by = (y - boat.y - 1.1) / 2.6;
        q = (1 - Math.sqrt(bx * bx + by * by)) * 2.6 + wob2;
        if (q > d) d = q;
        d = Math.min(d, dist(x, y, boat.x, boat.y - 2.1) - 1.3 + wob2);
      }
      G.water[j * fw + i] = d;
    }
    if (t === 'river' && bridge && boat) {
      var fordY = Math.min(h - 3, boat.y + 3.2);
      for (j = 0; j < fh; j++) for (i = 0; i < fw; i++) {
        var away = Math.abs(j / SUB - fordY);
        if (away < 1.5 && Math.abs(i / SUB - bridge.x) < 7) G.water[j * fw + i] = Math.min(G.water[j * fw + i], 0.4 + away * 0.15);
      }
      for (var sx = bridge.x - 3; sx <= bridge.x + 3; sx += 1.2) G.stones.push({ x: sx, y: fordY + (((sx * 7) % 1) - 0.5) * 0.5, s: 0.42 });
      G.ford = { x: bridge.x, y: fordY };
    }
    G.pools = pools;
  }

  /* cheapest-ground trails from the start to every marker */
  function layPaths(r, noise) {
    var w = G.w, h = G.h, n = w * h, cost = new Float32Array(n), i, x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var d = G.water[(y * SUB + 2) * G.fw + x * SUB + 2];
      var c = 1 + noise(x * 0.23 + 70, y * 0.23) * 2.4;
      if (d > -0.4) c += 6;
      if (x < 2 || y < 2 || x > w - 3 || y > h - 3) c += 5;
      G.bridges.forEach(function (b) { if (Math.abs(x + 0.5 - b.x) <= b.hw && Math.abs(y + 0.5 - b.y) <= 0.8) c = 0.5; else if (d > -0.2 && Math.abs(x + 0.5 - b.x) < 5) c += 12; });
      cost[y * w + x] = c;
    }
    var onPath = [Math.floor(G.spawn.y) * w + Math.floor(G.spawn.x)], segs = [];
    var order = G.markers.slice().sort(function (a, b) { return dist(a.x, a.y, G.spawn.x, G.spawn.y) - dist(b.x, b.y, G.spawn.x, G.spawn.y); });
    /* the trail to a bridge ends at its near bank, or it would wear a second crossing beside it */
    var goals = order.map(function (m) {
      var over = m.sprite === 'bridge';
      return Math.floor(clamp(m.y + (over ? 0 : 1), 0, h - 1)) * w + Math.floor(clamp(m.x - (over ? 4 : 0), 0, w - 1));
    });
    if (!goals.length) goals = [Math.floor(h * 0.3) * w + Math.floor(w * 0.8), Math.floor(h * 0.3) * w + Math.floor(w * 0.15)];
    goals.forEach(function (goal) {
      var best = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), heap = [];
      function push(k, v) { heap.push([v, k]); var c = heap.length - 1; while (c) { var p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; var t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; } }
      function pop() { var top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; var c = 0; for (;;) { var l = c * 2 + 1, m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if (m === c) break; var t = heap[m]; heap[m] = heap[c]; heap[c] = t; c = m; } } return top; }
      onPath.forEach(function (k) { best[k] = 0; push(k, 0); });
      while (heap.length) {
        var it = pop(), k = it[1];
        if (it[0] > best[k]) continue;
        if (k === goal) break;
        var kx = k % w, ky = (k / w) | 0;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          var nx = kx + dx, ny = ky + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          var nk = ny * w + nx, v = best[k] + cost[nk] * (dx && dy ? 1.414 : 1);
          if (v < best[nk]) { best[nk] = v; from[nk] = k; push(nk, v); }
        }
      }
      for (var c = goal; from[c] >= 0; c = from[c]) { segs.push([c, from[c]]); onPath.push(c); cost[c] = 0.5; }
    });
    G.path.fill(9);
    function pt(k) {
      var x = k % w + 0.5, y = ((k / w) | 0) + 0.5;
      return { x: x + (noise(x * 0.4, y * 0.4 + 9) - 0.5) * 1.5, y: y + (noise(x * 0.4 + 31, y * 0.4) - 0.5) * 1.5 };
    }
    var since = 0;
    segs.forEach(function (s) {
      var a = pt(s[0]), b = pt(s[1]);
      var x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - 3) * SUB)), x1 = Math.min(G.fw - 1, Math.ceil((Math.max(a.x, b.x) + 3) * SUB));
      var y0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - 3) * SUB)), y1 = Math.min(G.fh - 1, Math.ceil((Math.max(a.y, b.y) + 3) * SUB));
      for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) {
        var d = segDist(i / SUB, j / SUB, a, b), k = j * G.fw + i;
        if (d < G.path[k]) G.path[k] = d;
      }
      since += dist(a.x, a.y, b.x, b.y);
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (since > 1.15 && waterAt(mx, my) > 0.1 && !G.bridges.some(function (b) { return Math.abs(mx - b.x) < b.hw + 0.8 && Math.abs(my - b.y) < b.hh + 2; })) { G.stones.push({ x: mx + (r() - 0.5) * 0.4, y: my + (r() - 0.5) * 0.3, s: 0.34 + r() * 0.14 }); since = 0; }
    });
    /* where a trail meets water it becomes a ford */
    for (i = 0; i < G.water.length; i++) {
      if (!(G.path[i] < 1.5 && G.water[i] > 0.42)) continue;
      var fx = (i % G.fw) / SUB, fy = Math.floor(i / G.fw) / SUB;
      /* the deck carries the trail over the river; the water under and beside it stays deep */
      if (G.bridges.some(function (b) { return Math.abs(fx - b.x) < 4 && Math.abs(fy - b.y) < 4; })) continue;
      G.water[i] = 0.42;
    }
  }

  function onBridge(x, y) {
    for (var i = 0; i < G.bridges.length; i++) { var b = G.bridges[i]; if (Math.abs(x - b.x) <= b.hw && Math.abs(y - b.y) <= b.hh) return true; }
    return false;
  }

  function nearBridge(x, y) { return G.bridges.some(function (b) { return Math.abs(x - b.x) <= b.hw + 0.8 && Math.abs(y - b.y) <= b.hh + 1.4; }); }
  function nearMarker(x, y) { var best = 99; for (var i = 0; i < G.markers.length; i++) best = Math.min(best, dist(x, y, G.markers[i].x, G.markers[i].y)); return best; }
  /* would a tall thing based at (x,y) hide a marker or the start behind it? */
  function hides(x, y, halfW, height) {
    var list = G.markers.concat([G.spawn]);
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (Math.abs(m.x - x) < halfW && m.y < y + 0.6 && m.y > y - height) return true;
    }
    return false;
  }

  function placeSpecials(r) {
    var w = G.w, h = G.h, s = G.spawn;
    function fits(x, y, hw, hh) {
      if (x - hw < 2 || x + hw > w - 2 || y - hh < 3 || y > h - 2) return false;
      for (var j = -hh; j <= 1; j++) for (var i = -hw; i <= hw; i++) if (waterAt(x + i, y + j) > -0.6 || pathAt(x + i, y + j) < 1.1) return false;
      if (nearMarker(x, y - 1) < hw + 1.6 || dist(x, y - 1, s.x, s.y) < hw + 2) return false;
      if (hides(x, y, hw + 0.5, hh + 2.6)) return false;
      return !G.solids.some(function (o) { return o.rect && Math.abs(o.x - x) < hw + o.hw + 0.6 && Math.abs(o.y - y) < hh + 1.6; });
    }
    var i, tries, x, y;
    if (G.terrain === 'village') {
      var made = 0;
      for (tries = 0; tries < 500 && made < 6; tries++) {
        var near = G.markers.length && tries < 350 ? G.markers[tries % G.markers.length] : s;
        x = Math.round(near.x + (r() - 0.5) * 24); y = Math.round(near.y + (r() - 0.6) * 16);
        if (!fits(x, y, 3, 3)) continue;
        G.props.push({ type: 'house', x: x, y: y, v: made % 3 });
        G.solids.push({ rect: true, x: x, y: y - 1.1, hw: 2.7, hh: 1.3 });
        made++;
      }
      for (i = 0, tries = 0; tries < 200 && i < 3; tries++) {
        x = 5 + r() * (w - 10); y = 6 + r() * (h - 10);
        if (!fits(x, y, 3, 3)) continue;
        G.crops.push({ x: x, y: y - 1.5, hw: 3.2, hh: 2 });
        i++;
      }
    }
    if (G.terrain === 'ruins') {
      G.floors.push({ x: s.x, y: s.y, r: 4.5 });
      G.markers.forEach(function (m) { G.floors.push({ x: m.x, y: m.y, r: 3.6 }); });
      (G.pools || []).forEach(function (o) {
        for (var k = -1; k <= 1; k += 2) for (var q = 0; q < 2; q++) addPillar(o.x + k * (o.hx + 0.9), o.y - o.hy + 1 + q * (o.hy * 1.6), (k > 0 ? 1 : 0) + q * 2, r);
      });
      for (i = 0; i < 9; i++) {
        x = 6 + r() * (w - 12); y = 6 + r() * (h - 12);
        G.floors.push({ x: x, y: y, r: 2 + r() * 3 });
        for (var q = -2; q <= 2; q++) if (r() < 0.7) addPillar(x + q * 1.7, y - 1.5, (r() * 4) | 0, r);
      }
    }
  }
  function addPillar(x, y, v, r) {
    if (x < 2 || x > G.w - 2 || y < 3 || y > G.h - 2) return;
    if (waterAt(x, y) > -0.4 || pathAt(x, y) < 1.3 || nearMarker(x, y) < 2.6 || dist(x, y, G.spawn.x, G.spawn.y) < 2.6 || hides(x, y, 1.6, 3.4)) return;
    G.props.push({ type: 'pillar', x: x, y: y, v: v % 4 });
    G.solids.push({ x: x, y: y - 0.2, r: 0.55 });
  }

  function placeProps(r, noise) {
    var w = G.w, h = G.h, s = G.spawn, t = G.terrain;
    var D = {
      meadow: { tree: 0.075, bush: 0.08, rock: 0.07 }, forest: { tree: 0.5, bush: 0.14, rock: 0.05 },
      river: { tree: 0.14, bush: 0.08, rock: 0.11 }, village: { tree: 0.085, bush: 0.07, rock: 0.03 },
      hills: { tree: 0.11, bush: 0.06, rock: 0.17 }, ruins: { tree: 0.06, bush: 0.08, rock: 0.09 }
    }[t];
    var kinds = LAND[t].tree;
    var taken = [];
    function free(x, y, rad) { for (var i = 0; i < taken.length; i++) if (dist(x, y, taken[i].x, taken[i].y) < rad + taken[i].rad) return false; return true; }
    function housed(x, y) { return G.solids.some(function (o) { return o.rect && Math.abs(o.x - x) < o.hw + 2.6 && y > o.y - 3 && y < o.y + 5.5; }); }
    function cropped(x, y) { return G.crops.some(function (o) { return Math.abs(o.x - x) < o.hw + 1 && Math.abs(o.y - y) < o.hh + 1; }); }
    function addTree(x, y, kind, rad) {
      taken.push({ x: x, y: y, rad: rad });
      G.props.push({ type: 'tree', x: x, y: y, kind: kind, v: (r() * 5) | 0, phase: r() * 6 });
      G.solids.push({ x: x, y: y - 0.15, r: 0.55 });
    }
    var x, y, gx, gy;
    function mirrorView(x, y) { return Math.abs(x - s.x) < 4.6 && y > s.y && y < s.y + 11; }
    /* one great tree beside the first view, leaning into the frame */
    var frame = [[-6.5, -1.5], [6.8, -3], [-7.5, -6], [8, 0]];
    for (var f = 0; f < frame.length; f++) {
      x = s.x + frame[f][0]; y = s.y + frame[f][1];
      if (x < 2 || y < 4 || x > w - 2 || y > h - 2) continue;
      if (waterAt(x, y) > -0.8 || pathAt(x, y) < 1.3 || nearMarker(x, y) < 2.8 || hides(x, y, 3.2, 5.4) || housed(x, y) || cropped(x, y)) continue;
      addTree(x, y, kinds[f % 4], 1.6);
      if (f > 0) break;
    }
    /* thicket wall around the edge of the map */
    /* a crown must never sit on top of water: that is where the reflections live */
    function covers(x, y) { for (var k = 1; k <= 4; k++) if (waterAt(x, y - k) > -0.2 || waterAt(x - 1.5, y - k) > -0.2 || waterAt(x + 1.5, y - k) > -0.2) return true; return false; }
    for (gx = 0.8; gx < w; gx += 2.1) {
      [3 + r() * 2, h - 0.3 - r() * 2.3].forEach(function (yy, side) {
        var xx = gx + (r() - 0.5) * 1.6;
        if (r() < 0.1) return;
        if (waterAt(xx, yy) > -0.3 || nearMarker(xx, yy) < 3 || hides(xx, yy, 3.1, 5.4) || pathAt(xx, yy) < 1.2 || (side && covers(xx, yy))) return;
        addTree(xx, yy, t === 'ruins' ? (r() < 0.6 ? 'oak' : kinds[side]) : t === 'river' ? (r() < 0.65 ? 'oak' : 'willow') : (r() < 0.55 ? 'pine' : kinds[0]), 0.7);
      });
    }
    for (gy = 4; gy < h - 2; gy += 2.3) {
      [1 + r() * 1.2, w - 1 - r() * 1.2].forEach(function (xx) {
        var yy = gy + (r() - 0.5);
        if (waterAt(xx, yy) > -0.3 || nearMarker(xx, yy) < 3 || hides(xx, yy, 3.1, 5.4) || pathAt(xx, yy) < 1.2) return;
        addTree(xx, yy, r() < 0.5 ? 'pine' : kinds[0], 0.7);
      });
    }
    for (gy = 3; gy < h - 2; gy += 1.9) for (gx = 2; gx < w - 2; gx += 1.9) {
      x = gx + (r() - 0.5) * 1.5; y = gy + (r() - 0.5) * 1.5;
      var grove = noise(x * 0.11 + 50, y * 0.11), q = r();
      var d = waterAt(x, y), pd = pathAt(x, y), nm = nearMarker(x, y), ds = dist(x, y, s.x, s.y);
      if (d > -0.25 || pd < 1.3 || nm < 2.3 || ds < 3 || housed(x, y) || cropped(x, y) || nearBridge(x, y)) continue;
      var pt = D.tree * clamp((grove - 0.32) * 4, 0, 2.4);
      if (q < pt) {
        if (d < -0.9 && nm > 3.2 && ds > 4 && pd > 1.9 && !mirrorView(x, y) && !hides(x, y, 3.3, 5.6) && free(x, y, 1.35)) {
          var kind = kinds[(r() * 4) | 0];
          if (t === 'river' && d < -3) kind = 'oak';
          addTree(x, y, kind, 1.35);
        }
      } else if (q < pt + D.rock) {
        var size = r() < 0.5 ? 0 : r() < 0.7 ? 1 : 2;
        if (size === 2 && (hides(x, y, 1.8, 2.6) || pd < 2 || mirrorView(x, y))) size = 1;
        if (!free(x, y, size * 0.45)) continue;
        taken.push({ x: x, y: y, rad: size * 0.45 });
        G.props.push({ type: 'rock', x: x, y: y, size: size, v: (r() * 4) | 0 });
        if (size) G.solids.push({ x: x, y: y - 0.2, r: size === 1 ? 0.55 : 0.95 });
      } else if (q < pt + D.rock + D.bush) {
        if (!free(x, y, 0.8) || hides(x, y, 1.5, 2)) continue;
        taken.push({ x: x, y: y, rad: 0.8 });
        G.props.push({ type: 'bush', x: x, y: y, v: (r() * 3) | 0 });
        G.solids.push({ x: x, y: y - 0.25, r: 0.45 });
      }
    }
    /* stones along the shore, as in every good pond */
    for (var i = 0, tries = 0; i < 30 && tries < 2500; tries++) {
      x = 2 + r() * (w - 4); y = 3 + r() * (h - 5);
      if (tries < 900) { x = s.x + (r() - 0.5) * 26; y = s.y + r() * 12 - 1; if (x < 2 || x > w - 2 || y < 3 || y > h - 2) continue; }
      var dd = waterAt(x, y);
      if (dd < -0.5 || dd > 0.35 || nearBridge(x, y) || pathAt(x, y) < 1.5 || nearMarker(x, y) < 2.4 || dist(x, y, s.x, s.y) < 3 || !free(x, y, 0.9)) continue;
      taken.push({ x: x, y: y, rad: 0.9 });
      var sz = r() < 0.65 ? 0 : 1;
      G.props.push({ type: 'rock', x: x, y: y, size: sz, v: (r() * 4) | 0, shore: true });
      if (sz) G.solids.push({ x: x, y: y - 0.2, r: 0.55 });
      i++;
    }
  }

  /* 0 free, 1 shallow, 2 blocked; two cells per tile */
  function buildWalk() {
    var W = G.w * 2, H = G.h * 2, walk = new Uint8Array(W * H), i, j;
    for (j = 0; j < H; j++) for (i = 0; i < W; i++) {
      var x = (i + 0.5) / 2, y = (j + 0.5) / 2, d = waterAt(x, y), v = d > 1.15 ? 2 : d > 0 ? 1 : 0;
      for (var b = 0; b < G.bridges.length; b++) {
        var br = G.bridges[b];
        if (Math.abs(x - br.x) <= br.hw && Math.abs(y - br.y) <= br.hh) v = 0;
        else if (Math.abs(x - br.x) < br.hw - 1.2 && Math.abs(y - br.y) < br.hh + 0.6 && v) v = 2;
      }
      if (x < 0.6 || y < 1.2 || x > G.w - 0.6 || y > G.h - 0.3) v = 2;
      walk[j * W + i] = v;
    }
    function block(x, y, rad, hw, hh) {
      var rx = hw || rad, ry = hh || rad;
      for (var j = Math.floor((y - ry) * 2); j <= Math.ceil((y + ry) * 2); j++) for (var i = Math.floor((x - rx) * 2); i <= Math.ceil((x + rx) * 2); i++) {
        if (i < 0 || j < 0 || i >= W || j >= H) continue;
        var cx = (i + 0.5) / 2, cy = (j + 0.5) / 2;
        if (hw ? (Math.abs(cx - x) <= hw && Math.abs(cy - y) <= hh) : dist(cx, cy, x, y) <= rad) walk[j * W + i] = 2;
      }
    }
    G.solids.forEach(function (o) { if (o.rect) block(o.x, o.y, 0, o.hw, o.hh); else block(o.x, o.y, o.r); });
    G.markers.forEach(function (m) {
      if (m.sprite === 'bridge' || m.sprite === 'boat') return;
      if (m.sprite === 'gate') block(m.x, m.y - 0.5, 0, 2.6, 0.55);
      else block(m.x, m.y - 0.2, 0.5);
    });
    G.walk = walk; G.ww = W; G.wh = H;
  }

  function applyWalk() {
    G.walk = new Uint8Array(G.walkBase);
    if (G.bridgeState === 'ok') return;
    G.bridges.forEach(function (b) {
      for (var j = 0; j < G.wh; j++) for (var i = 0; i < G.ww; i++) {
        if (Math.abs((i + 0.5) / 2 - b.x) <= 1.9 && Math.abs((j + 0.5) / 2 - b.y) <= b.hh + 0.05) G.walk[j * G.ww + i] = 2;
      }
    });
  }
  function beside(m) { return Art.isPerson(m.sprite) || m.sprite === 'horse'; }
  function reachRadius(m) { return m.sprite === 'gate' || m.sprite === 'boat' || m.sprite === 'bridge' ? 2.7 : hero.mounted ? 2.6 : 1.9; }
  function flood(from) {
    var W = G.ww, seen = new Uint8Array(G.walk.length), q = [from];
    seen[from] = 1;
    while (q.length) {
      var k = q.pop(), x = k % W;
      [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W].forEach(function (n) {
        if (n >= 0 && n < G.walk.length && !seen[n] && G.walk[n] < 2) { seen[n] = 1; q.push(n); }
      });
    }
    return seen;
  }
  function approach(m, seen) {
    var best = -1, bs = 1e9, rad = reachRadius(m) - 0.25, W = G.ww;
    for (var j = Math.floor((m.y - rad) * 2); j <= (m.y + rad) * 2; j++) for (var i = Math.floor((m.x - rad) * 2); i <= (m.x + rad) * 2; i++) {
      if (i < 0 || j < 0 || i >= W || j >= G.wh) continue;
      var k = j * W + i, x = (i + 0.5) / 2, y = (j + 0.5) / 2;
      if (G.walk[k] > 1 || (seen && !seen[k]) || dist(x, y, m.x, m.y) > rad) continue;
      var side = m.sprite !== 'gate' && m.sprite !== 'bridge' && m.sprite !== 'boat' && (hero.mounted || beside(m));
      var off = hero.mounted ? 2.3 : 1.45;
      var wantX = side ? m.x + (hero.x < m.x ? -off : off) : m.x;
      var wantY = m.sprite === 'boat' ? m.y - 2 : side ? m.y + 0.3 : m.y + 1.2;
      if (m.sprite === 'bridge') { wantX = m.x - 2.8; wantY = m.y; }
      var score = dist(x, y, wantX, wantY) + (G.walk[k] ? 1.5 : 0);
      if (score < bs) { bs = score; best = k; }
    }
    return best;
  }
  function ensureReachable() {
    var start = nearestFree(G.spawn.x, G.spawn.y);
    G.markers.forEach(function (m) {
      var seen = flood(start);
      if (approach(m, seen) >= 0) return;
      var n = Math.ceil(dist(G.spawn.x, G.spawn.y, m.x, m.y + 1) * 3);
      for (var i = 0; i <= n; i++) {
        var x = lerp(G.spawn.x, m.x, i / n), y = lerp(G.spawn.y, m.y + 1, i / n);
        for (var j = -2; j <= 2; j++) for (var q = -2; q <= 2; q++) {
          var cx = Math.floor(x * 2) + q, cy = Math.floor(y * 2) + j;
          if (cx >= 0 && cy >= 0 && cx < G.ww && cy < G.wh && G.walk[cy * G.ww + cx] === 2) G.walk[cy * G.ww + cx] = waterAt(x, y) > 0 ? 1 : 0;
        }
        G.props = G.props.filter(function (p) { return dist(p.x, p.y, x, y) > 1.3; });
      }
    });
  }

  function placePlants(r, noise) {
    var w = G.w, h = G.h, s = G.spawn, x, y, gx, gy;
    var dens = { meadow: 0.66, forest: 0.5, river: 0.62, village: 0.44, hills: 0.46, ruins: 0.4 }[G.terrain];
    function blockedPlant(x, y) {
      if (G.crops.some(function (o) { return Math.abs(o.x - x) < o.hw + 0.3 && Math.abs(o.y - y) < o.hh + 0.3; })) return true;
      if (G.solids.some(function (o) { return o.rect && Math.abs(o.x - x) < o.hw + 0.4 && y > o.y - 2 && y < o.y + 1.9; })) return true;
      return G.floors.some(function (o) { return dist(o.x, o.y, x, y) < o.r * 0.8; });
    }
    for (gy = 1; gy < h; gy += 0.55) for (gx = 0.3; gx < w; gx += 0.55) {
      x = gx + (r() - 0.5) * 0.5; y = gy + (r() - 0.5) * 0.5;
      var d = waterAt(x, y), pd = pathAt(x, y);
      if (d > -0.08 || pd < 0.75 || onBridge(x, y)) continue;
      var patch = noise(x * 0.27 + 11, y * 0.27 + 3);
      var shore = d > -1.1;
      if (r() > dens * clamp((patch - 0.28) * 2.6, 0.08, 1.45) + (shore ? 0.18 : 0)) continue;
      if (blockedPlant(x, y) && r() < 0.9) continue;
      var live = r() < 0.36 && pd > 1.1;
      var v = live ? [1, 2, 4, 5, 2, 4][(r() * 6) | 0] : [0, 3, 6, 7, 6][(r() * 5) | 0];
      if (nearMarker(x, y) < 1.4 || dist(x, y, s.x, s.y) < 1.6) v = 7;
      if (live && patch > 0.66) v = r() < 0.5 ? 4 : 5;
      if (live) G.props.push({ type: 'tuft', x: x, y: y, v: v, phase: r() * 6 });
      else G.tufts.push({ x: x, y: y, v: v, s: ((r() * 3) | 0) - 1 });
    }
    /* wheat in rows, so a field reads as a field even at night */
    G.crops.forEach(function (c) {
      for (var fy = c.y - c.hh; fy <= c.y + c.hh; fy += 0.7) for (var fx = c.x - c.hw; fx <= c.x + c.hw; fx += 0.42) {
        var u = fx + (r() - 0.5) * 0.14, v = fy + (r() - 0.5) * 0.1;
        if (Math.pow((c.x - u) / c.hw, 4) + Math.pow((c.y - v) / c.hh, 4) > 0.95 || waterAt(u, v) > -0.3 || pathAt(u, v) < 0.8) continue;
        G.tufts.push({ x: u, y: v, v: r() < 0.5 ? 0 : 1, s: ((r() * 3) | 0) - 1, wheat: true });
      }
    });
    /* reeds and cattails hug the banks, away from the first view of the water */
    for (var i = 0, tries = 0; i < 150 && tries < 9000; tries++) {
      x = 1 + r() * (w - 2); y = 2 + r() * (h - 3);
      var dd = waterAt(x, y);
      if (dd < -0.3 || dd > 0.45 || pathAt(x, y) < 1.7 || nearMarker(x, y) < 3 || dist(x, y, s.x, s.y) < 4.2) continue;
      if (noise(x * 0.3 + 90, y * 0.3) < 0.52) continue;
      G.props.push({ type: 'reeds', x: x, y: y, v: (r() * 3) | 0, phase: r() * 6 });
      i++;
    }
    for (i = 0, tries = 0; i < 46 && tries < 9000; tries++) {
      x = 1 + r() * (w - 2); y = 2 + r() * (h - 3);
      if (tries < 2500) { x = s.x + (r() - 0.5) * 30; y = s.y + 1 + r() * 13; if (x < 1 || x > w - 1 || y > h - 1) continue; }
      var wd = waterAt(x, y);
      if (wd < 0.55 || wd > 3.6 || pathAt(x, y) < 1.8 || onBridge(x, y) || nearMarker(x, y) < 3 || dist(x, y, s.x, s.y) < 3.4) continue;
      if (noise(x * 0.33 + 140, y * 0.33) < 0.6) continue;
      if (G.lilies.some(function (l) { return dist(l.x, l.y, x, y) < 1.3; })) continue;
      G.lilies.push({ x: x, y: y, v: (r() * 5) | 0, phase: r() * 6 });
      i++;
    }
    var nf = { meadow: 150, forest: 60, river: 100, village: 120, hills: 90, ruins: 50 }[G.terrain];
    for (i = 0; i < nf; i++) {
      var cx = 2 + r() * (w - 4), cy = 3 + r() * (h - 5), col = (r() * 6) | 0;
      if (i < 22) { cx = s.x + (r() - 0.5) * 18; cy = s.y + (r() - 0.75) * 10; }
      for (var k = 0; k < 3; k++) {
        x = cx + (r() - 0.5) * 2.2; y = cy + (r() - 0.5) * 1.6;
        if (x < 1 || y < 2 || x > w - 1 || y > h - 1 || waterAt(x, y) > -0.35 || pathAt(x, y) < 0.9 || blockedPlant(x, y)) continue;
        var mush = G.terrain === 'forest' && r() < 0.18;
        G.decals.push({ type: mush ? 'mush' : 'flower', x: x, y: y, v: mush ? (r() * 2) | 0 : col });
      }
    }
  }

  /* ------------------------------------------------ pixel resources */
  function buildResources() {
    var mood = G.mood, t = LAND[G.terrain], colors = [], idx = {};
    function add(name, list) {
      idx[name] = colors.length;
      list.forEach(function (c) { colors.push(Art.grade(c, mood)); });
      return list.map(function (c) { return Art.grade(c, mood); });
    }
    var css = { grassBg: t.bg.map(function (c) { return Art.grade(c, mood); }) };
    add('grass', t.fg);
    for (var k in MAT) { add(k, MAT[k].fg); css[k + 'Bg'] = MAT[k].bg.map(function (c) { return Art.grade(c, mood); }); }
    var wat = WATER[mood], wcolors = wat.fg.concat(wat.refl), all = [], by = {};
    var glyphs = GRASS_CH;
    for (var m in MAT) glyphs += MAT[m].ch;
    R = {
      css: css, idx: idx, landAtlas: Art.atlas(distinct(glyphs), colors, cw, ch), waterAtlas: Art.atlas(WATER_CH, wcolors, cw, ch),
      chunks: new Map(), trees: {}, tufts: {}, reeds: {}, misc: {}, labels: {}, glow: {}, vignette: null
    };
    R.tuftPal = [Art.mix(t.bg[1], '#000000', 0.1), t.fg[1], t.fg[3], t.fg[4], Art.mix(t.fg[6], '#f4ffd8', 0.25)];
    /* buckets of baked detail by 4x4 tile block */
    R.wheatPal = ['#6b5320', '#8f7128', '#bb9937', '#dfbd4c', '#f8df78'];
    G.tufts.forEach(function (o) { all.push({ k: o.wheat ? 'wheat' : 'tuft', o: o }); });
    G.decals.forEach(function (o) { all.push({ k: o.type, o: o }); });
    all.sort(function (a, b) { return a.o.y - b.o.y; });
    all.forEach(function (e) { var key = ((e.o.x / 4) | 0) + ',' + ((e.o.y / 4) | 0); (by[key] || (by[key] = [])).push(e); });
    R.baked = by;
  }
  function distinct(s) { var out = ''; for (var i = 0; i < s.length; i++) if (out.indexOf(s[i]) < 0) out += s[i]; return out; }

  function tuftSprite(v, s) { var k = v + ':' + s; return R.tufts[k] || (R.tufts[k] = Art.tuft(v, s, G.mood, V, R.tuftPal)); }
  function reedSprite(v, s) { var k = v + ':' + s; return R.reeds[k] || (R.reeds[k] = Art.reeds(v, s, G.mood, V)); }
  function misc(k, make) { return R.misc[k] || (R.misc[k] = make()); }
  function rockSprite(size, v) { return misc('rock' + size + v, function () { return Art.rock(size, v, G.mood, Math.max(2, Math.round(T / 12))); }); }
  function treeSprite(kind, v) { var k = kind + v; return R.trees[k] || (R.trees[k] = Art.tree(kind, G.seed + v * 97 + kind.length * 13, T, cw, ch, G.mood)); }
  function propSprite(p) {
    if (p.type === 'rock') return rockSprite(p.size, p.v);
    if (p.type === 'bush') return misc('bush' + p.v, function () { return Art.bush(p.v, G.mood, Math.max(2, Math.round(T / 13))); });
    if (p.type === 'house') return misc('house' + p.v, function () { return Art.house(p.v, G.mood, U); });
    if (p.type === 'pillar') return misc('pillar' + p.v, function () { return Art.pillar(p.v, G.mood, U); });
    return null;
  }
  function sprite(id, dir, f) { return Art.scale(Art.get(id, dir, f, G.mood), U); }

  /* ------------------------------------------------------- chunks */
  function landCell(u, v) {
    var n = G.noise, d = waterAt(u, v);
    if (d > 0) return null;
    var jit = n(u * 1.7 + 3, v * 1.7 + 8);
    if (d > -0.5 + (jit - 0.5) * 0.5) return { m: 'shore', d: d };
    var pd = pathAt(u, v);
    if (pd < 0.62 + (jit - 0.5) * 0.75) return { m: 'path', d: pd };
    var i;
    for (i = 0; i < G.crops.length; i++) { var c = G.crops[i]; if (Math.pow((c.x - u) / c.hw, 4) + Math.pow((c.y - v) / c.hh, 4) < 1.25 - jit * 0.9) return { m: 'crop' }; }
    for (i = 0; i < G.floors.length; i++) { var f = G.floors[i]; if (dist(u, v, f.x, f.y) < f.r * (0.55 + n(u * 0.7, v * 0.7) * 0.7) && jit > 0.3) return { m: 'stone' }; }
    var edge = Math.min(u, v - 0.5, G.w - u, G.h - v);
    if (edge < 1 + n(u * 0.5, v * 0.5) * 2.4) return { m: 'thicket' };
    return { m: 'grass' };
  }

  function chunkSize() { return { w: cw * 32, h: ch * 24 }; }
  function getChunk(i, j) {
    var key = i + j * 1000, c = R.chunks.get(key);
    if (!c) { c = buildChunk(i, j); R.chunks.set(key, c); }
    c.used = now;
    return c;
  }

  function buildChunk(ci, cj) {
    var S = chunkSize(), x0 = ci * S.w, y0 = cj * S.h;
    var land = Art.canvas(S.w, S.h), x = land.getContext('2d');
    var at = R.landAtlas, css = R.css, idx = R.idx, noise = G.noise;
    var cols = S.w / cw, rows = S.h / ch, i, j;
    var cells = [], bg = null, b = null;
    var wbg = WATER[G.mood].bg;
    function glyph(ch_, color, px, py) {
      var g = at.index[ch_];
      if (g === undefined) g = 0;
      x.drawImage(at.c, g * cw, color * ch, cw, ch, px, py, cw, ch);
    }
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      var px = i * cw, py = j * ch, wx = x0 + px + cw / 2, wy = y0 + py + ch / 2, u = wx / T, v = wy / T;
      if (u > G.w || v > G.h) continue;
      var col = Math.round((x0 + px) / cw), row = Math.round((y0 + py) / ch);
      var h1 = hash2(col, row), h2 = hash2(col + 913, row + 77);
      var cell = landCell(u, v);
      if (!cell) {
        if (!bg) { bg = Art.canvas(S.w, S.h); b = bg.getContext('2d'); }
        var d = waterAt(u, v);
        /* how far up to the bank: that strip mirrors the land */
        var up = 0;
        while (up < 14 && waterAt(u, v - (up + 1) * ch / T) > 0) up++;
        var refl = up < 14 && up < 6 + noise(col * 0.21, 3) * 9 ? up : 99;
        var di = clamp(Math.floor(d * 1.35 + (noise(u * 0.5, v * 1.4) - 0.5) * 1.6), 0, 5);
        b.fillStyle = wbg[di];
        b.fillRect(px, py, cw, ch);
        if (refl < 99 && noise(col * 0.37 + 5, row * 0.05) > 0.5) { b.fillStyle = 'rgba(8,28,14,' + (0.55 * (1 - refl / 15)).toFixed(3) + ')'; b.fillRect(px, py, cw, ch); }
        cells.push(px, py, d, h1, refl, col, row, up);
        continue;
      }
      var m = cell.m, list, k;
      if (m === 'grass') {
        var val = noise.fbm(u * 0.14, v * 0.14) * 1.55 + noise(u * 0.62 + 7, v * 0.62) * 0.55 - 0.56;
        k = clamp(Math.floor(val * 5.6 + h1 * 0.9), 0, 5);
        x.fillStyle = css.grassBg[k];
        x.fillRect(px, py, cw, ch);
        var level = clamp(Math.floor(val * 6.2 + h2 * 2.6 - 0.7), 0, 6);
        if (h2 > 0.985) level = 6;
        var streak = noise(col * 0.45, row * 0.11);
        var gc = streak > 0.73 ? '|' : GRASS_CH[(h1 * 7919 % 1) * GRASS_CH.length | 0];
        glyph(gc, idx.grass + level, px, py);
      } else {
        list = MAT[m];
        var nb = css[m + 'Bg'], lv;
        if (m === 'shore') { k = cell.d > -0.2 ? 2 : h1 < 0.5 ? 1 : 0; lv = clamp(Math.floor((cell.d + 0.55) * 5 + h2 * 1.8), 0, 3); }
        else if (m === 'path') { k = clamp(Math.floor(noise(u * 0.8, v * 0.8) * 3 + h1), 0, 3); if (cell.d > 0.45) k = Math.max(0, k - 1); lv = clamp(Math.floor(h2 * 4), 0, 3); }
        else if (m === 'stone') { var slab = (Math.floor(u * 0.8 + (Math.floor(v * 1.25) % 2) * 0.5) + Math.floor(v * 1.25) * 7); k = (hash2(slab, 4) * 3) | 0; lv = clamp(k + (h2 < 0.3 ? 1 : 0), 0, 3); }
        else if (m === 'crop') { k = row % 3 === 0 ? 0 : 1; lv = row % 3 === 0 ? 0 : clamp(1 + Math.floor(h2 * 3), 0, 3); }
        else { k = (h1 * 3) | 0; lv = clamp(Math.floor(noise(col * 0.5, row * 0.12) * 5 - 1), 0, 3); }
        x.fillStyle = nb[k];
        x.fillRect(px, py, cw, ch);
        if (m === 'path' && h1 < 0.22) { x.fillStyle = css.grassBg[2]; x.fillRect(px, py, cw, ch); glyph(GRASS_CH[h2 * 30 | 0], idx.grass + 3, px, py); }
        else glyph(list.ch[h1 * 977 % 1 * list.ch.length | 0], idx[m] + lv, px, py);
      }
    }
    /* banks: a pale lip facing the water and its shadow on the surface */
    var lip = Math.max(2, Math.round(ch * 0.2));
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      var lx = x0 + i * cw + cw / 2, ly = y0 + j * ch + ch / 2;
      if (lx > G.w * T || ly > G.h * T || waterAt(lx / T, ly / T) > 0) continue;
      var below = waterAt(lx / T, (ly + ch) / T) > 0, above = waterAt(lx / T, (ly - ch) / T) > 0;
      var side = waterAt((lx + cw) / T, ly / T) > 0 || waterAt((lx - cw) / T, ly / T) > 0;
      var h3 = hash2(i + ci * 41, j + cj * 37);
      if (below) {
        x.fillStyle = css.shoreBg[2]; x.fillRect(i * cw, j * ch + ch - lip * 2, cw, lip);
        x.fillStyle = Art.grade(h3 < 0.4 ? '#eef3da' : '#c3cfb4', G.mood, 0.7); x.fillRect(i * cw, j * ch + ch - lip, cw, lip);
        x.fillStyle = 'rgba(3,14,18,0.62)'; x.fillRect(i * cw, j * ch + ch, cw, lip * 2);
        x.fillStyle = 'rgba(3,14,18,0.3)'; x.fillRect(i * cw, j * ch + ch + lip * 2, cw, lip * 2);
      } else if (above) {
        x.fillStyle = Art.grade('#cfdcc4', G.mood, 0.8); x.fillRect(i * cw, j * ch, cw, Math.max(1, lip - 1));
      } else if (side) {
        x.fillStyle = 'rgba(214,226,196,0.35)'; x.fillRect(i * cw, j * ch, cw, ch);
      }
    }
    (G.pools || []).forEach(function (o) {
      var bw = 0.62, stone = MAT.stone.fg;
      function block(u, v, wd, ht, k) {
        var px = Math.round(u * T - x0), py = Math.round(v * T - y0), pw = Math.round(wd * T), ph = Math.round(ht * T);
        if (px > S.w || py > S.h || px + pw < 0 || py + ph < 0) return;
        x.fillStyle = Art.grade(stone[0], G.mood); x.fillRect(px, py, pw, ph);
        x.fillStyle = Art.grade(stone[1 + k % 2], G.mood); x.fillRect(px + 2, py + 1, pw - 4, ph - 5);
        x.fillStyle = Art.grade(stone[3], G.mood); x.fillRect(px + 2, py + 1, pw - 4, Math.max(2, ch * 0.18));
      }
      var k = 0, u, v;
      for (u = o.x - o.hx - bw; u < o.x + o.hx; u += 1.15) { block(u, o.y - o.hy - bw, 1.15, bw, k); if (pathAt(u + 0.5, o.y + o.hy) > 1.2) block(u, o.y + o.hy, 1.15, bw, k + 1); k++; }
      for (v = o.y - o.hy; v < o.y + o.hy; v += 1) { block(o.x - o.hx - bw, v, bw, 1, k); block(o.x + o.hx, v, bw, 1, k + 1); k++; }
    });
    bakeDetails(x, x0, y0, S);
    var c = { land: land, bg: bg, glyph: null, cells: cells, x: x0, y: y0, last: -9, used: now };
    if (bg) c.glyph = Art.canvas(S.w, S.h);
    return c;
  }

  function bakeDetails(x, x0, y0, S) {
    var left = x0 / T, top = y0 / T, right = (x0 + S.w) / T, bot = (y0 + S.h) / T;
    function inside(px, py, mx, my) { return px > left - mx && px < right + mx && py > top - my && py < bot + my; }
    function ell(px, py, rx, ry, a) {
      x.fillStyle = 'rgba(2,10,6,' + a + ')';
      x.beginPath(); x.ellipse(px * T - x0, py * T - y0, rx * T, ry * T, 0, 0, Math.PI * 2); x.fill();
    }
    /* soft shadows under solid things, only on dry land */
    x.globalCompositeOperation = 'source-atop';
    G.props.forEach(function (p) {
      if (!inside(p.x, p.y, 4, 3)) return;
      if (p.type === 'tree') { ell(p.x + 0.45, p.y - 0.1, 2.3, 0.95, 0.24); ell(p.x + 0.2, p.y - 0.05, 1.2, 0.5, 0.3); }
      else if (p.type === 'rock') ell(p.x + 0.15, p.y, 0.55 + p.size * 0.45, 0.25 + p.size * 0.18, 0.4);
      else if (p.type === 'bush' || p.type === 'pillar') ell(p.x + 0.2, p.y, 1, 0.4, 0.36);
      else if (p.type === 'house') ell(p.x + 0.3, p.y - 0.15, 2.9, 0.65, 0.34);
    });
    x.globalCompositeOperation = 'source-over';
    G.stones.forEach(function (s) {
      if (!inside(s.x, s.y, 1, 1)) return;
      var px = s.x * T - x0, py = s.y * T - y0, rx = s.s * T, ry = rx * 0.6;
      [[3, 'rgba(3,14,18,0.6)', 1.05], [0, '#66726a', 1], [-ry * 0.25, '#98a398', 0.78], [-ry * 0.45, '#bfc8b6', 0.34]].forEach(function (l) {
        x.fillStyle = l[1][0] === '#' ? Art.grade(l[1], G.mood) : l[1];
        x.beginPath(); x.ellipse(px, py + (l[0] === 3 ? ry * 0.45 : l[0]), rx * l[2], ry * l[2], 0, 0, Math.PI * 2); x.fill();
      });
    });
    for (var by = Math.floor(top / 4) - 1; by <= Math.floor(bot / 4) + 1; by++) for (var bx = Math.floor(left / 4) - 1; bx <= Math.floor(right / 4) + 1; bx++) {
      var list = R.baked[bx + ',' + by];
      if (!list) continue;
      for (var i = 0; i < list.length; i++) {
        var e = list[i], o = e.o, s;
        if (!inside(o.x, o.y, 1.5, 2)) continue;
        if (e.k === 'tuft') s = tuftSprite(o.v, o.s);
        else if (e.k === 'wheat') s = misc('wheat' + o.v + ':' + o.s, function () { return Art.tuft(o.v, o.s, G.mood, V, R.wheatPal); });
        else if (e.k === 'mush') s = misc('mush' + o.v, function () { return Art.mushrooms(o.v, G.mood, V); });
        else s = misc('flower' + o.v, function () { return Art.flowers(o.v, G.mood, V); });
        x.drawImage(s.c, Math.round(o.x * T - x0 - s.ax), Math.round(o.y * T - y0 - s.ay));
      }
    }
  }

  function updateWater(c) {
    var g = c.glyph.getContext('2d'), a = R.waterAtlas, t = animT, noise = G.noise, list = c.cells;
    var S = chunkSize(), nW = WATER_CH.length, flow = G.flow;
    g.clearRect(0, 0, S.w, S.h);
    var near = [], i, k;
    for (i = 0; i < ripples.length; i++) {
      var rp = ripples[i], age = (now - rp.t) / rp.life;
      var rad = rp.r0 + age * rp.r1;
      if (rp.x * T + rad * T < c.x || rp.x * T - rad * T > c.x + S.w) continue;
      if (rp.y * T + rad * T < c.y || rp.y * T - rad * T > c.y + S.h) continue;
      near.push(rp.x, rp.y, rad, 1 - age);
    }
    var idxEq = a.index['='], idxDash = a.index['-'], idxUnd = a.index['_'], idxBar = a.index['|'], idxBang = a.index['!'];
    for (i = 0; i < list.length; i += 8) {
      var px = list[i], py = list[i + 1], d = list[i + 2], h = list[i + 3], refl = list[i + 4], col = list[i + 5], row = list[i + 6], up = list[i + 7];
      var u = (c.x + px) / T, v = (c.y + py) / T;
      var w1 = Math.sin(u * 1.15 + v * 0.8 + t * 1.25), w2 = Math.sin(v * 3.4 - t * 2.1 + u * 0.35 + h * 2);
      var n = noise(u * 0.38 - t * (flow ? 0.9 : 0.06), v * 1.15 + t * 0.09);
      var streak = noise(u * 0.31 + 31 - t * (flow ? 0.8 : 0.07), row * 0.47);
      var level = (d < 1 ? 5.6 : d < 2.2 ? 4.5 : d < 3.6 ? 3.4 : 2.5) + w1 * 0.75 + w2 * 0.6 + (n - 0.5) * 6.2 + (h - 0.5) * 1.6;
      var gi;
      var slow = Math.floor(t * (0.55 + h * 0.9) + h * 37);
      if (streak > 0.69) { gi = h < 0.7 ? idxEq : (Math.floor(h * 97) + slow) % nW; level += 0.9; }
      else if (streak < 0.23) gi = h < 0.55 ? idxDash : idxUnd;
      else gi = (Math.floor(h * 4099) + slow * 7) % nW;
      var colorBase = -1;
      if (refl < 99) {
        var colh = hash2(col + Math.round(Math.sin(t * 1.6 + row * 0.55) * 0.8), 17);
        if (colh < 0.5 && w2 < 0.75) {
          gi = colh < 0.34 ? idxBar : idxBang;
          colorBase = 10 + clamp(Math.floor(2.6 + (noise(col * 0.6, row * 0.08) - 0.5) * 6 - refl * 0.12 + w1 * 0.6), 0, 5);
        }
      }
      if (up === 0 || d < 0.22) {
        level = 6.4 + Math.sin(t * 2.2 + u * 2.3 + v) * 1.9 + h;
        gi = a.index[FOAM_CH[(col + Math.floor(t * 1.6)) % FOAM_CH.length]];
        colorBase = -1;
      }
      var tw = Math.sin(t * 1.7 + h * 613);
      if (tw > 0.992 && d > 0.4) { level = 9; gi = a.index[h < 0.5 ? '+' : '*']; if (gi === undefined) gi = idxEq; colorBase = -1; }
      for (k = 0; k < near.length; k += 4) {
        var dx = u - near[k], dy = (v - near[k + 1]) * 2.3, dd = Math.sqrt(dx * dx + dy * dy), diff = near[k + 2] - dd;
        if (diff > -0.3 && diff < 0.3) { level += 4 * near[k + 3]; colorBase = -1; gi = idxEq; }
        else if (diff >= 0.3 && diff < 0.75) level -= 2.4 * near[k + 3];
      }
      var ci = colorBase >= 0 ? colorBase : clamp(Math.round(level), 0, 9);
      g.drawImage(a.c, gi * cw, ci * ch, cw, ch, px, py, cw, ch);
    }
    c.last = animT;
  }

  /* ------------------------------------------------------ movement */
  function cellAt(x, y) {
    var i = Math.floor(x * 2), j = Math.floor(y * 2);
    if (i < 0 || j < 0 || i >= G.ww || j >= G.wh) return 2;
    return G.walk[j * G.ww + i];
  }
  function blocked(x, y) { return cellAt(x - 0.24, y) === 2 || cellAt(x + 0.24, y) === 2 || cellAt(x, y - 0.2) === 2 || cellAt(x, y + 0.08) === 2; }
  function nearestFree(x, y) {
    var bi = clamp(Math.floor(x * 2), 0, G.ww - 1), bj = clamp(Math.floor(y * 2), 0, G.wh - 1);
    for (var rad = 0; rad < 40; rad++) {
      var best = -1, bs = 1e9;
      for (var j = -rad; j <= rad; j++) for (var i = -rad; i <= rad; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== rad) continue;
        var a = bi + i, b = bj + j;
        if (a < 0 || b < 0 || a >= G.ww || b >= G.wh || G.walk[b * G.ww + a] > 1) continue;
        var s = dist((a + 0.5) / 2, (b + 0.5) / 2, x, y) + (G.walk[b * G.ww + a] ? 0.6 : 0);
        if (s < bs) { bs = s; best = b * G.ww + a; }
      }
      if (best >= 0) return best;
    }
    return bj * G.ww + bi;
  }
  function center(k) { return { x: (k % G.ww + 0.5) / 2, y: (((k / G.ww) | 0) + 0.5) / 2 }; }
  function lineFree(a, b) {
    var n = Math.ceil(dist(a.x, a.y, b.x, b.y) * 5) + 1, wet = cellAt(a.x, a.y) === 1 || cellAt(b.x, b.y) === 1;
    for (var i = 0; i <= n; i++) {
      var x = lerp(a.x, b.x, i / n), y = lerp(a.y, b.y, i / n);
      if (blocked(x, y) || (!wet && cellAt(x, y) === 1)) return false;
    }
    return true;
  }
  function findPath(x, y) {
    var W = G.ww, n = G.walk.length, start = nearestFree(hero.x, hero.y), goal = nearestFree(x, y);
    var best = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), heap = [];
    var gx = goal % W, gy = (goal / W) | 0;
    function push(k, f) { var c = heap.length; heap.push([f, k]); while (c) { var p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; var t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; } }
    function pop() { var top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; var c = 0; for (;;) { var l = c * 2 + 1, m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if (m === c) break; var t = heap[m]; heap[m] = heap[c]; heap[c] = t; c = m; } } return top; }
    best[start] = 0; push(start, 0);
    var found = start === goal, closest = start, cd = 1e9;
    while (heap.length && !found) {
      var k = pop()[1];
      if (k === goal) { found = true; break; }
      var kx = k % W, ky = (k / W) | 0, hd = dist(kx, ky, gx, gy);
      if (hd < cd) { cd = hd; closest = k; }
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        var nx = kx + dx, ny = ky + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= G.wh) continue;
        var nk = ny * W + nx;
        if (G.walk[nk] > 1 || (dx && dy && (G.walk[ky * W + nx] > 1 || G.walk[ny * W + kx] > 1))) continue;
        var v = best[k] + (dx && dy ? 1.414 : 1) * (G.walk[nk] ? 1.8 : 1);
        if (v < best[nk]) { best[nk] = v; from[nk] = k; push(nk, v + dist(nx, ny, gx, gy)); }
      }
    }
    var end = found ? goal : closest, pts = [];
    for (var c = end; c >= 0 && c !== start; c = from[c]) pts.push(center(c));
    pts.reverse();
    var out = [], cur = { x: hero.x, y: hero.y };
    for (var i = 0; i < pts.length;) {
      var j = i;
      while (j + 1 < pts.length && j - i < 40 && lineFree(cur, pts[j + 1])) j++;
      out.push(pts[j]); cur = pts[j]; i = j + 1;
    }
    return out;
  }

  function startPath(x, y, user) {
    faceAfter = null;
    path = findPath(x, y);
    pathUser = user;
    stuck = { t: 0, x: hero.x, y: hero.y, n: 0 };
    if (!path.length) path = null;
  }

  /* put the horse on free ground next to the hero */
  function settleComp() {
    var tries = [[-2.2, 0.3], [2.2, 0.3], [-1.6, -1.4], [1.6, -1.4], [0, 1.8], [0, -1.8]];
    comp.x = hero.x; comp.y = hero.y - 0.1; comp.trail = []; comp.moving = false;
    for (var i = 0; i < tries.length; i++) {
      var x = hero.x + tries[i][0], y = hero.y + tries[i][1];
      if (blocked(x, y) || cellAt(x, y) !== 0 || G.markers.some(function (m) { return dist(x, y, m.x, m.y) < 1.8; })) continue;
      comp.x = x; comp.y = y; comp.dir = x < hero.x ? 'right' : 'left';
      return;
    }
  }
  /* it walks to a point a couple of tiles back along the hero's own trail */
  function followComp(dt) {
    if (!comp.on || !G) return;
    var t = comp.trail, last = t[t.length - 1];
    if (!last || dist(hero.x, hero.y, last.x, last.y) > 0.25) { t.push({ x: hero.x, y: hero.y }); if (t.length > 80) t.shift(); }
    var px = hero.x, py = hero.y, left = 2.4, goal = null;
    for (var i = t.length - 1; i >= 0; i--) {
      var d = dist(px, py, t[i].x, t[i].y);
      if (d >= left) { goal = { x: lerp(px, t[i].x, left / d), y: lerp(py, t[i].y, left / d) }; break; }
      left -= d; px = t[i].x; py = t[i].y;
    }
    comp.moving = false;
    if (!goal) return;
    var far = dist(comp.x, comp.y, goal.x, goal.y);
    if (far < 0.15) return;
    var step = Math.min(far, clamp(far * 3, 2.5, 9) * dt), dx = goal.x - comp.x;
    comp.x += dx / far * step; comp.y += (goal.y - comp.y) / far * step;
    comp.moving = true; comp.phase += step * 1.7;
    if (Math.abs(dx) > 0.15) comp.dir = dx < 0 ? 'left' : 'right';
  }
  function compSprite() {
    if (comp.moving) return sprite('horse_walk', comp.dir, Math.floor(comp.phase) % 4);
    return sprite('horse', comp.dir, !reduced && Math.sin(animT * 0.6) > 0.3 ? 1 : 0);
  }

  function move(dt) {
    var vx = 0, vy = 0, arrived = false;
    if (!paused) {
      if (keys.left) vx--; if (keys.right) vx++; if (keys.up) vy--; if (keys.down) vy++;
    }
    var speed = (hero.mounted ? 8.2 : 4.7) * (waterAt(hero.x, hero.y) > 0 && !onBridge(hero.x, hero.y) ? 0.62 : 1);
    var step = speed * dt;
    if (vx || vy) {
      path = null;
      var l = Math.sqrt(vx * vx + vy * vy);
      vx = vx / l * step; vy = vy / l * step;
    } else if (path) {
      var p = path[0], d = dist(hero.x, hero.y, p.x, p.y);
      if (d <= step) { vx = p.x - hero.x; vy = p.y - hero.y; path.shift(); if (!path.length) { path = null; arrived = true; } }
      else { vx = (p.x - hero.x) / d * step; vy = (p.y - hero.y) / d * step; }
    }
    var ox = hero.x, oy = hero.y;
    if (vx || vy) {
      var free = !blocked(hero.x, hero.y);
      if (!free || !blocked(hero.x + vx, hero.y + vy)) { hero.x += vx; hero.y += vy; }
      else if (vx && !blocked(hero.x + vx, hero.y)) hero.x += vx;
      else if (vy && !blocked(hero.x, hero.y + vy)) hero.y += vy;
      hero.x = clamp(hero.x, 0.7, G.w - 0.7); hero.y = clamp(hero.y, 1.3, G.h - 0.4);
      if (Math.abs(vx) > Math.abs(vy) * 0.8) hero.dir = vx < 0 ? 'left' : 'right';
      else hero.dir = vy < 0 ? 'up' : 'down';
    }
    if (arrived && faceAfter) { faceTo(faceAfter); faceAfter = null; }
    var moved = dist(ox, oy, hero.x, hero.y);
    hero.moving = moved > step * 0.2;
    if (hero.moving) hero.phase += moved * (hero.mounted ? 1.7 : 2.6);
    if (path) {
      stuck.t += dt;
      if (stuck.t > 0.7) {
        if (dist(stuck.x, stuck.y, hero.x, hero.y) < 0.2) {
          var end = path[path.length - 1];
          if (++stuck.n > 1) { hero.x = end.x; hero.y = end.y; path = null; }
          else path = findPath(end.x, end.y);
        }
        stuck.t = 0; stuck.x = hero.x; stuck.y = hero.y;
      }
    }
  }

  function findMarker(id) { if (!G) return null; for (var i = 0; i < G.markers.length; i++) if (G.markers[i].id === id) return G.markers[i]; return null; }
  function faceTo(m) { hero.dir = Math.abs(m.x - hero.x) > Math.abs(m.y - hero.y) ? (m.x < hero.x ? 'left' : 'right') : (m.y < hero.y ? 'up' : 'down'); }
  /* horse and rider are tall enough to hide whoever they stand in front of */
  function stepAside(m) {
    if (m.sprite === 'gate' || m.sprite === 'bridge' || m.sprite === 'boat' || !(hero.mounted || beside(m))) return;
    if (Math.abs(hero.x - m.x) >= (hero.mounted ? 1.8 : 1) || hero.y < m.y - 0.5) return;
    var k = approach(m);
    if (k < 0) return;
    var c = center(k);
    startPath(c.x, c.y, false);
    if (path) faceAfter = m;
  }
  function checkReach() {
    if (!target || target.done) return;
    var m = findMarker(target.id);
    /* an automatic walk is finished first, so the hero (and horse) end up beside the person */
    if (m && path && !pathUser && target.walking && (hero.mounted || beside(m))) return;
    if (!m || dist(hero.x, hero.y, m.x, m.y) <= reachRadius(m) || (m.sprite === 'bridge' && onBridge(hero.x, hero.y))) {
      target.done = true;
      path = null;
      var id = target.id;
      if (m) faceTo(m);
      if (reachFn) reachFn(id);
      if (m) stepAside(m);
    }
  }

  /* ------------------------------------------------------- effects */
  function ripple(x, y, r0, r1, life, a, rings) {
    if (ripples.length > 26) ripples.shift();
    ripples.push({ x: x, y: y, t: now, r0: r0, r1: r1, life: life, a: a, rings: rings || 3 });
  }
  function waterBelow(x, y, reach) {
    for (var k = 0.2; k <= reach; k += 0.3) if (waterAt(x, y + k) > 0.12) return y + k;
    return null;
  }
  function emit(dt) {
    var inWater = waterAt(hero.x, hero.y) > 0 && !onBridge(hero.x, hero.y);
    clock.ripple -= dt; clock.idle -= dt; clock.splash -= dt;
    if (inWater) {
      if (clock.ripple <= 0) {
        ripple(hero.x, hero.y, 0.35, hero.moving ? (hero.mounted ? 3 : 2.1) : 2.6, hero.moving ? 1.5 : 2.4, hero.moving ? 0.75 : 0.55, hero.moving ? 2 : 3);
        clock.ripple = hero.moving ? (hero.mounted ? 0.17 : 0.3) : 1.5;
      }
      if (hero.moving) for (var i = 0; i < 2; i++) parts.push({ type: 'drop', x: hero.x + (Math.random() - 0.5) * (hero.mounted ? 1.4 : 0.7), y: hero.y, z: 0.1, vx: (Math.random() - 0.5) * 1.6, vz: 1.5 + Math.random() * 2, life: 0.55, age: 0 });
    } else {
      var wy = waterBelow(hero.x, hero.y, 2.6);
      if (wy !== null && clock.idle <= 0 && !reduced) {
        ripple(hero.x, wy + 0.7, 0.4, 4.4, 3.6, 0.6, 3);
        clock.idle = hero.moving ? 0.9 : 1.7;
      }
      if (hero.moving && hero.mounted && pathAt(hero.x, hero.y) < 1 && Math.random() < dt * 14) parts.push({ type: 'dust', x: hero.x + (Math.random() - 0.5), y: hero.y, z: 0, vx: (Math.random() - 0.5) * 0.6, vz: 0.5, life: 0.7, age: 0 });
    }
    if (reduced) return;
    if (clock.splash <= 0) {
      clock.splash = 0.35 + Math.random() * 0.5;
      for (var t = 0; t < 14; t++) {
        var x = (cam.x + Math.random() * vw) / T, y = (cam.y + Math.random() * vh) / T;
        if (x < 0 || y < 0 || x > G.w || y > G.h || waterAt(x, y) < 0.7) continue;
        ripple(x, y, 0.05, 0.6 + Math.random() * 1.1, 1.8, 0.42, 2);
        break;
      }
    }
  }

  function seedParticles() {
    parts = []; birds = [];
    if (reduced) return;
    var m = G.mood, t = G.terrain;
    function many(type, n, extra) {
      for (var i = 0; i < n; i++) {
        var p = { type: type, x: Math.random() * G.w, y: Math.random() * G.h, fx: Math.random(), fy: Math.random(), s: Math.random(), age: 0, life: 1e9 };
        parts.push(p);
      }
    }
    if (m === 'day') { many('pollen', 46); if (t !== 'ruins') many('butterfly', 5); }
    if (m === 'dusk') { many('pollen', 22); many('fly', 28); }
    if (m === 'night') many('fly', 52);
    if (t === 'forest') many('leaf', 18);
    if (t === 'village' || t === 'meadow') many('petal', 8);
    if (t === 'ruins' || t === 'river' || (m !== 'day' && t === 'forest')) many('mist', 9);
    many('dragon', 3);
  }

  /* ambient particles live in view space so they are always around the player */
  function drawParticles(dt) {
    var i, p, px, py, t = animT;
    for (i = parts.length - 1; i >= 0; i--) {
      p = parts[i];
      if (p.type === 'drop' || p.type === 'dust' || p.type === 'spark' || p.type === 'smoke') {
        p.age += dt;
        if (p.age > p.life) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt; p.z += p.vz * dt;
        if (p.type === 'drop') p.vz -= 9 * dt;
        px = p.x * T - cam.x; py = (p.y - p.z) * T - cam.y;
        var k = 1 - p.age / p.life;
        if (p.type === 'drop') { ctx.fillStyle = 'rgba(220,245,250,' + (0.9 * k) + ')'; ctx.fillRect(px | 0, py | 0, V, V * 2); }
        else if (p.type === 'dust') { ctx.fillStyle = 'rgba(190,170,120,' + (0.45 * k) + ')'; var s = V * (2 + (1 - k) * 3); ctx.fillRect(px - s / 2 | 0, py - s / 2 | 0, s, s); }
        else if (p.type === 'spark') { ctx.fillStyle = 'rgba(255,' + (140 + k * 100 | 0) + ',60,' + k + ')'; ctx.fillRect(px | 0, py | 0, V, V); }
        else { ctx.fillStyle = 'rgba(170,182,180,' + (0.22 * k) + ')'; var r = T * (0.14 + (1 - k) * 0.4); ctx.beginPath(); ctx.arc(px + Math.sin(p.age * 3) * T * 0.15, py, r, 0, 7); ctx.fill(); }
        continue;
      }
      var W = vw + T * 6, H = vh + T * 6;
      var driftX = 0, driftY = 0;
      if (p.type === 'pollen') { driftX = t * (14 + p.s * 20) * dpr; driftY = Math.sin(t * 0.7 + p.s * 9) * T; }
      else if (p.type === 'fly') { driftX = Math.sin(t * (0.35 + p.s * 0.3) + p.s * 40) * T * 2.4; driftY = Math.cos(t * (0.5 + p.s * 0.2) + p.fx * 20) * T * 1.5; }
      else if (p.type === 'leaf' || p.type === 'petal') { driftX = t * (20 + p.s * 24) * dpr + Math.sin(t * 2 + p.s * 30) * T * 0.7; driftY = t * (22 + p.s * 18) * dpr; }
      else if (p.type === 'butterfly' || p.type === 'dragon') { var sp = p.type === 'dragon' ? 1.1 : 0.45; driftX = Math.sin(t * sp + p.s * 50) * T * 6 + Math.sin(t * sp * 2.7 + p.fy * 9) * T * 2; driftY = Math.cos(t * sp * 0.8 + p.fx * 40) * T * 4 + Math.sin(t * sp * 3.1) * T; }
      else if (p.type === 'mist') { driftX = t * (7 + p.s * 9) * dpr; }
      /* anchored to the world, wrapped to stay near the camera */
      px = ((p.fx * W + driftX - cam.x) % W + W) % W - T * 3;
      py = ((p.fy * H + driftY - cam.y) % H + H) % H - T * 3;
      if (p.type === 'pollen') { ctx.fillStyle = 'rgba(240,250,200,' + (0.3 + 0.4 * Math.abs(Math.sin(t * 1.4 + p.s * 20))) + ')'; var q = p.s > 0.8 ? V * 2 : V; ctx.fillRect(px | 0, py | 0, q, q); }
      else if (p.type === 'fly') {
        var glow = 0.5 + 0.5 * Math.sin(t * (1.5 + p.s * 2) + p.s * 70);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = glow * 0.75; var gs = T * 1.1; ctx.drawImage(glowSprite('#c8ff6a'), px - gs / 2, py - gs / 2, gs, gs);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(245,255,190,' + (0.35 + glow * 0.65) + ')'; ctx.fillRect(px - V / 2 | 0, py - V / 2 | 0, V, V);
      } else if (p.type === 'leaf' || p.type === 'petal') {
        ctx.fillStyle = Art.grade(p.type === 'petal' ? '#f1e4e2' : p.s < 0.5 ? '#a9c254' : '#c2a043', G.mood);
        var flip = Math.sin(t * 5 + p.s * 90) > 0;
        ctx.fillRect(px | 0, py | 0, V * (flip ? 2 : 1), V * (flip ? 1 : 2));
        ctx.fillRect(px + (flip ? V : -V) | 0, py + V | 0, V, V);
      } else if (p.type === 'butterfly') {
        var open = Math.sin(t * 14 + p.s * 30) > 0 ? 2 : 1;
        ctx.fillStyle = Art.grade(['#f6d353', '#f4f2e6', '#8fd4ff', '#ff9c6a'][i % 4], G.mood, 0.5);
        ctx.fillRect(px - V * open - V / 2 | 0, py - V | 0, V * open, V * 2); ctx.fillRect(px + V / 2 | 0, py - V | 0, V * open, V * 2);
        ctx.fillStyle = '#10160e'; ctx.fillRect(px - V / 2 | 0, py - V | 0, V, V * 2);
      } else if (p.type === 'dragon') {
        var wx = (px + cam.x) / T, wy = (py + cam.y) / T;
        if (wx < 0 || wy < 0 || wx > G.w || wy > G.h || waterAt(wx, wy) < -0.8) continue;
        var buzz = Math.sin(t * 40 + p.s * 9) > 0;
        ctx.fillStyle = 'rgba(220,250,255,0.65)'; ctx.fillRect(px - V * 2 | 0, py - V * (buzz ? 2 : 1) | 0, V * 4, V);
        ctx.fillStyle = '#55e0d0'; ctx.fillRect(px - V * 2 | 0, py | 0, V * 5, V); ctx.fillStyle = '#1b6f86'; ctx.fillRect(px + V * 3 | 0, py | 0, V * 2, V);
      } else if (p.type === 'mist') {
        ctx.globalAlpha = G.mood === 'day' ? 0.07 : 0.12;
        var mw = T * (9 + p.s * 8);
        ctx.drawImage(glowSprite('#bfe0e4'), px - mw / 2, py - mw * 0.18, mw, mw * 0.36);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawBirds(dt) {
    if (reduced) return;
    clock.bird -= dt;
    if (clock.bird <= 0) {
      clock.bird = 11 + Math.random() * 14;
      if (G.mood !== 'night') {
        var y = Math.random() * vh * 0.7, dir = Math.random() < 0.5 ? 1 : -1;
        for (var i = 0; i < 3 + (Math.random() * 3 | 0); i++) birds.push({ x: (dir > 0 ? -60 : vw + 60) - dir * i * T * 0.8, y: y + (i % 2 ? 1 : -1) * i * T * 0.35, d: dir, p: Math.random() * 6 });
      }
    }
    for (var k = birds.length - 1; k >= 0; k--) {
      var b = birds[k];
      b.x += b.d * dt * 190 * dpr; b.y -= dt * 16 * dpr;
      if (b.x < -vw * 0.3 || b.x > vw * 1.3) { birds.splice(k, 1); continue; }
      var flap = Math.sin(animT * 9 + b.p) > 0 ? -1 : 1, u = V;
      ctx.fillStyle = 'rgba(4,12,10,0.22)';
      ctx.fillRect(b.x + T * 0.8 | 0, b.y + T * 2.4 | 0, u * 4, u);
      ctx.fillStyle = '#10181a';
      ctx.fillRect(b.x - u * 3 | 0, b.y + flap * u * 2 | 0, u * 2, u); ctx.fillRect(b.x - u | 0, b.y + flap * u | 0, u * 2, u);
      ctx.fillRect(b.x + u | 0, b.y + flap * u * 2 | 0, u * 2, u); ctx.fillRect(b.x - u | 0, b.y + flap * u + u | 0, u * 3, u);
    }
  }

  function glowSprite(color) {
    var c = R.glow[color];
    if (c) return c;
    c = Art.canvas(128, 128);
    var x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, color); g.addColorStop(0.35, color + '66'); g.addColorStop(1, color + '00');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return (R.glow[color] = c);
  }
  function glow(x, y, rad, color, a) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a;
    ctx.drawImage(glowSprite(color), x - rad, y - rad, rad * 2, rad * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function vignette() {
    if (R.vignette) return R.vignette;
    var c = Art.canvas(vw / 4, vh / 4), x = c.getContext('2d'), w = c.width, h = c.height;
    var tint = G.mood === 'night' ? '2,6,20' : G.mood === 'dusk' ? '26,8,24' : '2,12,8';
    x.save(); x.translate(w / 2, h / 2); x.scale(w / 2, h / 2);
    var g = x.createRadialGradient(0, 0.05, 0.45, 0, 0, 1.42);
    g.addColorStop(0, 'rgba(' + tint + ',0)'); g.addColorStop(0.6, 'rgba(' + tint + ',0.4)'); g.addColorStop(1, 'rgba(' + tint + ',0.85)');
    x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
    var top = x.createLinearGradient(0, 0, 0, h);
    top.addColorStop(0, G.mood === 'dusk' ? 'rgba(120,50,60,0.38)' : 'rgba(' + tint + ',0.6)');
    top.addColorStop(0.3, 'rgba(' + tint + ',0)'); top.addColorStop(0.78, 'rgba(' + tint + ',0)'); top.addColorStop(1, 'rgba(' + tint + ',0.42)');
    x.fillStyle = top; x.fillRect(0, 0, w, h);
    return (R.vignette = c);
  }

  /* -------------------------------------------------------- render */
  /* distance from someone's feet to the water in front of them */
  function bankGap(x, y) {
    if (waterAt(x, y) > 0) return 0;
    for (var k = 0.15; k <= 1.7; k += 0.15) if (waterAt(x, y + k) > 0) return Math.max(0, k - 0.3);
    return 0;
  }

  function reflectSprite(c, sw, sh, ax, ay, x, base, alpha, strip, amp) {
    var n = Math.floor(ay / strip), t = animT;
    for (var i = 0; i < n; i++) {
      var sy = ay - (i + 1) * strip;
      var dx = Math.sin(i * 0.9 + t * 2.7 + x * 0.013) * amp * (0.25 + i * 0.1) + Math.sin(i * 2.3 - t * 4) * amp * 0.2;
      if (i % 8 === 6) continue;
      ctx.globalAlpha = alpha * (1 - i / (n * 1.7));
      var yy = base + i * strip;
      if (yy > vh) break;
      ctx.drawImage(c, 0, sy, sw, strip, Math.round(x - ax + dx), yy, sw, strip);
    }
    ctx.globalAlpha = 1;
  }

  function heroSprite() {
    var f = hero.moving ? Math.floor(hero.phase) % 4 : -1;
    return hero.mounted ? sprite('hero_mounted', hero.dir, f) : sprite('hero', hero.dir, f);
  }
  function markerSprite(m, i) {
    var f = -1, dir = 'down';
    if (m.sprite === 'campfire') f = Math.floor(animT * 8 + i) % 4;
    else if (m.sprite === 'shrine') f = Math.floor(animT * 2) % 2;
    else if (m.sprite === 'horse') { f = Math.sin(animT * 0.6 + i) > 0.2 ? 1 : 0; dir = 'down'; }
    else if (Art.isPerson(m.sprite) && m.sprite !== 'hero') {
      var dx = hero.x - m.x, dy = hero.y - m.y;
      if (Math.abs(dx) < 5 && Math.abs(dy) < 4) dir = Math.abs(dx) > Math.abs(dy) * 1.2 ? (dx < 0 ? 'left' : 'right') : dy < -0.8 ? 'up' : 'down';
    }
    return sprite(m.sprite === 'bridge' ? 'rail' : m.sprite, dir, f);
  }
  function markerHeight(m) { var s = Art.get(m.sprite === 'bridge' ? 'rail' : m.sprite, 'down', 0, G.mood); return (s.ay + 1) * U / T; }

  var visible = [], occluded = false;
  function render(dt) {
    var i, c, p, s, x, y, S = chunkSize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = WATER[G.mood].bg[5];
    ctx.fillRect(0, 0, vw, vh);
    var camx = Math.round(cam.x), camy = Math.round(cam.y);
    var i0 = Math.max(0, Math.floor(camx / S.w)), i1 = Math.floor(Math.min(camx + vw - 1, G.w * T - 1) / S.w);
    var j0 = Math.max(0, Math.floor(camy / S.h)), j1 = Math.floor(Math.min(camy + vh - 1, G.h * T - 1) / S.h);
    visible.length = 0;
    var built = 0;
    for (var j = j0; j <= j1; j++) for (i = i0; i <= i1; i++) visible.push(getChunk(i, j));
    /* prebuild one neighbour per frame so walking never hitches */
    for (j = j0 - 1; j <= j1 + 1 && !built; j++) for (i = i0 - 1; i <= i1 + 1 && !built; i++) {
      if (i < 0 || j < 0 || i * S.w >= G.w * T || j * S.h >= G.h * T || R.chunks.has(i + j * 1000)) continue;
      getChunk(i, j); built++;
    }
    var cap = visible.length + 16;
    if (R.chunks.size > cap) {
      R.chunks.forEach(function (v, k) { if (R.chunks.size > cap && now - v.used > 2) R.chunks.delete(k); });
    }

    /* 1. water */
    var wet = visible.filter(function (c) { return c.bg; });
    var due = wet.filter(function (c) { return c.last < -1 || (!reduced && animT - c.last > 0.085); }).sort(function (a, b) { return a.last - b.last; });
    var budget = Math.max(2, Math.ceil(wet.length / 4));
    for (i = 0; i < due.length; i++) if (due[i].last < -1 || i < budget) updateWater(due[i]);
    for (i = 0; i < wet.length; i++) {
      c = wet[i];
      ctx.drawImage(c.bg, c.x - camx, c.y - camy);
      ctx.drawImage(c.glyph, c.x - camx, c.y - camy);
    }
    var hs = heroSprite();
    if (wet.length) {
      drawSky(camx, camy);
      drawReflections(camx, camy, hs);
      drawRipples(camx, camy);
      for (i = 0; i < G.lilies.length; i++) {
        var l = G.lilies[i];
        x = l.x * T - camx; y = l.y * T - camy;
        if (x < -T * 2 || y < -T * 2 || x > vw + T * 2 || y > vh + T * 2) continue;
        s = misc('lily' + l.v, function () { return Art.lilypad(l.v, G.mood, Math.max(2, Math.round(T / 14))); });
        var bx = Math.round(Math.sin(animT * 0.7 + l.phase) * V), by = Math.round(Math.sin(animT * 1.3 + l.phase * 2) * V * 0.8);
        ctx.fillStyle = 'rgba(2,12,18,0.4)';
        ctx.fillRect(x - s.ax * 0.6 + bx, y + V * 2 + by, s.w * 0.6, V * 2);
        ctx.drawImage(s.c, Math.round(x - s.ax) + bx, Math.round(y - s.ay) + by);
      }
    }

    /* 2. land, with holes for water */
    for (i = 0; i < visible.length; i++) { c = visible[i]; ctx.drawImage(c.land, c.x - camx, c.y - camy); }

    drawGroundMarks(camx, camy);
    drawStanding(camx, camy, hs);
    drawCloudShadows(camx, camy);
    drawLights(camx, camy);
    drawParticles(dt);
    drawBirds(dt);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(vignette(), 0, 0, vw, vh);
    ctx.imageSmoothingEnabled = false;
    drawOverlay(camx, camy);
    if (fade > 0) drawTransition();
  }

  /* moon or low sun broken on the surface, plus drifting fish */
  function drawSky(camx, camy) {
    var t = animT;
    var mx = vw * 0.7 - camx * 0.06 % (vw * 0.3), my = vh * 0.76 - camy * 0.05 % (vh * 0.2);
    if (G.mood !== 'day') {
      var col = G.mood === 'night' ? '#d8ecff' : '#ffc478';
      glow(mx, my, T * 4, col, 0.22);
      ctx.globalCompositeOperation = 'lighter';
      for (var k = 0; k < 14; k++) {
        var w = T * (1.9 - Math.abs(k - 7) * 0.22) * (0.8 + 0.3 * Math.sin(t * 3 + k * 1.7));
        ctx.fillStyle = G.mood === 'night' ? 'rgba(170,210,255,0.2)' : 'rgba(255,190,110,0.2)';
        ctx.fillRect(Math.round(mx - w / 2 + Math.sin(t * 2 + k) * V * 2), Math.round(my - 7 * V * 3 + k * V * 3), Math.round(w), V);
      }
      ctx.globalCompositeOperation = 'source-over';
    } else {
      glow(mx, my - vh * 0.1, T * 7, '#9fd8d0', 0.07);
    }
    for (var i = 0; i < 9; i++) {
      var fx = G.spawn.x + Math.sin(t * (0.13 + i * 0.011) + i * 2.4) * (3 + i), fy = G.spawn.y + 6 + Math.cos(t * (0.17 + i * 0.007) + i) * (1.5 + i * 0.6);
      var x = fx * T - camx, y = fy * T - camy;
      if (x < -T || y < -T || x > vw + T || y > vh + T || fx < 0 || fy < 0 || fx > G.w || fy > G.h || waterAt(fx, fy) < 0.9) continue;
      var dir = Math.cos(t * (0.13 + i * 0.011) + i * 2.4) > 0 ? 1 : -1;
      ctx.fillStyle = 'rgba(3,14,22,0.42)';
      ctx.beginPath(); ctx.ellipse(x, y, T * 0.36, T * 0.11, 0, 0, 7); ctx.fill();
      var tail = Math.sin(t * 8 + i) * T * 0.08;
      ctx.beginPath(); ctx.moveTo(x - dir * T * 0.3, y); ctx.lineTo(x - dir * T * 0.62, y - T * 0.14 + tail); ctx.lineTo(x - dir * T * 0.62, y + T * 0.14 + tail); ctx.fill();
    }
  }

  function drawReflections(camx, camy, hs) {
    var i, p, x, y, s, strip = Math.max(2, U);
    var left = camx / T - 4, right = (camx + vw) / T + 4, top = camy / T - 7, bot = (camy + vh) / T + 1;
    for (i = 0; i < G.props.length; i++) {
      p = G.props[i];
      if (p.y < top || p.y > bot || p.x < left || p.x > right) continue;
      if (p.type === 'tuft' || p.type === 'reeds') continue;
      if (p.wet === undefined) p.wet = waterBelow(p.x, p.y, p.type === 'tree' ? 5 : 2.2) !== null;
      if (!p.wet) continue;
      x = Math.round(p.x * T - camx); y = Math.round(p.y * T - camy);
      s = p.type === 'tree' ? treeSprite(p.kind, p.v) : propSprite(p);
      reflectSprite(s.c, s.w, s.h, s.ax, Math.floor(s.ay), x, y, p.type === 'tree' ? 0.42 : 0.5, p.type === 'tree' ? strip * 2 : strip, U * 0.8);
    }
    for (i = 0; i < G.markers.length; i++) {
      var m = G.markers[i];
      if (m.x < left || m.x > right || m.y < top || m.y > bot) continue;
      if (m.wet === undefined) m.wet = waterBelow(m.x, m.y, 3) !== null;
      if (!m.wet || m.sprite === 'bridge') continue;
      s = markerSprite(m, i);
      reflectSprite(s.c, s.w, s.h, s.ax, s.ay, Math.round(m.x * T - camx), Math.round(m.y * T - camy) + (m.sprite === 'boat' ? U * 3 : 0), 0.55, strip, U);
    }
    G.bridges.forEach(function (b) {
      ctx.fillStyle = 'rgba(3,12,14,0.5)';
      var x0 = (b.x - b.hw) * T - camx, y0 = (b.y + b.hh) * T - camy, wide = b.hw * 2 * T;
      if (G.bridgeState === 'broken') { ctx.fillRect(x0, y0, wide * 0.33, T * 0.7); ctx.fillRect(x0 + wide * 0.67, y0, wide * 0.33, T * 0.7); }
      else ctx.fillRect(x0, y0, wide, T * 0.7);
    });
    if (comp.on && !onBridge(comp.x, comp.y) && waterBelow(comp.x, comp.y, 2.6) !== null) {
      s = compSprite();
      reflectSprite(s.c, s.w, s.h, s.ax, s.ay, Math.round(comp.x * T - camx), Math.round((comp.y + bankGap(comp.x, comp.y)) * T - camy), 0.7, strip, U);
    }
    if (!onBridge(hero.x, hero.y)) {
      x = Math.round(hero.x * T - camx); y = Math.round((hero.y + bankGap(hero.x, hero.y)) * T - camy);
      /* a dark twin first, so the mirror image holds against bright ripples */
      ctx.fillStyle = 'rgba(2,12,20,0.3)';
      ctx.beginPath(); ctx.ellipse(x, y + T * 0.95, T * (hero.mounted ? 1.5 : 0.75), T * 1.15, 0, 0, 7); ctx.fill();
      reflectSprite(hs.c, hs.w, hs.h, hs.ax, hs.ay, x, y, waterAt(hero.x, hero.y) > 0 ? 0.7 : 0.94, strip, U * 1.1);
    }
  }

  function drawRipples(camx, camy) {
    for (var i = ripples.length - 1; i >= 0; i--) {
      var r = ripples[i], age = (now - r.t) / r.life;
      if (age >= 1) { ripples.splice(i, 1); continue; }
      var x = r.x * T - camx, y = r.y * T - camy, base = r.r0 + age * r.r1;
      if (x < -base * T || x > vw + base * T || y < -base * T || y > vh + base * T) continue;
      var gap = 0.34 + r.r1 * 0.09;
      for (var k = 0; k < r.rings; k++) {
        var rad = base - k * gap;
        if (rad <= 0.08) continue;
        var a = Math.min(1, r.a * 1.25) * (1 - age * age) * (1 - k * 0.24) * Math.min(1, age * 8);
        var rx = rad * T, ry = rx * 0.4, lw = Math.max(1.5, T * (0.17 - k * 0.032) * (1 - age * 0.4) * Math.min(1, r.r1 / 2));
        ctx.lineWidth = lw * 1.5;
        ctx.strokeStyle = 'rgba(4,18,28,' + (a * 0.55).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(x, y - lw, rx * 0.95, ry * 0.93, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = lw;
        ctx.strokeStyle = 'rgba(232,250,244,' + (a * 0.9).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0.04, Math.PI - 0.04); ctx.stroke();
        ctx.strokeStyle = 'rgba(190,226,230,' + (a * 0.45).toFixed(3) + ')';
        ctx.lineWidth = lw * 0.7;
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, Math.PI + 0.1, Math.PI * 2 - 0.1); ctx.stroke();
      }
    }
  }

  function drawGroundMarks(camx, camy) {
    G.bridges.forEach(function (b) {
      var deck = sprite('bridge', 'down', 0);
      var k = b.hw * 2 * T / deck.w, hh = b.hh * 2 * T + T * 0.3;
      span(deck.c, deck.w, deck.h, (b.x - b.hw) * T - camx, (b.y - b.hh) * T - camy - T * 0.15, deck.w * k, hh);
      if (G.bridgeState !== 'broken') return;
      /* loose planks turning in the gap, and the snapped ropes trailing into the water */
      for (var i = 0; i < 4; i++) {
        var px = (b.x - 0.9 + i * 0.6) * T - camx + Math.sin(animT * 0.8 + i * 2) * T * 0.2;
        var py = (b.y - 0.5 + (i % 3) * 0.6) * T - camy + Math.sin(animT * 1.4 + i) * U * 2;
        ctx.save(); ctx.translate(px, py); ctx.rotate(Math.sin(animT * 0.5 + i * 1.7) * 0.5 + i);
        ctx.fillStyle = '#2b180c'; ctx.fillRect(-T * 0.42, -U * 2.5, T * 0.84, U * 5);
        ctx.fillStyle = '#9c6c3a'; ctx.fillRect(-T * 0.38, -U * 1.5, T * 0.76, U * 3);
        ctx.restore();
      }
      ctx.strokeStyle = '#c9ad74'; ctx.lineWidth = U;
      [-1, 1].forEach(function (side) {
        var ex = (b.x + side * b.hw * 0.34) * T - camx;
        [-b.hh, b.hh * 0.6].forEach(function (off) {
          var ey = (b.y + off) * T - camy;
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.quadraticCurveTo(ex - side * T * 0.5, ey + T * 0.3, ex - side * T * 0.6, ey + T * 0.9); ctx.stroke();
        });
      });
    });
    if (clickFx) {
      var age = (now - clickFx.t) / 0.6;
      if (age > 1) clickFx = null;
      else {
        ctx.strokeStyle = 'rgba(240,250,210,' + (1 - age) + ')'; ctx.lineWidth = Math.max(1, V);
        ctx.beginPath(); ctx.ellipse(clickFx.x * T - camx, clickFx.y * T - camy, T * (0.2 + age * 0.55), T * (0.1 + age * 0.28), 0, 0, 7); ctx.stroke();
      }
    }
    if (target && !target.done) {
      var m = findMarker(target.id);
      if (!m) return;
      var x = m.x * T - camx, y = m.y * T - camy - (m.sprite === 'bridge' ? 0 : T * 0.1);
      var sm = Art.get(m.sprite === 'bridge' ? 'rail' : m.sprite, 'down', 0, G.mood);
      var rad = Math.max(1.5, sm.w * U / T * 0.5 + 0.35) * T;
      glow(x, y, rad * 1.8, '#ffd66a', 0.22 + 0.08 * Math.sin(animT * 3));
      var a = R.landAtlas, n = Math.round(rad / T * 12), col = R.idx.crop + 3;
      for (var i = 0; i < n; i++) {
        var th = i / n * Math.PI * 2 + animT * 0.8;
        var gx = x + Math.cos(th) * rad, gy = y + Math.sin(th) * rad * 0.48;
        var gl = a.index[i % 3 === 0 ? '*' : '=']; if (gl === undefined) gl = 0;
        ctx.drawImage(a.c, gl * cw, col * ch, cw, ch, Math.round(gx - cw / 2), Math.round(gy - ch / 2), cw, ch);
      }
    }
  }

  function drawStanding(camx, camy, hs) {
    var i, p, x, y, s;
    occluded = false;
    var left = camx / T - 3.5, right = (camx + vw) / T + 3.5, top = camy / T - 1, bot = (camy + vh) / T + 7;
    var dyn = [];
    for (i = 0; i < G.markers.length; i++) {
      var m = G.markers[i];
      if (m.sprite === 'bridge') { dyn.push({ y: m.y - 1.25, rail: m }); dyn.push({ y: m.y + 0.95, rail: m }); }
      else dyn.push({ y: m.y, m: m, i: i });
    }
    dyn.push({ y: hero.y + (onBridge(hero.x, hero.y) ? 0 : 0.01), hero: true });
    if (comp.on) dyn.push({ y: comp.y, comp: true });
    G.bridges.forEach(function (b) {
      if (G.bridgeState === 'closed') { dyn.push({ y: b.y + 0.6, bar: b.x - 1.5 }); dyn.push({ y: b.y + 0.6, bar: b.x + 1.5 }); }
    });
    dyn.sort(function (a, b) { return a.y - b.y; });
    var d = 0, list = G.props, lo = 0, hiN = list.length;
    while (lo < hiN) { var mid = (lo + hiN) >> 1; if (list[mid].y < top) lo = mid + 1; else hiN = mid; }
    for (i = lo; ; i++) {
      p = i < list.length && list[i].y <= bot ? list[i] : null;
      while (d < dyn.length && (!p || dyn[d].y <= p.y)) drawDynamic(dyn[d++], camx, camy, hs);
      if (!p) break;
      if (p.x < left || p.x > right) continue;
      x = Math.round(p.x * T - camx); y = Math.round(p.y * T - camy);
      if (p.type === 'tuft' || p.type === 'reeds') {
        if (y < -T * 2 || y > vh + T * 3) continue;
        var sway = 0;
        if (!reduced) {
          sway = clamp(Math.round(Math.sin(animT * 1.9 - p.x * 0.5 - p.y * 0.21 + p.phase * 0.35) * 0.95 + Math.sin(animT * 0.63 - p.x * 0.13) * 0.9), -2, 2);
          var dx = p.x - hero.x, dy = p.y - hero.y;
          if (dx * dx + dy * dy * 2 < (hero.mounted ? 1.7 : 0.8)) sway = dx > 0 ? 2 : -2;
        }
        s = p.type === 'tuft' ? tuftSprite(p.v, sway) : reedSprite(p.v, sway);
        ctx.drawImage(s.c, x - s.ax, y - s.ay);
        continue;
      }
      if (p.type === 'tree') {
        s = treeSprite(p.kind, p.v);
        var tx = x - s.ax, ty = y - s.ay;
        if (tx > vw || tx + s.w < 0 || ty > vh || ty + s.h < 0) continue;
        var behind = hidesBehind(p, s, hero.x, hero.y);
        if (behind) occluded = true;
        for (var k = 0; !behind && k < G.markers.length; k++) behind = hidesBehind(p, s, G.markers[k].x, G.markers[k].y);
        if (behind) ctx.globalAlpha = 0.42;
        var canopy = Math.round(s.h * 0.56), shift = reduced ? 0 : Math.round(Math.sin(animT * 0.9 + p.phase) * V * 0.8);
        ctx.drawImage(s.c, 0, 0, s.w, canopy, tx + shift, ty, s.w, canopy);
        ctx.drawImage(s.c, 0, canopy, s.w, s.h - canopy, tx, ty + canopy, s.w, s.h - canopy);
        ctx.globalAlpha = 1;
        continue;
      }
      s = propSprite(p);
      var a = p.type === 'house' && hero.y < p.y - 2.4 && Math.abs(hero.x - p.x) < 3 && hero.y > p.y - 6;
      if (a) { ctx.globalAlpha = 0.5; occluded = true; }
      ctx.drawImage(s.c, Math.round(x - s.ax), Math.round(y - s.ay));
      ctx.globalAlpha = 1;
      if (p.type === 'house' && !reduced && Math.random() < 0.035) parts.push({ type: 'smoke', x: p.x + 1.35, y: p.y, z: 4.8, vx: 0.35, vz: 0.6, life: 3, age: 0 });
    }
    if (occluded) {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(hs.c, Math.round(hero.x * T - camx - hs.ax), Math.round(hero.y * T - camy - hs.ay));
      ctx.globalAlpha = 1;
    }
  }
  function hidesBehind(p, s, x, y) {
    return y < p.y - 0.1 && y > p.y - (s.ay - s.top) / T + 0.3 && Math.abs(x - p.x) < s.half / T - 0.2;
  }

  function shadow(x, y, rx, a) {
    ctx.fillStyle = 'rgba(2,10,8,' + a + ')';
    ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.34, 0, 0, 7); ctx.fill();
  }

  /* a sprite stretched across the bridge; a broken one is missing its middle */
  function span(c, sw, sh, dx, dy, dw, dh) {
    var parts = G.bridgeState === 'broken' ? [[0, 0.33], [0.67, 1]] : [[0, 1]];
    parts.forEach(function (q) {
      ctx.drawImage(c, Math.floor(sw * q[0]), 0, Math.floor(sw * (q[1] - q[0])), sh, Math.round(dx + dw * q[0]), Math.round(dy), Math.round(dw * (q[1] - q[0])), Math.round(dh));
    });
  }
  /* two posts and crossed ropes with a red rag: nobody crosses here */
  function barrier(x, y, camx, camy) {
    var b = G.bridges[0], px = Math.round(x * T - camx), top = Math.round((b.y - b.hh) * T - camy), bot = Math.round((b.y + b.hh) * T - camy);
    ctx.lineCap = 'round';
    [[U * 3, '#1c1009'], [U * 1.4, '#d9c38c']].forEach(function (pen) {
      ctx.lineWidth = pen[0]; ctx.strokeStyle = pen[1];
      ctx.beginPath();
      ctx.moveTo(px - T * 0.28, top); ctx.lineTo(px + T * 0.28, bot);
      ctx.moveTo(px + T * 0.28, top); ctx.lineTo(px - T * 0.28, bot);
      ctx.stroke();
    });
    ctx.fillStyle = '#1c1009';
    ctx.fillRect(px - U * 3, top - T * 0.45, U * 6, T * 0.7);
    ctx.fillRect(px - U * 3, bot - T * 0.6, U * 6, T * 0.7);
    ctx.fillStyle = '#d2432f';
    ctx.fillRect(px - U * 3, Math.round((top + bot) / 2) - U * 2, U * 6 + Math.round(Math.sin(animT * 3 + x)) * U, U * 4);
  }

  function drawDynamic(e, camx, camy, hs) {
    var x, y, s, m;
    if (e.rail) {
      s = sprite('rail', 'down', 0);
      var br = G.bridges[0], k = br ? br.hw * 2 * T / s.w : 1;
      span(s.c, s.w, s.h, e.rail.x * T - camx - s.w * k / 2, e.y * T - camy - s.ay, s.w * k, s.h);
      return;
    }
    if (e.bar !== undefined) { barrier(e.bar, e.y, camx, camy); return; }
    if (e.comp) {
      s = compSprite();
      x = Math.round(comp.x * T - camx); y = Math.round(comp.y * T - camy);
      if (waterAt(comp.x, comp.y) > 0 && !onBridge(comp.x, comp.y)) {
        var legs = s.ay - 5 * U;
        ctx.drawImage(s.c, 0, 0, s.w, legs, Math.round(x - s.ax), y - legs, s.w, legs);
        ctx.fillStyle = 'rgba(232,250,246,0.7)';
        ctx.fillRect(Math.round(x - T * 0.8), y - U, Math.round(T * 1.6), U);
      } else {
        shadow(x, y, T * 1.25, 0.42);
        ctx.drawImage(s.c, Math.round(x - s.ax), Math.round(y - s.ay));
      }
      return;
    }
    if (e.hero) {
      x = Math.round(hero.x * T - camx); y = Math.round(hero.y * T - camy);
      var deep = onBridge(hero.x, hero.y) ? -1 : waterAt(hero.x, hero.y);
      if (deep > 0) {
        var sink = Math.round(clamp(deep * 14 + 2, 2, hero.mounted ? 7 : 6)) * U;
        var keep = hs.ay - sink;
        ctx.drawImage(hs.c, 0, 0, hs.w, keep, Math.round(x - hs.ax), y - keep, hs.w, keep);
        ctx.fillStyle = 'rgba(232,250,246,0.85)';
        var fw = (hero.mounted ? 1.1 : 0.55) * T, wob = Math.sin(animT * 6) * U;
        ctx.fillRect(Math.round(x - fw / 2 - wob), y - U, Math.round(fw * 0.42), U);
        ctx.fillRect(Math.round(x + fw * 0.1 + wob), y - U, Math.round(fw * 0.4), U);
        ctx.fillStyle = 'rgba(180,225,230,0.5)';
        ctx.fillRect(Math.round(x - fw * 0.7), y, Math.round(fw * 1.4), U);
      } else {
        shadow(x, y, T * (hero.mounted ? 1.25 : 0.62), 0.45);
        var bob = !hero.moving && !reduced && Math.sin(animT * 2.3) > 0.55 ? U : 0;
        breathe(hs, x, y, bob);
      }
      return;
    }
    m = e.m;
    x = Math.round(m.x * T - camx); y = Math.round(m.y * T - camy);
    if (x < -T * 5 || y < -T * 2 || x > vw + T * 5 || y > vh + T * 7) return;
    s = markerSprite(m, e.i);
    if (m.sprite === 'boat') {
      var by = Math.round(Math.sin(animT * 1.4) * V);
      ctx.fillStyle = 'rgba(230,250,246,0.55)';
      ctx.fillRect(x - T * 1.9, y + by + U * 2, T * 1.3, V); ctx.fillRect(x + T * 0.5, y + by + U * 3, T * 1.3, V);
      ctx.drawImage(s.c, x - s.ax, y - s.ay + by);
      return;
    }
    shadow(x, y, T * (m.sprite === 'gate' ? 2.9 : m.sprite === 'cart' ? 1.9 : m.sprite === 'horse' ? 1.3 : 0.75), 0.42);
    var breath = Art.isPerson(m.sprite) && !reduced && Math.sin(animT * 2 + e.i * 1.9) > 0.55 ? U : 0;
    breathe(s, x, y, breath);
    if (m.sprite === 'campfire' && !reduced) {
      if (Math.random() < 0.2) parts.push({ type: 'spark', x: m.x + (Math.random() - 0.5) * 0.5, y: m.y, z: 1, vx: (Math.random() - 0.5) * 0.6, vz: 1.2 + Math.random(), life: 1.2, age: 0 });
      if (Math.random() < 0.05) parts.push({ type: 'smoke', x: m.x, y: m.y, z: 1.8, vx: 0.3, vz: 0.8, life: 2.6, age: 0 });
    }
  }
  /* idle breathing: the upper body sinks one art pixel, the feet stay planted */
  function breathe(s, x, y, b) {
    if (!b) { ctx.drawImage(s.c, Math.round(x - s.ax), Math.round(y - s.ay)); return; }
    var cut = s.ay - 7 * U;
    ctx.drawImage(s.c, 0, 0, s.w, cut, Math.round(x - s.ax), Math.round(y - s.ay) + b, s.w, cut);
    ctx.drawImage(s.c, 0, cut + b, s.w, s.h - cut - b, Math.round(x - s.ax), Math.round(y - s.ay) + cut + b, s.w, s.h - cut - b);
  }

  function drawCloudShadows(camx, camy) {
    if (G.mood === 'night') return;
    var W = G.w * T;
    for (var i = 0; i < 4; i++) {
      var r = T * (8 + i * 2);
      var x = ((i * 0.31 * W + animT * T * (0.55 + i * 0.07)) % (W + r * 2)) - r - camx;
      var y = (G.h * T) * [0.18, 0.66, 0.42, 0.9][i] - camy;
      if (x < -r || x > vw + r || y < -r || y > vh + r) continue;
      ctx.globalAlpha = G.terrain === 'forest' ? 0.34 : 0.26;
      ctx.drawImage(glowSprite('#021008'), x - r, y - r * 0.55, r * 2, r * 1.1);
      ctx.globalAlpha = 1;
    }
  }

  function drawLights(camx, camy) {
    var i, m, x, y, night = G.mood === 'night', dim = G.mood !== 'day';
    var hx = hero.x * T - camx, hy = (hero.y - 1.2) * T - camy;
    if (night) { glow(hx, hy, T * 6.5, '#ffbe6a', 0.2); glow(hx, hy, T * 2.4, '#ffd9a0', 0.14); }
    else if (dim) glow(hx, hy, T * 5, '#ffb070', 0.1);
    for (i = 0; i < G.markers.length; i++) {
      m = G.markers[i];
      x = m.x * T - camx; y = m.y * T - camy;
      if (x < -T * 8 || y < -T * 8 || x > vw + T * 8 || y > vh + T * 8) continue;
      if (m.sprite === 'campfire') { var f = 1 + Math.sin(animT * 11) * 0.07 + Math.sin(animT * 7.3) * 0.05; glow(x, y - T, T * 5 * f, '#ff8a2a', dim ? 0.36 : 0.2); glow(x, y - T, T * 1.6 * f, '#ffd070', 0.35); }
      if (m.sprite === 'shrine') glow(x, y - T * 2, T * 2.6, '#4fffd0', 0.18 + 0.07 * Math.sin(animT * 2));
      if (m.sprite === 'stranger' && dim) glow(x, y - T * 1.6, T * 1.8, '#9a70ff', 0.2);
    }
    for (i = 0; dim && i < G.props.length; i++) {
      var p = G.props[i];
      if (p.type !== 'house') continue;
      x = p.x * T - camx; y = p.y * T - camy;
      if (x < -T * 6 || y < -T * 6 || x > vw + T * 6 || y > vh + T * 6) continue;
      glow(x - T * 1.5, y - T * 0.8, T * 2.4, '#ffb84a', night ? 0.3 : 0.18); glow(x + T * 1.5, y - T * 0.8, T * 2.4, '#ffb84a', night ? 0.3 : 0.18);
    }
    /* slanting shafts of light */
    if (G.mood !== 'night') {
      var beam = R.beam;
      if (!beam) {
        beam = R.beam = Art.canvas(96, 256);
        var b = beam.getContext('2d'), g = b.createLinearGradient(0, 0, 96, 0);
        g.addColorStop(0, 'rgba(255,240,180,0)'); g.addColorStop(0.5, 'rgba(255,240,180,1)'); g.addColorStop(1, 'rgba(255,240,180,0)');
        b.fillStyle = g; b.fillRect(0, 0, 96, 256);
        b.globalCompositeOperation = 'destination-in';
        var fall = b.createLinearGradient(0, 0, 0, 256);
        fall.addColorStop(0, 'rgba(0,0,0,1)'); fall.addColorStop(1, 'rgba(0,0,0,0)');
        b.fillStyle = fall; b.fillRect(0, 0, 96, 256);
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.imageSmoothingEnabled = true;
      ctx.transform(1, 0, -0.45, 1, 0, 0);
      for (i = 0; i < 3; i++) {
        ctx.globalAlpha = (G.mood === 'dusk' ? 0.1 : 0.065) * (0.75 + 0.25 * Math.sin(animT * 0.4 + i * 2));
        var bw = vw * (0.12 + i * 0.045);
        ctx.drawImage(beam, vw * (0.18 + i * 0.34) + Math.sin(animT * 0.13 + i) * T * 2 - camx * 0.15 % (vw * 0.2), 0, bw, vh * 0.8);
      }
      ctx.restore();
      glow(vw * 0.08, 0, Math.max(vw, vh) * 0.55, G.mood === 'dusk' ? '#ff8a50' : '#fff0b0', 0.1);
    }
  }

  function label(text, big) {
    var k = text + big;
    if (R.labels[k]) return R.labels[k];
    var fs = Math.round((big ? 13 : 12) * dpr), pad = Math.round(7 * dpr);
    var c = Art.canvas(10, 10), x = c.getContext('2d');
    var font = '600 ' + fs + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
    x.font = font;
    c.width = Math.ceil(x.measureText(text).width) + pad * 2; c.height = fs + pad + Math.round(2 * dpr);
    x = c.getContext('2d');
    x.font = font; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(6,18,13,0.84)'; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = big ? '#f1cf6a' : 'rgba(190,220,190,0.45)'; x.lineWidth = Math.max(1, dpr);
    x.strokeRect(0.5, 0.5, c.width - 1, c.height - 1);
    x.fillStyle = big ? '#ffeeb4' : '#e4f1dc'; x.fillText(text, pad, c.height / 2 + dpr * 0.5);
    return (R.labels[k] = c);
  }

  function targetScreen() {
    if (!G || !target || target.done) return null;
    var m = findMarker(target.id);
    if (!m) return null;
    var x = m.x * T - cam.x, y = (m.y - markerHeight(m) * 0.5) * T - cam.y;
    return { x: x / dpr, y: y / dpr, onScreen: x > 0 && y > 0 && x < vw && y < vh, angle: Math.atan2(y - vh / 2, x - vw / 2) };
  }

  function drawOverlay(camx, camy) {
    var i, m, tm = target && !target.done ? findMarker(target.id) : null;
    var mg = 30 * dpr, a = 11 * dpr;
    var topSafe = Math.min((cssW < 620 ? 215 : 150) * dpr, vh * 0.3);
    var sx = 0, sy = 0, guided = false;
    if (tm) {
      sx = tm.x * T - camx; sy = (tm.y - markerHeight(tm)) * T - camy;
      guided = !(sx > mg && sx < vw - mg && sy > topSafe && sy < vh - inset * dpr - mg);
    }
    if (options.labels) for (i = 0; i < G.markers.length; i++) {
      m = G.markers[i];
      var isT = m === tm;
      if (isT && guided && options.arrow) continue;
      if (!m.label || (!isT && dist(hero.x, hero.y, m.x, m.y) > 6)) continue;
      var x = m.x * T - camx, y = (m.y - markerHeight(m)) * T - camy - (isT ? 26 * dpr : 4 * dpr);
      if (x < 0 || x > vw || y < -20 || y > vh) continue;
      var l = label(m.label, isT);
      ctx.drawImage(l, Math.round(clamp(x - l.width / 2, 4, vw - l.width - 4)), Math.round(Math.max(4, y - l.height)));
    }
    if (!tm) return;
    function arrow(x, y, ang) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(a, 0); ctx.lineTo(-a * 0.7, -a * 0.8); ctx.lineTo(-a * 0.25, 0); ctx.lineTo(-a * 0.7, a * 0.8); ctx.closePath();
      ctx.lineWidth = 3 * dpr; ctx.strokeStyle = '#102016'; ctx.stroke();
      ctx.fillStyle = '#ffd766'; ctx.fill(); ctx.restore();
    }
    if (!guided) {
      arrow(sx, sy - 12 * dpr + Math.sin(animT * 4) * 4 * dpr, Math.PI / 2);
    } else if (options.arrow) {
      var cx = vw / 2, cy = vh / 2, dx = sx - cx, dy = sy - cy;
      var k = Math.min((cx - mg) / Math.abs(dx || 1), (cy - mg - 40 * dpr) / Math.abs(dy || 1));
      k = Math.min(k, 1);
      var ax = cx + dx * k, ay = clamp(cy + dy * k, topSafe, vh - inset * dpr - mg), ax2 = clamp(ax, mg, vw - mg), ang = Math.atan2(sy - ay, sx - ax2);
      ax = ax2;
      var pulse = 1 + Math.sin(animT * 5) * 0.1;
      ctx.fillStyle = 'rgba(6,18,13,0.75)'; ctx.beginPath(); ctx.arc(ax, ay, 19 * dpr * pulse, 0, 7); ctx.fill();
      arrow(ax, ay, ang);
      var t = label((tm.label ? tm.label + ' · ' : '') + Math.round(dist(hero.x, hero.y, tm.x, tm.y)) + ' paces', false);
      ctx.drawImage(t, Math.round(clamp(ax - t.width / 2, 4, vw - t.width - 4)), Math.round(clamp(ay + (ay > vh / 2 ? -26 * dpr - t.height : 26 * dpr), 4, vh - t.height - 4)));
    }
  }

  /* the new land assembles itself out of falling characters */
  function drawTransition() {
    var cell = Math.max(T, 24), cols = Math.ceil(vw / cell), rows = Math.ceil(vh / cell), a = R.waterAtlas;
    if (reduced) { ctx.fillStyle = 'rgba(4,10,8,' + fade + ')'; ctx.fillRect(0, 0, vw, vh); return; }
    var front = (1 - fade) * 1.5;
    for (var i = 0; i < cols; i++) {
      var off = hash2(i, 5) * 0.45;
      for (var j = 0; j < rows; j++) {
        var th = off + j / rows * 0.7 + hash2(i, j) * 0.12;
        if (front > th + 0.12) continue;
        if (front < th) { ctx.fillStyle = '#040c09'; ctx.fillRect(i * cell, j * cell, cell, cell); }
        var g = (hash2(i * 3, j + (now * 9 | 0)) * WATER_CH.length) | 0;
        var lv = front < th ? (hash2(j, i) < 0.12 ? 3 : 1) : 8;
        for (var k = 0; k < 2; k++) ctx.drawImage(a.c, ((g + k * 7) % WATER_CH.length) * cw, (10 + Math.min(5, lv >> 1)) * ch, cw, ch, i * cell + k * cell / 2 + (cell / 2 - cw) / 2, j * cell + (cell - ch) / 2, cw, ch);
      }
    }
  }

  /* ---------------------------------------------------------- loop */
  function measure() {
    var r = cv.getBoundingClientRect();
    var w = Math.round(r.width || window.innerWidth), h = Math.round(r.height || window.innerHeight);
    var d = Math.min(window.devicePixelRatio || 1, dprCap);
    if (w === cssW && h === cssH && d === dpr && vw) return false;
    cssW = w; cssH = h; dpr = d;
    vw = Math.round(w * d); vh = Math.round(h * d);
    cv.width = vw; cv.height = vh;
    return true;
  }
  function layout() {
    var base = Math.round(clamp(cssW / 36, 23, 40) * dpr);
    var t = Math.max(base, Math.ceil(vw / G.w), Math.ceil(vh / G.h));
    var changed = t !== T || !R;
    T = t;
    cw = Math.max(4, Math.round(T * 0.232));
    ch = Math.max(6, Math.round(T * 0.3));
    U = Math.max(2, Math.floor(T / 11 + 0.35));
    V = Math.max(1, Math.floor(T / 17));
    if (changed) buildResources();
    else { R.vignette = null; R.beam = null; }
    cam.snap = true;
  }
  function resize() {
    if (!cv) return;
    if (measure() && G) layout();
  }

  function updateCamera(dt) {
    var ay = paused ? 0.4 : 0.52;
    var vis = vh - inset * dpr;
    var tx = hero.x * T - vw / 2, ty = (hero.y - 0.9) * T - vis * ay;
    tx = clamp(tx, 0, Math.max(0, G.w * T - vw));
    ty = clamp(ty, 0, Math.max(0, G.h * T - vh + inset * dpr));
    if (cam.snap) { cam.x = tx; cam.y = ty; cam.snap = false; return; }
    var k = 1 - Math.exp(-dt * (paused ? 2.6 : 6));
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  }

  function step(dt, draw) {
    if (!G || !R) return;
    now += dt;
    if (!reduced) animT += dt;
    if (fade > 0) fade = Math.max(0, fade - dt / 1.15);
    move(dt);
    followComp(dt);
    checkReach();
    emit(dt);
    if (pointer && !paused && now - pointer.since > 0.25 && now - pointer.last > 0.18) {
      pointer.last = now;
      var t = toTile(pointer.x, pointer.y);
      startPath(t.x, t.y, true);
    }
    updateCamera(dt);
    if (draw !== false) render(dt);
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    var t = ts / 1000;
    if (!last) last = t - 0.016;
    var dt = t - last;
    if (dt < 0.0135) return;
    last = t;
    if (cv.clientWidth && (cv.clientWidth !== cssW || cv.clientHeight !== cssH)) resize();
    frameAvg += (Math.min(dt, 0.1) * 1000 - frameAvg) * 0.05;
    if (frameAvg > 30 && dprCap > 1 && now > 3) { slowFor += dt; if (slowFor > 3) { dprCap = 1; resize(); slowFor = 0; } } else slowFor = 0;
    step(Math.min(dt, 0.05));
  }

  /* --------------------------------------------------------- input */
  var KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  function typing(el) { return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); }
  function toTile(cx, cy) {
    var r = cv.getBoundingClientRect();
    return { x: ((cx - r.left) * dpr + cam.x) / T, y: ((cy - r.top) * dpr + cam.y) / T };
  }
  function bindInput() {
    window.addEventListener('keydown', function (e) {
      var k = KEYMAP[e.code] || KEYMAP[e.key];
      if (!k || paused || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      keys[k] = true;
      e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { var k = KEYMAP[e.code] || KEYMAP[e.key]; if (k) keys[k] = false; });
    window.addEventListener('blur', function () { keys = {}; pointer = null; });
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', function (e) {
      if (paused || !G || e.button > 0) return;
      e.preventDefault();
      var t = toTile(e.clientX, e.clientY), hit = null;
      G.markers.forEach(function (m) { if (Math.abs(t.x - m.x) < 1.4 && t.y < m.y + 0.5 && t.y > m.y - Math.max(2, markerHeight(m))) hit = m; });
      if (hit) {
        var k = approach(hit);
        if (k >= 0) t = center(k);
      }
      clickFx = { x: t.x, y: t.y, t: now };
      startPath(t.x, t.y, true);
      pointer = hit ? null : { x: e.clientX, y: e.clientY, since: now, last: now, id: e.pointerId };
      if (cv.setPointerCapture) try { cv.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    });
    cv.addEventListener('pointermove', function (e) { if (pointer && e.pointerId === pointer.id) { pointer.x = e.clientX; pointer.y = e.clientY; } });
    function up() { pointer = null; }
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    window.addEventListener('resize', resize);
  }

  /* ----------------------------------------------------------- api */
  var api = {
    init: function (canvasEl) {
      if (cv) { return api; }
      cv = canvasEl;
      ctx = cv.getContext('2d', { alpha: false });
      var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      reduced = !!(mq && mq.matches);
      if (mq && mq.addEventListener) mq.addEventListener('change', function (e) { reduced = e.matches; if (G) seedParticles(); });
      var r = cv.getBoundingClientRect();
      if (!cv.style.width && r.width === cv.width && r.height === cv.height && cv.width === 300) { cv.style.width = '100%'; cv.style.height = '100%'; }
      bindInput();
      if (pendingArea) api.loadArea(pendingArea);
      raf = requestAnimationFrame(frame);
      return api;
    },
    loadArea: function (def) {
      if (!cv) { pendingArea = def; return; }
      pendingArea = null;
      generate(def || {});
      R = null;
      hero.x = G.spawn.x; hero.y = G.spawn.y; hero.dir = 'down'; hero.moving = false; hero.phase = 0;
      path = null; target = null; ripples = []; keys = {}; pointer = null; clickFx = null;
      comp.on = false; comp.trail = [];
      var k = nearestFree(hero.x, hero.y);
      if (blocked(hero.x, hero.y)) { var c = center(k); hero.x = c.x; hero.y = c.y; }
      vw = vw || 0;
      measure();
      layout();
      seedParticles();
      fade = 1;
      var wy = waterBelow(hero.x, hero.y, 4);
      if (wy !== null) ripple(hero.x, wy + 0.8, 0.8, 4.2, 4, 0.6, 3);
      updateCamera(0);
      render(0);
    },
    setTarget: function (id) {
      if (id === null || id === undefined) { target = null; return; }
      if (G && !findMarker(id) && window.console) console.warn('World.setTarget: no marker "' + id + '" in this area');
      target = { id: id, done: false };
    },
    onReach: function (fn) { reachFn = fn; },
    setMounted: function (b) {
      if (hero.mounted === !!b) return;
      hero.mounted = !!b;
      if (G) for (var i = 0; i < 14; i++) parts.push({ type: 'dust', x: hero.x + (Math.random() - 0.5) * 1.4, y: hero.y, z: Math.random() * 0.8, vx: (Math.random() - 0.5) * 2, vz: Math.random(), life: 0.7, age: 0 });
    },
    walkTo: function (x, y) { if (G) startPath(x, y, false); },
    /* abandon any walk in progress (a panel was opened) */
    stop: function () { path = null; keys = {}; pointer = null; if (target) target.walking = false; },
    /* 'ok', 'closed' (roped off) or 'broken': the last two cannot be crossed */
    setBridge: function (state) {
      if (!G || !G.bridges.length) return;
      state = state === 'closed' || state === 'broken' ? state : 'ok';
      if (state === G.bridgeState) return;
      G.bridgeState = state;
      applyWalk();
      path = null;
      if (blocked(hero.x, hero.y)) { var c = center(nearestFree(G.bridges[0].x - 2.8, G.bridges[0].y)); hero.x = c.x; hero.y = c.y; }
    },
    /* remove a marker from the land (the horse stops being a fixture); returns where it stood */
    hideMarker: function (id) {
      var m = G && findMarker(id);
      if (!m) return null;
      G.markers.splice(G.markers.indexOf(m), 1);
      for (var j = 0; j < G.wh; j++) for (var i = 0; i < G.ww; i++) {
        var x = (i + 0.5) / 2, y = (j + 0.5) / 2;
        if (dist(x, y, m.x, m.y - 0.2) <= 0.5 && waterAt(x, y) <= 0) G.walkBase[j * G.ww + i] = 0;
      }
      applyWalk();
      return { x: m.x, y: m.y };
    },
    /* the riderless horse follows the hero; 'at' is where it starts, else beside the hero */
    setCompanion: function (on, at) {
      if (!G) return;
      if (on && !comp.on) {
        if (at) { comp.x = at.x; comp.y = at.y; comp.trail = []; comp.moving = false; }
        else settleComp();
      }
      comp.on = !!on;
    },
    getCompanion: function () { return comp.on ? { x: comp.x, y: comp.y, moving: comp.moving } : null; },
    goToTarget: function () {
      if (!G || !target || target.done) return;
      var m = findMarker(target.id);
      if (!m) return;
      var seen = flood(nearestFree(hero.x, hero.y)), k = approach(m, seen);
      if (k < 0) k = approach(m);
      var c = k >= 0 ? center(k) : center(nearestFree(m.x, m.y + 1.5));
      startPath(c.x, c.y, false);
      target.walking = !!path;
      if (!path) { hero.x = c.x; hero.y = c.y; }
    },
    setPaused: function (b) {
      paused = !!b;
      if (paused) { keys = {}; pointer = null; if (pathUser) path = null; }
    },
    /* put the hero where a walk to this marker would end; false if there is no such spot */
    placeBy: function (id) {
      var m = G && findMarker(id);
      if (!m) return false;
      var k = approach(m, flood(nearestFree(G.spawn.x, G.spawn.y)));
      if (k < 0) k = approach(m);
      if (k < 0) return false;
      var c = center(k);
      hero.x = c.x; hero.y = c.y; path = null; faceAfter = null; ripples = []; cam.snap = true;
      faceTo(m);
      if (comp.on) settleComp();
      return true;
    },
    teleport: function (x, y) {
      if (!G) return;
      var c = blocked(x, y) ? center(nearestFree(x, y)) : { x: x, y: y };
      hero.x = c.x; hero.y = c.y; path = null; ripples = []; cam.snap = true;
      if (comp.on) settleComp();
    },
    /* extras beyond the contract */
    getHero: function () { return { x: hero.x, y: hero.y, mounted: hero.mounted, moving: hero.moving, dir: hero.dir }; },
    getTargetScreen: targetScreen,
    setInset: function (bottomCssPx) { inset = Math.max(0, bottomCssPx || 0); },
    resize: resize,
    options: options,
    debug: {
      step: step,
      area: function () { return G; },
      reachable: function () {
        var seen = flood(nearestFree(G.spawn.x, G.spawn.y));
        return G.markers.map(function (m) { return { id: m.id, ok: approach(m, seen) >= 0 }; });
      },
      stats: function () { return { vw: vw, vh: vh, dpr: dpr, T: T, cw: cw, ch: ch, chunks: R ? R.chunks.size : 0, props: G ? G.props.length : 0, frameAvg: frameAvg }; }
    }
  };
  return api;
})();
if (typeof module !== 'undefined') module.exports = World;
