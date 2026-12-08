'use strict';
/* Story Studio — shared helpers.
   Persian digits, HTML escaping and date labels used by every module. */
window.StudioUtils = (() => {
  /* 1234 -> ۱۲۳۴ */
  const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]);

  /* Escape untrusted strings before injecting them into HTML. */
  const esc = (s) => String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

  /* Gregorian date, Persian wording: '2026-12-21' -> '۳۰ آذر'. */
  const dateLabel = (iso) => new Intl.DateTimeFormat('fa-IR', {
    calendar: 'gregory', day: 'numeric', month: 'long',
  }).format(new Date(iso + 'T12:00:00Z'));

  /* Whole days between two ISO dates (a - b), independent of time zones. */
  const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);

  return { fa, esc, dateLabel, dayDiff };
})();
