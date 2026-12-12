/* Applies the saved theme before the first paint so there is no flash. */
(function () {
  try {
    var saved = localStorage.getItem("solektra.theme");
    var dark = saved === "dark" || ((saved === null || saved === "system") && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) document.documentElement.classList.add("dark");
  } catch (error) {
    /* Storage can be unavailable. The light theme is used. */
  }
})();
