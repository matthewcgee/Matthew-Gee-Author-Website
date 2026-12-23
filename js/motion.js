/* ===========================================================
   Matthew C. Gee — Motion Layer
   Dependency-free. Runs one requestAnimationFrame loop for every
   scroll- and pointer-driven effect. Does nothing when the visitor
   prefers reduced motion.
   =========================================================== */
(function () {
  'use strict';

  var doc = document;
  var html = doc.documentElement;
  window.__mgMotionReady = true;

  // A page restored from the back/forward cache must not stay veiled.
  window.addEventListener('pageshow', function () { html.classList.remove('veil-leave'); });

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) {
    html.classList.remove('motion-on', 'has-intro', 'veil-enter');
    return;
  }
  html.classList.add('motion-on');

  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var hasIntro = html.classList.contains('has-intro');

  /* ---------------- helpers ---------------- */
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function make(tag, cls, parent) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (parent) parent.appendChild(n);
    return n;
  }
  // Seeded random so the procedural roots look the same on every visit.
  function seeded(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* Split an element's text into words or characters, keeping inline
     elements (em, strong) intact. Returns the animatable spans. */
  function splitText(root, mode, opts) {
    opts = opts || {};
    if (root.__split) return root.__split;
    var label = root.textContent.replace(/\s+/g, ' ').trim();
    if (!root.hasAttribute('aria-label') && root.tagName !== 'A') root.setAttribute('aria-label', label);
    var out = [];
    function piece(text) {
      var inner = make('span', opts.cls || 'split-ch');
      inner.textContent = text;
      inner.setAttribute('aria-hidden', 'true');
      if (opts.mask) {
        var m = make('span', 'split-mask');
        m.appendChild(inner);
        return { outer: m, inner: inner };
      }
      return { outer: inner, inner: inner };
    }
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = doc.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(doc.createTextNode(' ')); return; }
            if (mode === 'words') {
              var s = piece(p);
              frag.appendChild(s.outer);
              out.push(s.inner);
            } else {
              var w = make('span', 'split-word');
              Array.from(p).forEach(function (ch) {
                var s2 = piece(ch);
                w.appendChild(s2.outer);
                out.push(s2.inner);
              });
              frag.appendChild(w);
            }
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== 'BR' && n.tagName !== 'SVG' && n.tagName !== 'IMG') {
          walk(n);
        }
      });
    })(root);
    root.__split = out;
    return out;
  }

  /* ---------------- shared state ---------------- */
  var vw = window.innerWidth;
  var vh = window.innerHeight;
  var sy = window.scrollY;
  var lastSy = sy;
  var velocity = 0;
  var docH = html.scrollHeight;
  var ptr = { x: vw / 2, y: vh / 2, tx: 0, ty: 0, nx: 0, ny: 0, vx: 0, vy: 0, seen: false };
  var frameTasks = [];
  function onFrame(fn) { frameTasks.push(fn); }

  function measure() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    docH = html.scrollHeight;
  }
  window.addEventListener('resize', measure, { passive: true });
  window.addEventListener('load', measure);
  setInterval(function () { docH = html.scrollHeight; }, 1500);

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    ptr.vx = e.clientX - ptr.x;
    ptr.vy = e.clientY - ptr.y;
    ptr.x = e.clientX;
    ptr.y = e.clientY;
    ptr.tx = (e.clientX / vw) * 2 - 1;
    ptr.ty = (e.clientY / vh) * 2 - 1;
    ptr.seen = true;
  }, { passive: true });

  /* ---------------- reveal on scroll ---------------- */
  var KEEP = { words: 1 };
  function landIn(t, i) {
    if (t.classList.contains('is-in')) return;
    var rd = i * 0.085 + (parseFloat(t.getAttribute('data-reveal-delay')) || 0);
    t.style.setProperty('--rd', rd.toFixed(3) + 's');
    t.classList.add('is-in');
    io.unobserve(t);
    if (t.__onIn) t.__onIn(rd);
    var type = t.getAttribute('data-reveal');
    // Hand the element back to its own styles once it has landed, so
    // hover and magnetic effects are not slowed by reveal transitions.
    if (!KEEP[type] && !t.classList.contains('eyebrow')) {
      setTimeout(function () {
        t.removeAttribute('data-reveal');
        t.style.removeProperty('--rd');
      }, (rd + 1.5) * 1000);
    }
  }
  var io = new IntersectionObserver(function (entries) {
    entries.filter(function (e) { return e.isIntersecting; })
      .sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left; })
      .forEach(function (e, i) { landIn(e.target, i); });
  }, { threshold: 0.1, rootMargin: '0px 0px -4% 0px' });

  // At the very bottom of the page, land anything still waiting on screen.
  onFrame(function () {
    if (sy < docH - vh - 6) return;
    var i = 0;
    claimed.forEach(function (t) {
      if (!t.classList.contains('is-in') && t.getBoundingClientRect().top < vh) landIn(t, i++);
    });
  });

  var claimed = [];
  function reveal(list, type, delay) {
    (Array.isArray(list) ? list : [list]).forEach(function (n) {
      if (!n || claimed.indexOf(n) !== -1) return;
      claimed.push(n);
      n.setAttribute('data-reveal', type || '');
      if (delay) n.setAttribute('data-reveal-delay', delay);
      io.observe(n);
    });
  }

  function revealWords(heading, stagger) {
    if (!heading) return;
    var words = splitText(heading, 'words', { mask: true });
    heading.__onIn = function (rd) {
      words.forEach(function (w, i) { w.style.setProperty('--cd', (rd + i * (stagger || 0.06)).toFixed(3) + 's'); });
    };
    reveal(heading, 'words');
  }

  /* ---------------- scroll progress + header ---------------- */
  var bar = make('div', 'scroll-progress', doc.body);
  bar.setAttribute('aria-hidden', 'true');

  var header = $('.site-header');
  var navLinks = $('#navLinks');
  var hideAcc = 0;
  onFrame(function () {
    var max = Math.max(1, docH - vh);
    bar.style.transform = 'scaleX(' + clamp(sy / max, 0, 1).toFixed(4) + ')';
    if (!header) return;
    header.classList.toggle('is-scrolled', sy > 40);
    var d = sy - lastSy;
    if (navLinks && navLinks.classList.contains('is-open')) { header.classList.remove('is-hidden'); return; }
    if (d > 0) hideAcc = Math.max(0, hideAcc) + d; else if (d < 0) hideAcc = Math.min(0, hideAcc) + d;
    if (sy > vh * 0.7 && hideAcc > 60) header.classList.add('is-hidden');
    if (hideAcc < -30 || sy < 80) header.classList.remove('is-hidden');
  });

  // Highlight the nav link for the section in view.
  var navMap = {};
  $$('.nav-links a[href^="#"]').forEach(function (a) { navMap[a.getAttribute('href').slice(1)] = a; });
  if (Object.keys(navMap).length) {
    var navIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var a = navMap[e.target.id];
        if (a && e.isIntersecting) {
          $$('.nav-links a.is-active').forEach(function (x) { x.classList.remove('is-active'); });
          a.classList.add('is-active');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(navMap).forEach(function (id) { var s = doc.getElementById(id); if (s) navIO.observe(s); });
  }

  /* ---------------- HERO (home page) ---------------- */
  var hero = $('.hero');
  var heroContent = $('.hero-content');
  var rootsSvg = $('.roots-svg');

  if (hero && heroContent) {
    // Name: letters rise out of a mask, then settle into a moving sheen.
    var nameEl = $('.hero-name', hero);
    var nameHTML = nameEl ? nameEl.innerHTML : '';
    var nameChars = nameEl ? splitText(nameEl, 'chars', { mask: true }) : [];
    nameChars.forEach(function (c, i) { c.style.setProperty('--cd', (0.3 + i * 0.045).toFixed(3) + 's'); });

    // Quote: word by word.
    var quote = $('.hero-quote', hero);
    if (quote) {
      splitText(quote, 'words', { cls: 'q-word' }).forEach(function (w, i) {
        w.style.setProperty('--wd', (1.3 + i * 0.065).toFixed(3) + 's');
      });
    }

    // Scroll cue.
    var cue = make('div', 'scroll-cue', hero);
    cue.setAttribute('aria-hidden', 'true');
    cue.innerHTML = '<span>Scroll</span><i></i>';

    // With the trailer opener on screen, the hero waits until it closes.
    var startHero = function (delay) {
      setTimeout(function () { hero.classList.add('is-in'); }, delay);
      if (nameEl) {
        setTimeout(function () {
          nameEl.innerHTML = nameHTML;
          nameEl.removeAttribute('aria-label');
          nameEl.__split = null;
          nameEl.classList.add('shimmer-text');
        }, delay + (0.3 + nameChars.length * 0.045 + 1.3) * 1000);
      }
    };
    if (hasIntro) doc.addEventListener('mg:intro-end', function () { startHero(400); }, { once: true });
    else startHero(120);

    if (rootsSvg) setupRoots(rootsSvg);
    setupHeroFX();
    setupMarquee();

    // Parallax: content lifts away, the tree sinks and leans toward the pointer.
    var heroH = hero.offsetHeight;
    window.addEventListener('resize', function () { heroH = hero.offsetHeight; }, { passive: true });
    onFrame(function () {
      if (sy > heroH * 1.1) return;
      var p = clamp(sy / heroH, 0, 1);
      heroContent.style.transform = 'translate3d(' + (ptr.nx * 7).toFixed(2) + 'px,' + (sy * 0.34 + ptr.ny * 5).toFixed(2) + 'px,0)';
      heroContent.style.opacity = clamp(1 - p * 1.35, 0, 1).toFixed(3);
      if (rootsSvg) {
        rootsSvg.style.transform = 'translate3d(calc(-50% + ' + (-ptr.nx * 18).toFixed(2) + 'px),' + (sy * 0.16 - ptr.ny * 10).toFixed(2) + 'px,0) scale(' + (1 + p * 0.14).toFixed(4) + ')';
      }
    });
  }

  function setupRoots(svg) {
    var rand = seeded(1984);
    var extras = $('.r-extras', svg);
    var CX = 450, CY = 312;
    // Root tips from the drawn illustration; new tendrils branch from these.
    var tips = [[344, 388], [560, 390], [326, 430], [584, 428], [286, 460], [620, 460], [250, 482], [654, 482], [326, 438], [576, 438]];
    var NS = 'http://www.w3.org/2000/svg';

    function grow(x, y, ang, len, depth, delay) {
      var a2 = ang + (rand() - 0.5) * 0.9;
      var x2 = x + Math.cos(a2) * len;
      var y2 = y + Math.sin(a2) * len;
      var c1x = x + Math.cos(ang) * len * 0.45, c1y = y + Math.sin(ang) * len * 0.45;
      var c2x = x2 - Math.cos(a2 + 0.4) * len * 0.35, c2y = y2 - Math.sin(a2 + 0.4) * len * 0.35;
      var p = doc.createElementNS(NS, 'path');
      p.setAttribute('d', 'M' + x.toFixed(1) + ' ' + y.toFixed(1) + ' C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1));
      p.setAttribute('class', 'r-extra');
      p.setAttribute('stroke-width', (0.5 + depth * 0.45).toFixed(2));
      p.setAttribute('stroke-opacity', (0.12 + depth * 0.1).toFixed(2));
      p.style.setProperty('--delay', delay.toFixed(2) + 's');
      p.style.setProperty('--dur', (0.9 + rand() * 0.6).toFixed(2) + 's');
      extras.appendChild(p);
      if (depth > 0) {
        grow(x2, y2, a2 - 0.35 - rand() * 0.3, len * (0.62 + rand() * 0.15), depth - 1, delay + 0.45);
        if (rand() > 0.25) grow(x2, y2, a2 + 0.35 + rand() * 0.3, len * (0.55 + rand() * 0.15), depth - 1, delay + 0.55);
      }
    }
    if (extras) {
      tips.forEach(function (t) {
        var out = Math.atan2(t[1] - CY, t[0] - CX);
        var ang = lerp(out, Math.PI / 2, 0.25);
        grow(t[0], t[1], ang, 42 + rand() * 30, 2, 1.85 + rand() * 0.4);
      });
    }

    function prep(sel, base, step, dur) {
      $$(sel, svg).forEach(function (p, i) {
        var L = Math.ceil(p.getTotalLength()) + 2;
        p.style.setProperty('--len', L);
        if (base != null) p.style.setProperty('--delay', (base + i * step).toFixed(2) + 's');
        if (dur) p.style.setProperty('--dur', dur + 's');
      });
    }
    prep('.r-trunk', 0.35, 0, 1.3);
    prep('.r-branch', 0.95, 0.09, 1.1);
    prep('.r-root', 0.55, 0.07, 1.9);
    prep('.r-hair', 1.7, 0.06, 1.1);
    prep('.r-extra', null, 0, 0);

    // Light pulses that travel down the roots, like sap.
    var pulses = $('.r-pulses', svg);
    if (pulses) {
      $$('.r-root', svg).forEach(function (r) {
        var L = r.getTotalLength();
        var p = r.cloneNode();
        p.setAttribute('class', 'r-pulse');
        p.style.cssText = '';
        p.style.strokeDasharray = '16 ' + Math.ceil(L + 40);
        p.style.setProperty('--pend', (-(L + 20)).toFixed(0));
        p.style.setProperty('--pdur', (2.6 + rand() * 2.4).toFixed(2) + 's');
        p.style.setProperty('--pdelay', (2.6 + rand() * 4).toFixed(2) + 's');
        pulses.appendChild(p);
      });
    }
  }

  /* Canvas: glowing motes that drift up and scatter from the pointer,
     plus leaves that let go of the canopy and fall. */
  function setupHeroFX() {
    var canvas = make('canvas', 'hero-fx');
    canvas.setAttribute('aria-hidden', 'true');
    hero.insertBefore(canvas, heroContent);
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = 0, H = 0, motes = [], leaves = [], visible = true, spawnT = 0, time = 0;
    var LEAF_COLORS = ['#c97a2a', '#a0522d', '#c9a454', '#8b4513', '#d9963b'];

    function size() {
      W = hero.clientWidth;
      H = hero.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var want = Math.round(clamp(W * H / 15000, 28, 110));
      while (motes.length < want) motes.push(newMote(true));
      motes.length = want;
    }
    function newMote(anywhere) {
      return {
        x: Math.random() * W,
        y: anywhere ? Math.random() * H : H + 10,
        r: 0.5 + Math.random() * 1.8,
        vy: -(0.12 + Math.random() * 0.38),
        vx: (Math.random() - 0.5) * 0.12,
        ph: Math.random() * Math.PI * 2,
        tw: 0.0008 + Math.random() * 0.0022,
        warm: Math.random() < 0.35
      };
    }
    function canopy() {
      if (!rootsSvg) return { x: W / 2, y: H * 0.35, s: 1 };
      var r = rootsSvg.getBoundingClientRect();
      var hr = hero.getBoundingClientRect();
      return { x: r.left - hr.left + r.width * 0.5, y: r.top - hr.top + r.height * (176 / 620), s: r.width / 900 };
    }
    function newLeaf() {
      var fromTree = Math.random() < 0.65;
      var c = canopy();
      return {
        x: fromTree ? c.x + (Math.random() - 0.5) * 110 * c.s : Math.random() * W,
        y: fromTree ? c.y + (Math.random() - 0.5) * 70 * c.s : -20,
        s: 6 + Math.random() * 8,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 0.35 + Math.random() * 0.55,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.04,
        sw: Math.random() * Math.PI * 2,
        flip: Math.random() * Math.PI * 2,
        col: LEAF_COLORS[(Math.random() * LEAF_COLORS.length) | 0],
        life: 0
      };
    }
    size();
    window.addEventListener('resize', size, { passive: true });
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(hero);

    onFrame(function (dt) {
      if (!visible || doc.hidden) return;
      time += dt;
      var k = dt / 16.67;
      ctx.clearRect(0, 0, W, H);
      var hr = hero.getBoundingClientRect();
      var px = ptr.x - hr.left, py = ptr.y - hr.top;
      var pOn = ptr.seen && py > 0 && py < H;

      // Motes
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < motes.length; i++) {
        var m = motes[i];
        m.y += m.vy * k;
        m.x += (m.vx + Math.sin(time * 0.0006 + m.ph) * 0.18) * k;
        if (pOn) {
          var dx = m.x - px, dy = m.y - py, d = Math.sqrt(dx * dx + dy * dy);
          if (d < 150 && d > 0.1) {
            var push = (1 - d / 150) * 2.4 * k;
            m.x += dx / d * push;
            m.y += dy / d * push;
          }
        }
        if (m.y < -12 || m.x < -20 || m.x > W + 20) { motes[i] = newMote(false); continue; }
        var a = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(time * m.tw + m.ph));
        var fade = clamp(m.y / (H * 0.25), 0, 1);
        a *= fade;
        ctx.fillStyle = m.warm ? 'rgba(232,150,70,' + (a * 0.16).toFixed(3) + ')' : 'rgba(240,205,130,' + (a * 0.16).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 4.5, 0, 6.2832); ctx.fill();
        ctx.fillStyle = m.warm ? 'rgba(255,190,120,' + a.toFixed(3) + ')' : 'rgba(255,236,190,' + a.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.2832); ctx.fill();
      }

      // Leaves
      ctx.globalCompositeOperation = 'source-over';
      spawnT -= dt;
      if (spawnT <= 0 && leaves.length < (W < 700 ? 7 : 14) && hero.classList.contains('is-in')) {
        leaves.push(newLeaf());
        spawnT = 650 + Math.random() * 1100;
      }
      for (var j = leaves.length - 1; j >= 0; j--) {
        var l = leaves[j];
        l.life += dt;
        l.sw += 0.02 * k;
        l.flip += 0.035 * k;
        l.rot += l.vr * k;
        l.x += (l.vx + Math.sin(l.sw) * 0.9) * k;
        l.y += l.vy * k;
        if (pOn) {
          var lx = l.x - px, ly = l.y - py, ld = Math.sqrt(lx * lx + ly * ly);
          if (ld < 120) {
            l.vx += ptr.vx * 0.012 * (1 - ld / 120);
            l.vr += ptr.vx * 0.0006;
          }
        }
        l.vx *= 0.985;
        l.vr = clamp(l.vr * 0.995, -0.12, 0.12);
        if (l.y > H + 30 || l.x < -40 || l.x > W + 40) { leaves.splice(j, 1); continue; }
        var la = Math.min(1, l.life / 600) * clamp((H - l.y) / 140, 0, 1) * 0.6;
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rot);
        ctx.scale(Math.cos(l.flip) * 0.85 + 0.15 * Math.sign(Math.cos(l.flip) || 1), 1);
        ctx.globalAlpha = la;
        ctx.fillStyle = l.col;
        var s = l.s;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.bezierCurveTo(s * 0.85, -s * 0.45, s * 0.7, s * 0.6, 0, s);
        ctx.bezierCurveTo(-s * 0.7, s * 0.6, -s * 0.85, -s * 0.45, 0, -s);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,12,6,0.45)';
        ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(0, -s * 0.9); ctx.lineTo(0, s * 1.25); ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    });
  }

  /* Ribbon of titles that speeds up, reverses and leans with scrolling. */
  function setupMarquee() {
    var phrases = ['What the Scan Couldn’t See', 'Coming 2027', 'Roots Before Branches', 'The God Who Sees', 'Candice and Sam’s Big Adventure', 'See more clearly. Lead more fully.'];
    var wrap = make('div', 'marquee');
    wrap.setAttribute('aria-hidden', 'true');
    var track = make('div', 'marquee-track', wrap);
    function item() {
      var it = make('div', 'marquee-item');
      phrases.forEach(function (p, i) {
        var s = make('span', i % 2 ? 'ghost' : 'solid', it);
        s.textContent = p;
        make('span', 'star', it).textContent = '✦';
      });
      return it;
    }
    track.appendChild(item());
    hero.parentNode.insertBefore(wrap, hero.nextSibling);
    // Fill at least two viewports, then double for a seamless loop.
    var guard = 0;
    while (track.scrollWidth < vw * 1.2 && guard++ < 6) track.appendChild(item());
    var half = track.scrollWidth;
    Array.prototype.slice.call(track.children).forEach(function (c) { track.appendChild(c.cloneNode(true)); });
    window.addEventListener('resize', function () { half = track.scrollWidth / 2; }, { passive: true });

    var x = 0, dir = 1, skew = 0, on = true;
    new IntersectionObserver(function (e) { on = e[0].isIntersecting; }).observe(wrap);
    onFrame(function (dt) {
      if (!on) return;
      var k = dt / 16.67;
      if (Math.abs(velocity) > 1.5) dir = velocity > 0 ? 1 : -1;
      x += (0.75 + Math.min(Math.abs(velocity) * 0.55, 28)) * dir * k;
      x = ((x % half) + half) % half;
      skew = lerp(skew, clamp(-velocity * 0.45, -14, 14), 0.12);
      track.style.transform = 'translate3d(' + (-x).toFixed(2) + 'px,0,0) skewX(' + skew.toFixed(2) + 'deg)';
    });
  }

  /* ---------------- section reveals (home + book page) ---------------- */
  $$('.eyebrow').forEach(function (e) { if (!e.closest('.hero')) reveal(e); });
  $$('.section-heading, .section-headline').forEach(function (h) { revealWords(h); });
  $$('.book-title').forEach(function (h) { revealWords(h, 0.08); });
  reveal($$('.section-intro, .section-body'));

  // About
  var portrait = $('.about-portrait');
  if (portrait) {
    var pimg = $('img', portrait);
    if (pimg) {
      var mask = make('div', 'portrait-mask');
      pimg.parentNode.insertBefore(mask, pimg);
      mask.appendChild(pimg);
      if (finePointer) {
        portrait.addEventListener('pointermove', function (e) {
          var r = portrait.getBoundingClientRect();
          portrait.style.setProperty('--px', (((e.clientX - r.left) / r.width - 0.5) * -14).toFixed(2) + 'px');
          portrait.style.setProperty('--py', (((e.clientY - r.top) / r.height - 0.5) * -14).toFixed(2) + 'px');
        });
        portrait.addEventListener('pointerleave', function () {
          portrait.style.removeProperty('--px');
          portrait.style.removeProperty('--py');
        });
      }
    }
    reveal(portrait, 'words');
  }
  reveal($$('.about-copy > p'));
  reveal($$('.about-role'), 'left');

  // Books
  $$('.book').forEach(function (book) {
    reveal($('.book-cover', book), 'book');
    reveal($('.book-badge', book), 'pop', 0.5);
    reveal($$('.book-series, .book-subtitle', book));
    reveal($$('.book-copy > p', book));
    reveal($$('.book-meta-item', book), 'zoom');
    reveal($$('.btn-row, .retailer-row, .retailer-note', book));
  });

  // Study guide
  reveal($('.study-cover'), 'zoom');
  var studyDetails = $('.study-details');
  if (studyDetails) {
    Array.prototype.slice.call(studyDetails.children).forEach(function (c) {
      if (c.classList.contains('study-what-includes') || c.classList.contains('study-weeks') || c.classList.contains('section-heading')) return;
      reveal(c);
    });
    reveal($$('.study-tag', studyDetails), 'pop');
    reveal($$('.study-weeks li', studyDetails), 'left');
  }
  var weeks = $('.study-weeks');
  if (weeks) {
    var weekItems = $$('li', weeks);
    onFrame(function () {
      var r = weeks.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      var p = clamp((vh * 0.62 - r.top) / r.height, 0, 1);
      weeks.style.setProperty('--fill', p.toFixed(4));
      var h = weeks.clientHeight || 1;
      weekItems.forEach(function (li) {
        li.classList.toggle('is-lit', (li.offsetTop + li.offsetHeight / 2) / h <= p + 0.001);
      });
    });
  }

  // Speaking: numbers scramble into place as each topic lands.
  $$('.topic-list li').forEach(function (li) {
    var num = $('.num', li);
    if (num) {
      var final = num.textContent;
      li.__onIn = function (rd) {
        var start = performance.now() + rd * 1000, dur = 700;
        (function tick(now) {
          if (now < start) { requestAnimationFrame(tick); return; }
          var t = (now - start) / dur;
          if (t >= 1) { num.textContent = final; return; }
          num.textContent = final.replace(/\d/g, function () { return (Math.random() * 10) | 0; });
          requestAnimationFrame(tick);
        })(performance.now());
      };
    }
    reveal(li, 'left');
  });
  reveal($('.speaking-card'), 'right');

  // Instagram + contact + footer
  reveal($('.instagram-feed'));
  var email = $('.contact-email');
  if (email) {
    splitText(email, 'chars').forEach(function (c, i) {
      c.style.setProperty('--cd', (0.15 + i * 0.022).toFixed(3) + 's');
      c.style.setProperty('--ci', i);
    });
    reveal(email);
  }
  reveal($$('.social-link'));
  reveal($$('.footer-links li, .footer-fine'));

  /* ---------------- book page (the-god-who-sees.html) ---------------- */
  var heroRight = $('.hero-right');
  if (heroRight) {
    var title = $('.hero-title', heroRight);
    if (title) {
      splitText(title, 'chars', { mask: true }).forEach(function (c, i) {
        c.style.setProperty('--cd', (0.35 + i * 0.05).toFixed(3) + 's');
      });
    }
    reveal(heroRight, 'words');
    Array.prototype.slice.call(heroRight.children).forEach(function (c, i) {
      if (c === title) return;
      reveal(c, '', (0.15 + i * 0.12).toFixed(2));
    });
  }
  reveal($('.hero-cover-wrap'), 'book');
  reveal($$('.section-eyebrow'));
  reveal($$('.retailer-card'));
  reveal($$('.section-divider'), 'zoom');
  reveal($$('.notify-banner'));
  reveal($$('.footer > *'));
  if (hero && !heroContent) {
    var heroBg = $('.hero-bg');
    if (heroBg) {
      onFrame(function () {
        if (sy > vh) return;
        heroBg.style.transform = 'translate3d(' + (-ptr.nx * 14).toFixed(2) + 'px,' + (sy * 0.25 - ptr.ny * 10).toFixed(2) + 'px,0) scale(1.12)';
      });
    }
  }

  /* ---------------- 3D tilt covers ---------------- */
  function tilt(container, imgSel, max) {
    if (!container) return;
    var img = $(imgSel, container);
    if (!img) return;
    var w = make('div', 'tilt');
    img.parentNode.insertBefore(w, img);
    w.appendChild(img);
    make('div', 'tilt-edge', w);
    make('div', 'tilt-glare', w);
    if (!finePointer) return;
    container.addEventListener('pointermove', function (e) {
      var r = w.getBoundingClientRect();
      var px = clamp((e.clientX - r.left) / r.width, 0, 1);
      var py = clamp((e.clientY - r.top) / r.height, 0, 1);
      var rx = (0.5 - py) * max * 2, ry = (px - 0.5) * max * 2;
      w.classList.add('is-tilting');
      w.style.transform = 'perspective(1100px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) scale3d(1.04,1.04,1.04)';
      w.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
      w.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      img.style.boxShadow = (-ry * 2.2).toFixed(1) + 'px ' + (34 + rx * 1.5).toFixed(1) + 'px 80px -26px rgba(0,0,0,0.95), 0 0 0 1px rgba(201,164,84,0.25), 0 0 60px -20px rgba(232,192,112,0.35)';
    });
    container.addEventListener('pointerleave', function () {
      w.classList.remove('is-tilting');
      w.style.transform = '';
      img.style.boxShadow = '';
    });
  }
  $$('.book-cover').forEach(function (c) { tilt(c, 'img', 11); });
  tilt($('.study-cover'), '.study-cover-img', 9);
  tilt($('.hero-cover-wrap'), 'img', 12);

  /* ---------------- magnetic buttons + ripple ---------------- */
  $$('.btn, .retailer-pill.is-link, .notify-link, .social-link').forEach(function (b) {
    if (b.closest('.modal-overlay')) return;
    b.addEventListener('pointerdown', function (e) {
      var r = b.getBoundingClientRect();
      var rp = make('span', 'ripple', b);
      rp.style.left = (e.clientX - r.left) + 'px';
      rp.style.top = (e.clientY - r.top) + 'px';
      setTimeout(function () { rp.remove(); }, 800);
    });
    if (!finePointer) return;
    b.classList.add('magnetic');
    b.addEventListener('pointermove', function (e) {
      var r = b.getBoundingClientRect();
      var dx = e.clientX - (r.left + r.width / 2);
      var dy = e.clientY - (r.top + r.height / 2);
      b.style.transform = 'translate(' + (dx * 0.22).toFixed(2) + 'px,' + (dy * 0.34).toFixed(2) + 'px)';
    });
    b.addEventListener('pointerleave', function () { b.style.transform = ''; });
  });

  /* ---------------- cursor ring + glow ---------------- */
  if (finePointer) {
    var glow = make('div', 'cursor-glow', doc.body);
    var ring = make('div', 'cursor-ring', doc.body);
    var dot = make('div', 'cursor-dot', doc.body);
    [glow, ring, dot].forEach(function (n) { n.setAttribute('aria-hidden', 'true'); });
    var rx = ptr.x, ry = ptr.y, gx = ptr.x, gy = ptr.y;
    doc.addEventListener('pointerover', function (e) {
      var t = e.target.closest && e.target.closest('a, button, .tilt, .retailer-card, .topic-list li, [role="button"]');
      ring.classList.toggle('is-hover', !!t);
    });
    doc.addEventListener('pointerdown', function () { ring.classList.add('is-down'); });
    doc.addEventListener('pointerup', function () { ring.classList.remove('is-down'); });
    doc.addEventListener('mouseleave', function () { html.classList.remove('cursor-on'); });
    doc.addEventListener('mouseenter', function () { html.classList.add('cursor-on'); });
    onFrame(function (dt) {
      if (!ptr.seen) return;
      html.classList.add('cursor-on');
      var k = Math.min(1, dt / 16.67);
      rx = lerp(rx, ptr.x, 0.2 * k);
      ry = lerp(ry, ptr.y, 0.2 * k);
      gx = lerp(gx, ptr.x, 0.07 * k);
      gy = lerp(gy, ptr.y, 0.07 * k);
      dot.style.transform = 'translate3d(' + ptr.x + 'px,' + ptr.y + 'px,0)';
      ring.style.transform = 'translate3d(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px,0)';
      glow.style.transform = 'translate3d(' + gx.toFixed(1) + 'px,' + gy.toFixed(1) + 'px,0)';
    });
  }

  /* ---------------- page-to-page veil ---------------- */
  doc.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a');
    if (!a || a.hasAttribute('download')) return;
    if (a.target && a.target !== '_self') return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /^(mailto|tel|javascript|sms):/i.test(href)) return;
    var url;
    try { url = new URL(a.href, location.href); } catch (err) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    if (/\.(pdf|zip|mp4|mp3|png|jpe?g|svg)$/i.test(url.pathname)) return;
    e.preventDefault();
    try { sessionStorage.setItem('mg-veil', '1'); } catch (err) {}
    html.classList.add('veil-leave');
    setTimeout(function () { location.href = a.href; }, 400);
  });

  /* ---------------- the one loop ---------------- */
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(50, now - last);
    last = now;
    sy = window.scrollY;
    velocity = lerp(velocity, sy - lastSy, 0.25);
    ptr.nx = lerp(ptr.nx, ptr.tx, 0.06);
    ptr.ny = lerp(ptr.ny, ptr.ty, 0.06);
    ptr.vx *= 0.85;
    ptr.vy *= 0.85;
    for (var i = 0; i < frameTasks.length; i++) frameTasks[i](dt);
    lastSy = sy;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
