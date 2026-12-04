// Work page: the horizontal project slides. Keeps one slide active (others inert), labels the
// previous/next buttons, steps on arrow keys or a click on either half of the stage, and
// joins neighbouring cards' diagonal edges mid-swipe.
(() => {
  const track = document.querySelector(".project-track");
  const cards = Array.from(track.children);
  const stories = document.querySelectorAll("[data-story]");

  const nav = document.querySelector(".project-navigation");
  const status = nav.querySelector('[role="status"]');
  const buttons = nav.querySelectorAll("[data-project-step]");
  const hero = track.closest(".work-hero");
  const controls = "a, button, input, label, select, textarea, [contenteditable=true]";
  let active = -1;
  let hoverPoint;
  let press;

  function directionAt(target, x) {
    if (!target || !hero.contains(target) || target.closest(controls)) return 0;
    const bounds = track.getBoundingClientRect();
    const direction = x < bounds.left + bounds.width / 2 ? -1 : 1;
    return cards[active + direction] ? direction : 0;
  }

  function updateCursor() {
    const direction = hoverPoint && directionAt(document.elementFromPoint(hoverPoint.x, hoverPoint.y), hoverPoint.x);
    if (direction) hero.dataset.direction = direction < 0 ? "previous" : "next";
    else delete hero.dataset.direction;
  }

  function sync() {
    const index = Math.max(0, Math.min(cards.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
    const offset = cards[index].getBoundingClientRect().left - track.getBoundingClientRect().left;
    const between = Math.abs(offset) > 1 && (offset > 0 ? index > 0 : index < cards.length - 1);
    track.toggleAttribute("data-between-slides", between);
    if (index === active) return;
    active = index;
    cards.forEach((card, i) => {
      if (i !== active && card.contains(document.activeElement)) track.focus({ preventScroll: true });
      card.inert = i !== active;
    });
    stories.forEach((story, i) => { story.hidden = i !== active; });
    document.dispatchEvent(new Event("surfacechange"));
    updateCursor();
    status.textContent = `${active + 1} of ${cards.length}`;
    status.setAttribute("aria-label", `Project ${active + 1} of ${cards.length}: ${cards[active].querySelector("h2").textContent}`);
    for (const button of buttons) {
      const next = active + Number(button.dataset.projectStep);
      const destination = cards[next]?.querySelector("h2").textContent || "";
      const direction = next < active ? "Previous project" : "Next project";
      button.querySelector(".step-title").textContent = destination;
      button.setAttribute("aria-label", destination ? direction + ": " + destination : direction);
      button.setAttribute("aria-disabled", String(!destination));
    }
  }

  function step(amount) {
    const next = active + amount;
    if (next >= 0 && next < cards.length) track.scrollTo({ left: next * track.clientWidth });
  }

  hero.addEventListener("pointermove", event => {
    if (event.pointerType === "touch") return;
    hoverPoint = { x: event.clientX, y: event.clientY };
    updateCursor();
  });
  hero.addEventListener("pointerleave", () => {
    hoverPoint = null;
    updateCursor();
  });
  hero.addEventListener("pointerdown", event => {
    press = event.isPrimary && event.button === 0
      ? { x: event.clientX, y: event.clientY, project: active }
      : null;
  });
  hero.addEventListener("pointercancel", () => { press = null; });
  hero.addEventListener("click", event => {
    const start = press;
    press = null;
    if (!start || start.project !== active || event.defaultPrevented || !window.getSelection().isCollapsed) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
    const direction = directionAt(event.target, event.clientX);
    if (direction) step(direction);
  });

  for (const button of buttons) {
    button.addEventListener("click", () => step(Number(button.dataset.projectStep)));
  }
  track.addEventListener("keydown", event => {
    if (event.target !== track) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }
  });
  track.addEventListener("scroll", sync, { passive: true });
  // Each summary can wrap differently. Join its right tip to the next left tip.
  const summaries = cards.map(card => card.querySelector(".case-summary"));
  function connectDiagonals() {
    const edges = summaries.map(summary => {
      const top = summary.getBoundingClientRect().top;
      const borderHeight = parseFloat(getComputedStyle(summary, "::before").height);
      return { right: top, left: top + borderHeight - 1 };
    });
    cards.slice(0, -1).forEach((card, i) => {
      const from = edges[i].right;
      const to = edges[i + 1].left;
      card.style.setProperty("--seam-top", Math.min(from, to) - card.getBoundingClientRect().top + "px");
      card.style.setProperty("--seam-height", Math.abs(from - to) + 1 + "px");
    });
  }
  const layoutObserver = new ResizeObserver(() => {
    connectDiagonals();
    sync();
  });
  layoutObserver.observe(track);
  summaries.forEach(summary => layoutObserver.observe(summary, { box: "border-box" }));
  track.tabIndex = 0;
  track.setAttribute("aria-roledescription", "carousel");
  nav.hidden = false;
  connectDiagonals();
  sync();
})();
