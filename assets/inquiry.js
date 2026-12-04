// Inquiry form on the home page.
//
// API contract (point the form's `action` attribute in index.html at it):
//   POST <action>
//   Content-Type: application/json
//   { "topic": "project" | "full-time" | "client" | "",
//     "name": string, "email": string, "message": string,
//     "page": string }                        // URL the form was sent from
//   Any 2xx response counts as delivered. The site is static, so the API
//   must allow this site's origin (CORS) for POST with a JSON body.
//
// A hidden "website" field catches bots: if it has a value, the form pretends
// to succeed and sends nothing.
(() => {
  const form = document.querySelector(".inquiry-form");
  if (!form) return;
  const status = form.querySelector(".inquiry-status");
  const button = form.querySelector("button[type=submit]");
  const message = form.elements.message;
  const topics = {
    "#project": { topic: "project", hint: "What do you want built or fixed, and by when?" },
    "#employment": { topic: "full-time", hint: "Tell me about the role and the team." },
    "#clients": { topic: "client", hint: "What do you need?" },
  };

  function syncTopic() {
    const current = topics[location.hash];
    if (!current) return;
    form.elements.topic.value = current.topic;
    message.placeholder = current.hint;
  }

  function say(text, tone) {
    status.textContent = text;
    status.dataset.tone = tone || "";
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const invalid = [...form.elements].find(field => field.willValidate && !field.checkValidity());
    if (invalid) {
      invalid.focus();
      say(invalid.name === "email" && invalid.value ? "That email address doesn’t look right." : "Please fill in your " + invalid.name + ".", "error");
      return;
    }
    if (form.elements.website.value) {
      form.classList.add("sent");
      say("Thanks. I’ll get back to you by email.", "ok");
      return;
    }
    const endpoint = form.getAttribute("action");
    if (!endpoint) {
      say("This form isn’t connected yet. Please check back soon.", "error");
      return;
    }
    button.disabled = true;
    say("Sending…");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: form.elements.topic.value,
          name: form.elements.name.value.trim(),
          email: form.elements.email.value.trim(),
          message: message.value.trim(),
          page: location.href,
        }),
      });
      if (!response.ok) throw new Error(response.status);
      form.reset();
      syncTopic();
      form.classList.add("sent");
      say("Thanks. I’ll get back to you by email.", "ok");
    } catch {
      say("That didn’t go through. Please try again in a moment.", "error");
    } finally {
      button.disabled = false;
    }
  });

  window.addEventListener("hashchange", () => {
    form.classList.remove("sent");
    say("");
    syncTopic();
  });
  syncTopic();
})();
