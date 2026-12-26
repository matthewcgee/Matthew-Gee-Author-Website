/* ===========================================================
   Matthew C. Gee — Motion Layer
   Dependency-free. Runs one requestAnimationFrame loop for the
   scroll-linked effects; nothing here follows the pointer. Does
   nothing when the visitor prefers reduced motion.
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

  /* Split an element's text into words, keeping inline
     elements (em, strong) intact. Returns the animatable spans. */
  function splitText(root, opts) {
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
            var s = piece(p);
            frag.appendChild(s.outer);
            out.push(s.inner);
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
  var docH = html.scrollHeight;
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

  /* ---------------- reveal on scroll ---------------- */
  var KEEP = { words: 1 };
  function landIn(t, i) {
    if (t.classList.contains('is-in')) return;
    var rd = i * 0.06 + (parseFloat(t.getAttribute('data-reveal-delay')) || 0);
    t.style.setProperty('--rd', rd.toFixed(3) + 's');
    t.classList.add('is-in');
    io.unobserve(t);
    if (t.__onIn) t.__onIn(rd);
    var type = t.getAttribute('data-reveal');
    // Hand the element back to its own styles once it has landed, so
    // hover effects are not slowed by reveal transitions.
    if (!KEEP[type] && !t.classList.contains('eyebrow')) {
      setTimeout(function () {
        t.removeAttribute('data-reveal');
        t.style.removeProperty('--rd');
      }, (rd + 1.1) * 1000);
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
      if (t.classList.contains('is-in')) return;
      var r = t.getBoundingClientRect();
      // Sections skipped by a jump link land at once and add no delay.
      if (r.top < vh) landIn(t, r.bottom > 0 ? i++ : 0);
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
    var words = splitText(heading, { mask: true });
    heading.__onIn = function (rd) {
      words.forEach(function (w, i) { w.style.setProperty('--cd', (rd + i * (stagger || 0.04)).toFixed(3) + 's'); });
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
    // Name: each word rises from behind a line, once.
    var nameEl = $('.hero-name', hero);
    if (nameEl) {
      splitText(nameEl, { mask: true }).forEach(function (c, i) {
        c.style.setProperty('--cd', (0.15 + i * 0.09).toFixed(3) + 's');
      });
    }
    setTimeout(function () { hero.classList.add('is-in'); }, hasIntro ? 1150 : 100);

    if (rootsSvg) setupRoots(rootsSvg);

    // Scrolling away: the copy fades and the roots sink very slightly.
    var heroH = hero.offsetHeight;
    window.addEventListener('resize', function () { heroH = hero.offsetHeight; }, { passive: true });
    onFrame(function () {
      if (sy > heroH * 1.1) return;
      heroContent.style.opacity = clamp(1.15 - (sy / heroH) * 1.35, 0, 1).toFixed(3);
      if (rootsSvg) rootsSvg.style.transform = 'translate3d(-50%,' + (sy * 0.1).toFixed(2) + 'px,0)';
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

  }

  /* ---------------- section reveals (home + book page) ---------------- */
  $$('.eyebrow').forEach(function (e) { if (!e.closest('.hero')) reveal(e); });
  $$('.section-heading, .section-headline').forEach(function (h) { revealWords(h); });
  $$('.book-title').forEach(function (h) { revealWords(h); });
  reveal($$('.section-intro, .section-body'));

  // About
  var portrait = $('.about-portrait');
  if (portrait) {
    var pimg = $('img', portrait);
    if (pimg) {
      var mask = make('div', 'portrait-mask');
      pimg.parentNode.insertBefore(mask, pimg);
      mask.appendChild(pimg);
    }
    reveal(portrait, 'words');
  }
  reveal($$('.about-copy > p'));
  reveal($$('.about-role'));

  // Books
  $$('.book').forEach(function (book) {
    reveal($('.book-cover', book), 'fade');
    reveal($('.book-badge', book), 'fade', 0.2);
    reveal($$('.book-series, .book-subtitle', book));
    reveal($$('.book-copy > p', book));
    reveal($$('.book-meta-item', book));
    reveal($$('.btn-row, .retailer-row, .retailer-note', book));
  });

  // Study guide
  reveal($('.study-cover'), 'fade');
  var studyDetails = $('.study-details');
  if (studyDetails) {
    Array.prototype.slice.call(studyDetails.children).forEach(function (c) {
      if (c.classList.contains('study-what-includes') || c.classList.contains('study-weeks') || c.classList.contains('section-heading')) return;
      reveal(c);
    });
    reveal($$('.study-tag', studyDetails), 'fade');
    reveal($$('.study-weeks li', studyDetails));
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

  // Speaking
  reveal($$('.topic-list li'));
  reveal($('.speaking-card'));

  // Instagram + contact + footer
  reveal($('.instagram-feed'), 'fade');
  reveal($('.contact-email'));
  reveal($$('.social-link'));
  reveal($$('.footer-links li, .footer-fine'));

  /* ---------------- book page (the-god-who-sees.html) ---------------- */
  var heroRight = $('.hero-right');
  if (heroRight) {
    var title = $('.hero-title', heroRight);
    if (title) {
      splitText(title, { mask: true }).forEach(function (c, i) {
        c.style.setProperty('--cd', (0.2 + i * 0.07).toFixed(3) + 's');
      });
    }
    reveal(heroRight, 'words');
    Array.prototype.slice.call(heroRight.children).forEach(function (c, i) {
      if (c === title) return;
      reveal(c, '', (0.1 + i * 0.07).toFixed(2));
    });
  }
  reveal($('.hero-cover-wrap'));
  reveal($$('.section-eyebrow'));
  reveal($$('.retailer-card'));
  reveal($$('.section-divider'), 'fade');
  reveal($$('.notify-banner'));
  reveal($$('.footer > *'));
  if (hero && !heroContent) {
    var heroBg = $('.hero-bg');
    if (heroBg) {
      onFrame(function () {
        if (sy > vh) return;
        heroBg.style.transform = 'translate3d(0,' + (sy * 0.12).toFixed(2) + 'px,0)';
      });
    }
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
    setTimeout(function () { location.href = a.href; }, 270);
  });

  /* ---------------- the one loop ---------------- */
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(50, now - last);
    last = now;
    sy = window.scrollY;
    for (var i = 0; i < frameTasks.length; i++) frameTasks[i](dt);
    lastSy = sy;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
