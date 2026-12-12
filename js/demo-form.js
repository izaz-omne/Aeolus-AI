// Demo requests from the "Book Demo" form are emailed through FormSubmit (https://formsubmit.co).
// PUT YOUR EMAIL BETWEEN THE QUOTES BELOW, for example: const DEMO_EMAIL = "team@example.com";
const DEMO_EMAIL = "izaz.orbit@gmail.com";

(() => {
  const form = document.querySelector("#demo-form");
  const status = document.querySelector("#form-status");
  const button = form.querySelector("button[type=submit]");

  if (DEMO_EMAIL) {
    form.querySelector(".form-note").textContent = "Your name and email are sent to the Aeolus AI team through FormSubmit.";
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!DEMO_EMAIL) {
      status.textContent = "Demo requests are not set up yet.";
      return;
    }
    button.disabled = true;
    status.textContent = "Sending…";
    try {
      const response = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(DEMO_EMAIL)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: form.elements.name.value.trim(),
          email: form.elements.email.value.trim(),
          _subject: "New Aeolus AI demo request",
        }),
      });
      const result = await response.json();
      // FormSubmit answers 200 with success "false" when it could not deliver.
      if (!response.ok || String(result.success) !== "true") throw new Error(result.message);
      form.reset();
      status.textContent = "Thank you. Your demo request has been sent.";
    } catch (error) {
      console.error("Demo request failed:", error.message);
      status.textContent = "Sorry, your request could not be sent. Please try again later.";
    } finally {
      button.disabled = false;
    }
  });
})();
