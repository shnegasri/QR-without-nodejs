/* =========================================================
   theme.js — Light / dark theme with persistence
   ========================================================= */
(function () {
  "use strict";

  var STORAGE_KEY = "theme";
  var root = document.documentElement;
  var toggle = null;
  var media = null;

  function preferredTheme() {
    var saved = window.QRStorage.getJSON(STORAGE_KEY, null);
    if (saved === "light" || saved === "dark") return saved;
    if (media && media.matches) return "dark";
    return "light";
  }

  function apply(theme, persist) {
    var next = theme === "dark" ? "dark" : "light";
    root.setAttribute("data-theme", next);
    if (toggle) {
      var isDark = next === "dark";
      toggle.setAttribute("aria-pressed", String(isDark));
      toggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
      toggle.title = isDark ? "Switch to light mode" : "Switch to dark mode";
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "dark" ? "#071725" : "#0B1F33");
    if (persist) window.QRStorage.setJSON(STORAGE_KEY, next);
  }

  function init() {
    toggle = document.getElementById("theme-toggle");
    if (window.matchMedia) {
      media = window.matchMedia("(prefers-color-scheme: dark)");
      if (media.addEventListener) {
        media.addEventListener("change", function () {
          var explicit = window.QRStorage.getJSON(STORAGE_KEY, null);
          if (explicit !== "light" && explicit !== "dark") apply(preferredTheme(), false);
        });
      }
    }
    apply(preferredTheme(), false);
    if (toggle) {
      toggle.addEventListener("click", function () {
        var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
        apply(next, true);
        if (window.UI && typeof window.UI.toast === "function") {
          window.UI.toast(next === "dark" ? "Dark mode enabled" : "Light mode enabled", "info");
        }
      });
    }
  }

  window.QRTheme = {
    init: init,
    apply: apply,
    get: function () { return root.getAttribute("data-theme") || "light"; }
  };
})();
