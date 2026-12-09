/*!
 * badge-screen.js — a tiny web imitation of the Vanguard badge UI.
 *
 *   var emu = VanguardScreen.mount(canvas, { onLeds: fn(Array(14)), sound: false });
 *   emu.press('up'|'down'|'left'|'right'|'ok'|'back'|'start'|'pause');
 *   emu.down(btn) / emu.up(btn)   // optional: real hold timing (Morse key)
 *   emu.setSound(bool); emu.destroy();
 *
 * Self-contained: no dependencies, no network, no web fonts. Everything is
 * drawn on a 320x240 canvas with a built-in 5x7 bitmap font.
 */
(function (root) {
  'use strict';

  var W = 320, H = 240, NLED = 14;

  /* ---------- palette (firmware theme) ---------- */
  var BG = '#B5CFAD', INK = '#080408', ACC = '#315131', OK = '#5AAA5A', BAD = '#C0392B';

  function mix(a, b, t) {
    var o = '#', i, x, y;
    for (i = 1; i < 7; i += 2) {
      x = parseInt(a.substr(i, 2), 16); y = parseInt(b.substr(i, 2), 16);
      o += ('0' + Math.round(x + (y - x) * t).toString(16)).slice(-2);
    }
    return o;
  }
  var SOFT = mix(BG, ACC, 0.22), DIM = mix(BG, ACC, 0.55), DARK = mix(ACC, INK, 0.5);

  /* ---------- 5x7 bitmap font ----------
   * Each glyph is 7 base-32 digits, one per row; bit 4 is the left column. */
  var FONT = {};
  ('A ehhvhhh B uhhuhhu C ehggghe D uhhhhhu E vgguggv F vgguggg G ehgnhhf H hhhvhhh ' +
   'I e44444e J 72222ic K hikokih L ggggggv M hrllhhh N hpljhhh O ehhhhhe P uhhuggg ' +
   'Q ehhhlid R uhhukih S fgge11u T v444444 U hhhhhhe V hhhhha4 W hhhllla X hha4ahh ' +
   'Y hha4444 Z v1248gv 0 ehjlphe 1 4c4444e 2 eh1248v 3 v2421he 4 26aiv22 5 vgu11he ' +
   '6 68guhhe 7 v124888 8 ehhehhe 9 ehhf12c . 00000cc , 0000c48 : 0cc0cc0 ! 4444404 ' +
   '? eh12404 - 000v000 + 044v440 / 01248g0 = 00v0v00 ( 2488842 ) 8422248 \' 4480000 ' +
   '" aaa0000 < 248g842 > 8421248 # aavavaa % op248j3 * 04lel40 _ 000000v')
    .split(' ').forEach(function (s, i, a) {
      if (i % 2) FONT[a[i - 1]] = s.split('').map(function (c) { return parseInt(c, 32); });
    });

  /* ---------- 8x8 icons (one byte per row) ---------- */
  var ICON = {
    flag:   [0x40, 0x7C, 0x7E, 0x7C, 0x40, 0x40, 0x40, 0xE0],
    swap:   [0x20, 0x7E, 0x20, 0x00, 0x04, 0x7E, 0x04, 0x00],
    radio:  [0x99, 0x5A, 0x99, 0x18, 0x18, 0x3C, 0x66, 0x00],
    pad:    [0x00, 0x7E, 0xFF, 0xA5, 0xFF, 0xFF, 0xC3, 0x00],
    note:   [0x3E, 0x22, 0x22, 0x22, 0x66, 0xEE, 0x44, 0x00],
    person: [0x3C, 0x3C, 0x3C, 0x18, 0x7E, 0xFF, 0xFF, 0x00],
    gear:   [0x18, 0x5A, 0x7E, 0xE7, 0xE7, 0x7E, 0x5A, 0x18],
    lock:   [0x3C, 0x42, 0x42, 0xFF, 0xFF, 0xE7, 0xFF, 0xFF]
  };

  /* ---------- pixel art for the "plays on the real badge" cards ---------- */
  var ART = {
    well: ['.........', '...###...', '....#....', '.........', '.........', '.........',
           '.........', '#........', '#..##....', '##.##..##', '######.##', '####.####'],
    ship: ['...#...', '..###..', '.#####.', '#######', '#.###.#'],
    foe:  ['#.....#', '.#####.', '##.#.##', '.#####.', '..#.#..']
  };

  /* ---------- Morse table ---------- */
  var MORSE = {};
  ('A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. J.--- K-.- L.-.. M-- N-. O--- P.--. ' +
   'Q--.- R.-. S... T- U..- V...- W.-- X-..- Y-.-- Z--.. 0----- 1.---- 2..--- 3...-- ' +
   '4....- 5..... 6-.... 7--... 8---.. 9----.').split(' ').forEach(function (s) {
    MORSE[s.slice(1)] = s[0];
  });

  /* ---------- original chiptune loops (MIDI notes, 0 = rest, 8th-note steps) ---------- */
  var TRACKS = [
    { t: 'Solder Jam', bpm: 150, n: [60, 63, 67, 70, 67, 63, 65, 0, 58, 62, 65, 68, 65, 62, 63, 0,
                                     60, 63, 67, 72, 70, 67, 65, 63, 62, 65, 68, 65, 63, 0, 60, 0] },
    { t: 'Bus Idle', bpm: 96, n: [57, 0, 64, 0, 60, 0, 64, 62, 55, 0, 62, 0, 59, 0, 62, 60,
                                  53, 0, 60, 0, 57, 0, 60, 64, 52, 0, 59, 0, 56, 59, 64, 0] },
    { t: 'Flag Captured', bpm: 176, n: [62, 66, 69, 74, 0, 74, 73, 74, 71, 0, 67, 71, 74, 0, 71, 0,
                                        69, 66, 62, 66, 69, 0, 76, 74, 73, 69, 71, 73, 74, 0, 74, 0] }
  ];

  var PEER_LINES = ['CQ CQ ANYONE ON 433?', 'WIRED VILLAGE TABLE IS OPEN', 'BRING A LOGIC ANALYSER'];
  var MY_LINES = ['QSL DE UNIT 042', 'ON MY WAY', '73 DE UNIT 042'];
  var BTN = { up: 1, down: 1, left: 1, right: 1, ok: 1, back: 1, start: 1, pause: 1 };
  var KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
               Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back' };

  /* One AudioContext shared by every instance, created lazily on setSound(true). */
  var AC = null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(n) { return Math.floor(Math.random() * n); }

  /* ====================================================================== */
  function mount(cv, opts) {
    opts = opts || {};
    var doc = cv.ownerDocument || document;
    var g = cv.getContext('2d');
    var mq = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)');
    var reduce = opts.reducedMotion != null ? !!opts.reducedMotion : !!(mq && mq.matches);
    var attractAfter = opts.attractAfter || 20000;
    var onLeds = typeof opts.onLeds === 'function' ? opts.onLeds : null;

    var sound = false, leds = [], sent = [], stack = [], held = {};
    var raf = 0, last = 0, visible = true, dead = false, hover = false, ptr = null, idle = 0;
    var toneNode = null, io = null, i;
    for (i = 0; i < NLED; i++) { leds[i] = 0; sent[i] = 0; }

    cv.width = W; cv.height = H;
    cv.style.imageRendering = 'pixelated';
    cv.style.touchAction = 'none';
    if (!cv.hasAttribute('tabindex')) cv.tabIndex = 0;
    if (!cv.hasAttribute('aria-label')) {
      cv.setAttribute('role', 'img');
      cv.setAttribute('aria-label', 'Vanguard badge screen emulator. Arrow keys move, Enter selects, Escape goes back.');
    }
    g.imageSmoothingEnabled = false;

    /* ---------- drawing primitives ---------- */
    function rect(x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
    function box(x, y, w, h, c, t) {
      t = t || 1;
      rect(x, y, w, t, c); rect(x, y + h - t, w, t, c); rect(x, y, t, h, c); rect(x + w - t, y, t, h, c);
    }
    function tw(s, sc, gap) { sc = sc || 1; return s.length * (5 * sc + (gap == null ? sc : gap)) - (gap == null ? sc : gap); }
    /* text: horizontal pixel runs are merged into one fillRect each */
    function text(s, x, y, c, sc, gap) {
      var k, r, gl, bits, col, run;
      s = String(s).toUpperCase(); sc = sc || 1; if (gap == null) gap = sc;
      x = Math.round(x); y = Math.round(y); g.fillStyle = c;
      for (k = 0; k < s.length; k++) {
        gl = FONT[s[k]];
        if (gl) for (r = 0; r < 7; r++) {
          bits = gl[r]; col = 0;
          while (col < 5) {
            if (bits & (16 >> col)) {
              run = 1; while (col + run < 5 && (bits & (16 >> (col + run)))) run++;
              g.fillRect(x + col * sc, y + r * sc, run * sc, sc); col += run;
            } else col++;
          }
        }
        x += 5 * sc + gap;
      }
    }
    function textC(s, cx, y, c, sc, gap) { s = String(s); text(s, cx - tw(s, sc, gap) / 2, y, c, sc, gap); }
    function textR(s, rx, y, c, sc, gap) { s = String(s); text(s, rx - tw(s, sc, gap), y, c, sc, gap); }
    function bmp(rows, x, y, c, sc) {            /* 8-bit-wide icon */
      var r, k; g.fillStyle = c; sc = sc || 1;
      for (r = 0; r < rows.length; r++) for (k = 0; k < 8; k++)
        if (rows[r] & (128 >> k)) g.fillRect(x + k * sc, y + r * sc, sc, sc);
    }
    function art(map, x, y, c, sc, pad) {         /* '#'-string pixel art */
      var r, k; g.fillStyle = c; pad = pad || 0;
      for (r = 0; r < map.length; r++) for (k = 0; k < map[r].length; k++)
        if (map[r][k] === '#') g.fillRect(x + k * sc, y + r * sc, sc - pad, sc - pad);
    }
    function ring(cx, cy, r, c) {                 /* midpoint circle, 2px dots */
      var x = r, y = 0, e = 1 - r;
      g.fillStyle = c;
      function p(a, b) { g.fillRect(cx + a - 1, cy + b - 1, 2, 2); }
      while (x >= y) {
        p(x, y); p(y, x); p(-x, y); p(-y, x); p(x, -y); p(y, -x); p(-x, -y); p(-y, -x);
        y++; if (e < 0) e += 2 * y + 1; else { x--; e += 2 * (y - x) + 1; }
      }
    }
    function header(title, right) {
      rect(0, 0, W, 20, INK); text(title, 6, 3, BG, 2);
      if (right != null) { textR(right, W - 6, 3, BG, 2); return; }
      box(W - 30, 5, 20, 10, BG); rect(W - 10, 8, 2, 4, BG);          /* battery */
      rect(W - 28, 7, 4, 6, BG); rect(W - 23, 7, 4, 6, BG); rect(W - 18, 7, 4, 6, BG);
    }
    function hint(s) { textC(s, W / 2, 228, ACC, 1); }
    /* centred message box: lines = [[text, scale, colour], ...] */
    function panel(lines) {
      var h = 14, w = 0, x, y, ty;
      lines.forEach(function (l) { h += 7 * l[1] + 7; w = Math.max(w, tw(l[0], l[1])); });
      w += 28; x = (W - w) >> 1; y = ((H - h) >> 1) + 8;
      rect(x + 4, y + 4, w, h, ACC); rect(x, y, w, h, INK); rect(x + 2, y + 2, w - 4, h - 4, BG);
      ty = y + 11;
      lines.forEach(function (l) { textC(l[0], W / 2, ty, l[2] || INK, l[1]); ty += 7 * l[1] + 7; });
    }
    function badge(x, y, c) {                     /* little handheld, 36x24 */
      rect(x + 1, y, 34, 24, c); rect(x, y + 1, 36, 22, c);
      rect(x + 9, y + 4, 18, 13, BG); rect(x + 3, y + 9, 4, 4, BG); rect(x + 29, y + 9, 4, 4, BG);
      rect(x + 12, y + 20, 12, 1, BG);
    }

    /* ---------- sound: quiet square-wave piezo ---------- */
    function audio() { return sound && AC && AC.state === 'running' ? AC : null; }
    function beep(f, ms, vol) {
      var ac = audio(), o, a, t, d;
      if (!ac) return;
      o = ac.createOscillator(); a = ac.createGain(); t = ac.currentTime; d = Math.max(0.012, ms / 1000);
      vol = Math.min(0.04, vol || 0.03);
      o.type = 'square'; o.frequency.value = f;
      a.gain.setValueAtTime(vol, t); a.gain.setValueAtTime(vol, t + d - 0.006); a.gain.linearRampToValueAtTime(0, t + d);
      o.connect(a); a.connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
    }
    function toneOff() {
      if (!toneNode) return;
      try { toneNode.o.stop(); toneNode.o.disconnect(); toneNode.a.disconnect(); } catch (e) { /* already stopped */ }
      toneNode = null;
    }
    function toneOn(f) {
      var ac = audio(); toneOff();
      if (!ac) return;
      toneNode = { o: ac.createOscillator(), a: ac.createGain() };
      toneNode.o.type = 'square'; toneNode.o.frequency.value = f; toneNode.a.gain.value = 0.03;
      toneNode.o.connect(toneNode.a); toneNode.a.connect(ac.destination); toneNode.o.start();
    }
    function setSound(on) {
      var Ctx;
      sound = !!on;
      if (!sound) { toneOff(); return; }
      Ctx = root.AudioContext || root.webkitAudioContext;
      if (!AC && Ctx) { try { AC = new Ctx(); } catch (e) { AC = null; } }
      wake();
    }
    function wake() { if (sound && AC && AC.state === 'suspended') AC.resume().catch(function () {}); }
    function note(n) { return 440 * Math.pow(2, (n - 69) / 12); }

    /* ---------- navigation stack ---------- */
    function top() { return stack[stack.length - 1]; }
    function push(s) { stack.push(s); }
    function pop() {
      var s;
      if (stack.length < 2) return;
      s = stack.pop(); if (s.leave) s.leave();
      beep(700, 20, 0.02);
    }

    /* ---------- generic list screen ---------- */
    function list(title, items, o) {
      o = o || {};
      var sel = 0, walk = 0, rh = o.rh || 28, n = items.length;
      return {
        leave: o.leave,
        key: function (b) {
          if (b === 'up' || b === 'down') { sel = (sel + (b === 'up' ? n - 1 : 1)) % n; beep(1400, 12, 0.02); }
          else if ((b === 'ok' || b === 'start') && items[sel].go) { beep(1000, 25, 0.02); items[sel].go(sel); }
        },
        update: function (dt) {
          if (o.attract && !reduce && idle > attractAfter) {     /* attract loop */
            walk += dt; if (walk > 900) { walk = 0; sel = (sel + 1) % n; }
          } else walk = 0;
          if (o.update) o.update(dt);
        },
        draw: function () {
          header(title);
          items.forEach(function (it, k) {
            var y = 24 + k * rh, on = k === sel, c = on ? BG : INK, x = 12, r;
            if (on) rect(4, y, W - 8, rh - 2, INK);
            if (it.icon) { bmp(it.icon, 12, y + ((rh - 18) >> 1), c, 2); x = 38; }
            text(it.t, x, y + ((rh - 16) >> 1), c, 2);
            r = typeof it.r === 'function' ? it.r(k) : it.r;
            if (r) textR(r, W - 12, y + ((rh - 2 - 7 * (it.rs || 1)) >> 1), c, it.rs || 1);
          });
          if (o.draw) o.draw(sel);
        }
      };
    }

    /* ---------- 1. boot ---------- */
    function boot() {
      var t = 0, chime = 0;
      return {
        update: function (dt) {
          var p = (t - 250) / 1000, k, d;
          t += dt;
          if (p > 0 && p < 1.2) for (k = 0; k < NLED; k++) {     /* sweep from the centre outwards */
            d = Math.abs(k - 6.5) / 6.5;
            leds[k] = clamp(1 - Math.abs(d - p) * 3.5, 0, 1);
          }
          if (t > 900 && chime < 1) { beep(659, 110); chime = 1; }
          if (t > 1050 && chime < 2) { beep(988, 200); chime = 2; }
          if (t > 1600) { stack.length = 0; push(menu()); idle = 0; }
        },
        draw: function () {
          var x = 66, y = 82, wipe = clamp(t / 850, 0, 1) * 192;
          text('VANGUARD', x, y, INK, 4);
          rect(x - 2 + wipe, y - 4, 196 - wipe, 36, BG);          /* un-wiped part */
          if (wipe < 192) rect(x - 2 + wipe, y - 4, 3, 36, ACC);
          if (t > 850) { rect(x, y + 34, 188, 2, ACC); textC('UNIT : 042', W / 2, y + 46, ACC, 2); }
          box(110, 190, 100, 8, INK); rect(112, 192, 96 * clamp(t / 1500, 0, 1), 4, OK);
          textC('WIRED VILLAGE', W / 2, 206, DIM, 1);
        }
      };
    }

    /* ---------- 2. main menu ---------- */
    function menu() {
      return list('VANGUARD', [
        { t: 'Challenges', icon: ICON.flag, go: function () { push(challenges()); } },
        { t: 'PeerDrop', icon: ICON.swap, go: function () { push(peerdrop()); } },
        { t: 'Radio Chat', icon: ICON.radio, go: function () { push(radio()); } },
        { t: 'Games', icon: ICON.pad, go: function () { push(games()); } },
        { t: 'Music Player', icon: ICON.note, go: function () { push(music()); } },
        { t: 'Contacts', icon: ICON.person, go: function () { push(contacts()); } },
        { t: 'Settings', icon: ICON.gear, go: function () { push(settings()); } }
      ], {
        attract: true,
        draw: function () {
          var demo = !reduce && idle > attractAfter;
          hint(demo ? '- DEMO -  PRESS ANY BUTTON' : 'UP/DOWN MOVE   OK OPEN   UNIT 042');
        }
      });
    }

    /* ---------- 3. games ---------- */
    function games() {
      return list('GAME SESSION', [
        { t: 'Tetris', go: function () { push(card('TETRIS', 0)); } },
        { t: 'Snake', go: function () { push(snake()); } },
        { t: 'Space Shooter', go: function () { push(card('SPACE SHOOTER', 1)); } },
        { t: '2048', go: function () { push(g2048()); } },
        { t: 'Ship Battle', go: function () { push(card('SHIP BATTLE', 2)); } }
      ], { draw: function () { hint('OK PLAY   BACK MENU'); } });
    }

    /* Static card for the games that only exist on the hardware. */
    function card(name, kind) {
      return {
        key: function (b) { if (b === 'ok' || b === 'start') pop(); },
        draw: function () {
          var x = 112, y = 30, k, stars = [8, 10, 30, 6, 52, 22, 78, 12, 86, 40, 14, 44, 66, 52, 40, 36, 22, 70, 84, 74];
          header('GAME SESSION');
          rect(x - 4, y - 4, 104, 104, INK); rect(x - 2, y - 2, 100, 100, kind === 1 ? DARK : SOFT);
          if (kind === 0) {                                     /* falling blocks */
            rect(x + 10, y, 2, 96, ACC); rect(x + 84, y, 2, 96, ACC);
            art(ART.well.slice(3), x + 12, y + 24, ACC, 8, 1);
            art(ART.well.slice(0, 3), x + 12, y, INK, 8, 1);
          } else if (kind === 1) {                              /* a ship and stars */
            for (k = 0; k < stars.length; k += 2) rect(x + stars[k], y + stars[k + 1], 2, 2, BG);
            art(ART.foe, x + 12, y + 18, OK, 2); art(ART.foe, x + 58, y + 26, OK, 2);
            rect(x + 47, y + 46, 2, 8, BAD); rect(x + 47, y + 62, 2, 8, BAD);
            art(ART.ship, x + 37, y + 76, BG, 3);
          } else {                                              /* a grid with a ship */
            for (k = 0; k <= 6; k++) { rect(x + k * 16 - (k === 6 ? 1 : 0), y, 1, 96, ACC); rect(x, y + k * 16 - (k === 6 ? 1 : 0), 96, 1, ACC); }
            rect(x + 19, y + 36, 42, 9, INK); rect(x + 22, y + 33, 36, 15, INK); rect(x + 34, y + 28, 10, 6, INK);
            rect(x + 70, y + 22, 4, 4, ACC); rect(x + 22, y + 70, 4, 4, ACC); rect(x + 54, y + 86, 4, 4, ACC);
            for (k = 0; k < 10; k += 2) { rect(x + 67 + k, y + 67 + k, 2, 2, BAD); rect(x + 75 - k, y + 67 + k, 2, 2, BAD); }
          }
          textC(name, W / 2, 144, INK, 3);
          rect(60, 172, 200, 1, ACC);
          textC('PLAYS ON THE REAL BADGE', W / 2, 182, ACC, 2, 1);
          hint('OK / BACK RETURN');
        }
      };
    }

    /* Snake: wraps at the edges, only dies on itself. */
    function snake() {
      var CS = 10, GW = 32, GH = 22, OY = 20;
      var st = 'ready', body, dir, q, food, score = 0, acc = 0, eat = 0, hurt = 0;
      function at(p) { return body.some(function (s) { return s.x === p.x && s.y === p.y; }); }
      function place() { do { food = { x: rnd(GW), y: rnd(GH) }; } while (at(food)); }
      function reset() {
        body = [{ x: 9, y: 11 }, { x: 8, y: 11 }, { x: 7, y: 11 }, { x: 6, y: 11 }];
        dir = { x: 1, y: 0 }; q = []; score = 0; acc = 0; place(); st = 'play';
      }
      function step() {
        var h, grow;
        if (q.length) dir = q.shift();
        h = { x: (body[0].x + dir.x + GW) % GW, y: (body[0].y + dir.y + GH) % GH };
        grow = h.x === food.x && h.y === food.y;
        if (!grow) body.pop();                 /* tail moves first: chasing it is legal */
        if (at(h)) { st = 'over'; hurt = 700; beep(196, 320); return; }
        body.unshift(h);
        if (grow) { score += 10; eat = 260; beep(880, 45); place(); }
      }
      reset(); st = 'ready';
      return {
        key: function (b) {
          var d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b], l;
          if (b === 'pause' && st !== 'ready' && st !== 'over') { st = st === 'play' ? 'pause' : 'play'; return; }
          if (st !== 'play') { if (b === 'ok' || b === 'start' || (d && st === 'ready')) reset(); else return; }
          if (d && q.length < 2) {
            l = q.length ? q[q.length - 1] : dir;
            if (l.x + d[0] || l.y + d[1]) if (l.x !== d[0] || l.y !== d[1]) q.push({ x: d[0], y: d[1] });
          }
        },
        update: function (dt) {
          var k, iv = Math.max(70, 130 - score / 5);
          if (st === 'play') { acc += dt; while (acc >= iv && st === 'play') { acc -= iv; step(); } }
          eat = Math.max(0, eat - dt); hurt = Math.max(0, hurt - dt);
          for (k = 4; k < 8; k++) leds[k] = eat / 260;
          for (k = 0; k < 4; k++) leds[k] = hurt / 700;
        },
        draw: function () {
          var k, s, hx, hy, px, py;
          header('SNAKE', score);
          for (k = body.length - 1; k > 0; k--) {
            s = body[k]; rect(s.x * CS + 1, OY + s.y * CS + 1, 8, 8, k === body.length - 1 ? ACC : INK);
          }
          hx = body[0].x * CS; hy = OY + body[0].y * CS;
          rect(hx, hy, CS, CS, INK);
          px = -dir.y * 2; py = dir.x * 2;                         /* eyes look where it goes */
          rect(hx + 4 + dir.x * 2 + px, hy + 4 + dir.y * 2 + py, 2, 2, BG);
          rect(hx + 4 + dir.x * 2 - px, hy + 4 + dir.y * 2 - py, 2, 2, BG);
          hx = food.x * CS; hy = OY + food.y * CS;                 /* round food */
          rect(hx + 3, hy + 1, 4, 8, BAD); rect(hx + 1, hy + 3, 8, 4, BAD); rect(hx + 2, hy + 2, 6, 6, BAD);
          rect(hx + 3, hy + 3, 2, 2, BG);
          if (st === 'ready') panel([['SNAKE', 3], ['PRESS START', 2, ACC], ['ARROWS OR SWIPE TO STEER', 1]]);
          if (st === 'pause') panel([['PAUSED', 3]]);
          if (st === 'over') panel([['GAME OVER', 3, BAD], ['SCORE ' + score, 2], ['OK = RETRY', 1, ACC]]);
        }
      };
    }

    /* 2048: sliding-number grid with a short slide animation. */
    function g2048() {
      var CELL = 46, GAP = 4, BX = 6, BY = 26, DUR = reduce ? 0 : 110;
      var STY = [[BG, INK], [mix(BG, OK, 0.45), INK], [OK, INK], [mix(OK, ACC, 0.5), BG],
                 [mix(BG, BAD, 0.35), INK], [mix(BG, BAD, 0.7), INK], [BAD, BG], [mix(BAD, INK, 0.45), BG],
                 [INK, BG], [INK, OK], [INK, BAD]];
      var grid, score, best = 0, moves = null, anim = 0, fresh = null, pop = 0, over = false, sure = 0, flash = 0;
      function spawn() {
        var free = [], r, c;
        for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) if (!grid[r][c]) free.push([r, c]);
        if (!free.length) return;
        fresh = free[rnd(free.length)]; grid[fresh[0]][fresh[1]] = Math.random() < 0.9 ? 2 : 4; pop = DUR;
      }
      function stuck() {
        var r, c;
        for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) {
          if (!grid[r][c] || (c < 3 && grid[r][c] === grid[r][c + 1]) || (r < 3 && grid[r][c] === grid[r + 1][c])) return false;
        }
        return true;
      }
      function reset() {
        grid = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
        score = 0; over = false; moves = null; sure = 0; spawn(); spawn();
      }
      /* line i, slot j (0 = the edge tiles slide towards) -> [row, col] */
      function cellOf(dir, i, j) {
        return dir === 'left' ? [i, j] : dir === 'right' ? [i, 3 - j] : dir === 'up' ? [j, i] : [3 - j, i];
      }
      function slide(dir) {
        var out = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], mv = [], moved = false, i, j, t, lastV, v, from, to, d;
        for (i = 0; i < 4; i++) {
          t = 0; lastV = 0;
          for (j = 0; j < 4; j++) {
            from = cellOf(dir, i, j); v = grid[from[0]][from[1]];
            if (!v) continue;
            if (lastV === v) { d = t - 1; v *= 2; score += v; lastV = 0; if (v >= 128) flash = 300; }
            else { d = t++; lastV = v; }
            to = cellOf(dir, i, d); out[to[0]][to[1]] = v;
            mv.push({ v: grid[from[0]][from[1]], f: from, t: to });
            if (d !== j) moved = true;
          }
        }
        if (!moved) return;
        grid = out; moves = mv; anim = 0; fresh = null; best = Math.max(best, score);
        beep(520, 18, 0.02);
        if (!DUR) settle();
      }
      function settle() { moves = null; spawn(); if (stuck()) { over = true; beep(196, 300); } }
      function tile(v, x, y, size) {
        var lv = Math.min(STY.length - 1, Math.round(Math.log(v) / Math.LN2) - 1), s = String(v), o = (CELL - size) / 2;
        rect(x + o, y + o, size, size, STY[lv][0]);
        if (size < CELL - 6) return;
        if (s.length < 3) textC(s, x + CELL / 2 + 1, y + 13, STY[lv][1], 3);
        else textC(s, x + CELL / 2 + (s.length < 4 ? 1 : 0), y + 16, STY[lv][1], 2, s.length < 4 ? 2 : 1);
      }
      function px(c) { return BX + GAP + c * (CELL + GAP); }
      function py(r) { return BY + GAP + r * (CELL + GAP); }
      reset();
      return {
        key: function (b) {
          if (b === 'ok' || b === 'start') {
            if (over || sure > 0) { reset(); beep(880, 40); } else sure = 2500;   /* second press confirms */
          } else if (BTN[b] && b !== 'pause' && !over) {
            sure = 0; if (moves) settle(); slide(b);
          }
        },
        update: function (dt) {
          var k;
          if (moves) { anim += dt; if (anim >= DUR) settle(); }
          pop = Math.max(0, pop - dt); sure = Math.max(0, sure - dt); flash = Math.max(0, flash - dt);
          for (k = 4; k < 8; k++) leds[k] = flash / 300;
        },
        draw: function () {
          var r, c, e, m;
          header('2048');
          rect(BX, BY, 204, 204, DARK);
          for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) rect(px(c), py(r), CELL, CELL, ACC);
          if (moves) {
            e = clamp(anim / DUR, 0, 1); e = 1 - (1 - e) * (1 - e);
            for (c = 0; c < moves.length; c++) {
              m = moves[c];
              tile(m.v, px(m.f[1]) + (px(m.t[1]) - px(m.f[1])) * e, py(m.f[0]) + (py(m.t[0]) - py(m.f[0])) * e, CELL);
            }
          } else for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) if (grid[r][c]) {
            e = fresh && fresh[0] === r && fresh[1] === c && DUR ? 1 - pop / DUR : 1;
            tile(grid[r][c], px(c), py(r), Math.round(CELL * (0.4 + 0.6 * e) / 2) * 2);
          }
          text('SCORE', 222, 30, ACC, 1); text(score, 222, 42, INK, 2);
          text('BEST', 222, 70, ACC, 1); text(best, 222, 82, INK, 2);
          rect(222, 108, 88, 1, ACC);
          text('ARROWS / SWIPE', 222, 118, INK, 1); text('TO SLIDE', 222, 130, INK, 1);
          text(sure > 0 ? 'OK AGAIN' : 'OK =', 222, 150, sure > 0 ? BAD : INK, 1); text('NEW GAME', 222, 162, sure > 0 ? BAD : INK, 1);
          text('JOIN TILES', 222, 196, DIM, 1); text('TO REACH 2048', 222, 208, DIM, 1);
          if (over) panel([['NO MOVES', 3, BAD], ['SCORE ' + score, 2], ['OK = NEW GAME', 1, ACC]]);
        }
      };
    }

    /* ---------- 4. radio chat ---------- */
    function radio() {
      var cw = false, log = [], next = 1800, peer = 0, mine = 0, rxBlink = 0;
      var keyOn = false, cur = '', rx = '', quiet = 0, flash = 0;
      function wrap(s, n) {
        var out = [], line = '';
        s.split(' ').forEach(function (w) {
          if (line && (line + ' ' + w).length > n) { out.push(line); line = w; } else line = line ? line + ' ' + w : w;
        });
        if (line) out.push(line);
        return out;
      }
      function say(who, s) { log.push({ me: who === 'YOU', who: who, lines: wrap(s, 24) }); if (log.length > 8) log.shift(); }
      function letter() { if (cur) { rx += MORSE[cur] || '?'; cur = ''; } }
      return {
        hold: function () { return cw; },                 /* tells the pointer code to key on touch-down */
        leave: function () { toneOff(); },
        cancel: function () { keyOn = false; toneOff(); },
        key: function (b) {
          if (b === 'left' || b === 'right') { cw = !cw; keyOn = false; toneOff(); cur = ''; beep(1400, 12, 0.02); }
          else if (b === 'ok' || b === 'start') {
            if (cw) { keyOn = true; quiet = 0; toneOn(700); }
            else { say('YOU', MY_LINES[mine++ % MY_LINES.length]); beep(1200, 40); flash = 120; }
          }
        },
        keyUp: function (b, ms) {
          if (!keyOn || (b !== 'ok' && b !== 'start')) return;
          keyOn = false; toneOff(); quiet = 0;
          if (ms < 60) { beep(700, 70); flash = 90; }        /* instant press(): still blip */
          cur += ms < 220 ? '.' : '-';
          if (cur.length > 5) letter();
        },
        update: function (dt) {
          var k;
          next -= dt;
          if (next <= 0) { say('UNIT 117', PEER_LINES[peer++ % PEER_LINES.length]); next = 4500; rxBlink = 350; beep(1500, 30, 0.02); }
          if (cw && !keyOn) {
            quiet += dt;
            if (quiet > 650) letter();
            if (quiet > 1700 && rx && rx.slice(-1) !== ' ') rx += ' ';
            if (quiet > 4000 && rx.trim()) { say('YOU', rx.trim()); rx = ''; }
          }
          flash = Math.max(0, flash - dt); rxBlink = Math.max(0, rxBlink - dt);
          for (k = 4; k < 8; k++) leds[k] = rxBlink / 350;
          if (keyOn || flash > 0) for (k = 0; k < NLED; k++) leds[k] = 1;
        },
        draw: function () {
          var y = 186, k, j, m, x, on = keyOn || flash > 0;
          /* chat log, newest at the bottom */
          for (k = log.length - 1; k >= 0; k--) {
            m = log[k]; y -= m.lines.length * 18 + 12;
            if (y < 42) break;                              /* never show half a message */
            for (j = 0; j < m.lines.length; j++) {
              if (m.me) textR(m.lines[j], W - 8, y + 10 + j * 18, ACC, 2); else text(m.lines[j], 8, y + 10 + j * 18, INK, 2);
            }
            if (m.me) textR(m.who, W - 8, y, ACC, 1); else text(m.who, 8, y, BAD, 1);
          }
          if (!log.length) textC('LISTENING ...', W / 2, 100, DIM, 2);
          header('RADIO CHAT', '433');
          rect(0, 20, W, 18, BG);                           /* mode tabs */
          rect(cw ? 62 : 6, 22, cw ? 36 : 52, 14, INK);
          text('TEXT', 10, 26, cw ? INK : BG, 1, 2); text('CW', 70, 26, cw ? BG : INK, 1, 2);
          textR('< > MODE   LORA', W - 8, 26, ACC, 1);
          rect(0, 37, W, 1, ACC);
          rect(0, 190, W, 50, SOFT); rect(0, 190, W, 1, ACC);
          if (!cw) { text('OK = SEND REPLY', 8, 200, INK, 2); text('PRESS RIGHT FOR MORSE / CW KEY', 8, 224, ACC, 1); return; }
          rect(8, 197, 20, 14, on ? BAD : INK); text('KEY', 34, 197, INK, 2);
          x = 80;
          for (k = 0; k < cur.length; k++) {                /* dits and dahs as keyed */
            if (cur[k] === '.') { rect(x, 200, 8, 8, INK); x += 14; } else { rect(x, 200, 22, 8, INK); x += 28; }
          }
          if (!cur && !rx) text('TAP = DIT   HOLD = DAH', 80, 201, ACC, 1);
          text('RX>', 8, 219, ACC, 2); text(rx.slice(-20) + (keyOn ? '' : '_'), 50, 219, INK, 2);
        }
      };
    }

    /* ---------- 5. PeerDrop ---------- */
    function peerdrop() {
      var st = 'pick', sel = 0, t = 0, mark = 0, T1 = 1100, T2 = 2200, T3 = 3700;
      return {
        back: function () { if (st === 'pick') return false; st = 'pick'; return true; },
        key: function (b) {
          if (st === 'pick') {
            if (b === 'ok' || b === 'start') { st = 'run'; t = reduce ? T3 : 0; mark = reduce ? 2 : 0; beep(1000, 25, 0.02); }
            else if (b !== 'pause') { sel ^= 1; beep(1400, 12, 0.02); }
          } else if (t >= T3 && (b === 'ok' || b === 'start')) st = 'pick';
        },
        update: function (dt) {
          var k, p, d;
          if (st !== 'run') return;
          t += dt;
          if (t > T1 && mark < 1) { mark = 1; beep(1320, 40); }
          if (t > T3 && mark < 3) { mark = 3; beep(784, 90); }
          if (t > T3 + 110 && mark < 4) { mark = 4; beep(1175, 160); }
          if (t < T1) for (k = 8; k < NLED; k++) leds[k] = 0.3 + 0.3 * Math.sin(t / 120);
          else if (t >= T2 && t < T3) {                      /* packet-flow chase */
            p = (t - T2) / 55 % NLED; if (sel) p = NLED - 1 - p;
            for (k = 0; k < NLED; k++) { d = Math.abs(k - p); d = Math.min(d, NLED - d); leds[k] = clamp(1 - d * 0.45, 0, 1); }
          } else if (t >= T3) for (k = 4; k < 8; k++) leds[k] = Math.max(0.3, 1 - (t - T3) / 700);
        },
        draw: function () {
          var k, a, e, lx, rxp, by = 104, x;
          header('PEERDROP');
          if (st === 'pick') {
            textC('BLE CONTACT SWAP', W / 2, 34, ACC, 2);
            for (k = 0; k < 2; k++) {
              x = 16 + k * 148; a = k === sel;
              rect(x, 62, 140, 110, INK); if (!a) rect(x + 2, 64, 136, 106, BG);
              badge(x + 52, 82, a ? BG : INK);
              if (a) { rect(x + 61, 86, 18, 13, INK); }
              bmp(k ? [0x18, 0x18, 0x18, 0x18, 0xFF, 0x7E, 0x3C, 0x18] : [0x18, 0x3C, 0x7E, 0xFF, 0x18, 0x18, 0x18, 0x18], x + 62, 114, a ? OK : ACC, 2);
              textC(k ? 'RECEIVE' : 'SEND', x + 70, 144, a ? BG : INK, 2);
            }
            textC('HOLD TWO BADGES CLOSE TOGETHER', W / 2, 190, INK, 1);
            hint('LEFT/RIGHT CHOOSE   OK START');
            return;
          }
          if (t >= T3) {                                      /* result card */
            textC('CONTACT ADDED', W / 2, 34, INK, 2); rect(82, 52, 156, 2, OK);
            rect(44, 72, 236, 104, ACC); rect(40, 68, 236, 104, INK); rect(42, 70, 232, 100, BG);
            rect(52, 80, 40, 40, SOFT); bmp(ICON.person, 56, 84, INK, 4);
            text('NAME: CYBERHAWK', 104, 86, INK, 2, 1); text('VIA BLE', 104, 106, ACC, 1);
            rect(52, 130, 212, 1, ACC);
            text('ORG: WIRED VILLAGE', 52, 142, INK, 2, 1);
            hint('OK DONE');
            return;
          }
          e = clamp((t - T1) / (T2 - T1), 0, 1); e = e * e * (3 - 2 * e);
          lx = 28 + 56 * e; rxp = 256 - 56 * e;
          if (t < T2) for (k = 0; k < 3; k++) {               /* ripples */
            a = ((t / 14) + k * 20) % 60;
            if (a > 4) ring(Math.round(lx) + 18, by + 12, Math.round(a), a > 40 ? DIM : ACC);
          }
          badge(Math.round(lx), by, INK);
          if (t >= T1) badge(Math.round(rxp), by, ACC);
          if (t >= T2) {
            a = (t - T2) / (T3 - T2);
            for (k = 0; k < 4; k++) {                         /* packets */
              e = (a * 3 + k / 4) % 1; x = 126 + 68 * (sel ? 1 - e : e);
              rect(x, by + 9, 6, 6, k % 2 ? OK : INK);
            }
            box(90, 160, 140, 10, INK); rect(92, 162, 136 * a, 6, OK);
          }
          textC(t < T1 ? 'SEARCHING ...' : t < T2 ? 'PEER FOUND' : sel ? 'RECEIVING' : 'SENDING', W / 2, 44, INK, 2);
          textC(t < T2 ? 'BLE ADVERTISING' : 'CONTACT CARD  ' + Math.round(clamp((t - T2) / (T3 - T2), 0, 1) * 100) + '%', W / 2, 184, ACC, 1);
          hint('BACK CANCEL');
        }
      };
    }

    /* ---------- 6. music player ---------- */
    function music() {
      var playing = -1, step = 0, acc = 0, bars = [], lp = -1, lv = 0, k;
      for (k = 0; k < 16; k++) bars[k] = 0;
      return list('MUSIC PLAYER', TRACKS.map(function (tr, idx) {
        return {
          t: tr.t, icon: ICON.note,
          r: function () { return playing === idx ? 'PLAYING' : ''; },
          go: function () { if (playing === idx) playing = -1; else { playing = idx; step = 0; acc = 1e4; } }
        };
      }), {
        rh: 26,
        update: function (dt) {
          var tr, ms, n, c, j, d;
          if (playing >= 0) {
            tr = TRACKS[playing]; ms = 30000 / tr.bpm; acc = Math.min(acc + dt, ms * 2);
            if (acc >= ms) {
              acc -= ms; n = tr.n[step++ % tr.n.length];
              if (n) {
                beep(note(n), ms * 0.8, 0.03);
                lp = clamp(Math.round((n - 50) / 2), 0, NLED - 1); lv = 1;      /* LED by pitch */
                c = (n - 50) / 26 * 15;
                for (j = 0; j < 16; j++) {
                  d = j - c; bars[j] = Math.max(bars[j], Math.exp(-d * d / 5) + 0.3 * Math.exp(-(j - c / 2) * (j - c / 2) / 3));
                }
              }
            }
          }
          for (j = 0; j < 16; j++) bars[j] = Math.max(0, bars[j] - dt / 420);
          lv = Math.max(0, lv - dt / 320);
          if (lp >= 0 && lv > 0) { leds[lp] = lv; if (lp > 0) leds[lp - 1] = lv * 0.35; if (lp < NLED - 1) leds[lp + 1] = lv * 0.35; }
        },
        draw: function (sel) {
          var j, s, n;
          rect(8, 108, W - 16, 110, INK); rect(10, 110, W - 20, 106, SOFT);
          for (j = 0; j < 16; j++) {                           /* segmented bar visualiser */
            n = 1 + Math.round(clamp(bars[j], 0, 1) * 15);
            for (s = 0; s < n; s++) rect(18 + j * 18, 206 - s * 6, 14, 4, s === n - 1 && n > 1 ? INK : s > 11 ? BAD : ACC);
          }
          if (playing < 0) textC('OK = PLAY', W / 2, 150, INK, 2);
          else textR(sound ? 'PIEZO OUT' : 'SOUND IS OFF', W - 16, 114, ACC, 1);
          hint(playing < 0 ? 'UP/DOWN PICK   OK PLAY' : playing === sel ? 'OK STOP   BACK MENU' : 'OK PLAY THIS ONE');
        }
      });
    }

    /* ---------- 7. challenges ---------- */
    function challenges() {
      var L = ['L1 UART RECON', 'L2 SATELLITE RECON', 'L3 ESTABLISHING THE UPLINK', 'L4 OPERATION VANGUARD'];
      return {
        key: function (b) { if (b === 'ok' || b === 'start') beep(300, 60, 0.02); },
        draw: function () {
          header('CHALLENGES');
          textC('OPERATION VAJRA', W / 2, 26, INK, 2);
          text('4 LEVELS', 8, 48, ACC, 1); textR('PROGRESS 0/4', W - 8, 48, ACC, 1);
          box(8, 59, W - 16, 6, INK);
          L.forEach(function (s, k) {
            var y = 70 + k * 36;
            rect(6, y, W - 12, 32, k ? ACC : INK); rect(8, y + 2, W - 16, 28, k ? SOFT : BG);
            text(s, 11, y + 9, k ? ACC : INK, 2, 1);
            if (k) bmp(ICON.lock, W - 18, y + 12, INK, 1); else text('>', W - 22, y + 9, OK, 2);
          });
          rect(0, 216, W, 24, INK);
          textC('PLAYED ON THE REAL BADGE', W / 2, 221, BG, 2, 1);
        }
      };
    }

    /* ---------- 8. contacts + settings ---------- */
    function contacts() {
      return list('CONTACTS', ['CYBERHAWK', 'SPARTAN', 'HEDY'].map(function (n) {
        return { t: n, icon: ICON.person, r: 'WIRED VILLAGE' };
      }), { draw: function () { textC('3 CONTACTS', W / 2, 120, DIM, 1); hint('SWAP MORE WITH PEERDROP'); } });
    }

    function settings() {
      return list('SETTINGS', [
        { t: 'Sound', rs: 2, r: function () { return sound ? 'ON' : 'OFF'; },
          go: function () {
            setSound(!sound); beep(1200, 60);
            if (typeof opts.onSound === 'function') { try { opts.onSound(sound); } catch (e) { /* page callback */ } }
          } },
        { t: 'Hardware Test', go: function () { push(hwtest()); } },
        { t: 'About', go: function () { push(about()); } }
      ], { draw: function () { hint('OK SELECT   BACK MENU'); } });
    }

    function hwtest() {
      var t = 0, lastK = -1, STEP = 90, END = STEP * NLED * 2;
      return {
        key: function (b) { if (b === 'ok' || b === 'start') { if (t > END) pop(); } },
        update: function (dt) {
          var k = Math.floor(t / STEP) % NLED, j;
          t += dt;
          if (reduce && t < END) t = END + 600;
          if (t < END) { leds[k] = 1; if (k !== lastK) { lastK = k; beep(500 + k * 60, 25, 0.02); } }
          else if (t < END + 500) { for (j = 0; j < NLED; j++) leds[j] = 1; if (lastK !== 99) { lastK = 99; beep(1320, 160); } }
        },
        draw: function () {
          var k, c, done = t >= END + 500;
          header('SETTINGS');
          textC('HARDWARE TEST', W / 2, 40, INK, 2);
          for (k = 0; k < NLED; k++) {
            c = k < 4 ? BAD : k < 8 ? OK : BG;
            rect(13 + k * 21, 84, 20, 20, INK); rect(15 + k * 21, 86, 16, 16, done || leds[k] > 0 ? c : ACC);
          }
          text('RED', 14, 110, ACC, 1); text('GREEN', 98, 110, ACC, 1); text('WHITE', 182, 110, ACC, 1);
          textC(done ? 'LEDS OK   BUZZER OK' : 'LED ' + (Math.floor(t / STEP) % NLED + 1) + ' / 14', W / 2, 146, done ? ACC : INK, 2);
          if (done) textC('ALL TESTS PASSED', W / 2, 172, OK, 2);
          hint(done ? 'OK / BACK RETURN' : 'TESTING ...');
        }
      };
    }

    function about() {
      return {
        key: function (b) { if (b === 'ok' || b === 'start') pop(); },
        draw: function () {
          header('ABOUT');
          rect(10, 40, 304, 150, ACC); rect(6, 36, 304, 150, INK); rect(8, 38, 300, 146, BG);
          text('FW', 20, 52, ACC, 2); text('VANGUARD', 56, 48, INK, 3);
          rect(20, 80, 276, 1, ACC);
          text('ESP32-S3 / LORA 433 / BLE', 20, 94, INK, 2, 1);
          text('UNIT : 042', 20, 122, INK, 2);
          text('320X240 LCD   14 LEDS   PIEZO', 20, 150, ACC, 1);
          text('BUILT FOR WIRED VILLAGE', 20, 164, ACC, 1);
          hint('OK / BACK RETURN');
        }
      };
    }

    /* ---------- frame loop ---------- */
    function flush() {
      var ch = false, k, v;
      for (k = 0; k < NLED; k++) {
        v = Math.round(clamp(leds[k], 0, 1) * 20) / 20;
        if (v !== sent[k]) { sent[k] = v; ch = true; }
      }
      if (ch && onLeds) { try { onLeds(sent.slice()); } catch (e) { /* page callback must not stop the loop */ } }
    }
    function tick(dt) {
      var k, s = top();
      idle += dt;
      for (k = 0; k < NLED; k++) leds[k] = 0;
      if (s.update) s.update(dt);
      rect(0, 0, W, H, BG);
      top().draw();
      flush();
    }
    function frame(t) {
      var dt = last ? Math.min(100, t - last) : 16;
      raf = 0; last = t;
      if (dead) return;
      tick(dt); run();
    }
    /* Only animate while the canvas is on screen and the tab is visible. */
    function run() {
      if (dead || raf) return;
      if (visible && !doc.hidden) raf = root.requestAnimationFrame(frame);
      else { last = 0; toneOff(); }
    }

    /* ---------- input ---------- */
    function down(b) {
      var s;
      if (dead || !BTN[b] || held[b] != null) return;
      wake(); idle = 0; held[b] = root.performance.now();
      s = top();
      if (b === 'back') { if (!(s.back && s.back())) pop(); }
      else if (s.key) s.key(b);
      if (!raf) tick(0);                       /* still repaint if the loop is parked */
    }
    function up(b) {
      var ms, s;
      if (held[b] == null) return;
      ms = root.performance.now() - held[b]; delete held[b];
      s = top(); if (!dead && s.keyUp) s.keyUp(b, ms);
    }
    function press(b) { down(b); up(b); }

    function typing() {
      var a = doc.activeElement;
      return !!a && a !== cv && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    }
    function onKeyDown(e) {
      var b = KEYS[e.key];
      if (!b || e.ctrlKey || e.metaKey || e.altKey) return;
      if (doc.activeElement !== cv && !(hover && !typing())) return;
      e.preventDefault();
      if (!e.repeat) down(b);
      else if (b !== 'ok' && b !== 'back') { delete held[b]; down(b); }   /* auto-repeat for the d-pad */
    }
    function onKeyUp(e) { var b = KEYS[e.key]; if (b) up(b); }
    function onEnter(e) { if (e.pointerType === 'mouse') hover = true; }
    function onLeave() { hover = false; }
    function onPDown(e) {
      var s = top();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, swiped: false, key: false };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
      if (s.hold && s.hold()) { down('ok'); ptr.key = true; }          /* Morse key: time the hold */
    }
    function onPMove(e) {
      var dx, dy, s;
      if (!ptr || e.pointerId !== ptr.id) return;
      dx = e.clientX - ptr.x; dy = e.clientY - ptr.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
      if (ptr.key) { ptr.key = false; delete held.ok; s = top(); if (s.cancel) s.cancel(); }
      ptr.swiped = true; ptr.x = e.clientX; ptr.y = e.clientY;
      s = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      if (s !== ptr.dir) { ptr.dir = s; press(s); }                    /* one step per stroke; turning mid-drag steps again */
    }
    function onPUp(e) {
      if (!ptr || e.pointerId !== ptr.id) return;
      if (ptr.key) up('ok'); else if (!ptr.swiped) press('ok');
      ptr = null;
    }
    function onPCancel() {
      var s = top();
      if (ptr && ptr.key) { delete held.ok; if (s.cancel) s.cancel(); }
      ptr = null;
    }
    function onVis() { run(); }

    doc.addEventListener('keydown', onKeyDown);
    doc.addEventListener('keyup', onKeyUp);
    doc.addEventListener('visibilitychange', onVis);
    cv.addEventListener('pointerenter', onEnter);
    cv.addEventListener('pointerleave', onLeave);
    cv.addEventListener('pointerdown', onPDown);
    cv.addEventListener('pointermove', onPMove);
    cv.addEventListener('pointerup', onPUp);
    cv.addEventListener('pointercancel', onPCancel);
    if (root.IntersectionObserver) {
      io = new root.IntersectionObserver(function (en) {
        visible = en[en.length - 1].isIntersecting; run();
      });
      io.observe(cv);
    }

    /* ---------- go ---------- */
    push(reduce ? menu() : boot());
    if (opts.sound) setSound(true);
    tick(0);
    run();

    return {
      press: press, down: down, up: up, setSound: setSound,
      destroy: function () {
        var k;
        if (dead) return;
        dead = true; toneOff();
        if (raf) root.cancelAnimationFrame(raf);
        if (io) io.disconnect();
        doc.removeEventListener('keydown', onKeyDown);
        doc.removeEventListener('keyup', onKeyUp);
        doc.removeEventListener('visibilitychange', onVis);
        cv.removeEventListener('pointerenter', onEnter);
        cv.removeEventListener('pointerleave', onLeave);
        cv.removeEventListener('pointerdown', onPDown);
        cv.removeEventListener('pointermove', onPMove);
        cv.removeEventListener('pointerup', onPUp);
        cv.removeEventListener('pointercancel', onPCancel);
        for (k = 0; k < NLED; k++) leds[k] = 0;
        flush();
      }
    };
  }

  root.VanguardScreen = { mount: mount, tracks: TRACKS };
}(window));
