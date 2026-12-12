# Shadman Changed

A record of every change Shadman makes to this project, newest first.

**Starting point:** `dev` branch at commit `1eda347` (2026-12-10). The project code is exactly as pulled from GitHub.

## Where to change the email for demo requests

1. Open the file `js/demo-form.js`.
2. Find line 3, which starts with `const DEMO_EMAIL =`.
3. Put the email you want between the quotes, for example `const DEMO_EMAIL = "team@example.com";`
4. Save the file and refresh the page.
5. Press "Book Demo" once yourself. FormSubmit sends an activation email to your address (check spam too). Click the link in it. That first test shows "could not be sent" on the page, which is normal.
6. Press "Book Demo" again. The request should now arrive in your inbox.

While the quotes are empty, the form says "Demo requests are not set up yet." and sends nothing. The email is visible to anyone who looks at the page's code, so a shared team address is better than a personal one. For the live website, the change also has to be committed, pushed and deployed.

## Changes

### 2026-12-12: Set the email for demo requests
- **What changed:** Demo requests now go to the address set on line 3 of `js/demo-form.js`. It still has to be activated once through the FormSubmit email.
- **Files:** `js/demo-form.js`
- **Why:** Shadman gave the address to use.

### 2026-12-12: Chat assistant typing effect and new icon
- **What changed:** Replies now show "typing" dots for about a second and then appear word by word. The chat button is smaller, with a new sparkle icon on a blue-green background, and the same icon appears in the chat header. The answers themselves are still pre-written.
- **Files:** `js/faq-bot.js`, `css/faq-bot.css`
- **Why:** Shadman wanted the chat to feel like an AI answering, with a better, smaller logo.

### 2026-12-12: Connected the Book Demo form to email
- **What changed:** The form now emails each request (name and work email) through FormSubmit, a free outside service. The address is set in one line of `js/demo-form.js`; see the instructions at the top of this file.
- **Files:** `js/demo-form.js` (new), `index.html`
- **Why:** Shadman wants demo requests to arrive by email.

### 2026-12-12: Capitalised "Book Demo"
- **What changed:** "Book demo" now reads "Book Demo" in the top menu, on the contact form button and in the chat assistant.
- **Files:** `index.html`, `js/faq-bot.js`
- **Why:** Shadman asked for the capital D.

### 2026-12-12: Added the "AI" chat assistant
- **What changed:** A chat bubble sits at the bottom right of the landing page. It opens a FAQ chat named "AI" with ready-made question buttons and a box to type a question. Answers are pre-written from the page's own content. Questions about using, trying or pricing the product tell the visitor to book a demo, and the "Book demo" button goes to the form.
- **Files:** `js/faq-bot.js` (new), `css/faq-bot.css` (new), `index.html` (two lines that load them)
- **Why:** Shadman asked for an FAQ-style chatbot that explains the website and sends people to book a demo.

### 2026-12-12: Redesigned the "Clean energy" section
- **What changed:** New layout for the blue section on the landing page. The heading is on the left; the paragraph and two small Goal 7 and Goal 13 logos are on the right; the four points run in a row across the bottom, each with a short green accent line. The "Goal 7" and "Goal 13" text labels beside the logos were removed. The wording is unchanged.
- **Files:** `index.html`
- **Why:** Shadman wanted the section rebuilt to suit the website, with better-looking logos and no labels. This replaces the logo placement described in the entry below.

### 2026-12-12: Added the UN Goal 7 and Goal 13 logos
- **What changed:** The "Clean energy is a global ambition" section on the landing page now shows the logos for Goal 7 (affordable and clean energy) and Goal 13 (climate action). They sit under the list on the right as small rounded icons, each with its goal number and name beside it. (They were first placed at the bottom left, then moved and restyled the same day.)
- **Files:** `index.html`, `Resources/sdg-7-clean-energy.png`, `Resources/sdg-13-climate-action.png`
- **Why:** The section's text mentions Goals 7 and 13, so Shadman wanted their logos there.

### 2026-12-12: Renamed the demo buttons
- **What changed:** "Request a demo" now says "Book demo" in both places on the landing page: the top menu link and the contact form button. Only the text changed.
- **Files:** `index.html`
- **Why:** Shadman asked for the new wording.

### 2026-12-12: Added this file
- **What changed:** Created this change log. No project code was changed.
- **Files:** `shadman changed.md`
- **Why:** To keep a description of what Shadman changes.
