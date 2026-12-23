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

  // Special modals open by themselves on Sept 11 and Election Day. The rest of the
  // year this is The God Who Sees trailer, opened from its button in the Books section.
  var now = new Date();
  var isSept11    = (now.getMonth() === 8  && now.getDate() === 11); // Sep 11
  var isElection  = (now.getMonth() === 10 && now.getDate() === 3);  // Nov 3
  var modalId, closeId;
  if (isSept11)   { modalId = 'sept11Modal';   closeId = 'sept11Close'; }
  else if (isElection) { modalId = 'electionModal'; closeId = 'electionClose'; }
  else            { modalId = 'announcementModal'; closeId = 'announcementClose'; }

  var modal = document.getElementById(modalId);
  if (modal) {
    var closeBtn = document.getElementById(closeId);
    var dismissBtn = document.getElementById('announcementDismiss');
    var ctaLink = document.getElementById(isElection ? 'electionCta' : 'announcementCta');

    function closeModal() {
      modal.classList.remove('is-visible');
      window.setTimeout(function () {
        modal.hidden = true;
      }, 300);
    }

    function openModal() {
      modal.hidden = false;
      requestAnimationFrame(function () {
        modal.classList.add('is-visible');
      });

      // Video modal: autoplay muted, unmute button
      var video = document.getElementById('promoVideo');
      var unmuteBtn = document.getElementById('unmuteBtn');
      if (video) {
        if (modalId === 'announcementModal') {
          // Opened by a click, so sound is allowed.
          video.muted = false;
          if (unmuteBtn) unmuteBtn.classList.add('is-hidden');
        }
        video.play().catch(function () {});
        if (unmuteBtn) {
          unmuteBtn.addEventListener('click', function () {
            video.muted = false;
            video.play().catch(function () {});
            unmuteBtn.classList.add('is-hidden');
          });
        }
      }
    }

    var trailerBtn = document.getElementById('tgwsTrailerBtn');
    if (trailerBtn && modalId !== 'announcementModal') trailerBtn.remove();
    if (modalId === 'announcementModal') {
      if (trailerBtn) trailerBtn.addEventListener('click', openModal);
    } else if (document.documentElement.classList.contains('has-intro')) {
      document.addEventListener('mg:intro-end', function () { window.setTimeout(openModal, 1400); }, { once: true });
    } else {
      window.setTimeout(openModal, 600);
    }

    function stopVideo() {
      var video = document.getElementById('promoVideo');
      if (video) { video.pause(); video.currentTime = 0; }
    }

    [closeBtn, dismissBtn, ctaLink].forEach(function (el) {
      if (el) {
        el.addEventListener('click', function () { stopVideo(); closeModal(); });
      }
    });

    modal.addEventListener('click', function (event) {
      if (event.target === modal) {
        stopVideo();
        closeModal();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !modal.hidden) {
        stopVideo();
        closeModal();
      }
    });
  }
});
