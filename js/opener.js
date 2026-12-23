/* ===========================================================
   Matthew C. Gee — Trailer opener
   Plays the current book trailer full screen on the first visit of
   each session, and again from any [data-open-trailer] button.
   Starts muted (browsers block autoplay with sound). Fires
   'mg:intro-end' on document when the site is uncovered.
   =========================================================== */
(function () {
  'use strict';
  var html = document.documentElement;
  var intro = document.getElementById('intro');
  if (!intro) { html.classList.remove('has-intro'); return; }

  var video = document.getElementById('introVideo');
  var soundBtn = document.getElementById('introSound');
  var enterBtn = document.getElementById('introEnter');
  var playBtn = document.getElementById('introPlay');
  var bar = document.getElementById('introBar');
  var behind = document.querySelectorAll('.site-header, main, .site-footer');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isOpen = false;
  var opener = null;

  function setSound(on) {
    video.muted = !on;
    soundBtn.classList.toggle('is-on', on);
    soundBtn.querySelector('span').textContent = on ? 'Sound on' : 'Tap for sound';
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function play() {
    var p = video.play();
    if (p && p.catch) {
      p.catch(function (err) {
        if (isOpen && err && err.name === 'NotAllowedError') intro.classList.add('needs-play');
      });
    }
  }

  function open(withSound) {
    if (isOpen) return;
    isOpen = true;
    if (!video.getAttribute('src')) {
      var c = navigator.connection;
      var small = window.innerWidth <= 900 || (c && c.saveData);
      video.src = small ? video.dataset.srcSmall : video.dataset.src;
    }
    intro.classList.remove('is-leaving', 'needs-play');
    html.classList.add('intro-open');
    behind.forEach(function (n) { n.inert = true; });
    try { video.currentTime = 0; } catch (e) {}
    setSound(withSound);
    intro.focus({ preventScroll: true });
    play();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    intro.classList.add('is-leaving');
    behind.forEach(function (n) { n.inert = false; });
    document.dispatchEvent(new CustomEvent('mg:intro-end'));
    video.pause();
    if (opener) { opener.focus({ preventScroll: true }); opener = null; }
    setTimeout(function () {
      if (isOpen) return;
      html.classList.remove('has-intro', 'intro-open');
      intro.classList.remove('is-leaving');
    }, reduce ? 0 : 1150);
  }

  enterBtn.addEventListener('click', close);
  video.addEventListener('ended', close);
  soundBtn.addEventListener('click', function () { setSound(video.muted); play(); });
  playBtn.addEventListener('click', function () { setSound(true); play(); });
  video.addEventListener('playing', function () { intro.classList.remove('needs-play'); });
  video.addEventListener('timeupdate', function () {
    if (video.duration) bar.style.transform = 'scaleX(' + (video.currentTime / video.duration).toFixed(4) + ')';
  });
  document.addEventListener('visibilitychange', function () {
    if (!isOpen) return;
    if (document.hidden) video.pause(); else play();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen) close();
  });
  document.querySelectorAll('[data-open-trailer]').forEach(function (b) {
    b.addEventListener('click', function () { opener = b; open(true); });
  });

  window.__mgOpenerReady = true;
  if (html.classList.contains('has-intro')) open(false);
})();
