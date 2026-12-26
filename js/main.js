window.addEventListener('load', function () { window.scrollTo(0, 0); });

document.addEventListener('DOMContentLoaded', function () {
  // Footer year
  var yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // Smooth scroll for internal anchor links (replaces CSS scroll-behavior:smooth
  // so programmatic snap-to-top is never accidentally animated).
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      var target = document.querySelector(this.getAttribute('href'));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  // Mobile nav toggle
  var toggle = document.getElementById('navToggle');
  var links = document.getElementById('navLinks');

  if (toggle && links) {
    toggle.addEventListener('click', function () {
      var isOpen = links.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    links.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        links.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // ---------- Popups ----------
  // Wires one popup: close button, click outside, Escape. Returns its open function.
  function setupModal(modal, closeIds, onClose) {
    function close() {
      if (modal.hidden) return;
      if (onClose) onClose();
      modal.classList.remove('is-visible');
      window.setTimeout(function () { modal.hidden = true; }, 300);
    }
    closeIds.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', close);
    });
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    return function () {
      modal.hidden = false;
      requestAnimationFrame(function () { modal.classList.add('is-visible'); });
    };
  }

  // Trailer popup. The new book's trailer opens on every visit, muted because
  // browsers block sound until the visitor taps. The buttons in the Books
  // section reopen either trailer with sound.
  var small = window.innerWidth <= 900;
  var TRAILERS = {
    scan: {
      src: small ? 'videos/what-the-scan-couldnt-see-trailer-720.mp4' : 'videos/what-the-scan-couldnt-see-trailer.mp4',
      poster: 'images/what-the-scan-couldnt-see-poster.jpg'
    },
    tgws: { src: 'videos/the-god-who-sees-trailer.mp4', poster: '' }
  };
  var trailerModal = document.getElementById('announcementModal');
  var openTrailer = null;
  if (trailerModal) {
    var video = document.getElementById('promoVideo');
    var unmuteBtn = document.getElementById('unmuteBtn');
    var showTrailer = setupModal(trailerModal, ['announcementClose'], function () { video.pause(); });

    openTrailer = function (name, withSound) {
      var t = TRAILERS[name];
      if (video.getAttribute('src') !== t.src) {
        if (t.poster) video.poster = t.poster; else video.removeAttribute('poster');
        video.src = t.src;
      } else {
        video.currentTime = 0;
      }
      video.muted = !withSound;
      unmuteBtn.classList.toggle('is-hidden', withSound);
      showTrailer();
      video.play().catch(function () {});
    };
    unmuteBtn.addEventListener('click', function () {
      video.muted = false;
      video.play().catch(function () {});
      unmuteBtn.classList.add('is-hidden');
    });
    document.querySelectorAll('[data-trailer]').forEach(function (b) {
      b.addEventListener('click', function () { openTrailer(b.getAttribute('data-trailer'), true); });
    });
  }

  // What opens on arrival: Sept 11 and Election Day have their own popups;
  // every other day it is the new trailer.
  var now = new Date();
  var isSept11   = (now.getMonth() === 8  && now.getDate() === 11); // Sep 11
  var isElection = (now.getMonth() === 10 && now.getDate() === 3);  // Nov 3
  var arrival = openTrailer && function () { openTrailer('scan', false); };
  if (isSept11)        arrival = setupModal(document.getElementById('sept11Modal'), ['sept11Close']);
  else if (isElection) arrival = setupModal(document.getElementById('electionModal'), ['electionClose', 'electionCta']);
  if (arrival) {
    window.setTimeout(arrival, 600 + (document.documentElement.classList.contains('has-intro') ? 1500 : 0));
  }
});
