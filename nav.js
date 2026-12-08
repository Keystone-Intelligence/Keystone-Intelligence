/* Services dropdown in the site header.
   Without this script the panel still opens on hover and keyboard focus
   (see site.css). With it, the button also toggles on click, reports its
   state through aria-expanded, and closes on Escape, on an outside click,
   or when focus leaves the menu. */
(function () {
  'use strict';
  var menus = document.querySelectorAll('.nav-dd');
  if (!menus.length) return;

  menus.forEach(function (menu) {
    var btn = menu.querySelector('.nav-dd__btn');
    if (!btn) return;
    menu.setAttribute('data-enhanced', '');

    function setOpen(open) {
      menu.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    btn.addEventListener('click', function () {
      setOpen(!menu.classList.contains('is-open'));
    });

    menu.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('is-open')) {
        setOpen(false);
        btn.focus();
      }
    });

    menu.addEventListener('focusout', function (e) {
      if (!menu.contains(e.relatedTarget)) setOpen(false);
    });

    document.addEventListener('click', function (e) {
      if (!menu.contains(e.target)) setOpen(false);
    });
  });
})();

/* GA4 booking_click, on every page.
   Fires on any link to the booking calendar: header, hero, CTA band, footer,
   service pages and the business check results. gtag only exists once a
   visitor has accepted analytics cookies (consent.js), so nothing is sent
   before that; checking at click time also covers visitors who accept part
   way through a visit. Same event name and parameters as the old keystone.js,
   so the GA4 reports carry on. */
(function () {
  'use strict';
  var BOOKING = 'calendar.google.com/calendar/appointments/schedules/';
  function where(a) {
    if (a.closest('.site-header')) return 'navigation';
    if (a.closest('.site-footer')) return 'footer';
    if (a.closest('.cta')) return 'cta_band';
    if (a.closest('#ck-app')) return 'check_results';
    if (a.closest('.svc-hero, .hero, .ck-hero, .lc-hero')) return 'hero';
    return 'other';
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="' + BOOKING + '"]');
    if (!a || !window.__kigGa || typeof window.gtag !== 'function') return;
    var params = {
      event_category: 'Lead Generation',
      event_label: (a.innerText || a.textContent || '').trim() || 'Book a call',
      cta_location: where(a)
    };
    var check = document.querySelector('[data-quiz-name]');
    if (check) params.quiz_name = check.getAttribute('data-quiz-name');
    try { window.gtag('event', 'booking_click', params); } catch (err) {}
  });
})();

/* Keep the UTM values from the landing URL for the rest of the visit, so a
   business check can send them with the lead even when the visitor arrived on
   another page (a LinkedIn post linking to /checks, say). Session only, cleared
   when the tab closes; holds campaign names, nothing about the visitor. */
(function () {
  'use strict';
  try {
    var q = new URLSearchParams(location.search), keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'], o = {}, n = 0;
    keys.forEach(function (k) { var v = q.get(k); if (v) { o[k] = v.slice(0, 100); n++; } });
    if (n) sessionStorage.setItem('kig_utm', JSON.stringify(o));
  } catch (e) {}
})();
