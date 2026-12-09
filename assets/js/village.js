/* Wired Village — shared behaviour for the community pages. No frameworks.
   Everything here is progressive: the pages read fine with this file missing. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $$(sel, el) { return [].slice.call((el || doc).querySelectorAll(sel)); }
  function $(sel, el) { return (el || doc).querySelector(sel); }

  /* ---------- nav: mobile toggle, hide on scroll down ---------- */
  var nav = $('.nav'), toggle = $('.nav-toggle');
  if (nav && toggle) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open);
      toggle.textContent = open ? 'Close' : 'Menu';
    });
    var lastY = scrollY;
    addEventListener('scroll', function () {
      var y = scrollY;
      if (!nav.classList.contains('is-open')) nav.classList.toggle('is-hidden', y > lastY && y > 400);
      lastY = y;
    }, { passive: true });
  }

  /* ---------- solder-mask switcher (footer) ---------- */
  var dots = $$('.mask-dot');
  function setMask(name) {
    if (name && name !== 'purple') root.setAttribute('data-mask', name); else root.removeAttribute('data-mask');
    dots.forEach(function (d) { d.setAttribute('aria-pressed', String(d.dataset.mask === (name || 'purple'))); });
  }
  var savedMask = null;
  try { savedMask = localStorage.getItem('wv-mask'); } catch (e) {}
  setMask(savedMask || 'purple');
  dots.forEach(function (d) {
    d.addEventListener('click', function () {
      setMask(d.dataset.mask);
      try { localStorage.setItem('wv-mask', d.dataset.mask); } catch (e) {}
    });
  });

  /* ---------- one entrance per row ---------- */
  var risers = $$('[data-rise]');
  if (!('IntersectionObserver' in window) || reduce) {
    risers.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    risers.forEach(function (el) { io.observe(el); });
  }

  /* ---------- ticker: clone the items once so the loop is seamless ---------- */
  $$('.ticker-track').forEach(function (track) {
    if (reduce) return;
    $$(':scope > span', track).forEach(function (s) {
      var c = s.cloneNode(true); c.setAttribute('aria-hidden', 'true'); track.appendChild(c);
    });
  });

  /* ---------- stickers you can drag around ---------- */
  $$('.sticker').forEach(function (s) {
    var sx, sy, on = false;
    s._ox = 0; s._oy = 0;
    s.addEventListener('pointerdown', function (e) {
      on = true; sx = e.clientX - s._ox; sy = e.clientY - s._oy; s.classList.remove('is-fallen');
      s.setPointerCapture(e.pointerId); s.classList.add('is-drag');
    });
    s.addEventListener('pointermove', function (e) {
      if (!on) return;
      s._ox = e.clientX - sx; s._oy = e.clientY - sy;
      s.style.translate = s._ox + 'px ' + s._oy + 'px';
    });
    function up() { on = false; s.classList.remove('is-drag'); }
    s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
  });

  /* ---------- doors lean toward the pointer ---------- */
  if (!reduce && matchMedia('(hover: hover)').matches) {
    $$('.door').forEach(function (d) {
      d.addEventListener('pointermove', function (e) {
        var r = d.getBoundingClientRect();
        d.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 10 + 'deg');
        d.style.setProperty('--rx', ((e.clientY - r.top) / r.height - .5) * -10 + 'deg');
      });
      d.addEventListener('pointerleave', function () { d.style.setProperty('--ry', '0deg'); d.style.setProperty('--rx', '0deg'); });
    });
  }

  /* ---------- the wire ----------
     One trace from the top of the page to the footer logo. It runs down the
     gutter, hops to the other side at every board edge, and is "powered" as
     far as you have scrolled. */
  (function wire() {
    var boards = $$('main > .board');
    if (boards.length < 2) return;
    var NS = 'http://www.w3.org/2000/svg';
    var svg = doc.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'wire'); svg.setAttribute('aria-hidden', 'true');
    doc.body.style.position = 'relative';
    doc.body.insertBefore(svg, doc.body.firstChild);
    function mk(tag, cls) { var n = doc.createElementNS(NS, tag); if (cls) n.setAttribute('class', cls); svg.appendChild(n); return n; }
    var ghost = mk('path', 'wire-ghost'), casing = mk('path'), live = mk('path', 'wire-live');
    casing.setAttribute('stroke', '#15101f'); casing.setAttribute('stroke-width', '9');
    var vias = [], spark = null, pts = [], cum = [], total = 0;

    function build() {
      vias.forEach(function (v) { v.el.remove(); }); vias = [];
      if (spark) spark.remove();
      var W = root.clientWidth, H = doc.body.scrollHeight;
      svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.style.height = H + 'px';
      var wrap = $('.wrap', boards[0]).getBoundingClientRect();
      var gap = wrap.left;
      var inset = Math.max(9, Math.min(gap / 2, 34));
      var lx = inset, rx = W - inset, ch = Math.min(26, (rx - lx) / 6);
      var side = 0;                                    // 0 = left lane, 1 = right lane
      pts = [[lx, boards[0].getBoundingClientRect().top + scrollY + 96]];
      for (var i = 1; i < boards.length; i++) {
        var y = boards[i].getBoundingClientRect().top + scrollY + 38;
        var from = side ? rx : lx, to = side ? lx : rx, dir = side ? -1 : 1;
        pts.push([from, y - ch], [from + dir * ch, y], [to - dir * ch, y], [to, y + ch]);
        vias.push({ x: from + dir * ch, y: y }, { x: to - dir * ch, y: y });
        side = 1 - side;
      }
      // finish on the footer logo's wire tail
      var mark = $('.foot-mark'), endX = side ? rx : lx;
      if (mark) {
        var mr = mark.getBoundingClientRect();
        var my = mr.top + scrollY + mr.height * (parseFloat(mark.dataset.wireY) || .5);
        var edge = side ? mr.right : mr.left, dir2 = side ? -1 : 1;
        var d = Math.abs(edge - endX);
        pts.push([endX, my - d], [edge, my]);
        if (d > 2) pts.push([edge + dir2 * 2, my]);
      } else {
        pts.push([endX, H - 40]);
      }
      var dstr = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
      [ghost, casing, live].forEach(function (p) { p.setAttribute('d', dstr); });
      cum = [0]; total = 0;
      for (var k = 1; k < pts.length; k++) {
        total += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        cum.push(total);
      }
      [casing, live].forEach(function (p) { p.style.strokeDasharray = total; });
      vias.forEach(function (v) {
        v.el = mk('circle', 'via'); v.el.setAttribute('cx', v.x); v.el.setAttribute('cy', v.y); v.el.setAttribute('r', 7);
      });
      spark = mk('circle', 'spark'); spark.setAttribute('r', 5);
      draw();
    }
    // length of wire that sits above page-y
    function lenAt(y) {
      if (y <= pts[0][1]) return 0;
      for (var k = 1; k < pts.length; k++) {
        var a = pts[k - 1], b = pts[k];
        if (b[1] >= y && b[1] > a[1]) return cum[k - 1] + (cum[k] - cum[k - 1]) * (y - a[1]) / (b[1] - a[1]);
        if (b[1] === a[1] && a[1] >= y) return cum[k - 1];
      }
      return total;
    }
    var raf = 0;
    function draw() {
      raf = 0;
      if (!total) return;
      var atEnd = innerHeight + scrollY >= doc.body.scrollHeight - 4;
      var y = scrollY + innerHeight * .62;
      var L = reduce || atEnd ? total : lenAt(y);
      casing.style.strokeDashoffset = live.style.strokeDashoffset = total - L;
      vias.forEach(function (v) { v.el.classList.toggle('is-on', v.y <= y || reduce || atEnd); });
      var p = live.getPointAtLength(L);
      spark.setAttribute('cx', p.x); spark.setAttribute('cy', p.y);
      spark.style.display = (L <= 0 || L >= total) ? 'none' : '';
    }
    function queue() { if (!raf) raf = requestAnimationFrame(draw); }
    addEventListener('scroll', queue, { passive: true });
    var rt;
    function rebuild() { clearTimeout(rt); rt = setTimeout(build, 120); }
    addEventListener('resize', rebuild);
    addEventListener('load', build);
    if ('ResizeObserver' in window) new ResizeObserver(rebuild).observe(doc.body);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(build);
    build();
  })();

  /* ---------- photo wall: filter + lightbox ---------- */
  (function wall() {
    var wallEl = $('.wall'); if (!wallEl) return;
    var shots = $$('.polaroid', wallEl), filters = $$('.filter');
    filters.forEach(function (f) {
      f.addEventListener('click', function () {
        var want = f.dataset.filter;
        filters.forEach(function (o) { o.setAttribute('aria-pressed', String(o === f)); });
        shots.forEach(function (s) { s.hidden = !(want === 'all' || s.dataset.event === want); });
      });
    });
    var box = $('.lightbox'); if (!box || !box.showModal) return;
    var img = $('img', box), cap = $('[data-cap]', box), idx = 0;
    function visible() { return shots.filter(function (s) { return !s.hidden; }); }
    function show(i) {
      var v = visible(); if (!v.length) return;
      idx = (i + v.length) % v.length;
      var s = v[idx], t = $('img', s);
      img.src = s.dataset.full || t.src; img.alt = t.alt;
      if (cap) cap.textContent = (s.dataset.caption || t.alt) + '  ' + (idx + 1) + '/' + v.length;
    }
    shots.forEach(function (s) {
      s.addEventListener('click', function () { show(visible().indexOf(s)); box.showModal(); });
    });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') show(idx + 1);
      if (e.key === 'ArrowLeft') show(idx - 1);
    });
    $$('[data-step]', box).forEach(function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); show(idx + Number(b.dataset.step)); });
    });
  })();

  /* ---------- the live badge (needs badge-screen.js) ---------- */
  $$('.badge-live').forEach(function (stage) {
    var canvas = $('canvas', stage);
    if (!canvas || !window.VanguardScreen) return;
    var leds = $$('.badge-leds i', stage);
    var emu = window.VanguardScreen.mount(canvas, {
      sound: false,
      onLeds: function (v) { for (var i = 0; i < leds.length; i++) leds[i].style.setProperty('--o', v[i] || 0); }
    });
    var scope = stage.closest('[data-badge-scope]') || stage.parentNode;
    // pointer holds matter (Morse dahs), so send real down/up; keyboard clicks send a tap
    $$('[data-key]', scope).forEach(function (b) {
      var held = false;
      b.addEventListener('pointerdown', function () { held = true; (emu.down || emu.press).call(emu, b.dataset.key); });
      function rel() { if (held && emu.up) emu.up(b.dataset.key); held = false; }
      b.addEventListener('pointerup', rel); b.addEventListener('pointerleave', rel); b.addEventListener('pointercancel', rel);
      b.addEventListener('click', function (e) { if (e.detail === 0) emu.press(b.dataset.key); });
    });
    // zoom: lift the screen off the photo so it is big enough to play on
    var zoom = $('[data-zoom]', scope);
    if (zoom) {
      var setZoom = function (on) {
        scope.classList.toggle('is-zoom', on);
        zoom.setAttribute('aria-pressed', String(on));
        zoom.textContent = on ? 'Close' : 'Zoom';
        if (on) canvas.focus({ preventScroll: true });
      };
      zoom.addEventListener('click', function () { setZoom(!scope.classList.contains('is-zoom')); });
      scope.addEventListener('click', function (e) { if (e.target === scope) setZoom(false); });
    }
    // sound: the buzzer wakes up with the first touch of the badge (browsers need a
    // gesture before audio), and stays off if the visitor mutes it
    var snd = $('[data-sound]', scope), touched = false;
    function setSnd(on) {
      emu.setSound(on);
      if (snd) { snd.setAttribute('aria-pressed', String(on)); snd.textContent = on ? 'Sound on' : 'Sound off'; }
    }
    function firstTouch(e) {
      if (touched) return;
      touched = true;
      if (!(snd && e.target === snd)) setSnd(true);
    }
    scope.addEventListener('pointerdown', firstTouch, true);
    scope.addEventListener('keydown', firstTouch, true);
    if (snd) snd.addEventListener('click', function () {
      touched = true;
      setSnd(snd.getAttribute('aria-pressed') !== 'true');
    });
  });

  /* ---------- ctf-check: the scoreboard only exists during events ----------
     Its domain is switched off between events. Before following a CTF link we
     knock on the door; if nobody answers, say so instead of sending the visitor
     to a browser error page. Without JS the link behaves like a normal link. */
  (function ctf() {
    var links = $$('a[href*="eng.run"]');
    if (!links.length || !window.fetch) return;
    var toast, hideT, lastFocus;
    function say(html, sticky) {
      if (!toast) {
        toast = doc.createElement('div'); toast.className = 'toast';
        toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
        doc.body.appendChild(toast);
        toast.addEventListener('click', function (e) { if (e.target.closest('button')) hide(); });
        addEventListener('keydown', function (e) { if (e.key === 'Escape' && toast.classList.contains('is-on')) hide(); });
      }
      toast.innerHTML = html;
      void toast.offsetWidth; toast.classList.add('is-on');
      clearTimeout(hideT);
      if (!sticky) hideT = setTimeout(hide, 3000);
    }
    function hide() {
      if (!toast) return;
      toast.classList.remove('is-on');
      if (lastFocus && doc.activeElement && toast.contains(doc.activeElement)) lastFocus.focus();
    }
    function isUp(url) {
      var ctl = window.AbortController ? new AbortController() : null;
      var t = setTimeout(function () { if (ctl) ctl.abort(); }, 5000);
      // no-cors: we cannot read the reply, only whether the server answered at all
      return fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
        .then(function () { clearTimeout(t); return true; }, function () { clearTimeout(t); return false; });
    }
    var busy = false;
    links.forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (busy) return;
        busy = true; lastFocus = a;
        var url = a.href;
        // open the tab now, inside the click, so popup blockers allow it
        var tab = a.target === '_blank' ? window.open('', '_blank') : null;
        say('<span class="silk">CTF</span><b>Checking the scoreboard<span class="blink">_</span></b>', true);
        isUp(url).then(function (up) {
          busy = false;
          if (up) {
            hide();
            if (tab) { try { tab.opener = null; } catch (err) {} tab.location.href = url; } else location.href = url;
            return;
          }
          if (tab) tab.close();
          say('<span class="silk">CTF offline</span><b>The CTF only runs during events.</b>' +
              'The scoreboard switches on when the village sets up and off when we pack down. ' +
              'There is no event running right now.' +
              '<div class="toast-row"><a href="https://www.linkedin.com/company/wiredvillage/" target="_blank" rel="noopener">Get told when it goes live</a>' +
              '<button type="button">Got it</button></div>', true);
          var btn = toast.querySelector('button'); if (btn) btn.focus();
        });
      });
    });
  })();

  /* ---------- easter eggs ---------- */
  function eggToast(msg) {
    var t = doc.createElement('div');
    t.className = 'egg-toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    doc.body.appendChild(t);
    setTimeout(function () { t.classList.add('is-out'); }, 2600);
    setTimeout(function () { t.remove(); }, 3200);
  }

  /* hold S: the pointer becomes a soldering iron and every click leaves a blob */
  (function solder() {
    var on = false, blobs = [];
    function typing(t) { return t && t.closest && t.closest('input,textarea,select,[contenteditable],.badge-live'); }
    function set(v) { on = v; root.classList.toggle('solder', v); }
    addEventListener('keydown', function (e) {
      if (e.key !== 's' && e.key !== 'S') return;
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (!on) set(true);
    });
    addEventListener('keyup', function (e) { if (e.key === 's' || e.key === 'S') set(false); });
    addEventListener('blur', function () { set(false); });
    addEventListener('click', function (e) {
      if (!on) return;
      e.preventDefault(); e.stopPropagation();
      var b = doc.createElement('i'), d = 11 + Math.random() * 9;
      b.className = 'solder-blob'; b.setAttribute('aria-hidden', 'true');
      b.style.cssText = 'left:' + e.pageX + 'px;top:' + e.pageY + 'px;width:' + d + 'px;height:' + d * (.82 + Math.random() * .3) + 'px;rotate:' + Math.random() * 360 + 'deg';
      doc.body.appendChild(b); blobs.push(b);
      if (blobs.length > 240) blobs.shift().remove();
    }, true);
  })();

  /* poke the same part ten times and the magic smoke gets out */
  (function smoke() {
    var last = null, n = 0, cool = 0;
    addEventListener('click', function (e) {
      if (root.classList.contains('solder') || !e.target.closest) return;
      var part = e.target.closest('.bm-row:not(.is-interactive), .product-art, .hw-map');
      if (!part) { last = null; n = 0; return; }
      n = part === last ? n + 1 : 1; last = part;
      if (n < 10 || Date.now() < cool) return;
      n = 0; cool = Date.now() + 4000;
      for (var i = 0; i < (reduce ? 1 : 9); i++) {
        var p = doc.createElement('i');
        p.className = 'smoke-puff'; p.setAttribute('aria-hidden', 'true');
        p.style.cssText = 'left:' + e.pageX + 'px;top:' + e.pageY + 'px;--dx:' + (Math.random() * 90 - 45) + 'px;--dy:' + -(70 + Math.random() * 110) + 'px;--s:' + (1.6 + Math.random() * 2) + ';animation-delay:' + i * 70 + 'ms';
        doc.body.appendChild(p);
        setTimeout(function (el) { el.remove(); }, 2400 + i * 70, p);
      }
      eggToast('You let the magic smoke out. It does not go back in.');
    });
  })();

  /* shake the phone: stickers drop to the bottom of the screen and pile up */
  (function shake() {
    var stickers = $$('.sticker');
    if (!stickers.length || !('DeviceMotionEvent' in window)) return;
    var px = null, py, pz, hits = 0, first = 0, cool = 0, fallen = false;
    function drop() {
      fallen = !fallen;
      stickers.forEach(function (s, i) {
        var r = s.getBoundingClientRect();
        if (fallen) {
          if (r.bottom < 0 || r.top > innerHeight) return;
          var dx = Math.random() * 60 - 30;
          dx = Math.max(6 - r.left, Math.min(innerWidth - 6 - r.right, dx));
          s._ox += dx; s._oy += innerHeight - r.bottom - 8 - Math.random() * 16;
          s.style.setProperty('--rot', (Math.random() * 50 - 25) + 'deg');
        } else { s._ox = 0; s._oy = 0; s.style.removeProperty('--rot'); }
        s.style.transitionDelay = reduce ? '0s' : i * 60 + 'ms';
        s.classList.add('is-fallen');
        s.style.translate = s._ox + 'px ' + s._oy + 'px';
      });
    }
    function onMotion(e) {
      var a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
      if (px != null) {
        var d = Math.abs(a.x - px) + Math.abs(a.y - py) + Math.abs(a.z - pz), now = Date.now();
        if (d > 24 && now > cool) {
          if (now - first > 700) { first = now; hits = 0; }
          if (++hits >= 3) { hits = 0; cool = now + 1500; drop(); }
        }
      }
      px = a.x; py = a.y; pz = a.z;
    }
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      /* iOS only hands out motion data after a tap: ask the first time a sticker is touched */
      var asked = false;
      stickers.forEach(function (s) {
        s.addEventListener('pointerup', function () {
          if (asked) return; asked = true;
          DeviceMotionEvent.requestPermission().then(function (r) { if (r === 'granted') addEventListener('devicemotion', onMotion); }).catch(function () {});
        });
      });
    } else addEventListener('devicemotion', onMotion);
  })();

  /* ---------- party mode ---------- */
  var seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'], at = 0;
  addEventListener('keydown', function (e) {
    if (e.target.closest && e.target.closest('.badge-live')) return;
    at = (e.key === seq[at]) ? at + 1 : (e.key === seq[0] ? 1 : 0);
    if (at === seq.length) { at = 0; root.classList.toggle('party'); }
  });

  /* a hello for people who read source */
  if (window.console && console.log) {
    console.log('%c' + [
      '        /\\                    /\\',
      '       /  \\__________________/  \\',
      '      /   .----------------.     \\',
      '     |    |  WIRED VILLAGE |      |',
      '     |    |   > hello_     |      |',
      '     |    \'----------------\'      |',
      '      \\   (+)            o o o   /',
      '       \\________________________/'
    ].join('\n'), 'color:#d4ff3a;background:#15101f;font:700 12px/1.25 monospace;padding:8px 0');
    console.log('%cYou opened the console. You are one of us.%c\nCome build with us: ' + location.origin + '/join.html', 'font:700 14px monospace;color:#ff5fa8', 'font:13px monospace');
  }
})();
