// Demo requests from the "Book Demo" form are emailed through Web3Forms (https://web3forms.com).
// The access key decides which inbox receives them. PUT THE KEY BETWEEN THE QUOTES BELOW.
const ACCESS_KEY = "0e6fad27-5395-4e1e-bee5-b6c668adee90";

(() => {
  const form = document.querySelector("#demo-form");
  const status = document.querySelector("#form-status");
  const button = form.querySelector("button[type=submit]");

  if (ACCESS_KEY) {
    form.querySelector(".form-note").textContent = "Your name and email are sent to the Aeolus AI team through Web3Forms.";
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ACCESS_KEY) {
      status.textContent = "Demo requests are not set up yet.";
      return;
    }
    button.disabled = true;
    status.textContent = "Sending…";
    try {
      const response = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: ACCESS_KEY,
          name: form.elements.name.value.trim(),
          email: form.elements.email.value.trim(),
          subject: "New Aeolus AI demo request",
        }),
      });
      const result = await response.json();
      // Web3Forms replies with success false and a reason when it cannot deliver.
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
