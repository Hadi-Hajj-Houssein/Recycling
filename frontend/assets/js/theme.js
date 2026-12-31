// Runs before the page is drawn, so the right theme shows from the first moment.
(function () {
  var saved = null;
  try { saved = localStorage.getItem("ecocollect-theme"); } catch (e) { /* storage is blocked */ }
  var dark = window.matchMedia("(prefers-color-scheme: dark)");
  function apply() { document.documentElement.dataset.theme = saved || (dark.matches ? "dark" : "light"); }
  apply();
  dark.addEventListener("change", apply);
  window.toggleTheme = function () {
    saved = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("ecocollect-theme", saved); } catch (e) { /* it still works for this page */ }
    apply();
    return saved;
  };
})();
// The browser may skip the page change animation, for example on a slow page. That isn't an error.
["pagereveal", "pageswap"].forEach(function (name) {
  window.addEventListener(name, function (event) {
    var t = event.viewTransition;
    if (t) [t.ready, t.finished, t.updateCallbackDone].forEach(function (p) { if (p) p.catch(function () {}); });
  });
});
window.addEventListener("unhandledrejection", function (event) {
  if (/transition was (aborted|skipped)/i.test(event.reason && event.reason.message)) event.preventDefault();
});
