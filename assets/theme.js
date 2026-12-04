// Light/dark theme (saved preference, else the system setting), the browser's address-bar
// color, and the work page's device screenshots, which come in light and dark versions.
(() => {
  // Focus can move to the carousel after a pointer-initiated slide change.
  document.addEventListener("pointerdown", () => {
    document.documentElement.dataset.pointerFocus = "";
  }, true);
  document.addEventListener("keydown", () => {
    delete document.documentElement.dataset.pointerFocus;
  }, true);

  const key = "awash-theme";
  const system = matchMedia("(prefers-color-scheme: dark)");
  let preference;
  const mobile = matchMedia("(max-width: 39.99rem)");
  const tablet = matchMedia("(max-width: 63.99rem)");

  const previews = new WeakMap();

  function loadImage(screen, state, device, theme) {
    const url = screen.dataset.imagePrefix + "-" + device + "-" + theme + ".webp";
    if (!state.images.has(url)) {
      const image = new Image();
      image.alt = screen.dataset.imageAlt;
      image.draggable = false;
      image.src = url;
      state.images.set(url, image.decode().then(() => image).catch(() => {
        state.images.delete(url);
        return null;
      }));
    }
    return state.images.get(url);
  }

  async function showPreview(card, controls, device, theme) {
    const screen = card.querySelector(".case-backdrop");
    let state = previews.get(card);
    if (!state) {
      state = { images: new Map(), request: 0 };
      previews.set(card, state);
      card.dataset.preview = device;
    }
    const request = ++state.request;
    controls.querySelector(`[value="${device}"]`).checked = true;
    controls.hidden = false;
    const image = await loadImage(screen, state, device, theme);
    if (!image || state.request !== request) return;
    // Commit the decoded pixels and their matching frame in the same paint.
    if (screen.firstElementChild !== image) screen.replaceChildren(image);
    card.dataset.preview = device;
    for (const view of controls.querySelectorAll("input")) {
      loadImage(screen, state, view.value, theme);
    }
  }

  function updatePreview(dark) {
    for (const card of document.querySelectorAll(".case-study")) {
      const controls = card.querySelector(".device-switcher");
      if (!controls) continue;
      const device = card.dataset.chosenDevice || (mobile.matches ? "mobile" : tablet.matches ? "tablet" : "desktop");
      showPreview(card, controls, device, dark ? "dark" : "light");
    }
  }

  function restore() {
    try {
      const saved = localStorage.getItem(key);
      preference = saved === "light" || saved === "dark" ? saved : null;
    } catch {
      // Storage can be unavailable in private browsing.
    }
    apply();
  }

  // Match the browser's address bar to whatever surface is behind the top bar right now.
  function syncThemeColor() {
    const meta = document.querySelector('meta[name="theme-color"]');
    const header = document.body?.querySelector("header");
    if (!header) return;
    const surface = getComputedStyle(header, "::before").backgroundColor;
    const transparent = !surface || surface === "transparent" || /rgba\(.*,\s*0\)$/.test(surface);
    meta.content = transparent ? getComputedStyle(document.body).backgroundColor : surface;
  }

  function apply() {
    const dark = preference ? preference === "dark" : system.matches;
    const theme = dark ? "dark" : "light";
    // Theme changes are instant; only slide changes fade the top bar.
    document.documentElement.dataset.themeSwitching = "";
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = dark ? "#111111" : "#faf9f5";
    syncThemeColor();
    requestAnimationFrame(() => { delete document.documentElement.dataset.themeSwitching; });
    updatePreview(dark);
    const button = document.getElementById("theme-toggle");
    if (button) {
      button.hidden = false;
      button.setAttribute("aria-pressed", String(dark));
      button.title = dark ? "Switch to light mode" : "Switch to dark mode";
    }
  }

  restore();
  // The top bar's color fades between slides; settle on its final color, or follow at once without motion.
  document.addEventListener("transitionend", event => {
    if (event.propertyName === "background-color" && event.target.matches?.("header, .work-hero")) syncThemeColor();
  });
  document.addEventListener("surfacechange", () => requestAnimationFrame(syncThemeColor));
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    for (const controls of document.querySelectorAll(".device-switcher")) {
      controls.addEventListener("change", event => {
        controls.closest(".case-study").dataset.chosenDevice = event.target.value;
        apply();
      });
    }
    mobile.addEventListener("change", apply);
    tablet.addEventListener("change", apply);
    document.getElementById("theme-toggle").addEventListener("click", () => {
      preference = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(key, preference);
      } catch {
        // The toggle still works for the current page.
      }
      apply();
    });
  });
  system.addEventListener("change", apply);
  window.addEventListener("storage", restore);
  window.addEventListener("pageshow", restore);
})();
