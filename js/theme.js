'use strict';
/* Runs before the page paints (not deferred) so there is no flash of the
 * wrong theme. The choice ('system' | 'light' | 'dark') is a display
 * preference, kept in localStorage; it holds no statement data. */
(function () {
    var pref = 'system';
    try { pref = localStorage.getItem('dakhil-theme') || 'system'; } catch (e) { /* private mode */ }
    var dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}());
