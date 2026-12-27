// "AI" FAQ assistant for the landing page. Answers are scripted from the page's own content;
// nothing typed here is sent anywhere.
(() => {
  const BOOK = 'To use Aeolus AI, please book a demo. Press "Book Demo" below and leave your name and work email.';

  // keys: word beginnings that point to an answer. book: show the Book Demo button.
  const faqs = [
    // The four suggestions under the search bar in the hero.
    { q: "Best offshore site?", hero: true, book: true, keys: ["best"], a: "The best site depends on its wind record, turbine layout and energy estimate, so I can't name one from here. You start by choosing a coordinate in the Bay of Bengal and a radius from 10 km to 50 km. Book a demo to look at sites for your project." },
    { q: "Estimate generation", hero: true, book: true, keys: ["estimat", "generation"], a: "Aeolus AI shows the energy of a year as a careful physics number and as an AI number, corrected with 30 real wind farms. Both are estimates, not guaranteed output. Book a demo to run one for your site." },
    { q: "Optimize layout", hero: true, book: true, keys: ["optimi", "layout", "turbine", "placement"], a: "The search ranks 3,615 squares of the sea and places turbines with a safe distance inside your project radius. The AI report estimates the losses between turbines. Book a demo to try it on your site." },
    { q: "Compare costs", hero: true, book: true, keys: ["compare", "costs"], a: "The financial report brings together CAPEX, OPEX, LCOE (cost of energy), IRR, payback period and nine what-if cases. Estimates depend on project inputs and assumptions. Book a demo to see it for your project." },
    { q: "About Aeolus AI", keys: ["aeolus", "about", "platform", "website", "company", "offshore wind", "what do you"], a: "Aeolus AI applies AI to offshore wind planning. You set a project area in the Bay of Bengal, and it models a turbine layout and its energy potential." },
    { q: "How it works", keys: ["how does", "how it works", "work", "step", "process", "approach"], a: "Four steps:\n1. Choose a coordinate\n2. Set the project radius\n3. Place turbines\n4. Estimate energy" },
    { q: "Coverage area", keys: ["area", "where", "location", "bay", "bengal", "bangladesh", "region", "coordinate", "latitude", "longitude", "radius", "site"], a: "The site planner works in the Bay of Bengal. You choose a latitude, a longitude and a project radius from 10 km to 50 km." },
    { q: "Data and models", keys: ["data", "model", "machine learning", "ml", "artificial intelligence", "xgboost", "prophet", "bayesian", "era5", "wake", "accura"], a: "Wind records: ERA5, 19 years\nEnergy: physics, plus an AI correction learned from 30 US wind farms\nTurbine layout: ranked search with safe spacing\nGrid planner: an AI forecast of the country's electricity use" },
    { q: "Energy forecasts", keys: ["energy", "forecast", "yield", "outlook", "p50", "p90", "production", "power"], a: "The energy of a year, as a careful number and an AI number. Both are estimates, not guaranteed output." },
    { q: "Costs and returns", keys: ["financ", "econom", "capex", "opex", "lcoe", "irr", "payback", "return", "profit", "invest", "report"], a: "The financial report covers CAPEX, OPEX, LCOE (cost of energy), IRR (project returns), payback period and nine what-if cases. Estimates depend on project inputs and assumptions." },
    { q: "Climate goals", keys: ["climate", "clean", "sustainab", "goal", "sdg", "environment", "renewable"], a: "Aeolus AI supports UN Sustainable Development Goal 7 (affordable and clean energy) and Goal 13 (climate action) by helping teams assess offshore wind potential." },
    { q: "Pricing", book: true, keys: ["price", "pricing", "plans", "subscri", "how much", "fee", "free", "explorer", "professional", "business", "enterprise"], a: "Explorer: free\nProfessional: $49 per month\nBusiness: $199 per month\nEnterprise: custom (illustrative $500–2,000+ per month)\n\nThe Pricing section lists what each plan includes. To get started, book a demo." },
    { q: "How can I use it?", book: true, keys: ["use", "using", "try", "start", "access", "demo", "book", "sign", "register", "account", "buy", "contact", "planner", "dashboard"], a: BOOK },
  ];
  const fallback = { book: true, a: "I can answer questions about this website. Pick a question below, or book a demo to talk about your project." };
  const greeting = { a: "Hi, I'm AI, the Aeolus AI assistant. Ask me about the platform." };

  const clean = (text) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  // Short words must match whole ("use", "ml"), longer ones may be a word beginning ("financ").
  const hit = (text, key) => text.includes(key.length < 5 ? ` ${key} ` : ` ${key}`);

  function answerFor(question) {
    const text = clean(question);
    const exact = faqs.find((faq) => clean(faq.q) === text);
    if (exact) return exact;
    if (/^ (hi|hello|hey|salam|assalamu alaikum) $/.test(text)) return greeting;
    // Price questions get the plan list, which also offers booking.
    if (/ (price|pricing|how much|subscri|cost of aeolus)/.test(text)) return faqs.find((faq) => faq.q === "Pricing");
    // Wanting to use or buy the product always leads to booking.
    if (/ (i want|i d like|can i|how (can|do) i) (to )?(use|try|start|get|buy|access|book)| (demo|book)/.test(text)) return faqs.at(-1);
    let best = fallback;
    let bestScore = 0;
    for (const faq of faqs) {
      const score = faq.keys.filter((key) => hit(text, key)).reduce((sum, key) => sum + key.length, 0);
      if (score > bestScore) [best, bestScore] = [faq, score];
    }
    return best;
  }

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  // Two four-point sparkles, the usual mark for an AI assistant.
  const LOGO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4c.9 4.6 2.9 6.6 7.5 7.5C12.9 12.4 10.9 14.4 10 19c-.9-4.6-2.9-6.6-7.5-7.5C7.1 10.6 9.1 8.6 10 4z"/><path d="M18 2.5c.4 2.1 1.4 3.1 3.5 3.5-2.1.4-3.1 1.4-3.5 3.5-.4-2.1-1.4-3.1-3.5-3.5 2.1-.4 3.1-1.4 3.5-3.5z"/></svg>';

  const toggle = el("button", "faq-toggle");
  toggle.type = "button";
  toggle.setAttribute("aria-controls", "faq-panel");
  toggle.innerHTML = LOGO;

  const panel = el("section", "faq-panel");
  panel.id = "faq-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "AI assistant");
  panel.innerHTML = `
    <header class="faq-head">
      <span class="faq-avatar">${LOGO}</span>
      <div><strong>AI</strong><small>Aeolus AI assistant</small></div>
      <button type="button" class="faq-close" aria-label="Close chat">×</button>
    </header>
    <div class="faq-log" aria-live="polite"></div>
    <div class="faq-chips" aria-label="Common questions"></div>
    <form class="faq-form">
      <input type="text" aria-label="Your question" placeholder="Type your question" maxlength="200" autocomplete="off">
      <button type="submit">Send</button>
    </form>`;

  const log = panel.querySelector(".faq-log");
  const input = panel.querySelector("input");

  function say(who, text) {
    const bubble = el("div", `faq-msg faq-msg-${who}`, text);
    log.append(bubble);
    return bubble;
  }

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  // The answer is ready at once; the pause and word-by-word reveal make it read like a reply being written.
  async function ask(question) {
    const asked = say("user", question);
    const reply = answerFor(question);
    const bubble = say("bot", "");
    const show = () => { log.scrollTop = asked.offsetTop - 12; };
    bubble.classList.add("faq-thinking");
    bubble.setAttribute("aria-label", "AI is typing");
    bubble.append(el("i"), el("i"), el("i"));
    show();
    await wait(700 + Math.random() * 700);

    bubble.classList.remove("faq-thinking");
    bubble.removeAttribute("aria-label");
    bubble.textContent = "";
    if (calm.matches) {
      bubble.textContent = reply.a;
    } else {
      bubble.setAttribute("aria-busy", "true");
      for (const word of reply.a.split(/(?<=\s)/)) {
        bubble.textContent += word;
        show();
        await wait(25 + Math.random() * 45);
      }
      bubble.removeAttribute("aria-busy");
    }
    if (reply.book) {
      const book = el("button", "faq-book", "Book Demo →");
      book.type = "button";
      book.addEventListener("click", () => {
        setOpen(false);
        document.querySelector("#contact").scrollIntoView();
        document.querySelector("#name").focus({ preventScroll: true });
      });
      bubble.append(book);
    }
    show();
  }

  function setOpen(open) {
    panel.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close AI chat" : "Open AI chat");
    if (open) input.focus({ preventScroll: true });
  }

  for (const faq of faqs.filter((item) => !item.hero)) {
    const chip = el("button", "", faq.q);
    chip.type = "button";
    chip.addEventListener("click", () => ask(faq.q));
    panel.querySelector(".faq-chips").append(chip);
  }

  panel.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question) return;
    input.value = "";
    ask(question);
  });
  toggle.addEventListener("click", () => setOpen(!panel.classList.contains("open")));
  panel.querySelector(".faq-close").addEventListener("click", () => { setOpen(false); toggle.focus({ preventScroll: true }); });
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { setOpen(false); toggle.focus({ preventScroll: true }); }
  });

  // The hero search bar and its suggestions open the same chat.
  const heroAsk = document.querySelector("#hero-ask");
  heroAsk.addEventListener("submit", (event) => {
    event.preventDefault();
    const field = heroAsk.querySelector("input");
    const question = field.value.trim();
    field.value = "";
    setOpen(true);
    if (question) ask(question);
  });
  for (const chip of document.querySelectorAll(".ask-chips button")) {
    chip.addEventListener("click", () => {
      setOpen(true);
      ask(chip.dataset.q);
    });
  }

  // Common questions type themselves into the hero bar, just to invite a click.
  // It rests on the normal placeholder while someone is using the bar.
  const heroField = heroAsk.querySelector("input");
  const restingText = heroField.placeholder;
  const hooks = [
    "Where should I build my wind farm?",
    "How much power can my site generate?",
    "Which turbine layout works best?",
    "When will my project pay back?",
    "How much does it cost?",
  ];
  async function typeHooks() {
    const busy = () => document.activeElement === heroField || heroField.value !== "" || document.hidden;
    for (let n = 0; ; n = (n + 1) % hooks.length) {
      while (busy()) {
        heroField.placeholder = restingText;
        await wait(600);
      }
      const text = hooks[n];
      for (let i = 1; i <= text.length && !busy(); i++) {
        heroField.placeholder = `${text.slice(0, i)}|`;
        await wait(45 + Math.random() * 55);
      }
      // Hold the finished question still, then cut straight to the next one.
      if (!busy()) heroField.placeholder = text;
      for (let i = 0; i < 18 && !busy(); i++) await wait(100);
      if (!busy()) heroField.placeholder = "|";
      await wait(120);
    }
  }
  if (!calm.matches) typeHooks();

  document.body.append(panel, toggle);
  say("bot", greeting.a);
  setOpen(false);
})();
