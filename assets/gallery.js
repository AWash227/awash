// Work page: full-screen screenshot gallery. Opens from the device frame and steps through
// the desktop, tablet and phone views by arrow buttons, arrow keys or swipe.
(() => {
  const gallery = document.querySelector("#project-gallery");
  const image = gallery.querySelector("img");
  const status = gallery.querySelector("[role=status]");
  const surface = gallery.querySelector(".gallery-surface");
  let swipeStart;
  let views;
  let screen;
  let idleTimer;
  let index = 0;

  function showActiveControls() {
    clearTimeout(idleTimer);
    gallery.classList.remove("idle");
    idleTimer = setTimeout(() => gallery.classList.add("idle"), 1800);
  }

  gallery.addEventListener("click", showActiveControls);
  gallery.addEventListener("pointermove", showActiveControls);
  gallery.addEventListener("keydown", showActiveControls);
  gallery.addEventListener("close", () => clearTimeout(idleTimer));

  function showSlide() {
    const device = views[index].value;
    const dark = document.documentElement.dataset.theme === "dark";
    image.src = screen.dataset.imagePrefix + "-" + device + "-" + (dark ? "dark" : "light") + ".webp";
    status.textContent = views[index].getAttribute("aria-label");
  }

  function step(amount) {
    index = (index + amount + views.length) % views.length;
    showSlide();
  }

  surface.addEventListener("touchstart", event => {
    swipeStart = event.touches.length === 1 && !(window.visualViewport?.scale > 1)
      ? event.touches[0] : null;
  }, { passive: true });
  surface.addEventListener("touchcancel", () => { swipeStart = null; });
  surface.addEventListener("touchend", event => {
    const start = swipeStart;
    swipeStart = null;
    if (!start || event.touches.length) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      step(dx < 0 ? 1 : -1);
      showActiveControls();
    }
  }, { passive: true });

  for (const opener of document.querySelectorAll(".gallery-open")) {
    opener.hidden = false;
    opener.addEventListener("click", () => {
      const card = opener.closest(".case-study");
      views = Array.from(card.querySelectorAll(".device-switcher input"));
      screen = card.querySelector(".case-backdrop");
      gallery.setAttribute("aria-label", opener.getAttribute("aria-label").replace(/^Open /, ""));
      image.alt = screen.dataset.imageAlt;
      index = Math.max(0, views.findIndex(view => view.checked));
      showSlide();
      opener.focus();
      gallery.showModal();
      showActiveControls();
    });
  }
  for (const control of gallery.querySelectorAll("[data-step]")) {
    control.addEventListener("click", () => step(Number(control.dataset.step)));
  }
  gallery.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }
  });
})();
